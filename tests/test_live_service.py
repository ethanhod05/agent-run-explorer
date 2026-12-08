import json
import os
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from types import ModuleType
from unittest.mock import patch
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

from fastapi.testclient import TestClient

from service.app import create_app
from service.public import final_evaluations, public_event
from service.store import AdmissionError, Store
from service.worker import Interrupted, ProcessWorker, run_child


class LiveServiceTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.store = Store(Path(temp.name))
        self.today = date(2026, 12, 7)
        self.release = threading.Event()
        self.started = threading.Event()
        self.calls = 0
        self.should_fail = False
        self.passed = True

        def crew(run):
            self.calls += 1
            self.store.record(run["id"], {"type": "tool_call", "tool": "lookup",
                                         "tool_input": {"ticker": run["ticker"]}, "result": "found"})
            self.started.set()
            if not self.release.wait(5) or self.should_fail:
                raise RuntimeError("internal error with private details")
            self.store.record(run["id"], {"type": "task_complete", "raw_output": "research done"})
            return "Real fixture report", "fixture-execution", *final_evaluations({"thesis_passed": self.passed})

        self.lookup_offline = False
        def lookup(ticker):
            if self.lookup_offline:
                raise AdmissionError(503, "Provider unavailable")
            if ticker == "ZZZZ":
                raise AdmissionError(422, "Unknown equity")
            return ticker
        app = create_app(self.store, crew, lookup, lambda: self.today)
        self.client = self.enterContext(TestClient(app))
        self.addCleanup(self.release.set)

    def post(self, ticker="FPS"):
        return self.client.post("/runs", json={"ticker": ticker})

    def finished(self, rid):
        for _ in range(100):
            run = self.client.get("/runs/" + rid).json()
            if run["status"] != "running":
                return run
            time.sleep(.01)
        self.fail("Worker did not finish")

    def test_races_stream_and_cache(self):
        with ThreadPoolExecutor(8) as pool:
            submissions = list(pool.map(lambda _: self.post().json(), range(8)))
        rid, = {r["id"] for r in submissions}
        self.assertTrue(self.started.wait(2))
        self.assertEqual(self.calls, 1)
        self.assertEqual(self.post("HROW").status_code, 409)
        url = f"/runs/{rid}/events"
        self.assertEqual([e["id"] for e in self.client.get(url).json()["events"]], [1])
        self.release.set()
        run = self.finished(rid)
        self.assertEqual(run["report"], "Real fixture report")
        self.assertEqual(run["execution_id"], "fixture-execution")
        last, = self.client.get(url, params={"after": 1}).json()["events"]
        self.assertEqual((last["id"], last["result"]), (2, "research done"))
        self.assertTrue(self.post().json()["cached"])
        self.assertEqual(self.calls, 1)

    def test_failed_evaluations_keep_report_and_cache(self):
        self.passed = False
        self.release.set()
        run = self.finished(self.post().json()["id"])
        self.assertEqual(run["status"], "evaluation_failed")
        self.assertEqual(run["report"], "Real fixture report")
        self.assertIsNone(run["error"])
        thesis, = [f for f in run["findings"] if f["evaluation"] == "thesis"]
        self.assertIs(thesis["passed"], False)
        cache = self.post().json()
        self.assertTrue(cache["cached"])
        self.assertEqual(cache["id"], run["id"])
        self.assertEqual(self.calls, 1)

    def test_new_ticker_and_cached_reuse_during_outage(self):
        self.lookup_offline = True
        self.assertEqual(self.post("MSFT").status_code, 503)
        with self.store.connection() as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM runs").fetchone()[0], 0)
        self.lookup_offline = False
        self.release.set()
        run = self.finished(self.post("MSFT").json()["id"])
        self.lookup_offline = True
        self.assertEqual(self.post("MSFT").json()["id"], run["id"])
        self.assertEqual(self.calls, 1)

    def test_global_slot_across_midnight(self):
        with ThreadPoolExecutor(2) as pool:
            results = list(pool.map(self.post, ["FPS", "HROW"]))
        self.assertEqual(sorted(r.status_code for r in results), [200, 409])
        self.today = date(2026, 12, 8)
        self.assertEqual(self.post().status_code, 409)

    def test_failures_spend_quota_and_day_rolls_over(self):
        self.should_fail = True
        self.release.set()
        for _ in range(10):
            run = self.finished(self.post().json()["id"])
            self.assertEqual(run["status"], "failed")
            self.assertNotIn("private", run["error"])
        self.assertEqual(self.post("HROW").status_code, 429)
        self.today = date(2026, 12, 8)
        self.assertEqual(self.post("HROW").status_code, 200)

    def test_invalid_input(self):
        for payload in ({"ticker": "ZZZZ"}, {"ticker": "FPS,HROW"}, {"ticker": "FPS", "model": "other"}, {"ticker": ["FPS"]}):
            self.assertEqual(self.client.post("/runs", json=payload).status_code, 422)
        response = self.client.post("/runs", json={"ticker": "FPS"}, headers={"Origin": "https://foreign.example"})
        self.assertEqual(response.status_code, 403)
        self.assertEqual(self.calls, 0)

    def test_recovery_keeps_spent_reservation(self):
        with tempfile.TemporaryDirectory() as directory:
            store = Store(Path(directory))
            orphan, _ = store.reserve("FPS", str(self.today))
            with TestClient(create_app(store, today=lambda: self.today)) as client:
                self.assertEqual(client.get("/runs/" + orphan["id"]).json()["status"], "interrupted")
                self.assertEqual(client.post("/runs", json={"ticker": "FPS"}).status_code, 503)
            for _ in range(9):
                run, _ = store.reserve("FPS", str(self.today))
                store.finish(run["id"], "failed")
            with self.assertRaisesRegex(Exception, "allowance"):
                store.reserve("FPS", str(self.today))


class WorkerTests(unittest.TestCase):
    def test_shutdown_stops_process(self):
        with tempfile.TemporaryDirectory() as directory:
            worker = ProcessWorker(Path(directory), Path(directory))
            popen = subprocess.Popen
            started = threading.Event()

            def sleep_instead(*args, **kwargs):
                process = popen([sys.executable, "-c", "import time; time.sleep(60)"], **kwargs)
                started.set()
                return process

            with patch("service.worker.subprocess.Popen", side_effect=sleep_instead), ThreadPoolExecutor(1) as pool:
                result = pool.submit(worker, {"id": "run", "date": "2026-12-07", "ticker": "FPS"})
                self.assertTrue(started.wait(2))
                worker.close()
                with self.assertRaises(Interrupted):
                    result.result(timeout=2)

    def test_worker_translates_recorded_callback_and_report(self):
        case = Path(__file__).resolve().parents[1] / "examples/historical-20261112-114027"
        trace = json.loads((case / "trace.json").read_text())
        report = (case / "report.md").read_text()
        class FakeCrew:
            execution_id = trace["execution_id"]

            def __init__(self, tickers, on_event):
                self.on_event = on_event
                assert tickers == ["FPS"]

            def execute_institutional_analysis(self, inputs):
                assert inputs["analysis_date"] == "2026-12-07"
                for event in trace["events"]:
                    self.on_event(event)
                Path("output").mkdir()
                Path(f"output/alpha_investment_report_{self.execution_id}.md").write_text(report)
                self.on_event({"type": "data_health_result", "overall": "fail"})
                return {"status": "success", "summary": {"thesis_passed": True}}

        # Use a temporary pinned git tree. No developer checkout or credential is needed.
        with tempfile.TemporaryDirectory() as directory:
            repo = Path(directory, "framework")
            repo.mkdir()
            def git(*args):
                return subprocess.check_output(["git", "-C", str(repo), *args], text=True).strip()
            git("init", "-q")
            (repo / "src").mkdir()
            (repo / "src/fixture").touch()
            git("add", "src")
            git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid",
                "commit", "-qm", "Fake framework")
            store = Store(Path(directory, "private"))
            run, _ = store.reserve("FPS", "2026-12-07")
            folder = store.directory / run["id"]
            folder.mkdir()
            module = ModuleType("small_cap_multi_agent_framework.crew")
            module.InstitutionalAnalysisCrew = FakeCrew
            cwd = Path.cwd()
            try:
                os.chdir(folder)
                with (
                    patch.dict(sys.modules, {module.__name__: module}),
                    patch("service.worker.REVISION", git("rev-parse", "HEAD")),
                    patch("service.worker.threading.Thread.start"),
                    patch.object(sys, "path", list(sys.path)),
                ):
                    run_child(str(repo), "FPS", run["date"])
                self.assertEqual((folder / "public-report.md").read_text(), report)
                results = json.loads((folder / "evaluations.json").read_text())
                self.assertEqual(results["status"], "evaluation_failed")
                self.assertEqual(results["findings"][-1]["evaluation"], "data_health")
                self.assertEqual(results["findings"][-1]["passed"], False)
                self.assertEqual((folder / "execution.txt").read_text(), trace["execution_id"])
                delivered = store.read(run["id"])["events"]
                self.assertEqual(len(delivered), len(trace["events"]))
                self.assertEqual(delivered[-1]["result"], trace["events"][-1]["raw_output"])
            finally:
                os.chdir(cwd)


    def test_nested_public_payload(self):
        nested = {"input": [{"api_key": "dummy1", "query": "/home/private/file.csv",
                             "authorization": "Bearer dummy2"}], "count": 2}
        with patch.dict(os.environ, {"FINNHUB_API_KEY": "ephemeral-fixture"}):
            raw = public_event({"type": "tool_call", "tool_input": json.dumps(nested),
                                "result": {"messages": ["ephemeral-fixture", "/var/data/output.txt",
                                                       "https://source.example/finance/report"]}})
        public = json.dumps(raw)
        for private in ("dummy", "/home", "/var/data", "ephemeral-fixture"):
            self.assertNotIn(private, public)
        self.assertEqual(raw["tool_input"]["count"], 2)
        self.assertIn("https://source.example/finance/report", public)
