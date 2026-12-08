import json
import unittest
from pathlib import Path

from tools.export_cases import export_case, normalize_event


EXAMPLES = Path(__file__).resolve().parents[1] / "examples"


class SavedCases(unittest.TestCase):
    def test_fps_preserves_every_event_in_trace_order(self):
        folder = EXAMPLES / "historical-20261112-114027"
        case = export_case(folder)
        trace = json.loads((folder / "trace.json").read_text())
        self.assertEqual(case["id"], "FPS")
        self.assertEqual(case["date"], "2026-11-12")
        self.assertEqual(len(case["events"]), 5)
        for index, (event, raw) in enumerate(zip(case["events"], trace["events"]), 1):
            self.assertEqual(event["id"], index)
            self.assertEqual(event["timestamp"], raw["timestamp"])
            self.assertEqual(event["result"], raw.get("result", raw.get("raw_output")))
            self.assertEqual(event["agent"], raw.get("agent", raw.get("agent_role")))
            self.assertFalse(event["agent_inferred"])

    def test_hrow_excludes_other_ticker_and_keeps_results(self):
        case = export_case(EXAMPLES / "hrow-infinite-loop")
        calls = [e for e in case["events"] if (e["input"] or {}).get("ticker") == "HROW"]
        self.assertEqual([e["repeat_count"] for e in calls], list(range(1, 37)))
        self.assertTrue(all(e["agent_inferred"] for e in calls))
        self.assertTrue(any("36 times" in finding["text"] for finding in case["findings"]))

    def test_smlr_no_trace_and_redacted_error(self):
        case = export_case(EXAMPLES / "smlr-live")
        self.assertEqual(case["status"], "execution_failed")
        self.assertEqual(case["events"], [])
        self.assertIsNone(case["execution_id"])
        self.assertIn("No module named 'dotenv'", case["output"])
        self.assertNotIn("/Users/", json.dumps(case))

    def test_repeats_compare_canonical_input_and_tool(self):
        raw = dict(type="tool_call", tool="one", tool_input='{"a": 1, "b": 2}')
        first = normalize_event(raw)
        raw.update(tool_input='{"b":2,"a":1}', result="different")
        second = normalize_event(raw, first)
        self.assertEqual(second["repeat_count"], 2)
        self.assertIsNone(first["result"])
        self.assertEqual(normalize_event(dict(raw, tool="two"), second)["repeat_count"], 1)
