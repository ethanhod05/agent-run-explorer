"""Fields the research worker can publish to the public inspection API."""
import json
import os
import re


SECRET_FIELD = re.compile(r"api[_-]?key|password|secret|token$|authorization|credential", re.I)
FILE_PATH = re.compile(r"""(?<![\w:/])(?:/(?!/)[\w.-]+/|[A-Za-z]:\\)[^\s'"<>),]*""")
QUOTED_PATH = re.compile(r"""(["'])(?:/(?!/)|[A-Za-z]:\\)[^"'\n]+\1""")


def public_value(value):
    if isinstance(value, list):
        return [public_value(item) for item in value]
    if isinstance(value, dict):
        return {public_value(key): "[redacted]" if SECRET_FIELD.search(key) else public_value(item)
                for key, item in value.items()}
    if not isinstance(value, str):
        return value
    for key in ("OPENAI_API_KEY", "FINNHUB_API_KEY"):
        secret = os.getenv(key)
        if secret:
            value = value.replace(secret, "[redacted]")
    value = re.sub(r"\bsk-[\w-]+", "[redacted]", value)
    value = re.sub(r"(?i)(\b(?:[\w-]*api[_-]?key|token|password|secret)\s*=\s*)[^&\s'\"<>]+",
                   r"\1[redacted]", value)
    value = re.sub(r"(?i)(Bearer\s+)[\w.=-]+", r"\1[redacted]", value)
    value = QUOTED_PATH.sub('"[redacted path]"', value)
    return FILE_PATH.sub("[redacted path]", value)


def public_event(raw):
    milestones = {
        "analysis_started": ("Research started", ("tickers",)),
        "retry_started": ("Manager revising synthesis", ("ungrounded_tickers", "inconsistent_tickers")),
        "grounding_result": ("Grounding check", ("ticker_grounding_rate", "numeric_grounding_rate")),
        "thesis_result": ("Thesis check", ("thesis_consistency_rate", "inconsistent_tickers")),
        "trajectory_result": ("Trajectory check", ("trajectory_passed", "severity")),
    }
    if raw.get("type") in milestones:
        description, keys = milestones[raw["type"]]
        return public_value({"type": raw["type"], "timestamp": raw.get("timestamp"),
                             "description": description,
                             "agent": "Senior Portfolio Manager" if raw["type"] == "retry_started" else None,
                             "result": {k: raw[k] for k in keys if k in raw}})
    fields = ("type", "timestamp", "agent", "agent_role", "tool", "tool_input",
              "result", "description", "raw_output")
    event = {k: raw[k] for k in fields if raw.get(k) is not None}
    for field in ("tool_input", "result", "raw_output"):
        value = event.get(field)
        if isinstance(value, str) and value.lstrip().startswith(("{", "[")):
            try:
                parsed = json.loads(value)
            except ValueError:
                continue
            cleaned = public_value(parsed)
            if field == "tool_input":
                event[field] = cleaned
            elif cleaned != parsed:
                event[field] = json.dumps(cleaned, ensure_ascii=False)
    return public_value(event)


def final_evaluations(summary, health=None):
    fields = {
        "grounding": ("ticker_grounding_rate", "numeric_grounding_rate", "ungrounded_tickers", "grounding_retried"),
        "thesis": ("thesis_consistency_rate", "inconsistent_tickers"),
        "trajectory": ("trajectory_severity", "repeated_call_tickers", "total_tool_calls_in_trajectory"),
    }
    findings = []
    for check, names in fields.items():
        passed = summary.get(check + "_passed")
        details = {key: public_value(summary[key]) for key in names if key in summary}
        if type(passed) is not bool:
            passed = None
        label = {True: "passed", False: "failed", None: "unavailable"}[passed]
        message = f"{check.capitalize()} check {label}."
        if passed is False:
            evidence = [f"{key.replace('_', ' ')}: {value}" for key, value in details.items()
                        if value is not None and value != []]
            if evidence:
                message += " " + " · ".join(evidence)
        findings.append({"evaluation": check, "passed": passed, "text": message, "details": details})
    if health and health.get("overall") in {"ok", "degraded", "fail"}:
        overall = health["overall"]
        findings.append({"evaluation": "data_health", "passed": overall != "fail",
                         "text": f"Data source health: {overall}.",
                         "details": public_value({k: health[k] for k in ("overall", "sources", "coverage") if k in health})})
    status = "evaluation_failed" if any(f["passed"] is False for f in findings) else "completed"
    return status, findings
