"""Run in one disposable VM, publishing only public evidence through a run-scoped callback."""
import json
import os
from pathlib import Path
import sys
import threading
import time
import urllib.request

from export_cases import normalize_event
from public import final_evaluations, public_event, public_value


class NoCallbackRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def main(ticker, day):
    callback = os.environ.pop("WORKER_CALLBACK")
    token = os.environ.pop("WORKER_TOKEN")

    transport = urllib.request.build_opener(NoCallbackRedirect())

    def publish(message):
        payload = json.dumps(message, allow_nan=False).encode()
        request = urllib.request.Request(callback, data=payload, headers={
            "Content-Type": "application/json", "Authorization": "Bearer " + token})
        for attempt in range(4):
            try:
                with transport.open(request, timeout=12) as response:
                    if response.status != 204:
                        raise OSError("Worker update was not acknowledged")
                    response.read()
                return
            except OSError:
                if attempt == 3:
                    raise
                time.sleep(2 ** attempt)

    health = None
    previous = None
    lock = threading.Lock()

    def event(raw):
        nonlocal previous, health
        if raw.get("type") == "data_health_result":
            health = raw
        if raw.get("type") in {"tool_call", "task_complete", "analysis_started", "retry_started",
                                 "grounding_result", "thesis_result", "trajectory_result"}:
            with lock:
                current = normalize_event(public_event(raw), previous)
                publish({"event": current})
                previous = current

    try:
        from small_cap_multi_agent_framework.crew import InstitutionalAnalysisCrew
        crew = InstitutionalAnalysisCrew(tickers=[ticker], on_event=event)
        outcome = crew.execute_institutional_analysis({
            "input_file": "tickers:" + ticker, "execution_id": crew.execution_id, "analysis_date": day})
        if outcome["status"] != "success":
            raise RuntimeError("Analysis failed")
        report = (Path("output") / f"alpha_investment_report_{crew.execution_id}.md").read_text()
        if not report.strip():
            raise RuntimeError("Empty brief")
        status, findings = final_evaluations(outcome["summary"], health)
        publish({"status": status, "report": public_value(report), "execution_id": crew.execution_id,
                 "findings": public_value(findings)})
    except Exception:
        publish({"status": "failed"})


if __name__ == "__main__":
    # Framework libraries may print tracebacks, URLs and intermediate tool evidence.
    with open(os.devnull, "w") as sink:
        os.dup2(sink.fileno(), 1)
        os.dup2(sink.fileno(), 2)
        main(*sys.argv[1:])
