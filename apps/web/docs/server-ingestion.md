# Server-side and agent ingestion

Zani’s browser SDK (`/script.js` → `POST /api/v1/collect`) remains the path for first-party browser traffic. Origin validation on that route is unchanged.

Server-originated traffic (crawlers, Workers, reverse proxies, backend agents) uses a **separate secret**:

- Header: `x-server-key`
- Endpoint: `POST /api/v1/collect/server`
- No Origin check (server-to-server)
- Rate limited (~120 requests/minute/site, Cache API)

Browser write keys (`x-write-key` / `data-key`) must never be used as server credentials.

## Credentials

| Key | Header | Used by | Rotate | Revoke |
| --- | --- | --- | --- | --- |
| Write key | `x-write-key` | Browser `/script.js` | `POST /workspaces/:slug/sites/:siteId/write-key` | Site revoke |
| Server key | `x-server-key` | Backends / Workers | `POST /workspaces/:slug/sites/:siteId/server-key` | `DELETE /workspaces/:slug/sites/:siteId/server-key` |

Both keys are shown once at create/rotate time and stored only as SHA-256 hashes (`write_key_hash`, `server_key_hash`).

## Actor metadata (untrusted)

Client-supplied `actor` is sanitized and classified:

1. Known User-Agent signatures win over self-report.
2. Provider names must match the Phase 1 registry (e.g. `openai`, `anthropic`). Unknown providers are dropped.
3. Self-reported identity is stored as `method=self_reported`, `verified=false` (prop `actor_verified=false`).
4. Signed short-lived agent tokens are reserved for a later phase.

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

Events set `ingest_channel=server` (browser collect sets `browser`).

## Browser agent identify

```js
zani.agent.identify({
  provider: "openai",
  runtime: "browser",
  agent: "research-agent",
  taskId: "task_123",
})
```

Posts to `/api/v1/collect` with Origin + write key. Marked unverified self-report unless the UA already matches a known signature.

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
          type: /bot|crawl|gptbot|claudebot/i.test(
            request.headers.get("user-agent") ?? ""
          )
            ? "crawler"
            : "page_view",
          page: { url: url.href, referrer: request.headers.get("referer") ?? undefined },
          request: {
            userAgent: request.headers.get("user-agent") ?? undefined,
            ip: request.headers.get("cf-connecting-ip") ?? undefined,
          },
        }),
      })
    }

    return env.ASSETS.fetch(request)
  },
}
```

### curl — GPTBot observation

```bash
curl -i -X POST "$ZANI/api/v1/collect/server" \
  -H "content-type: application/json" \
  -H "x-server-key: $SERVER_KEY" \
  -d '{
    "type": "crawler",
    "page": { "url": "https://example.com/pricing" },
    "request": { "userAgent": "Mozilla/5.0 AppleWebKit/537.36 (compatible; GPTBot/1.2)" },
    "actor": { "type": "crawler", "provider": "openai" }
  }'
```

### curl — ClaudeBot observation

```bash
curl -i -X POST "$ZANI/api/v1/collect/server" \
  -H "content-type: application/json" \
  -H "x-server-key: $SERVER_KEY" \
  -d '{
    "type": "crawler",
    "page": { "url": "https://example.com/docs" },
    "request": { "userAgent": "Mozilla/5.0 ClaudeBot/1.0" }
  }'
```

### curl — explicit agent identify (server)

```bash
curl -i -X POST "$ZANI/api/v1/collect/server" \
  -H "content-type: application/json" \
  -H "x-server-key: $SERVER_KEY" \
  -d '{
    "type": "agent_identify",
    "page": { "path": "/" },
    "actor": {
      "type": "agent",
      "provider": "openai",
      "agent": "research-agent",
      "runtime": "server",
      "taskId": "task_123"
    }
  }'
```

Zani cannot observe every request on your infrastructure automatically—ship one of these integrations (Worker, proxy, app middleware) to forward document hits.
