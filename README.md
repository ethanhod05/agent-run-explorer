# Failed-Run Improvement Workflow

Explore the saved outputs in [Agent Run Explorer](https://ethanhod05.github.io/agent-run-explorer/). Opening a record uses no API calls.

## What it does

This workflow runs the existing small-cap multi-agent framework, evaluates the resulting report
and trace, and saves a reviewable evidence bundle. The program performs the run, evaluation, and
evidence saving. When an evaluation fails, an agent follows
`skills/diagnose-failed-run/SKILL.md`; a human decides whether to promote the trace as a regression
case. For passing runs with degraded data-source health, the human inspects the failed primary
source and confirms that the saved fallback evidence supports the report. No step automatically
edits prompts, code, ratings, or fixtures.

## How to run

Clone this project repository and the external `ethanhod05/mutli-agent-framework` repository.
The framework keeps `OPENAI_API_KEY` and `FINNHUB_API_KEY` in its untracked `.env`; the runner
checks that the OpenAI key exists without printing or copying it.

Replay a promoted real failure without network access:

```bash
python3 workflow_runner.py fixture --framework-dir /path/to/mutli-agent-framework --name hrow_infinite_loop
```

Import a complete historical run without repeating API calls:

```bash
python3 workflow_runner.py historical --framework-dir /path/to/mutli-agent-framework --execution-id 20261112_114027
```

Run a live ticker:

```bash
python3 workflow_runner.py live --framework-dir /path/to/mutli-agent-framework --ticker SMLR
```

For an `evaluation_failed` result, ask an agent to apply
`skills/diagnose-failed-run/SKILL.md` to that example's saved evidence.

## Where its data lives

The external framework owns its reports, traces, evaluations, and `.env`. The PS5 runner reads
those artifacts but does not modify the framework. It writes only beneath
`examples/<id>/`: `input.json` records the selected mode and input, `output.md` records status
and the normalized summary, and attachments preserve the redacted report, trace, evaluations, and
fixture metadata when available. The diagnosis is appended to `output.md` for human review.
