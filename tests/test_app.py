import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

import app
from engine import Brief, allocate, intent, metrics, run

BASE = dict(goal="Maximize profit", target=2000, product="Briquettes", floor=1500, rate=3, cost=6500)


class PlanningTests(unittest.TestCase):
    def test_classifier(self):
        for goal, expected in (("closest buyers", "nearby"), ("maximize profit", "profit"),
                               ("spread demand evenly", "spread"), ("unknown", "profit")):
            self.assertEqual(intent(goal), expected)

    def test_bounds_and_reconciliation(self):
        for goal in ("profit", "nearby", "spread"):
            for target in (1, 850, 2000, 9000):
                result = run(Brief(**{**BASE, "goal": goal, "target": target}), app.sample())
                plan, totals = result["plan"], result["totals"]
                self.assertEqual(totals["volume"] + result["gap"], target)
                self.assertEqual(totals["contribution"], totals["revenue"] - totals["freight"]
                                 - totals["volume"] * BASE["cost"])
                self.assertTrue(all(0 < x["qty"] <= x["demand"] and x["margin"] >= BASE["floor"]
                                    for x in plan))
                self.assertTrue(all(x["margin"] < BASE["floor"] for x in result["excluded"]))

    def test_recovery_keeps_unconfirmed_sales_out(self):
        result = run(Brief(**{**BASE, "target": 5000}), app.sample())
        self.assertEqual(result["totals"]["volume"], 2530)
        self.assertEqual(result["residual"], 5000 - sum(x.demand for x in app.sample()))
        for option in result["recovery"]:
            lead = next(x for x in result["excluded"] if x["buyer"] == option["buyer"])
            self.assertEqual(option["delta"] + lead["margin"], BASE["floor"])

    def test_strategies(self):
        rows = [dict(buyer=str(i), demand=10, distance=i, margin=i, price=8, freight=i)
                for i in (1, 2, 3)]
        self.assertEqual(metrics(allocate(rows, 9, "spread"))["largest"], 3)
        self.assertEqual(metrics(allocate(rows, 9, "nearby"))["freight"], 9)
        self.assertEqual(metrics(allocate(rows, 9, "profit"))["contribution"], 27)

    @patch("engine.urlopen")
    def test_model_observes_then_replans(self, http):
        def reply(tool):
            return io.BytesIO(json.dumps({"message": {"content": json.dumps({"tool": tool})}}).encode())
        http.side_effect = [reply("spread"), reply("nearby"), reply("finish_spread")]
        result = run(Brief(**BASE, mode="ollama"), app.sample())
        self.assertEqual(result["strategy"], "spread")
        self.assertEqual(result["engine"], "Ollama")
        last = http.call_args.args[0].data.decode()
        self.assertNotIn("Northstar", last)
        self.assertIn("contribution", last)
        self.assertEqual(len(result["scenarios"]), 2)

    @patch("engine.choose", return_value="send_mail")
    def test_invalid_tool_fallback(self, choose):
        result = run(Brief(**BASE, mode="ollama"), app.sample())
        self.assertEqual(result["engine"], "Offline ML")
        self.assertTrue(result["plan"])

    @patch("engine.choose", side_effect=["spread", TimeoutError()])
    def test_timeout(self, choose):
        result = run(Brief(**BASE, mode="ollama"), app.sample())
        self.assertEqual(result["strategy"], "profit")
        self.assertTrue(result["plan"])


class ApiTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        location = patch.object(app, "DB", Path(folder.name) / "plans.db")
        location.start()
        self.addCleanup(location.stop)
        self.client = TestClient(app.app, headers={"X-AutoCEO": "1"})
        self.addCleanup(self.client.close)

    def test_review(self):
        result = self.client.post("/api/plans", json=BASE).json()
        url = f"/api/plans/{result['id']}"
        self.assertTrue(result["demo"])
        self.assertEqual(self.client.get(url).json(), result)
        self.assertEqual(self.client.post(url+"/approve").json()["status"], "Approved")
        self.assertEqual(self.client.post(url+"/approve").status_code, 409)
        self.assertEqual(self.client.get("/api/plans").json()[0]["status"], "Approved")

    def test_blocked(self):
        result = self.client.post("/api/plans", json={**BASE, "floor": 99999}).json()
        self.assertEqual(result["status"], "Blocked")
        self.assertEqual(result["gap"], 2000)
        self.assertEqual(self.client.post("/api/plans/1/approve").status_code, 409)

    def test_csv_validation(self):
        rows = self.client.post("/api/import", content=(app.ROOT/"sample.csv").read_bytes()).json()
        self.assertEqual(len(rows), 8)
        self.assertEqual(self.client.post("/api/import", content=b'bad').status_code, 422)
        for value in ([], rows + rows, [{**rows[0], "price": -3}]):
            self.assertEqual(self.client.post("/api/plans", json={**BASE, "leads": value}).status_code, 422)

    def test_local_only(self):
        self.assertEqual(self.client.post("/api/plans", json=BASE, headers={"X-AutoCEO":"0"}).status_code, 403)
        self.assertEqual(self.client.get("/api/plans", headers={"host":"invalid.example"}).status_code, 400)


if __name__ == "__main__":
    unittest.main()
