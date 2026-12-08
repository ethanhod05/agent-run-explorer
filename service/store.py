"""Persistent reservations and inspection events for one global worker."""
from contextlib import contextmanager
import fcntl
import json
from pathlib import Path
import sqlite3
from uuid import uuid4

from tools.export_cases import normalize_event


class AdmissionError(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


class Store:
    def __init__(self, directory):
        self.directory = Path(directory).resolve()
        self.directory.mkdir(mode=0o700, parents=True, exist_ok=True)
        self.db = self.directory / "runs.sqlite3"
        with self.connection() as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS runs (
                    id TEXT PRIMARY KEY, ticker TEXT NOT NULL, date TEXT NOT NULL,
                    status TEXT NOT NULL, report TEXT, error TEXT, execution_id TEXT
                );
                CREATE TABLE IF NOT EXISTS requested_symbols (
                    run_id TEXT PRIMARY KEY REFERENCES runs(id), symbol TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS daily_runs ON runs(date,ticker,status);
                CREATE UNIQUE INDEX IF NOT EXISTS one_worker ON runs(status) WHERE status='running';
                CREATE TABLE IF NOT EXISTS evaluations (
                    run_id TEXT PRIMARY KEY REFERENCES runs(id), findings TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS events (
                    run_id TEXT NOT NULL REFERENCES runs(id), id INTEGER NOT NULL, body TEXT NOT NULL,
                    PRIMARY KEY(run_id,id)
                );
            """)

    @contextmanager
    def connection(self, write=False):
        db = sqlite3.connect(self.db, timeout=15)
        db.row_factory = sqlite3.Row
        try:
            with db:
                db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
                yield db
        finally:
            db.close()

    @contextmanager
    def supervisor(self):
        with (self.directory / "supervisor.lock").open("a") as handle:
            try:
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError as exc:
                raise RuntimeError("Start exactly one service worker on this data directory.") from exc
            with self.connection(write=True) as db:
                db.execute("UPDATE runs SET status='interrupted',error=? WHERE status='running'",
                           ("The research worker restarted before completion.",))
            yield

    def reserve(self, ticker, day, check_only=False, requested=None):
        with self.connection(write=True) as db:
            existing = db.execute("SELECT runs.* FROM runs LEFT JOIN requested_symbols ON runs.id=run_id "
                                  "WHERE (ticker=? OR requested_symbols.symbol=?) AND date=? "
                                  "AND status IN ('running','completed','evaluation_failed')", (ticker, requested or ticker, day)).fetchone()
            if existing:
                return dict(existing), False
            if db.execute("SELECT 1 FROM runs WHERE status='running'").fetchone():
                raise AdmissionError(409, "The team is busy with another analysis.")
            if db.execute("SELECT COUNT(*) FROM runs WHERE date=?", (day,)).fetchone()[0] >= 10:
                raise AdmissionError(429, "The daily research allowance is full. It renews at 00:00 UTC.")
            if check_only:
                return None, False
            rid = uuid4().hex
            db.execute("INSERT INTO runs (id,ticker,date,status) VALUES (?,?,?,'running')",
                       (rid, ticker, day))
            if requested and requested != ticker:
                db.execute("INSERT INTO requested_symbols VALUES (?,?)", (rid, requested))
            return {"id": rid, "ticker": ticker, "date": day, "status": "running"}, True

    def set_execution_id(self, rid, execution_id):
        with self.connection(write=True) as db:
            db.execute("UPDATE runs SET execution_id=? WHERE id=?", (execution_id, rid))

    def record(self, rid, raw):
        with self.connection(write=True) as db:
            if not db.execute("SELECT 1 FROM runs WHERE id=? AND status='running'", (rid,)).fetchone():
                return
            last = db.execute("SELECT body FROM events WHERE run_id=? ORDER BY id DESC LIMIT 1",
                              (rid,)).fetchone()
            event = normalize_event(raw, json.loads(last[0]) if last else None)
            db.execute("INSERT INTO events VALUES (?,?,?)", (rid, event["id"], json.dumps(event)))

    def finish(self, rid, status, report=None, execution_id=None, error=None, findings=None):
        with self.connection(write=True) as db:
            updated = db.execute("UPDATE runs SET status=?, report=?, execution_id=COALESCE(?,execution_id), "
                       "error=? WHERE id=? AND status='running'", (status, report, execution_id, error, rid))

            if updated.rowcount and findings is not None:
                db.execute("INSERT INTO evaluations VALUES (?,?)", (rid, json.dumps(findings)))

    def read(self, rid, after=None):
        with self.connection() as db:
            row = db.execute("SELECT * FROM runs WHERE id=?", (rid,)).fetchone()
            if row is None:
                raise KeyError(rid)
            events = [json.loads(r[0]) for r in db.execute(
                "SELECT body FROM events WHERE run_id=? AND id>? ORDER BY id", (rid, after or 0))]
            if after is not None:
                return {"events": events, "status": row["status"]}
            evaluation = db.execute("SELECT findings FROM evaluations WHERE run_id=?", (rid,)).fetchone()
            return {**dict(row), "output": row["report"] or row["error"], "events": events, "findings": json.loads(evaluation[0]) if evaluation else []}
