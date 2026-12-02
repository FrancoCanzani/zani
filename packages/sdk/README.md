# `@zani-analytics/sdk`

Browser analytics SDK for Zani.

## Script tag

```html
<script
  defer
  data-key="YOUR_WRITE_KEY"
  src="https://YOUR_ZANI_HOST/script.js"
></script>
```

CDN/build artifact: `dist/zani.js` (IIFE). The Zani Worker serves this file at `/script.js`.

## NPM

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
zani.identify(user.id, { email: user.email })
zani.agent.identify({
  provider: "openai",
  agent: "research-agent",
  runtime: "browser",
  taskId: "task_123",
})
```

Actor classification remains server-authoritative. The SDK only sends events and optional self-reported actor metadata.
