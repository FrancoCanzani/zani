# Server-side and agent ingestion

Zani’s browser SDK (`packages/sdk` → Worker `/script.js` → `POST /api/v1/collect`) remains the path for first-party browser traffic. Origin validation on that route is unchanged.

Server-originated traffic (crawlers, Workers, reverse proxies, backend agents) uses a **separate secret**:

- Header: `x-server-key`
- Endpoint: `POST /api/v1/collect/server`
- No Origin check (server-to-server)
- Rate limited (~120 requests/minute/site, Cache API)

Browser write keys (`x-write-key` / `data-key`) must never be used as server credentials. The browser SDK never reads or sends `x-server-key`.

## Monorepo layout

| Piece | Location |
| --- | --- |
| Browser SDK | `packages/sdk` (`@zani-analytics/sdk`) |
| Shared domain types | `packages/shared` (actor / ingest channel / server payload types) |
| Collect routes + classification | `apps/web/src/backend` |
| Deployable | `apps/web` (SPA + Worker via Cloudflare Vite plugin) |

`bun run deploy` builds `@zani-analytics/sdk` before the Worker so `/script.js` always serves the current IIFE.

## Credentials

| Key | Header | Used by | Rotate | Revoke |
| --- | --- | --- | --- | --- |
| Write key | `x-write-key` | Browser `/script.js` | `POST /workspaces/:slug/sites/:siteId/write-key` | Site revoke |
| Server key | `x-server-key` | Backends / Workers | `POST /workspaces/:slug/sites/:siteId/server-key` | `DELETE /workspaces/:slug/sites/:siteId/server-key` |

Both keys are shown once at create/rotate time and stored only as SHA-256 hashes (`write_key_hash`, `server_key_hash`).

## Actor metadata (untrusted)

Client-supplied `actor` is sanitized and classified in the Worker:

1. Known User-Agent signatures win over self-report.
2. Provider names must match the Phase 1 registry (e.g. `openai`, `anthropic`). Unknown providers are dropped.
3. Self-reported identity is stored as `method=self_reported`, `verified=false` (prop `actor_verified=false`).
4. Signed short-lived agent tokens are reserved for a later phase.

The SDK package does not contain classification logic.

## Event types (`POST /api/v1/collect/server`)

```json
{
  "type": "page_view",
  "timestamp": 1796200000000,
  "actor": { "type": "crawler", "provider": "openai" },
  "page": { "url": "https://example.com/pricing" },
  "request": { "userAgent": "Mozilla/5.0 … GPTBot/1.2" },
  "properties": {}
}
```

| `type` | Stored event name | Notes |
| --- | --- | --- |
| `page_view` | `pageview` | Skips common static asset paths |
| `crawler` | `pageview` | Same asset filter; self-report defaults toward crawler |
| `event` | custom `name` | Requires `name` |
| `agent_identify` | `agent_identify` | Explicit agent self-report |

Events set `ingest_channel=server` (browser collect sets `browser`). Browser collect payload fields are unchanged for existing installations.

## Browser agent identify

Script attribute remains `data-key` (same as before the SDK extraction). Public API:

```js
zani.track("signup", { plan: "pro" })
zani.identify(userId, { email })
zani.agent.identify({
  provider: "openai",
  runtime: "browser",
  agent: "research-agent",
  taskId: "task_123",
})
```

Visitor IDs still persist in `localStorage` under `zani_aid` / `zani_ft` / `zani_lt`.

`agent.identify` posts to `/api/v1/collect` with Origin + write key. Marked unverified self-report unless the UA already matches a known signature.

## Integration examples

### Cloudflare Worker (document requests only)

```ts
export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url)
    const isDocument =
      request.method === "GET" &&
      !/\.(js|css|png|jpe?g|svg|woff2?|map)(\?|$)/i.test(url.pathname)

    if (isDocument) {
      void fetch("https://YOUR_ZANI_HOST/api/v1/collect/server", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-server-key": env.ZANI_SERVER_KEY,
        },
        body: JSON.stringify({
          type: "crawler",
          page: { url: url.toString(), path: url.pathname },
          request: {
            userAgent: request.headers.get("user-agent") ?? undefined,
          },
        }),
      })
    }

    return fetch(request)
  },
}
```

### curl

```bash
curl -i -X POST "$ZANI/api/v1/collect/server" \
  -H "content-type: application/json" \
  -H "x-server-key: $SERVER_KEY" \
  -d '{
    "type": "page_view",
    "page": { "path": "/pricing" },
    "request": { "userAgent": "GPTBot/1.2" }
  }'
```

```bash
curl -i -X POST "$ZANI/api/v1/collect/server" \
  -H "content-type: application/json" \
  -H "x-server-key: $SERVER_KEY" \
  -d '{
    "type": "crawler",
    "page": { "url": "https://example.com/docs" },
    "request": { "userAgent": "ClaudeBot/1.0" },
    "actor": { "type": "crawler", "provider": "anthropic" }
  }'
```

```bash
curl -i -X POST "$ZANI/api/v1/collect/server" \
  -H "content-type: application/json" \
  -H "x-server-key: $SERVER_KEY" \
  -d '{
    "type": "agent_identify",
    "page": { "path": "/task" },
    "actor": {
      "type": "agent",
      "provider": "openai",
      "agent": "research-agent",
      "runtime": "server",
      "taskId": "task_123"
    }
  }'
```

### Reverse proxies / request logs

Forward only document navigations. Prefer the inbound `User-Agent` (and optional client IP) in `request`, not the proxy’s own UA. Do not send static assets, health checks, or internal admin paths.

## Out of scope

Automatic observation of every request on a customer’s origin, signed agent tokens, session redesign, Agents dashboard, session replay.
