"""Bounded sales planning. Models can select tools, never edit financial facts."""
import json
import os
from collections import Counter
from typing import Literal
from urllib.request import Request, urlopen

from pydantic import BaseModel, ConfigDict, Field, field_validator
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import make_pipeline


class Record(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    @field_validator("*", mode="after")
    @classmethod
    def safe_text(cls, value):
        if isinstance(value, str) and (not value.isprintable() or value.startswith(("=", "+", "-", "@"))):
            raise ValueError("Use plain text")
        return value


class Lead(Record):
    buyer: str = Field(min_length=1, max_length=70)
    city: str = Field(min_length=1, max_length=50)
    sector: str = Field(min_length=1, max_length=50)
    demand: int = Field(gt=0, le=100000)
    price: int = Field(gt=0, le=1000000)
    distance: int = Field(ge=0, le=10000)


class Brief(Record):
    goal: str = Field(min_length=3, max_length=240)
    product: str = Field(min_length=1, max_length=60)
    target: int = Field(gt=0, le=100000)
    cost: int = Field(ge=0, le=1000000)
    rate: int = Field(ge=0, le=1000)
    floor: int = Field(ge=0, le=1000000)
    mode: Literal["offline", "ollama"] = "offline"
    leads: list[Lead] | None = Field(default=None, min_length=1, max_length=200)

    @field_validator("leads")
    @classmethod
    def distinct(cls, leads):
        if leads and len({x.buyer.casefold() for x in leads}) != len(leads):
            raise ValueError("Buyer names must be unique")
        return leads


# Tiny, auditable intent training set. Unknown terms default to profit.
TRAIN = {
    "profit": ["maximize margin profitability", "highest profit", "best returns revenue earnings"],
    "nearby": ["prefer nearby buyers local", "shortest distance closest first", "minimize freight shipping transport"],
    "spread": ["spread orders evenly", "diversify across buyers diversification", "reduce concentration risk balance exposure"],
}
examples = [(s, k) for k, texts in TRAIN.items() for s in texts]
router = make_pipeline(TfidfVectorizer(stop_words="english"), MultinomialNB())
router.fit(*zip(*examples))


def intent(goal):
    if not router[0].transform([goal]).nnz:
        return "profit"
    return router.predict([goal])[0].item()


def choose(brief, options, observations):
    """Only the objective and aggregate results reach the local model."""
    schema = {"type": "object", "properties": {"tool": {"type": "string", "enum": options}},
              "required": ["tool"], "additionalProperties": False}
    prompt = {"objective": brief.goal, "target": brief.target, "tools": options,
              "observations": observations}
    body = {"model": os.getenv("AUTOCEO_MODEL", "qwen2.5:3b"), "stream": False,
            "options": {"temperature": 0, "num_predict": 64}, "format": schema,
            "messages": [{"role": "system", "content":
                          "Choose the next tool as JSON with key tool. Profit maximizes contribution, "
                          "nearby minimizes distance, spread balances volumes. Try another strategy "
                          "if results conflict with the objective. Finish when satisfied."},
                         {"role": "user", "content": json.dumps(prompt)}]}
    req = Request("http://127.0.0.1:11434/api/chat", data=json.dumps(body).encode(),
                  headers={"Content-Type": "application/json"})
    with urlopen(req, timeout=45) as response:
        decision = json.loads(json.load(response)["message"]["content"])
    if decision.get("tool") not in options:
        raise ValueError("Unknown tool")
    return decision["tool"]


def allocate(rows, target, strategy):
    ordered = sorted(rows, key=lambda x: (-x["margin"], x["distance"], x["buyer"]))
    if strategy == "nearby":
        ordered.sort(key=lambda x: x["distance"])
    if strategy == "spread":
        ordered.sort(key=lambda x: x["demand"])
    remaining, result = target, []
    for i, row in enumerate(ordered):
        count = len(ordered) - i
        limit = (remaining + count - 1) // count if strategy == "spread" else remaining
        qty = min(row["demand"], limit)
        if qty:
            result.append(dict(row, qty=qty, contribution=qty * row["margin"]))
        remaining -= qty
    return sorted(result, key=lambda x: -x["contribution"])


def metrics(plan):
    volume = sum(x["qty"] for x in plan)
    return dict(volume=volume, revenue=sum(x["qty"] * x["price"] for x in plan),
                contribution=sum(x["contribution"] for x in plan),
                freight=sum(x["qty"] * x["freight"] for x in plan),
                largest=max((x["qty"] for x in plan), default=0), buyers=len(plan))


def recovery(rejected, gap, floor):
    """Find the least per-tonne improvement first. No assumed price changes."""
    actions = []
    for row in sorted(rejected, key=lambda x: -x["margin"]):
        if gap <= 0:
            break
        qty = min(gap, row["demand"])
        delta = floor - row["margin"]
        actions.append(dict(buyer=row["buyer"], qty=qty, delta=delta,
                            price=row["price"] + delta, max_freight=row["freight"] - delta))
        gap -= qty
    return actions, gap


def run(brief, leads):
    trace, observations, candidates = [], [], {}
    preference = intent(brief.goal)
    rows = [x.model_dump() for x in leads]
    trace.append(["Research", f"Read {len(rows)} leads across {len(Counter(x.city for x in leads))} cities."])
    for row in rows:
        row["freight"] = brief.rate * row["distance"]
        row["margin"] = row["price"] - brief.cost - row["freight"]
    trace.append(["Logistics", f"Priced {len(rows)} routes at ₹{brief.rate} per tonne-km."])
    eligible = [x for x in rows if x["margin"] >= brief.floor]
    rejected = [x for x in rows if x["margin"] < brief.floor]
    capacity = sum(x["demand"] for x in eligible)
    trace.append(["Finance", f"{len(eligible)} buyers meet the floor. Eligible demand is {capacity:,} t."])
    model = brief.mode == "ollama"
    strategies = ["profit", "nearby", "spread"]
    selected = preference
    while eligible and len(candidates) < 3:
        options = [s for s in strategies if s not in candidates]
        options += ["finish_" + s for s in candidates]
        if model:
            try:
                action = choose(brief, options, observations)
                if action not in options:
                    raise ValueError
                trace.append(["Ollama", f"Selected {action}."])
            except Exception:
                model = False
                trace.append(["Planner", "Ollama unavailable or invalid output. Switched to offline routing."])
                continue
        elif preference not in candidates:
            action = preference
        elif "profit" not in candidates:
            action = "profit"
        elif "spread" not in candidates and observations[0]["largest"] * 2 > observations[0]["volume"]:
            action = "spread"
        else:
            action = "finish_" + preference
        if action.startswith("finish_"):
            selected = action[7:]
            break
        plan = allocate(eligible, brief.target, action)
        candidates[action] = plan
        summary = metrics(plan)
        observations.append(dict(strategy=action, **summary))
        trace.append(["Sales", f"{action.title()} plan covers {summary['volume']:,} t with {summary['buyers']} buyers."])
        selected = action if model else preference
    if model and len(candidates) == 3:
        try:
            selected = choose(brief, ["finish_" + s for s in candidates], observations)[7:]
        except Exception:
            model, selected = False, preference
            trace.append(["Planner", "Final model choice failed. Used offline preference."])
    plan = candidates.get(selected, [])
    totals = metrics(plan)
    gap = brief.target - totals["volume"]
    trace.append(["Planner", f"Selected {selected}. " + (f"Source {gap:,} t of additional qualifying demand." if gap else "Target covered.")])
    alternatives, residual = recovery(rejected, gap, brief.floor)
    if gap:
        trace.append(["Procurement", f"Found {len(alternatives)} renegotiation options. "
                      f"Even if accepted, {residual:,} t would still need new buyers."])
    for x in plan:
        x["draft"] = (f"Hello {x['buyer']} team,\n\nWould you be interested in discussing a monthly supply of "
                      f"{x['qty']:,} tonnes of {brief.product} delivered to {x['city']} at an indicative "
                      f"₹{x['price']:,} per tonne? Please share your specifications, delivery schedule and payment terms. "
                      "Pricing is subject to confirmation.\n\nRegards,\n[Your name]")
    trace.append(["Outreach", f"Prepared {len(plan)} drafts. Nothing sent."])
    return dict(plan=plan, recovery=alternatives, residual=residual, excluded=rejected, totals=totals, gap=gap, trace=trace,
                strategy=selected, scenarios=observations, engine="Ollama" if model and eligible else "Offline ML")
