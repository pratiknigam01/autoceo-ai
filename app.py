import csv
import json
import os
import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

from engine import Brief, Lead, run

ROOT = Path(__file__).parent
DB = Path(os.getenv("AUTOCEO_DB", str(Path.home() / ".autoceo.db")))
app = FastAPI(title="AutoCEO AI", docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "testserver"])
app.mount("/static", StaticFiles(directory=ROOT / "static"), name="static")


@app.middleware("http")
async def local(request: Request, call_next):
    if request.method != "GET" and request.headers.get("x-autoceo") != "1":
        return JSONResponse({"detail": "Missing local request header"}, status_code=403)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["Content-Security-Policy"] = "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"
    return response


def connect():
    db = sqlite3.connect(DB)
    db.row_factory = sqlite3.Row
    db.execute("CREATE TABLE IF NOT EXISTS plans(id INTEGER PRIMARY KEY, created TEXT, goal TEXT, status TEXT, data TEXT)")
    return db


def sample():
    with (ROOT / "sample.csv").open() as f:
        return [Lead(**row) for row in csv.DictReader(f)]


@app.get("/")
def home():
    return FileResponse(ROOT / "static/index.html")


@app.get("/sample.csv")
def download():
    return FileResponse(ROOT / "sample.csv", filename="sample.csv")


@app.get("/api/plans")
def history():
    with closing(connect()) as db:
        return [dict(x) for x in db.execute("SELECT id,created,goal,status FROM plans ORDER BY id DESC")]


@app.post("/api/plans")
def create(brief: Brief):
    results = run(brief, brief.leads or sample())
    results.update(brief=brief.model_dump(), demo=brief.leads is None)
    created = datetime.now(timezone.utc).isoformat()
    status = "Review" if results["plan"] else "Blocked"
    with closing(connect()) as db, db:
        key = db.execute("INSERT INTO plans(created,goal,status,data) VALUES(?,?,?,?)",
                         (created, brief.goal, status, json.dumps(results))).lastrowid
    return dict(id=key, created=created, status=status, **results)


@app.get("/api/plans/{key}")
def detail(key: int):
    with closing(connect()) as db:
        row = db.execute("SELECT * FROM plans WHERE id=?", (key,)).fetchone()
    if not row:
        raise HTTPException(404, "Unknown plan")
    return dict(id=key, created=row["created"], status=row["status"], **json.loads(row["data"]))


@app.post("/api/plans/{key}/approve")
def approve(key: int):
    with closing(connect()) as db, db:
        result = db.execute("UPDATE plans SET status='Approved' WHERE id=? AND status='Review'", (key,))
        if result.rowcount != 1:
            raise HTTPException(409, "Only a pending plan can be approved")
    return detail(key)


@app.post("/api/import")
async def parse_file(request: Request):
    import io
    from pydantic import ValidationError
    payload = await request.body()
    if len(payload) > 150000:
        raise HTTPException(413, "CSV exceeds 150 KB")
    try:
        reader = csv.DictReader(io.StringIO(payload.decode("utf-8-sig")), strict=True)
        if reader.fieldnames != list(Lead.model_fields):
            raise HTTPException(422, "Use exactly the template columns in the same order")
        rows = [Lead.model_validate(row) for row in reader]
        if not 1 <= len(rows) <= 200:
            raise HTTPException(422, "Include 1–200 buyers")
        return rows
    except (ValidationError, ValueError, csv.Error, TypeError):
        raise HTTPException(422, "Check numbers, encoding and buyer details near row "
                            + str(reader.line_num if 'reader' in locals() else 1))
