"""Export the recorded SI 212 cases to standalone Pages assets."""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FEATURED = {
    "historical-20261112-114027": ("FPS", "Forgent Power Solutions"),
    "hrow-infinite-loop": ("HROW", "HROW repeated lookup"),
    "smlr-live": ("SMLR", "SMLR startup failure"),
}
CATALOG_FIELDS = ("id", "title", "tickers", "status", "date", "execution_id", "source")
QUERY_ROLES = {"fundamental": "Quantitative Financial Analyst", "news": "Market Intelligence Analyst"}


def redact(text):
    # Markdown output contains a traceback inside a JSON string with escaped quotes.
    return re.sub(r'(File \\?")(/[^"\\\n]+|[A-Za-z]:[^"\n]+?)(\\?")', r'\1[redacted path]\3', text)


def read_json(path):
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    return {}


def normalize_event(raw, previous=None):
    kind = raw["type"]
    payload = raw.get("tool_input")
    if isinstance(payload, str):
        try:
            payload = json.loads(payload)
        except json.JSONDecodeError:
            pass
    agent = raw.get("agent") or raw.get("agent_role")
    inferred = None
    if not agent and isinstance(payload, dict) and raw.get("tool") == "query_institutional_database":
        inferred = QUERY_ROLES.get(payload.get("query_type"))
    repeat = 0
    if kind == "tool_call":
        repeat = 1
        if previous and previous["type"] == kind and previous["tool"] == raw.get("tool"):
            if json.dumps(previous["input"], sort_keys=True) == json.dumps(payload, sort_keys=True):
                repeat += previous["repeat_count"]
    result = raw.get("raw_output") if kind == "task_complete" else raw.get("result")
    return {
        "id": previous["id"] + 1 if previous else 1,
        "type": kind,
        "timestamp": raw.get("timestamp"),
        "agent": agent or inferred,
        "agent_inferred": bool(inferred),
        "tool": raw.get("tool"),
        "input": payload,
        "result": redact(result) if isinstance(result, str) else result,
        "description": raw.get("description"),
        "repeat_count": repeat,
    }


def evaluation_findings(folder):
    findings = []
    for path in sorted(folder.glob("*-eval.json")):
        name = path.name.split("-")[0]
        data = read_json(path)
        if name == "trajectory":
            messages = [v for segment in data["segments"] for v in segment["violations"]]
            if not messages:
                messages = [f"Trajectory severity: {data['severity']}"]
        elif name == "data_health":
            messages = [f"{source}: {check['status']} — {check['detail']}"
                        for source, check in data["sources"].items()]
        elif name == "grounding":
            messages = [f"Ticker grounding rate: {data['ticker_grounding_rate']}",
                        f"Numeric grounding rate: {data['numeric_grounding_rate']}"]
        elif name == "thesis":
            messages = [f"Thesis consistency rate: {data['thesis_consistency_rate']}"]
        else:
            continue
        findings.extend({"evaluation": name, "text": redact(message)} for message in messages)
    return findings


def export_case(folder):
    folder = Path(folder)
    request = read_json(folder / "input.json")
    summary = read_json(folder / "execution-summary.json")
    trace = read_json(folder / "trace.json")
    output = redact((folder / "output.md").read_text(encoding="utf-8"))
    report = folder / "report.md"
    events = []
    for raw in trace.get("events", []):
        events.append(normalize_event(raw, events[-1] if events else None))
    tickers = summary.get("tickers") or list(dict.fromkeys(
        event["input"]["ticker"] for event in events
        if isinstance(event["input"], dict) and event["input"].get("ticker")
    ))
    if not tickers and request.get("ticker"):
        tickers = [request["ticker"]]
    timestamp = (summary.get("analysis_date") or request.get("started_at")
                 or next((e["timestamp"] for e in events if e["timestamp"]), None))
    case_id, title = FEATURED.get(folder.name, (folder.name, ", ".join(tickers) or folder.name))
    return {
        "id": case_id, "title": title, "tickers": tickers,
        "status": re.search(r"^## Status\s*\n([^\n]+)", output, re.M)[1],
        "date": timestamp[:10] if timestamp else None,
        "execution_id": trace.get("execution_id") or summary.get("execution_id"),
        "source": {"historical": "Historical run", "fixture": "Recorded incident",
                   "live": "Recorded live attempt"}[request["mode"]],
        "events": events, "output": output,
        "report": redact(report.read_text(encoding="utf-8")) if report.exists() else None,
        "findings": evaluation_findings(folder),
    }


def main():
    destination = ROOT / "docs" / "data"
    destination.mkdir(parents=True, exist_ok=True)
    catalog = []
    for request in sorted((ROOT / "examples").glob("*/input.json")):
        case = export_case(request.parent)
        catalog.append({field: case[field] for field in CATALOG_FIELDS})
        (destination / f"{case['id']}.json").write_text(
            json.dumps(case, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (destination / "catalog.json").write_text(
        json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
