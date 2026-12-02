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

### Automatic interaction tracking (opt-in)

Pageviews stay on by default. Interaction categories are **off** unless enabled:

```html
<script
  defer
  data-key="YOUR_WRITE_KEY"
  data-interactions="clicks,outbound,scroll,forms,downloads,errors,resources,performance"
  src="https://YOUR_ZANI_HOST/script.js"
></script>
```

`data-interactions="all"` enables every category.

Per-flag attributes also work: `data-track-clicks="true"`, `data-track-scroll="1"`, etc.

Privacy: add `data-zani-ignore` (or `data-zani-no-track`) on elements/forms to exclude them. Passwords and sensitive field values are never collected.

### Session replay (opt-in)

```html
<script
  defer
  data-key="YOUR_WRITE_KEY"
  data-replay="true"
  src="https://YOUR_ZANI_HOST/script.js"
></script>
```

Recording uses `@rrweb/record`, uploads chunks to `/api/v1/recordings`, and stays off unless enabled. Inputs are masked by default; use `data-zani-block` / `data-zani-mask` for stronger exclusions.

## NPM

```bash
bun add @zani-analytics/sdk
```

```ts
import { createClient } from "@zani-analytics/sdk"

const zani = createClient({
  writeKey: "YOUR_WRITE_KEY",
  collectUrl: "https://YOUR_ZANI_HOST/api/v1/collect",
  autoTrack: {
    clicks: true,
    outbound: true,
    scroll: true,
    forms: true,
    downloads: true,
    errors: true,
    resources: true,
    performance: true,
  },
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

### Auto event names

| Event | Meaning |
| --- | --- |
| `auto_click` | Click / activation on a page element |
| `outbound_click` | Leave-site link click |
| `scroll_depth` | Scroll milestone or final max depth |
| `form_started` / `form_submitted` / `form_failed` | Form lifecycle (no field values) |
| `file_download` | Download-like click (`confirmed: false`) |
| `js_error` | Exception or unhandled rejection |
| `resource_error` | Failed script/img/link/media load |
| `web_vital` | Navigation / LCP / CLS / INP when available |

Actor classification remains server-authoritative. The SDK only sends events and optional self-reported actor metadata. Simulation IDs continue to flow through the existing collect path when injected by the Playground runner.
