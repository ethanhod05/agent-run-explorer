"""One supervisor, persistent UTC reservations, and resumable event reads."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from datetime import datetime, timezone
import os
from pathlib import Path
import re
from urllib.parse import urlsplit

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field

from service.market import validate_equity
from service.store import AdmissionError, Store
from service.worker import Interrupted, ProcessWorker, verify_framework

SYMBOL = re.compile(r"[A-Z0-9]{1,8}(?:[.-][A-Z0-9]{1,4})?")
DEVELOPMENT = "http://localhost:8000"


class Submission(BaseModel):
    model_config = ConfigDict(extra="forbid")
    ticker: str = Field(max_length=12)


def production_origin(value):
    parsed = urlsplit(value)
    if parsed.scheme == "https" and parsed.hostname and parsed.netloc == parsed.hostname and not (
        parsed.path or parsed.query or parsed.fragment
    ):
        return value
    return None


def create_app(store=None, runner=None, lookup=validate_equity, today=None):
    configured_origin = production_origin(os.getenv("LIVE_FRONTEND_ORIGIN", ""))
    today = today or (lambda: datetime.now(timezone.utc).date())

    @asynccontextmanager
    async def lifespan(app):
        nonlocal store, runner
        if store is None:
            directory = os.getenv("LIVE_DATA_DIR", "")
            store = Store(directory or Path.home() / ".local/share/agent-run-explorer")
            repo = Path(os.getenv("LIVE_FRAMEWORK_REPO", ""))
            if (os.getenv("LIVE_ENABLED") == "1" and os.getenv("OPENAI_API_KEY")
                    and Path(directory).is_absolute() and configured_origin and repo.is_absolute()
                    and verify_framework(repo)):
                runner = ProcessWorker(store.directory, repo)
        with store.supervisor(), ThreadPoolExecutor(max_workers=1) as pool:
            app.state.pool = pool
            try:
                yield
            finally:
                if isinstance(runner, ProcessWorker):
                    runner.close()

    app = FastAPI(lifespan=lifespan)
    origins = [DEVELOPMENT] + ([configured_origin] if configured_origin else [])
    app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST"],
                       allow_headers=["Content-Type"])

    def work(run):
        try:
            report, execution_id, status, findings = runner(run)
            store.finish(run["id"], status, report, execution_id, findings=findings)
        except Interrupted:
            store.finish(run["id"], "interrupted", error="The research worker stopped before completion.")
        except Exception:
            store.finish(run["id"], "failed", error="Research failed before a complete brief was available.")

    @app.post("/runs")
    def start(submission: Submission, request: Request):
        if request.headers.get("origin") and request.headers["origin"] not in origins:
            raise HTTPException(403, "Origin is unavailable for live research.")
        symbol = submission.ticker.strip().upper()
        if not submission.ticker.isascii() or not submission.ticker.isprintable() or not SYMBOL.fullmatch(symbol):
            raise HTTPException(422, "Enter one supported ticker symbol.")
        if runner is None:
            raise HTTPException(503, "Live research is currently unavailable.")
        try:
            run, fresh = store.reserve(symbol, today().isoformat(), check_only=True)
            if run is None:
                canonical = lookup(symbol)
                run, fresh = store.reserve(canonical, today().isoformat(), requested=symbol)
        except AdmissionError as exc:
            raise HTTPException(exc.code, str(exc)) from exc
        if fresh:
            try:
                request.app.state.pool.submit(work, run)
            except RuntimeError:
                store.finish(run["id"], "interrupted", error="The research worker is shutting down.")
                raise HTTPException(503, "The worker is shutting down.")
        return {k: run[k] for k in ("id", "ticker", "date", "status")} | {"cached": run["status"] in {"completed", "evaluation_failed"}}

    def read(rid, after=None):
        try:
            return store.read(rid, after)
        except KeyError as exc:
            raise HTTPException(404, "Unknown research run.") from exc

    @app.get("/runs/{rid}")
    def inspect(rid: str):
        return read(rid)

    @app.get("/runs/{rid}/events")
    def events(rid: str, after: int = Query(default=0, ge=0)):
        return read(rid, after)

    return app


app = create_app()
