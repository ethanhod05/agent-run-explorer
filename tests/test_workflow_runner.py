import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from ps5.workflow_runner import (
    example_dir,
    import_historical_run,
    redact_text,
    replay_fixture,
    run_live,
    validate_ticker,
    write_example,
)


FRAMEWORK = Path("/Users/ethanhod/Desktop/small-cap-multi-agent-framework")


class WorkflowRunnerTests(unittest.TestCase):
    def test_import_historical_run_collects_complete_saved_evidence(self):
        with tempfile.TemporaryDirectory() as tmp:
            framework = Path(tmp)
            output = framework / "output"
            (output / "traces").mkdir(parents=True)
            execution_id = "20261112_114027"
            (output / "traces" / f"trace_{execution_id}.json").write_text(
                '{"execution_id":"20261112_114027","events":[]}'
            )
            (output / f"alpha_investment_report_{execution_id}.md").write_text("# FPS report")
            (output / f"execution_summary_{execution_id}.json").write_text('{"tickers":["FPS"]}')
            for kind in ("grounding", "thesis", "trajectory", "data_health"):
                passed = "trajectory_passed" if kind == "trajectory" else "passed"
                filename = (f"{kind}_{execution_id}.json" if kind == "data_health"
                            else f"{kind}_eval_{execution_id}.json")
                (output / filename).write_text(
                    json.dumps({passed: True})
                )

            result = import_historical_run(framework, execution_id)

        self.assertEqual(result.status, "completed")
        self.assertEqual(result.execution_id, execution_id)
        self.assertIn("report.md", result.attachments)
        self.assertEqual(set(result.summary["evaluations"]), {
            "grounding", "thesis", "trajectory", "data_health",
        })

    def test_import_historical_run_recognizes_native_grounding_failure(self):
        with tempfile.TemporaryDirectory() as tmp:
            framework = Path(tmp)
            output = framework / "output"
            (output / "traces").mkdir(parents=True)
            execution_id = "20261112_114027"
            files = {
                f"traces/trace_{execution_id}.json": '{"events":[]}',
                f"alpha_investment_report_{execution_id}.md": "# report",
                f"execution_summary_{execution_id}.json": "{}",
                f"grounding_eval_{execution_id}.json":
                    '{"ungrounded_tickers":["FPS"],"numeric_grounding_rate":0.2}',
                f"thesis_eval_{execution_id}.json": '{"inconsistent_tickers":[]}',
                f"trajectory_eval_{execution_id}.json": '{"trajectory_passed":true}',
                f"data_health_{execution_id}.json": '{"overall":"ok"}',
            }
            for name, contents in files.items():
                path = output / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(contents)

            result = import_historical_run(framework, execution_id)

        self.assertEqual(result.status, "evaluation_failed")

    def test_validate_ticker_normalizes_and_rejects_shell_text(self):
        self.assertEqual(validate_ticker("hrow"), "HROW")
        with self.assertRaises(ValueError):
            validate_ticker("HROW; rm -rf x")

    def test_example_dir_rejects_path_traversal(self):
        with self.assertRaises(ValueError):
            example_dir(Path("/tmp/project/ps5"), "../escape")

    def test_redact_text_removes_api_keys(self):
        value = redact_text("OPENAI_API_KEY=sk-secret FINNHUB_API_KEY=finn-secret")
        self.assertNotIn("sk-secret", value)
        self.assertNotIn("finn-secret", value)

    def test_write_example_confines_and_redacts_all_outputs(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = write_example(
                Path(tmp), "safe-run", {"token": "sk-secret"},
                "OPENAI_API_KEY=private", {"trace.json": "FINNHUB_API_KEY=private"},
            )
            self.assertEqual(path.parent, (Path(tmp) / "examples").resolve())
            combined = "".join(p.read_text() for p in path.iterdir())
            self.assertNotIn("private", combined)
            self.assertNotIn("sk-secret", combined)

    @unittest.skipUnless(FRAMEWORK.exists(), "local framework checkout unavailable")
    def test_replay_fixture_records_failed_trajectory(self):
        result = replay_fixture(FRAMEWORK, "hrow_infinite_loop")
        self.assertEqual(result.status, "evaluation_failed")
        self.assertEqual(result.summary["trajectory"]["severity"], "fail")

    def test_live_run_stops_before_subprocess_without_openai_key(self):
        with tempfile.TemporaryDirectory() as tmp:
            framework = Path(tmp)
            with mock.patch.dict(os.environ, {}, clear=True):
                result = run_live(framework, "SMLR")
        self.assertEqual(result.status, "execution_failed")
        self.assertIn("OPENAI_API_KEY", result.summary["error"])


if __name__ == "__main__":
    unittest.main()
