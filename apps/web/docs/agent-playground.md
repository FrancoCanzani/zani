# Agent Playground

Development-only traffic simulator for validating Zani analytics with controlled scenarios.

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
bun run dev
```

Open a site dashboard → **Playground** (dev only).

### Worker modes (crawler / server)

Start from the UI. No extra process. Requires `ENVIRONMENT=development`.

### Browser modes (human / browser_agent)

1. Start a simulation in the UI.
2. Copy the runner command.
3. Run it in another terminal (site must be reachable and serve the Zani SDK).

```bash
bun run --cwd apps/playground start -- \
  --api=http://localhost:5173 \
  --site=<siteId> \
  --simulation=<simulationId> \
  --token=<runnerToken> \
  --base-url=https://your-site.example \
  --collect-rewrite=http://localhost:5173/api/v1/collect
```

`--collect-rewrite` points collect POSTs at your local Worker when the live site’s script targets another host.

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

## Stop / inspect

- **Stop** marks the row `stopped`; runners and Worker loops check status between actions.
- **Inspect activity** opens Activity filtered to that `simulation_id`.
- Result payloads include expected-vs-actual checks from the scenario definition.
