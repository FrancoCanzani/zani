# Zani

First-party analytics for small teams, self-hostable on Cloudflare.

Product line: **See where traffic and conversions come from** — pageviews, visitors, custom events, actors, session replay, and heatmaps.

## Monorepo

```
apps/web              Cloudflare app (TanStack SPA + Hono Worker)
apps/playground       Local Playwright runner (Agent Playground browser modes)
packages/sdk          @zani-analytics/sdk (browser IIFE + ESM)
packages/shared       @zani-analytics/shared (domain types)
packages/playground   Scenario definitions for the Agent Playground
packages/config       shared TypeScript configs
```

The Worker and SPA stay one deployable unit (`apps/web`) because `@cloudflare/vite-plugin` couples them. There is no separate `apps/api` package.

## Tracking

### Script tag

```html
<script
  defer
  data-key="YOUR_WRITE_KEY"
  src="https://YOUR_ZANI_HOST/script.js"
></script>
```

`/script.js` is the built `@zani-analytics/sdk` IIFE (`packages/sdk/dist/zani.js`).

### NPM

```bash
bun add @zani-analytics/sdk
```

```ts
import { createClient } from "@zani-analytics/sdk"

const zani = createClient({
  writeKey: "YOUR_WRITE_KEY",
  collectUrl: "https://YOUR_ZANI_HOST/api/v1/collect",
})

zani.track("signup", { plan: "pro" })
zani.agent.identify({
  provider: "openai",
  agent: "research-agent",
  runtime: "browser",
})
```

Server-side crawlers and agents use a separate **server key** with `POST /api/v1/collect/server`. See [apps/web/docs/server-ingestion.md](apps/web/docs/server-ingestion.md).

Session / journey model (visitor vs session vs actor vs source): [apps/web/docs/session-journey.md](apps/web/docs/session-journey.md).

Agent Playground (controlled traffic simulator): [apps/web/docs/agent-playground.md](apps/web/docs/agent-playground.md).

Public tunnel checklist: [apps/web/docs/tunnel-readiness.md](apps/web/docs/tunnel-readiness.md).

## Local development

```bash
bun install
cp apps/web/.dev.vars.example apps/web/.dev.vars   # if present
# Set BETTER_AUTH_SECRET in apps/web/.dev.vars
bun run db:migrate:dev
bun run dev
```

The Vite + Cloudflare dev server listens on [http://localhost:5173](http://localhost:5173).

For browser playground modes, also install Chromium once:

```bash
bun run --cwd apps/playground install:browsers
```