# Agent Playground

Traffic simulator for validating Zani analytics with controlled scenarios. Simulated events stay excluded from production analytics unless inspected by simulation id.

## Architecture

| Mode | Where it runs | How events enter Zani |
| --- | --- | --- |
| `human` | Local Playwright (`apps/playground`) | Real browser + installed SDK → `POST /api/v1/collect` with injected `simulationId` |
| `browser_agent` | Local Playwright | Same as human, plus self-reported `actor` via `zani.agent.identify` (`provider: simulated:…`) |
| `crawler` | Cloudflare Worker | Optional HTTP GET probe (no JS) + `ingestServerEvent` with crawler UA / type |
| `server` | Cloudflare Worker | Direct server ingest helper (same path as `/collect/server`) |

Simulations are stored in `site_simulation`. Every generated event/session carries `simulation_id`. Normal Traffic / Actors / Activity queries exclude `simulation_id != ''` unless you inspect with `simulation_id` (and `simulated=true` in the UI).

Playwright cannot run inside the Worker. Browser modes return a one-time `runnerToken`; the local runner claims the job at `/api/v1/playground/simulations/:id/runner`.

## Local setup

```bash
bun install
bun run --filter @zani-analytics/playground build
bun run db:migrate:dev
bun run --cwd apps/playground install:browsers
bun run --cwd apps/web dev
```

`apps/web` launches Vite through Node. Invoking Vite under Bun currently fails inside the Cloudflare Vite plugin (`Missing field moduleType`).

In a second terminal, start the instrumented Lumenboard demo:

```bash
bun run --cwd apps/demo setup   # site domain must be localhost
bun run demo                    # http://localhost:5180
```

Open the `localhost` site dashboard → **Playground**. Set base URL to `http://localhost:5180`.

### Worker modes (crawler / server)

Start from the UI. No extra process. Requires `ENVIRONMENT=development`.
Crawler HTTP probes use the simulation base URL (demo on `:5180`).

### Browser modes (human / browser_agent)

1. Start a simulation in the UI (base URL `http://localhost:5180`).
2. Copy the runner command.
3. Run it in another terminal.

```bash
bun run --cwd apps/playground start -- \
  --api=http://localhost:5173 \
  --site=<siteId> \
  --simulation=<simulationId> \
  --token=<runnerToken> \
  --base-url=http://localhost:5180 \
  --collect-rewrite=http://localhost:5173/api/v1/collect
```

`--collect-rewrite` keeps collect POSTs on the local Worker while the demo loads `/script.js` from Zani.

## Launch with directions

In the Playground UI, choose **Directions** and write one step per line:

```text
go /
go /pricing
click [data-testid=plan-growth]
wait 400
go /docs
click text Getting started
```

Supported lines: `go /path`, `click selector`, `click text Label`, `fill selector value`, `wait 500`, `track event_name`. Runs as a `browser_agent` (or human) simulation; copy the Playwright runner command (optionally `--headed`) and open **Results** / Activity / Replay for that `simulation_id`.

## Scenarios

Defined in `packages/playground/src/scenarios.ts`:

1. Human browsing
2. Browser agent: pricing and docs
3. Browser agent: signup
4. Browser agent: 404
5. Crawler: multi-page
6. Crawler: repeated requests
7. Server agent: multi-event task
8. Server agent: abandon task

## Isolation rules

- `simulation_id` is a first-class event/session column (not IP/UA spoofing alone).
- Simulated providers use the `simulated:` prefix; they are not treated as verified OpenAI/Anthropic agents.
- Crawler sims do not create permanent visitor identities beyond existing crawler sessionization.
- Server credentials never go to the browser; Worker modes ingest internally.

## Stop / inspect / rerun

- **Stop** marks the row `stopped`, clears the runner token, and runners close the browser.
- Runner tokens expire after 2 hours, are single-claim, and are cleared on terminal status.
- Collect only accepts `simulationId` when it matches an active (`queued`/`running`) simulation for that site — spoofed ids are ignored.
- Browser `--collect-rewrite` keeps `simulationId` injection in the same Playwright route handler (rewrite alone would shadow injection).
- **Detail** (`/$slug/$siteId/playground/$simulationId`) shows timeline, diagnostics by stage, and expected vs actual verdicts (`passed` / `failed` / `warning` / `not_applicable`).
- **Inspect activity / actors** filters by `simulation_id` (default analytics still exclude simulated traffic).
- **Rerun** creates a new simulation id with the same scenario settings; previous runs are preserved.
- Task IDs for server scenarios include a simulation-id prefix so journeys/sessions are not reused across runs.
- Journey counts for expected checks are derived from stored events for that `simulation_id`.
