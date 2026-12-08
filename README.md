# Failed-Run Improvement Workflow

Visit the [research office](https://ethanhod05.github.io/agent-run-explorer/). At reception, choose the terminal, report folder, or incident file.

## Inspect a Research Run

- [Read the FPS research brief](https://ethanhod05.github.io/agent-run-explorer/#brief/FPS). Use **Step forward** to move from the first lookup to the analyst completing a task. Select the delivery folder to read the recorded handoff.
- [Investigate the HROW failure](https://ethanhod05.github.io/agent-run-explorer/#incident/HROW). Compare **First lookup** with **First repeat**, then select **Trajectory finding** to see the count reach 36.
- [Research a ticker](https://ethanhod05.github.io/agent-run-explorer/#research). When the service is available, submit one supported symbol and watch the same office follow its run. Pause to examine a result or use **Return to latest**. A completed run can be shared and reopened. The [archive](https://ethanhod05.github.io/agent-run-explorer/#records) works independently of the live service.

The office art and crew behavior are adapted from the [original framework at its pinned revision](https://github.com/ethanhod05/mutli-agent-framework/tree/65dc474eac64018257135ee5d7aeb329d9628836). Saved runs use the evidence in this repository and make no paid API calls.

## Inspect the Evidence Behind an Investment Call

Open the [FPS research brief](https://ethanhod05.github.io/agent-run-explorer/#brief/FPS) and expand **News sources used in this run** to open the articles the analyst read. Under **Inspect report claims**, choose a reported metric, a sentiment claim or the investment call to see its recorded evidence and evaluation. The market chart shows real closes over its labeled window; use the period buttons and arrow keys to explore it. The brief's date identifies when the analysis was made.

At the [research terminal](https://ethanhod05.github.io/agent-run-explorer/#research), enter an equity symbol. The provider checks new symbols before a fresh run uses the daily allowance. The office shows analyst tool use and handoffs, plus synthesis retries when recorded. The completed report opens with its sources, chart and claim inspection.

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
