# Failed-Run Improvement Workflow

## Purpose

Use the existing `ethanhod05/mutli-agent-framework` stock-research pipeline to study and improve
untrustworthy agent runs. One process instance begins when the operator chooses a ticker and ends
when its evidence has been reviewed. A failed run may also end with its trace promoted into the
framework's regression fixtures.

The workflow supports at least ten real inputs by running ten real stock tickers. It does not make
investment decisions for the operator and it never changes prompts or code automatically.

## Approaches considered

The selected approach keeps automated evaluation, agent diagnosis, and human approval separate.
This makes the source of each judgment visible and prevents an agent from turning its own diagnosis
into a permanent framework change.

Two alternatives were rejected for the initial design:

- Automatically repair every failed run. This is faster but lets a noisy diagnosis modify the
  system without human judgment.
- Only collect reports for manual review. This is simpler but does not use an agent skill to explain
  failures or create a repeatable improvement loop.

## Workflow

1. The human operator chooses one ticker and starts a run.
2. The existing framework program validates the ticker, enriches market data, scans news, and has
   its CrewAI analyst produce a BUY, HOLD, or SELL report and trace.
3. Existing programs evaluate data-source health, grounding, thesis consistency, and execution
   trajectory.
4. If all evaluations pass, a small evidence-saving program copies the ticker input, report, trace
   summary, and evaluation results into one `ps5/examples/<id>/` folder. The operator reviews the
   report. When data-source health is degraded but a fallback kept the check passing, the operator
   inspects the failed primary source and confirms that the saved fallback evidence supports the
   report before accepting it. The process instance then ends.
5. If an evaluation fails, an agent follows
   `ps5/skills/diagnose-failed-run/SKILL.md`. It identifies the failed check, points to the evidence,
   explains the likely cause, and proposes one remediation and one regression-test recommendation.
6. The evidence-saving program also stores that diagnosis in the example folder.
7. The operator accepts or rejects the proposed regression case. Rejection preserves the evidence
   but changes nothing else. Acceptance runs the existing `scripts/promote_trace.py` program to add
   the trace to the framework's regression fixtures.

## Components and boundaries

- **Existing framework:** remains in `https://github.com/ethanhod05/mutli-agent-framework`. It owns
  data acquisition, report generation, tracing, evaluations, and trace promotion.
- **Diagnosis skill:** reads a completed evidence bundle and writes a diagnosis. It cannot edit the
  framework, fetch replacement facts, or promote a fixture.
- **Evidence-saving program:** `ps5/workflow_runner.py` replays a promoted real trace in `fixture`
  mode, imports a complete saved execution in `historical` mode, or executes a ticker in `live`
  mode. It copies and redacts artifacts into the PS5 repository using `input.json`, `output.md`,
  and attachments.
- **Human operator:** chooses inputs, judges successful reports, and decides whether failed traces
  become permanent regression cases.

## State and data flow

The existing framework keeps its own reports, traces, costs, and evaluation results. The PS5
repository keeps the evidence used for grading under `ps5/examples/<id>/`: a ticker input and a
single output artifact containing the report, evaluation results, and any diagnosis. API keys stay
in the framework's untracked `.env` and are never copied into PS5.

The BPMN diagram at `ps5/workflow.bpmn` is the source of truth for step order, executor lanes,
trigger, gateways, and persistent artifacts.

## Errors and stopping rules

- A missing API key, unavailable data source, or framework crash stops the run as an execution
  failure; it is not sent to the diagnosis skill as if it were a bad stock thesis.
- A diagnosis stops with `insufficient evidence` when the evidence bundle lacks the failing result,
  report, or trace material needed to support a cause.
- Rejected diagnoses remain in the PS5 example so later runs and class critique can inspect them.
- No branch changes framework prompts or production code automatically.

## Initial verification

- Validate `workflow.bpmn` with both the course DI checker and `bpmnlint`, then render and inspect it.
- Check that the diagnosis skill has valid frontmatter and an explicit input/output contract.
- During implementation, run one known passing trace and one promoted failing trace before collecting
  the ten real ticker examples.

