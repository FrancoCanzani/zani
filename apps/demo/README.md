# Lumenboard demo (`apps/demo`)

Instrumented fictional SaaS used as Zani’s local testing website.

This is **not** the Zani dashboard. It loads the real `@zani-analytics/sdk` browser script and exercises the normal collect pipeline.

## Local startup

Terminal 1 — Zani:

```bash
bun install
bun run db:migrate:dev
bun run dev
```

Terminal 2 — demo site + write key:

```bash
# Creates/rotates a site with domain `localhost` and writes apps/demo/.env
bun run --cwd apps/demo setup

bun run demo
# → http://localhost:5180
```

Open the `localhost` site in Zani to inspect collected traffic.

## SDK configuration

`apps/demo/.env` (from `setup`):

```bash
VITE_ZANI_WRITE_KEY=...
VITE_ZANI_SCRIPT_URL=http://localhost:5173/script.js
VITE_ZANI_HOST=http://localhost:5173
VITE_ZANI_SITE_ID=...
```

Collect origin checks require the Zani site domain to be exactly `localhost` when browsing `http://localhost:5180`.

The demo loads the SDK with `data-interactions="all"` and `data-replay="true"` so automatic interactions and session recordings are captured alongside custom events.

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
