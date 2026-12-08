# Inspect a Research Run Implementation Plan

> **For agentic workers:** Use superpowers:subagent-driven-development or superpowers:executing-plans. Read the approved spec before implementing the tasks below.

**Goal:** Open at a pixel-art secretary’s desk and let visitors request ticker research, replay a brief, or investigate a failed run.

**Architecture:** Serve reception and recorded cases through GitHub Pages. A separate Python worker emits the same event representation for live runs, with capacity and recorded events persisted in SQLite.

**Tech stack:** Browser ES modules, Canvas 2D, CSS, Python, SQLite, FastAPI, the existing crew and Playwright browser checks.

**Spec:** `docs/superpowers/specs/2026-12-07-inspect-a-research-run-design.md`

## Global constraints

- Source office rendering and research behavior from original framework commit `65dc474eac64018257135ee5d7aeb329d9628836`. Work only in the final project checkout.
- Release static paths independently of backend availability. Keep backend credentials entirely outside the site. Public live activation requires a host and a spending ceiling agreed with the student.
- Use one validated ticker, one active analysis, and ten fresh starts per day globally. Reopening a completed run for the same ticker and date uses no new slot.
- Preserve all ten base outputs, recorded timestamps, honest source labels and failures. Each route works with a keyboard, reduced motion, direct navigation and browser Back.

### Task 1 — Build the saved-case representation

**Files:** `tools/export_cases.py`, `tests/test_export_cases.py`, `docs/data/`. Read committed `examples/`; export only public display fields, never absolute paths or private environment data.

- [ ] Write fixture tests for FPS, HROW and SMLR. Assert FPS has five ordered events, HROW has 36 calls for its own ticker, and SMLR retains its error with zero events. Run `python3 -m unittest tests.test_export_cases` and confirm it fails before the exporter exists.
- [ ] Implement `export_case(folder) -> dict` containing id, status, date when recorded, report, output, events, and evaluation findings. Preserve raw ordering. Use `agent` or `agent_role` when populated; mark guessed roles as inferred. Parse string tool inputs as JSON when possible. For repeated calls compare tool plus canonicalized input, keeping individual results.
- [ ] Generate one case file per folder plus a small catalog. Verify every exported case opens and any source paths in traceback text are redacted. Run the tests and commit.

### Task 2 — Give reception three real destinations

**Files:** `docs/index.html`, `docs/reception.js`, `docs/office-art.js`, `docs/office.css`, `tests/browser/reception.spec.js`.

- [ ] Write browser checks that load the root, activate each choice by accessible name, assert the destination heading, then use browser Back to reach the desk again. Track outgoing requests and assert opening the terminal sends zero analysis POSTs.
- [ ] Adapt the pinned sprite, desk, and room drawing primitives. Draw a secretary beside three labeled objects. Use real links with `href="#research"`, `href="#brief/FPS"`, and `href="#incident/HROW"`. Implement hash navigation, initial deep links, route focus, a Front desk link and the handoff/turn transition.
- [ ] Build the ticker form, dated FPS brief with links to all records, and HROW incident view. Render evidence as text. Show price history only alongside an authentic dated series. Check narrow screens and reduced motion with Playwright and commit.

### Task 3 — Make office events inspectable

**Files:** `docs/inspector.js`, `docs/office-art.js`, `tests/browser/inspector.spec.js`.

- [ ] Test step-forward then step-back with FPS and compare rendered task details to the source event. Test HROW jumps to its first lookup, first repeat and trajectory finding. Scrub backward from call 36 and verify the counter changes. Test a no-trace record.
- [ ] Use one selected event index for the inspector, count and office. Wire play/pause, step buttons, event list and selectable delivery folder to that index. Use recorded task completion for the delivery, with static highlights in reduced-motion mode. Stop playback on route changes and discard pending animation callbacks for earlier selections.
- [ ] Run browser checks, compare the FPS result text against its source, verify mobile controls and commit.

### Task 4 — Admit and stream live work safely

**Files:** `service/app.py`, `service/store.py`, `service/worker.py`, `service/requirements.txt`, `tests/test_live_service.py`. Pin framework source at the revision above and isolate generated artifacts under the service data directory.

- [ ] With a fake crew and temporary SQLite database, test concurrent same-ticker submissions, different tickers competing for one slot, day rollover, failure after admission, cached completion, restart recovery and event resume. Tests never contact a model or financial source.
- [ ] In one SQLite write transaction reuse an active or completed ticker/date match, check global capacity, then reserve a run before starting the worker. Set a fixed UTC accounting date. Mark interrupted jobs terminal on single-worker startup; preserve spent reservations. Publish ordered, monotonically numbered events under the run ID.
- [ ] Expose `POST /runs` with a single ticker; reject malformed or unsupported symbols before paid work. Return a run ID, cached state, busy state or quota message. Serve `GET /runs/{id}/events` using persisted event IDs for reconnect; serve final public output via `GET /runs/{id}`. Restrict browser origins to the deployed frontend and development origin. Apply caps server-side to every caller.
- [ ] Drive the pinned crew via its event callback. Persist completion or failure even when the browser disconnects. Verify endpoint tests, worker shutdown handling and exports using saved fixtures, then commit.

### Task 5 — Connect the live terminal and verify deployment

**Files:** `docs/live.js`, `docs/reception.js`, `docs/inspector.js`, `tests/browser/live.spec.js`, `README.md`.

- [ ] Mock the service in browser tests. Submit one ticker, pause selection while new events arrive, resume at the latest event, disconnect/reconnect, and open the finished brief. Verify a full allowance or offline service offers the saved routes.
- [ ] Start work only on explicit submit. Show cached, running, unavailable, interrupted and completed states. Preserve selected event during inspection and deduplicate events by run/event ID on reconnect.
- [ ] Run the Python and browser suites. Document the three visitor paths and service startup. Commit, deploy the static site, and anonymously test reception, the FPS delivery and the HROW loop using the published URL.
- [ ] Before public live activation, agree on host and spend ceiling, configure persistent storage and server-only credentials, deploy the worker and verify one authorized request, stream reconnect and same-day cache reuse. Verify saved paths once more with service access disabled.
- [ ] Once implemented and committed, offer to record the round using the course record-round workflow. The student supplies their own explanation.
