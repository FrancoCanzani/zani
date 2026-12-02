# Agent Playground

Traffic simulator for validating Zani analytics with controlled scenarios. Simulated events stay excluded from production analytics unless inspected by simulation id.

## Architecture

| Mode | Where it runs | How events enter Zani |
| --- | --- | --- |
| `human` | Cloudflare Browser Run (default) or local Playwright CLI | Real browser + installed SDK → `POST /api/v1/collect` with injected `simulationId` |
| `browser_agent` | Same as human | Same as human, plus self-reported `actor` via `zani.agent.identify` (`provider: simulated:…`) |
| `crawler` | Cloudflare Worker | Optional HTTP GET probe (no JS) + `ingestServerEvent` with crawler UA / type |
| `server` | Cloudflare Worker | Direct server ingest helper (same path as `/collect/server`) |

Simulations are stored in `site_simulation`. Every generated event/session carries `simulation_id`. Normal Traffic / Actors / Activity queries exclude `simulation_id != ''` unless you inspect with `simulation_id` (and `simulated=true` in the UI).

Browser modes default to **Browser Run** on the Worker (`BROWSER` binding). Local Chrome simulation runs without Cloudflare auth. For dashboard **Live View**, set `"remote": true` under `browser` in `wrangler.jsonc` and authenticate Wrangler (`CLOUDFLARE_API_TOKEN` or `wrangler login`). For a visible local Chrome window instead, `X_BROWSER_HEADFUL=true bun run --cwd apps/web dev`. Advanced → **Use local Playwright CLI** remains an escape hatch.

## Local setup

```bash
bun install
bun run --filter @zani-analytics/playground build
bun run db:migrate:dev
bun run --cwd apps/web dev
```

`apps/web` launches Vite through Node and prep-builds the embedded Lumenboard demo into `public/__playground__/demo`.

Open any site → Playground → pick a scenario → **Run scenario**. Browser modes open the detail page and drive the embedded demo on this origin. Write keys and collect Origin checks are handled for the active run — no domain sync, demo URL, or local runner.

### Worker modes (crawler / server)

Same one-click path. Requires `ENVIRONMENT=development`.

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

- **Stop** marks the row `stopped`; Browser Run and local runners exit on the next poll/action.
- Collect only accepts `simulationId` when it matches an active (`queued`/`running`) simulation for that site — spoofed ids are ignored.
- **Detail** shows Live View (when available), timeline, diagnostics, and expected vs actual verdicts.
- **Rerun** creates a new simulation id with the same scenario settings; previous runs are preserved.
