# Lumenboard demo website (Phase 6.2)

Instrumented fictional SaaS at `apps/demo` for validating Zani’s Agent Playground against a real collection pipeline.

## Architecture

| Piece | Role |
| --- | --- |
| `apps/demo` | Vite multi-page site (standalone port `5180`, or embedded) |
| Embedded copy | Served by Zani at `/__playground__/demo` (same origin / tunnels) |
| `@zani-analytics/sdk` via `/script.js` | Real browser collection |
| Zani site domain = browser Origin host | Origin-matched write key |
| Browser Run (default) or local Playwright | Injects `simulationId`, drives scenarios |
| Worker crawler/server modes | HTTP probes + server ingest (unchanged) |

Simulated traffic keeps `simulation_id` and stays excluded from default analytics.

## Startup

```bash
# Zani (embeds a built copy of the demo under /__playground__/demo)
bun install
bun run --filter @zani-analytics/playground build
bun run db:migrate:dev
bun run --cwd apps/web dev
```

Playground → site domain `localhost` → default base URL `http://localhost:5173/__playground__/demo`.

Optional standalone demo (still supported):

```bash
bun run --cwd apps/demo setup
bun run demo   # http://localhost:5180
```

## Scenario expectations

| Scenario | Expected highlights |
| --- | --- |
| `human-browse` | ≥3 pageviews; `cta_clicked`, `documentation_search`; actor `human` |
| `agent-pricing-docs` | ≥5 pageviews; `pricing_plan_selected`; actor `agent` / `simulated:playground` |
| `agent-signup` | `signup_started`, `signup_completed`; conversion optional |
| `agent-404` | ≥2 pageviews via broken-link fixture; abandon is informational |
| `crawler-multi-page` | 3 crawler pageviews; provider `openai` |
| `crawler-repeated` | 3 pageviews; provider `anthropic`; HTTP 404 probe |
| `server-multi-event-task` | `agent_identify`, `step`, `signup_completed`; shared task journey |
| `server-abandon-task` | single `step` event |

Async collect can lag clicks by a few hundred ms; scenarios include short waits.

## Custom events

`cta_clicked`, `pricing_plan_selected`, `documentation_search`, `signup_started`, `signup_completed`, `signup_failed`, `file_downloaded`
