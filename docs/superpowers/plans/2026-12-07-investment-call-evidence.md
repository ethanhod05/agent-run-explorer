# Inspect the Evidence Behind an Investment Call Implementation Plan

> Use Superpowers subagent-driven development. Read the spec before implementing each task.

**Goal:** Give visitors a working research terminal for provider-recognized equities and let them inspect the sources behind its investment calls.
**Architecture:** The Vercel API serves market data independently of research admission. Pages uses the same evidence and chart renderers for archived and live records. The worker publishes observable lifecycle events.
**Tech stack:** JavaScript ES modules, Canvas, Vercel Functions, the pinned Python crew, Playwright.
**Spec:** `docs/superpowers/specs/2026-12-07-investment-call-evidence-design.md`

## Global constraints

Preserve all three desk routes, the ten-start UTC allowance, single global worker, same-day reuse, server-only credentials, keyboard access and reduced motion. Adapt original framework revision 65dc474eac64018257135ee5d7aeb329d9628836. Never make a paid call to load news, a chart, or a saved report.

### 1. Market data and ticker admission

- [ ] In deployment/vercel, add a market data module and endpoint. Validate and encode a single equity symbol. Fetch real price history with the original period/interval mapping. Return ticker, currency, dates and closes at GET /market/history?ticker=...&period=... . Distinguish unknown/non-equity, unavailable data, and upstream failure.
- [ ] Replace list-based admission with provider lookup before reserving a fresh slot. Serve same-day cached work during provider downtime. Apply validation to local service too. Check identity and instrument type, bound request time, and preserve atomic admission under concurrency.
- [ ] Test a new symbol, missing/malformed/unknown symbols, provider outage, cached reuse, and chart bounds with provider fixtures; run service and adapter suites before committing.

### 2. Claim evidence and report news

- [ ] Implement docs/evidence.js exporting mountEvidence(container, record). Read report sections, recorded tool events, and final findings from a single run. Render accessible claim controls for numeric metrics, news sentiment, and the investment call; expose originating agent and evidence or an explicit unavailable state.
- [ ] Port the original headline parser to the browser. Match ticker and run, restrict URLs to HTTP(S), distinguish exact headline matches from a related source list and expose observed fallback. Test FPS, multi-ticker records, and missing evidence. Verify deliberate mismatch never appears as verified.
- [ ] Commit the module, styles and tests together. Integrate into saved and completed live views from the shared display layer.

### 3. Interactive market chart

- [ ] Port the original canvas chart geometry, period buttons, change calculation and tooltip to docs/price-chart.js, exporting mountPriceChart(container,ticker,analysisDate). Read the public API origin from the research-api meta tag. Return a cleanup function to abort stale fetches.
- [ ] Implement pointer and keyboard date selection, range loading, resize and unavailable states. Display historical analysis date separately from the market window. Test rapid range changes and invalid/empty prices with deterministic fixtures.

### 4. Agent activity and shared terminal

- [ ] Preserve research start/retry/evaluation milestones where observed, alongside existing tool/task events. Adapt activity log and original role bubbles without inventing handoffs or retries. Test replay scrubbing and live reconnect.
- [ ] Replace the fixed ticker affordance with a free-entry symbol form. Integrate evidence and chart modules on saved and completed live reports; preserve archived routes, multi-ticker association and lifecycle cleanup.
- [ ] Run all existing and new suites, then update README with exactly where to try the round. Verify the backend and frontend publicly including a new symbol, successful or honestly degraded research, cached reopen, clickable FPS news and a real chart. Offer to record the completed round.
