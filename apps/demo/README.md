# Lumenboard demo (`apps/demo`)

Instrumented fictional SaaS used as Zani’s local testing website for Agent Playground scenarios.

This is **not** the Zani dashboard. It loads the real `@zani-analytics/sdk` browser script and exercises the normal collect pipeline.

## Local startup

Terminal 1 — Zani:

```bash
bun install
bun run --filter @zani-analytics/playground build
bun run db:migrate:dev
bun run --cwd apps/playground install:browsers
bun run dev
```

Terminal 2 — demo site + write key:

```bash
# Creates/rotates a site with domain `localhost` and writes apps/demo/.env
bun run --cwd apps/demo setup

bun run demo
# → http://localhost:5180
```

Open the `localhost` site in Zani → **Playground**.

- Base URL: `http://localhost:5180`
- Browser scenarios: copy the runner command and run it in another terminal
- Crawler/server scenarios: run from the UI (Worker)

## SDK configuration

`apps/demo/.env` (from `setup`):

```bash
VITE_ZANI_WRITE_KEY=...
VITE_ZANI_SCRIPT_URL=http://localhost:5173/script.js
VITE_ZANI_HOST=http://localhost:5173
VITE_ZANI_SITE_ID=...
```

Collect origin checks require the Zani site domain to be exactly `localhost` when browsing `http://localhost:5180`.

The demo loads the SDK with `data-interactions="all"` so automatic clicks, outbound links, scroll, forms, downloads, errors, and vitals are recorded alongside custom events.

Simulation IDs are injected by the Playwright runner (trusted active-simulation check on the Worker). The demo does not fabricate D1 events.

## Pages

| Path | Purpose |
| --- | --- |
| `/` | Homepage, CTAs, tabs, scroll region |
| `/pricing` | Plans + comparison |
| `/docs`, `/docs/*` | Docs hub + articles + search |
| `/signup` | Registration form + validation / failure |
| `/about`, `/contact` | Secondary pages + outbound link |
| `/lab/*` | Deterministic failure fixtures |
| `/does-not-exist`, `/missing` | Real HTTP 404 |

## Custom events

`cta_clicked`, `pricing_plan_selected`, `documentation_search`, `signup_started`, `signup_completed`, `signup_failed`, `file_downloaded`
