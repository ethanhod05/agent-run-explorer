---
name: diagnose-failed-run
description: Use when a completed small-cap framework run has failed grounding, thesis-consistency, trajectory, or data-health evaluation and its saved evidence needs diagnosis.
---

# Diagnose a Failed Run

## Outcome

Produce one evidence-grounded diagnosis and one narrowly scoped remediation proposal. Do not change
code, prompts, fixtures, or ratings.

## Required input

Read the saved evidence bundle for one run:

- ticker and run identifier;
- generated report when the failed check concerns report content;
- failed and passed evaluation results;
- relevant trace events and tool results.

If the bundle lacks the failing result or the evidence type needed for that check, return
`status: insufficient evidence`, list what is missing, and stop. A trajectory-only failure may be
diagnosed from its evaluation and supporting trace without a generated report; do not infer report
quality from that evidence.

## Method

1. Name the failed evaluation and restate its concrete finding.
2. Trace that finding backward to the earliest report claim, tool result, or agent action that
   explains it.
3. Separate observed evidence from inference. Quote identifiers or short values from the bundle;
   do not fetch replacement facts from the web.
4. Classify the likely cause as one of: `data source`, `tool use`, `agent instruction`,
   `unsupported claim`, `rating logic`, or `execution path`.
5. Propose exactly one smallest remediation. It may recommend a prompt or program change, but must
   not perform it.
6. State whether this trace should become a regression fixture and what future behavior that fixture
   should catch.

## Output contract

Write these headings in order:

```markdown
# Diagnosis: <ticker> <run-id>

## Status
diagnosed | insufficient evidence

## Failed check
<evaluation and concrete finding>

## Evidence
<report, trace, and tool-result references>

## Likely cause
<one classification and explanation>

## Proposed remediation
<one smallest change, not applied>

## Regression recommendation
promote | do not promote — <what the fixture should catch or why it adds no value>
```

## Quality bar

A diagnosis is ready for human review only when every causal claim points to saved evidence, the
remediation addresses that cause, and the recommendation does not rely on facts outside the run.

