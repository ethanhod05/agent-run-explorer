# Failed-Run Workflow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and run a permission-limited PS5 wrapper around the existing small-cap framework that preserves real run evidence and routes failed evaluations to the diagnosis skill.

**Architecture:** A Python standard-library CLI in `ps5/` treats the existing framework repository as an external dependency. It supports a live ticker run and an offline replay of promoted real traces, normalizes results into one evidence model, redacts secret-like text, and writes only to `ps5/examples/<id>/`. The diagnosis remains an agent step governed by `ps5/skills/diagnose-failed-run/SKILL.md`; the program never edits prompts or promotes traces automatically.

**Tech Stack:** Python 3 standard library, `unittest`, subprocesses, the existing framework's Python CLIs, BPMN.

**Spec:** `ps5/docs/superpowers/specs/2026-11-12-failed-run-improvement-design.md`

## Global Constraints

- The existing framework remains in `https://github.com/ethanhod05/mutli-agent-framework`.
- API keys stay in the framework's untracked `.env` and are never copied into PS5.
- The workflow never changes prompts, code, ratings, or regression fixtures automatically.
- Missing credentials or framework crashes are execution failures, not diagnosis failures.
- Every saved run has `ps5/examples/<id>/input.json` and `ps5/examples/<id>/output.md`.
- The runner writes only beneath this repository's `ps5/examples/` directory.

---

### Task 1: Evidence boundary and redaction

**Files:**
- Create: `ps5/workflow_runner.py`
- Create: `ps5/tests/test_workflow_runner.py`

**Interfaces:**
- Produces: `validate_ticker(value: str) -> str`
- Produces: `redact_text(value: str) -> str`
- Produces: `example_dir(ps5_dir: Path, example_id: str) -> Path`
- Produces: `write_example(ps5_dir: Path, example_id: str, input_data: dict, output_markdown: str, attachments: dict[str, str]) -> Path`

- [ ] **Step 1: Write failing tests for validation, path confinement, and redaction**

```python
def test_validate_ticker_normalizes_and_rejects_shell_text():
    self.assertEqual(validate_ticker("hrow"), "HROW")
    with self.assertRaises(ValueError):
        validate_ticker("HROW; rm -rf x")

def test_example_dir_rejects_path_traversal():
    with self.assertRaises(ValueError):
        example_dir(Path("/tmp/project/ps5"), "../escape")

def test_redact_text_removes_api_keys():
    self.assertNotIn("sk-secret", redact_text("OPENAI_API_KEY=sk-secret"))
```

- [ ] **Step 2: Run the focused tests and confirm they fail**

Run: `python3 -m unittest ps5.tests.test_workflow_runner -v`

Expected: import failure because `ps5/workflow_runner.py` does not exist.

- [ ] **Step 3: Implement the minimal evidence boundary**

Use `re.fullmatch(r"[A-Z][A-Z0-9.-]{0,9}", ticker)`, require example IDs to match
`[a-z0-9][a-z0-9-]{0,63}`, resolve the example path and assert its parent is the resolved
`ps5/examples` directory, and redact `sk-...`, `OPENAI_API_KEY=...`, and
`FINNHUB_API_KEY=...` before every write.

- [ ] **Step 4: Run tests and confirm they pass**

Run: `python3 -m unittest ps5.tests.test_workflow_runner -v`

Expected: all Task 1 tests pass.

- [ ] **Step 5: Commit**

```bash
git add ps5/workflow_runner.py ps5/tests/test_workflow_runner.py
git commit -m "feat: add PS5 evidence boundary"
```

### Task 2: Fixture replay and live-run orchestration

**Files:**
- Modify: `ps5/workflow_runner.py`
- Modify: `ps5/tests/test_workflow_runner.py`

**Interfaces:**
- Produces: `RunResult(status: str, execution_id: str | None, summary: dict, attachments: dict[str, str])`
- Produces: `replay_fixture(framework_dir: Path, fixture_name: str) -> RunResult`
- Produces: `run_live(framework_dir: Path, ticker: str) -> RunResult`
- Consumes: Task 1's `write_example(...)`

- [ ] **Step 1: Write failing tests for fixture replay and missing-credential handling**

```python
def test_replay_fixture_records_failed_trajectory(self):
    result = replay_fixture(self.framework, "hrow_infinite_loop")
    self.assertEqual(result.status, "evaluation_failed")
    self.assertEqual(result.summary["trajectory"]["severity"], "fail")

def test_live_run_stops_before_subprocess_without_openai_key(self):
    with mock.patch.dict(os.environ, {}, clear=True):
        result = run_live(self.framework, "SMLR")
    self.assertEqual(result.status, "execution_failed")
    self.assertIn("OPENAI_API_KEY", result.summary["error"])
```

- [ ] **Step 2: Run the focused tests and confirm they fail**

Run: `python3 -m unittest ps5.tests.test_workflow_runner -v`

Expected: missing `replay_fixture` and `run_live`.

- [ ] **Step 3: Implement fixture replay**

Read `tests/fixtures/promoted_traces/<name>.json` and its `.meta.json`, import only the
framework's `evals/trajectory.py` by running `scripts/eval_trajectory.py` against a temporary
output directory, then return its JSON result and the redacted trace as attachments. Reject a
fixture name outside the same safe-ID pattern used for examples.

- [ ] **Step 4: Implement guarded live execution**

Check for `OPENAI_API_KEY` in the process environment or a non-empty assignment in the framework's
`.env` without reading the value into output. If absent, return `execution_failed` before invoking
the framework. Otherwise run the framework CLI with an argument list (never a shell string), find
the new execution ID, run all four evaluation CLIs, and collect their JSON artifacts. A process
timeout or nonzero framework exit is an execution failure; a completed run with any failed eval is
`evaluation_failed`.

- [ ] **Step 5: Add the CLI**

```text
python3 ps5/workflow_runner.py fixture --framework-dir PATH --name hrow_infinite_loop
python3 ps5/workflow_runner.py live --framework-dir PATH --ticker SMLR
```

Both commands derive a safe example ID, call `write_example`, print the example path, and return
zero for a completed workflow run (including an evaluation failure) and nonzero for an execution
failure.

- [ ] **Step 6: Run tests and confirm they pass**

Run: `python3 -m unittest ps5.tests.test_workflow_runner -v`

Expected: all tests pass without API keys or third-party packages.

- [ ] **Step 7: Commit**

```bash
git add ps5/workflow_runner.py ps5/tests/test_workflow_runner.py
git commit -m "feat: run PS5 framework evaluations"
```

### Task 3: Documentation and diagram bindings

**Files:**
- Modify: `ps5/README.md`
- Modify: `ps5/workflow.bpmn`
- Modify: `ps5/docs/superpowers/specs/2026-11-12-failed-run-improvement-design.md`

**Interfaces:**
- Consumes: Task 2's CLI commands and evidence paths.

- [ ] **Step 1: Document setup and both run modes**

Fill the required README headings with the workflow purpose, exact commands, the external framework
dependency, the credential preflight, and the `ps5/examples/<id>/` evidence layout.

- [ ] **Step 2: Bind planned program steps to the runner**

Replace `evidence saver — NOT WRITTEN YET` in the two BPMN tasks with `workflow_runner.py`, and set
their `bpmn:documentation` path to `ps5/workflow_runner.py`. Do not alter the student's Camunda
layout or the workflow's behavior.

- [ ] **Step 3: Keep the spec synchronized**

Replace the statement that the evidence-saving program is unbuilt with its implemented CLI and
state the same two run modes documented by the README.

- [ ] **Step 4: Validate documentation and BPMN**

Run:

```bash
python3 -m unittest ps5.tests.test_workflow_runner -v
node /Users/ethanhod/Desktop/si212/course-materials/workflows/diagram/tools/check-di.mjs ps5/workflow.bpmn
/Users/ethanhod/Desktop/si212/course-materials/workflows/diagram/tools/node_modules/.bin/bpmnlint -c /Users/ethanhod/Desktop/si212/course-materials/workflows/diagram/.bpmnlintrc ps5/workflow.bpmn
git diff --check
```

Expected: tests pass, both diagram checks pass, and no whitespace errors.

- [ ] **Step 5: Commit**

```bash
git add ps5/README.md ps5/workflow.bpmn ps5/docs/superpowers/specs/2026-11-12-failed-run-improvement-design.md
git commit -m "docs: explain and bind PS5 workflow"
```

### Task 4: Run real evidence through the workflow

**Files:**
- Create: `ps5/examples/hrow-infinite-loop/input.json`
- Create: `ps5/examples/hrow-infinite-loop/output.md`
- Create: `ps5/examples/hrow-infinite-loop/trace.json`
- Create: `ps5/examples/alpha-analyst-memory-search-violation/input.json`
- Create: `ps5/examples/alpha-analyst-memory-search-violation/output.md`
- Create: `ps5/examples/alpha-analyst-memory-search-violation/trace.json`
- Create: `ps5/examples/smlr-live/input.json`
- Create: `ps5/examples/smlr-live/output.md`
- Possibly modify: `ps5/skills/diagnose-failed-run/SKILL.md` only if the real evidence exposes a concrete skill defect.

**Interfaces:**
- Consumes: Task 2 CLI and `ps5/skills/diagnose-failed-run/SKILL.md`.

- [ ] **Step 1: Replay two real historical failures**

Run:

```bash
python3 ps5/workflow_runner.py fixture --framework-dir /private/tmp/si212-ps5-mutli-agent-framework --name hrow_infinite_loop
python3 ps5/workflow_runner.py fixture --framework-dir /private/tmp/si212-ps5-mutli-agent-framework --name alpha_analyst_memory_search_violation
```

Expected: each writes a complete example whose trajectory evaluation fails for the reason in its
promoted metadata.

- [ ] **Step 2: Attempt one real live ticker**

Run:

```bash
python3 ps5/workflow_runner.py live --framework-dir /private/tmp/si212-ps5-mutli-agent-framework --ticker SMLR
```

Expected on the current machine: a complete execution-failure example explaining that
`OPENAI_API_KEY` is missing, with no secret value and no diagnosis falsely attempted.

- [ ] **Step 3: Run the diagnosis skill on each evaluation failure**

Use the saved trace, metadata, and evaluation result only. Append the skill's required diagnosis
headings to each failed fixture's `output.md`. If the skill cannot diagnose a trajectory-only run
because no report exists, record that observed limitation before changing the skill.

- [ ] **Step 4: Make and verify only evidence-driven skill changes**

If Step 3 exposes a defect, update the skill, rerun both diagnoses, and verify that each causal claim
points to saved evidence. This behavior change is eligible to be offered for `CHANGES.md` because it
was prompted by a real run.

- [ ] **Step 5: Verify examples and commit**

Run:

```bash
find ps5/examples -mindepth 1 -maxdepth 1 -type d -exec test -f '{}/input.json' ';' -exec test -f '{}/output.md' ';'
! rg -n 'sk-[A-Za-z0-9_-]{8,}|OPENAI_API_KEY=.+' ps5/examples
python3 -m unittest ps5.tests.test_workflow_runner -v
```

Expected: every new example is complete, no secret-like value is present, and tests pass.

- [ ] **Step 6: Commit**

```bash
git add ps5/examples ps5/skills/diagnose-failed-run/SKILL.md
git commit -m "test: run PS5 workflow on real failures"
```

