# Kite demo (`apps/demo`)

Minimal instrumented site used as Zani’s local testing environment.

It loads the real `@zani-analytics/sdk` browser script with automatic interaction tracking and session replay enabled.

## Local startup

Terminal 1 — Zani:

```bash
bun install
bun run db:migrate:dev
bun run dev
```

Terminal 2 — demo site + write key + default goals & funnel:

```bash
bun run --cwd apps/demo setup
bun run demo
# → http://localhost:5180
```

Open the `localhost` site in Zani to inspect traffic, goals, funnels, actors, activity, and replay.

## Pages

| Path | Purpose |
| --- | --- |
| `/` | Tall minimal landing page, tabs, FAQ, CTAs |
| `/pricing` | Monthly/yearly billing toggle + plans (`pricing_plan_selected`) |
| `/signup` | Validated signup form (`signup_started`, `signup_completed`, `signup_failed`) |
| `/welcome` | Conversion destination page (page goal + funnel end step) |
| `/docs` | Scrollable docs + live search + download + outbound link |
| `/lab` | Dead click, rage click, error click, 503, 404, slow response fixtures |
| `/does-not-exist` | Real HTTP 404 |

## Demo controls

A small bottom-right `Demo` pill (excluded via `data-zani-ignore` and `data-replay-block`) lets you reset sessions with UTM presets, switch between human and browser-agent identity (`window.zani.agent.identify`), and jump straight to Zani.
