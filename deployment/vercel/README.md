# Vercel research worker

Set the Vercel project root to this directory and select the Other framework preset. Use Node 24. GitHub Pages serves the frontend. Its `research-api` meta tag takes the stable HTTPS origin of this Vercel project. The deployed API must be publicly reachable by both the browser and the sandbox callback.

## Prepare the worker

1. Run `npm ci` here. Run `npm test` to check admission, retries, UTC rollover, cached reports, HTTP validation and simulated storage failures locally.
2. Link a **private** Vercel Blob store dedicated to this production API. With its linked `BLOB_READ_WRITE_TOKEN`, or `BLOB_STORE_ID` and project OIDC authentication, in your process environment, run `node init-ledger.mjs`. Keep the ledger across redeployments. Every worker deployment serving this site must use the same store.
3. Authenticate the Sandbox SDK to the same Vercel project via OIDC, or supply `VERCEL_TOKEN`, `VERCEL_TEAM_ID` and `VERCEL_PROJECT_ID` to the preparation process. Run `npm run prepare-snapshot -- /path/to/mutli-agent-framework` from a checkout containing the project’s sibling `service` and `tools` directories. The script archives the framework’s pinned source and dependency manifest at commit `65dc474eac64018257135ee5d7aeb329d9628836`, installs them with Python 3.12, includes the worker and public evidence normalizer, and tests imports. It outputs a snapshot ID. Keep that ID pinned in production. Preparing the snapshot uses Vercel resources. The preparation command performs no research run.
4. Set the following production environment variables in the Vercel project. Inject secrets from a secret manager or through standard input. Keep them outside project files.

| Variable | Value |
| --- | --- |
| `LIVE_API_ORIGIN` | Stable HTTPS origin of the Vercel API, without a trailing slash |
| `LIVE_FRONTEND_ORIGIN` | Exact HTTPS origin of the GitHub Pages site, without its repository path |
| `LIVE_SNAPSHOT_ID` | Snapshot ID from step 3 |
| `LIVE_CALLBACK_SECRET` | Random secret with at least 32 characters, used to sign run-specific callbacks |
| `OPENAI_API_KEY` | Server-side model credential |
| `OPENAI_MODEL` | Optional model override |
| `FINNHUB_API_KEY` | Optional market-data fallback credential |
| `LIVE_ENABLED` | Set to `1` to accept new requests |

5. Deploy production and verify preflight from the Pages origin. Send an unsupported symbol first. It should return 422 without consuming a slot. Once a paid run is authorized, submit one supported ticker, disconnect, reconnect by ID, verify its events and terminal brief, then submit the same ticker on the same UTC day to see the cached ID. Changing production environment variables requires a redeploy.

The public `GET /market/history?ticker=FPS&period=1mo` endpoint reads Yahoo Finance closing prices without starting a worker. Fresh admissions check the provider's symbol and equity instrument type. Same-day reuse precedes that lookup.

## Storage and recovery

A conditional Blob write reserves the global slot and counts a start against the ten-start UTC allowance in the same operation. The API checks the previous active slot even across midnight. Per-run private records hold ordered normalized events, evaluation findings and the terminal report. The API returns public evidence via `GET /runs/:id` and incremental reads via `GET /runs/:id/events?after=N`. Concurrent callback deliveries compare ETags and ignore already-acknowledged event IDs.

The Function stops the nonpersistent VM after it stores the terminal report or failure. The VM has a 25-minute hard timeout if the stop request fails; the Node Function runs only long enough to dispatch it. A lost dispatch acknowledgement never triggers another launch. The caller can repeat the ticker request to find the reserved run. Two extra minutes cover dispatch latency before a stale reservation becomes interrupted. The stable callback hostname, private Blob store and callback signing secret must remain available during a run. Turning off admissions leaves reads and callbacks available.

Preparation sets snapshot expiration to zero. Keep the snapshot for the grading period. Rebuild after a worker, normalizer or dependency change, update the ID, and verify the new deployment before retiring an old snapshot. Provider resource limits can still pause new VMs. The Vercel SDK and platform document the supported snapshot, Blob concurrency and quota controls. [Sandbox SDK](https://vercel.com/docs/sandbox/sdk/javascript) · [Private Blob SDK](https://vercel.com/docs/vercel-blob/using-blob-sdk) · [Sandbox quotas](https://vercel.com/docs/sandbox/pricing)
