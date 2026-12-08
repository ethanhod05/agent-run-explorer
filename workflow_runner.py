#!/usr/bin/env python3
"""Permission-limited runner for the PS5 failed-run diagnosis workflow."""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import tempfile
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path


SAFE_ID = re.compile(r"[a-z0-9][a-z0-9-]{0,63}")
TICKER = re.compile(r"[A-Z][A-Z0-9.-]{0,9}")
EXECUTION_ID = re.compile(r"\d{8}_\d{6}")


@dataclass
class RunResult:
    status: str
    execution_id: str | None
    summary: dict
    attachments: dict[str, str]


def validate_ticker(value: str) -> str:
    ticker = value.strip().upper()
    if not TICKER.fullmatch(ticker):
        raise ValueError("ticker must contain only 1-10 letters, digits, dots, or hyphens")
    return ticker


def _safe_id(value: str) -> str:
    if not SAFE_ID.fullmatch(value):
        raise ValueError("identifier must be lowercase letters, digits, and hyphens")
    return value


def redact_text(value: str) -> str:
    value = re.sub(r"\bsk-[A-Za-z0-9_-]+", "[REDACTED]", value)
    return re.sub(
        r"(?i)\b(OPENAI_API_KEY|FINNHUB_API_KEY)\s*=\s*[^\s'\"]+",
        lambda match: f"{match.group(1)}=[REDACTED]",
        value,
    )


def example_dir(ps5_dir: Path, example_id: str) -> Path:
    _safe_id(example_id)
    root = (ps5_dir / "examples").resolve()
    target = (root / example_id).resolve()
    if target.parent != root:
        raise ValueError("example path escapes ps5/examples")
    return target


def write_example(
    ps5_dir: Path,
    example_id: str,
    input_data: dict,
    output_markdown: str,
    attachments: dict[str, str],
) -> Path:
    target = example_dir(ps5_dir, example_id)
    target.mkdir(parents=True, exist_ok=True)
    (target / "input.json").write_text(redact_text(json.dumps(input_data, indent=2)) + "\n")
    (target / "output.md").write_text(redact_text(output_markdown).rstrip() + "\n")
    for name, contents in attachments.items():
        if Path(name).name != name or name in {"input.json", "output.md"}:
            raise ValueError(f"unsafe attachment name: {name}")
        (target / name).write_text(redact_text(contents).rstrip() + "\n")
    return target


def _evaluations_failed(evaluations: dict[str, dict]) -> bool:
    grounding = evaluations.get("grounding", {})
    thesis = evaluations.get("thesis", {})
    trajectory = evaluations.get("trajectory", {})
    data_health = evaluations.get("data_health", {})
    return any((
        bool(grounding.get("ungrounded_tickers")),
        grounding.get("numeric_grounding_rate", 1) < 0.8,
        bool(thesis.get("inconsistent_tickers")),
        trajectory.get("trajectory_passed") is False,
        data_health.get("overall") == "fail",
        any(result.get("passed") is False for result in evaluations.values()),
    ))


def replay_fixture(framework_dir: Path, fixture_name: str) -> RunResult:
    safe_name = fixture_name.replace("_", "-")
    _safe_id(safe_name)
    fixture_root = framework_dir.resolve() / "tests" / "fixtures" / "promoted_traces"
    trace_path = fixture_root / f"{fixture_name}.json"
    meta_path = fixture_root / f"{fixture_name}.meta.json"
    if not trace_path.is_file() or not meta_path.is_file():
        return RunResult("execution_failed", None, {"error": "fixture or metadata not found"}, {})
    trace = json.loads(trace_path.read_text())
    metadata = json.loads(meta_path.read_text())
    execution_id = str(metadata.get("source_execution_id") or trace.get("execution_id"))
    with tempfile.TemporaryDirectory(prefix="ps5-trajectory-") as tmp:
        output = Path(tmp)
        (output / "traces").mkdir()
        (output / "traces" / f"trace_{execution_id}.json").write_text(json.dumps(trace))
        process = subprocess.run(
            ["python3", str(framework_dir / "scripts" / "eval_trajectory.py"),
             "--output-dir", str(output), "--execution-id", execution_id],
            cwd=framework_dir, text=True, capture_output=True, timeout=60, check=False,
        )
        eval_path = output / f"trajectory_eval_{execution_id}.json"
        if not eval_path.is_file():
            return RunResult("execution_failed", execution_id,
                             {"error": process.stderr.strip() or process.stdout.strip()}, {})
        trajectory = json.loads(eval_path.read_text())
    status = "completed" if trajectory.get("trajectory_passed") else "evaluation_failed"
    return RunResult(status, execution_id, {"trajectory": trajectory, "metadata": metadata}, {
        "trace.json": json.dumps(trace, indent=2),
        "trajectory-eval.json": json.dumps(trajectory, indent=2),
        "fixture-metadata.json": json.dumps(metadata, indent=2),
    })


def import_historical_run(framework_dir: Path, execution_id: str) -> RunResult:
    """Collect one complete, previously executed framework run without rerunning it."""
    if not EXECUTION_ID.fullmatch(execution_id):
        raise ValueError("execution ID must use YYYYMMDD_HHMMSS")
    output = framework_dir.resolve() / "output"
    required = {
        "report.md": output / f"alpha_investment_report_{execution_id}.md",
        "trace.json": output / "traces" / f"trace_{execution_id}.json",
        "execution-summary.json": output / f"execution_summary_{execution_id}.json",
    }
    eval_paths = {
        "grounding": output / f"grounding_eval_{execution_id}.json",
        "thesis": output / f"thesis_eval_{execution_id}.json",
        "trajectory": output / f"trajectory_eval_{execution_id}.json",
        "data_health": output / f"data_health_{execution_id}.json",
    }
    missing = [path.name for path in (*required.values(), *eval_paths.values()) if not path.is_file()]
    if missing:
        return RunResult("execution_failed", execution_id,
                         {"error": "historical run is incomplete", "missing": missing}, {})
    evaluations = {kind: json.loads(path.read_text()) for kind, path in eval_paths.items()}
    execution_summary = json.loads(required["execution-summary.json"].read_text())
    failed = _evaluations_failed(evaluations)
    attachments = {name: path.read_text() for name, path in required.items()}
    attachments.update({f"{kind}-eval.json": path.read_text() for kind, path in eval_paths.items()})
    return RunResult(
        "evaluation_failed" if failed else "completed",
        execution_id,
        {"execution": execution_summary, "evaluations": evaluations},
        attachments,
    )


def _dotenv_has_key(path: Path, key: str) -> bool:
    if not path.is_file():
        return False
    pattern = re.compile(rf"^\s*(?:export\s+)?{re.escape(key)}\s*=\s*(.+?)\s*$")
    for line in path.read_text().splitlines():
        match = pattern.match(line)
        if match and match.group(1).strip().strip("'\""):
            return True
    return False


def run_live(framework_dir: Path, ticker: str) -> RunResult:
    ticker = validate_ticker(ticker)
    framework_dir = framework_dir.resolve()
    if not os.environ.get("OPENAI_API_KEY") and not _dotenv_has_key(framework_dir / ".env", "OPENAI_API_KEY"):
        return RunResult("execution_failed", None,
                         {"error": "OPENAI_API_KEY is missing; live run was not started"}, {})
    before = set((framework_dir / "output" / "traces").glob("trace_*.json"))
    try:
        process = subprocess.run(
            ["python3", "src/small_cap_multi_agent_framework/main.py", "--tickers", ticker],
            cwd=framework_dir, text=True, capture_output=True, timeout=1800, check=False,
        )
    except subprocess.TimeoutExpired:
        return RunResult("execution_failed", None, {"error": "framework timed out after 30 minutes"}, {})
    if process.returncode:
        return RunResult("execution_failed", None, {
            "error": "framework exited nonzero", "returncode": process.returncode,
            "stderr": redact_text(process.stderr[-4000:]),
        }, {})
    created = sorted(set((framework_dir / "output" / "traces").glob("trace_*.json")) - before)
    if not created:
        return RunResult("execution_failed", None, {"error": "run produced no new trace"}, {})
    trace_path = created[-1]
    execution_id = trace_path.stem.removeprefix("trace_")
    evaluations = {}
    attachments = {"trace.json": trace_path.read_text()}
    for kind in ("grounding", "thesis", "trajectory", "data_health"):
        script = framework_dir / "scripts" / f"eval_{kind}.py"
        if not script.exists():
            continue
        subprocess.run(["python3", str(script), "--output-dir", "output", "--execution-id", execution_id],
                       cwd=framework_dir, text=True, capture_output=True, timeout=180, check=False)
        candidates = sorted((framework_dir / "output").glob(f"{kind}*{execution_id}.json"))
        if candidates:
            evaluations[kind] = json.loads(candidates[-1].read_text())
            attachments[f"{kind}-eval.json"] = candidates[-1].read_text()
    failed = _evaluations_failed(evaluations)
    return RunResult("evaluation_failed" if failed else "completed", execution_id,
                     {"evaluations": evaluations}, attachments)


def _output_markdown(result: RunResult) -> str:
    return (f"# Workflow run\n\n## Status\n{result.status}\n\n"
            f"## Execution ID\n{result.execution_id or 'not created'}\n\n"
            f"## Summary\n```json\n{json.dumps(result.summary, indent=2)}\n```\n")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="mode", required=True)
    fixture = sub.add_parser("fixture")
    fixture.add_argument("--framework-dir", required=True, type=Path)
    fixture.add_argument("--name", required=True)
    live = sub.add_parser("live")
    live.add_argument("--framework-dir", required=True, type=Path)
    live.add_argument("--ticker", required=True)
    historical = sub.add_parser("historical")
    historical.add_argument("--framework-dir", required=True, type=Path)
    historical.add_argument("--execution-id", required=True)
    args = parser.parse_args()
    ps5_dir = Path(__file__).resolve().parent
    if args.mode == "fixture":
        result = replay_fixture(args.framework_dir, args.name)
        example_id = args.name.replace("_", "-")
        input_data = {"mode": "fixture", "fixture": args.name, "framework_dir": str(args.framework_dir)}
    elif args.mode == "live":
        ticker = validate_ticker(args.ticker)
        result = run_live(args.framework_dir, ticker)
        example_id = f"{ticker.lower()}-live"
        input_data = {"mode": "live", "ticker": ticker, "framework_dir": str(args.framework_dir),
                      "started_at": datetime.now(timezone.utc).isoformat()}
    else:
        result = import_historical_run(args.framework_dir, args.execution_id)
        example_id = f"historical-{args.execution_id.replace('_', '-')}"
        input_data = {"mode": "historical", "execution_id": args.execution_id,
                      "framework_dir": str(args.framework_dir)}
    target = write_example(ps5_dir, example_id, input_data, _output_markdown(result), result.attachments)
    print(target)
    return 1 if result.status == "execution_failed" else 0


if __name__ == "__main__":
    raise SystemExit(main())
