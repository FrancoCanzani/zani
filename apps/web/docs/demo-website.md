# Lumenboard demo website

Instrumented fictional SaaS at `apps/demo` for validating Zani’s collection pipeline in a browser.

## Architecture

| Piece | Role |
| --- | --- |
| `apps/demo` | Vite multi-page site (port `5180`) |
| `@zani-analytics/sdk` via `/script.js` | Real browser collection |
| Zani site `domain=localhost` | Origin-matched write key |

## Startup

```bash
# Terminal 1 — Zani (Node launches Vite; Bun currently trips the Cloudflare plugin)
bun install
bun run db:migrate:dev
bun run --cwd apps/web dev

# Terminal 2 — demo
bun run --cwd apps/demo setup
bun run demo
```

Open the `localhost` site in Zani to inspect collected traffic. Demo base URL: `http://localhost:5180`.

## Custom events

`cta_clicked`, `pricing_plan_selected`, `documentation_search`, `signup_started`, `signup_completed`, `signup_failed`, `file_downloaded`
