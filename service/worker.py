"""Run the exact framework tree in a private, per-analysis process."""
from importlib.util import find_spec
import json
import os
from pathlib import Path
import subprocess
import sys
import tarfile
import threading

from service.public import final_evaluations, public_event, public_value
from service.store import Store

REVISION = "65dc474eac64018257135ee5d7aeb329d9628836"
PROJECT = Path(__file__).resolve().parents[1]


def verify_framework(repo):
    result = subprocess.run(["git", "-C", str(repo), "cat-file", "-e", REVISION + ":src"],
                            capture_output=True)
    return result.returncode == 0 and all(find_spec(package) is not None for package in
                                          ("crewai", "yfinance", "vaderSentiment", "openai"))


class Interrupted(Exception):
    pass


class ProcessWorker:
    def __init__(self, directory, repo):
        self.directory = directory
        self.repo = repo
        self.lock = threading.Lock()
        self.closed = False
        self.process = None

    def close(self):
        with self.lock:
            self.closed = True
            if self.process and self.process.poll() is None:
                self.process.kill()

    def __call__(self, run):
        folder = self.directory / run["id"]
        folder.mkdir(mode=0o700)
        environment = {name: os.environ[name] for name in
                       ("PATH", "LANG", "OPENAI_API_KEY", "OPENAI_MODEL", "FINNHUB_API_KEY",
                        "SSL_CERT_FILE", "REQUESTS_CA_BUNDLE") if name in os.environ}
        environment.update(HOME=str(folder), PYTHONPATH=str(PROJECT), TZ="UTC",
                           XDG_CACHE_HOME=str(folder / ".cache"), XDG_DATA_HOME=str(folder / ".data"),
                           OTEL_SDK_DISABLED="true", CREWAI_DISABLE_TELEMETRY="true",
                           PYTHON_DOTENV_DISABLED="1", PYTHONDONTWRITEBYTECODE="1")
        with (folder / "worker.log").open("wb") as log:
            with self.lock:
                if self.closed:
                    raise Interrupted()
                process = subprocess.Popen(
                    [sys.executable, "-m", "service.worker", str(self.repo), run["ticker"], run["date"]],
                    env=environment, cwd=folder, stdin=subprocess.PIPE, stdout=log, stderr=log)
                self.process = process
            try:
                code = process.wait(timeout=1800)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()
                raise
            finally:
                process.stdin.close()
                with self.lock:
                    self.process = None
            if self.closed:
                raise Interrupted()
            if code:
                raise RuntimeError("Research worker failed")
        execution = (folder / "execution.txt").read_text()
        evaluation = json.loads((folder / "evaluations.json").read_text())
        return (folder / "public-report.md").read_text(), execution, evaluation["status"], evaluation["findings"]


def run_child(repo, ticker, day):
    # Closing the supervisor's pipe also stops paid work after a hard service exit.
    def watch_supervisor():
        os.read(0, 1)
        os._exit(143)

    threading.Thread(target=watch_supervisor, daemon=True).start()
    folder = Path.cwd()
    store = Store(folder.parent)
    with subprocess.Popen(["git", "-C", repo, "archive", REVISION, "src"], stdout=subprocess.PIPE) as archive:
        with tarfile.open(fileobj=archive.stdout, mode="r|") as tree:
            tree.extractall(folder, filter="data")
        if archive.wait():
            raise RuntimeError("Pinned framework source is unavailable")
    sys.path.insert(0, str(folder / "src"))
    from small_cap_multi_agent_framework.crew import InstitutionalAnalysisCrew

    health = None

    def event(raw):
        nonlocal health
        if raw.get("type") == "data_health_result":
            health = raw
        elif raw.get("type") in {"tool_call", "task_complete", "analysis_started", "retry_started",
                                 "grounding_result", "thesis_result", "trajectory_result"}:
            store.record(folder.name, public_event(raw))

    crew = InstitutionalAnalysisCrew(tickers=[ticker], on_event=event)
    store.set_execution_id(folder.name, crew.execution_id)
    result = crew.execute_institutional_analysis({"input_file": "tickers:" + ticker,
                                                  "execution_id": crew.execution_id, "analysis_date": day})
    if result["status"] != "success":
        raise RuntimeError("Framework reported an unsuccessful analysis")
    report = (folder / "output" / f"alpha_investment_report_{crew.execution_id}.md").read_text()
    if not report.strip():
        raise RuntimeError("Framework produced an empty research brief")
    status, findings = final_evaluations(result.get("summary", {}), health)
    (folder / "evaluations.json").write_text(json.dumps({"status": status, "findings": findings}))
    (folder / "public-report.md").write_text(public_value(report))
    (folder / "execution.txt").write_text(crew.execution_id)


if __name__ == "__main__":
    run_child(*sys.argv[1:])
