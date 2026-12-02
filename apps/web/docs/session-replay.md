# Session replay (Phase 8)

Browser sessions can be recorded with rrweb and replayed in the dashboard.

## Architecture

| Layer | Role |
| --- | --- |
| SDK `@rrweb/record` | Opt-in DOM recording (separate from analytics events) |
| `POST /api/v1/recordings` | Write-key + origin authenticated chunk ingest |
| R2 `RECORDINGS` | Gzipped rrweb event chunks |
| D1 `session_recording` / `session_recording_chunk` | Metadata + object pointers |
| Dashboard Replay tab | `@rrweb/replay` player |

Crawler and server-side activity are not recorded (no browser DOM).

## SDK

```html
<script
  defer
  data-key="YOUR_WRITE_KEY"
  data-replay="true"
  src="https://YOUR_ZANI_HOST/script.js"
></script>
```

Or:

```ts
createClient({
  writeKey,
  collectUrl,
  record: {
    enabled: true,
    maskAllInputs: true,
    blockSelector: "[data-zani-block]",
    maskTextSelector: "[data-zani-mask]",
  },
})
```

Privacy defaults: mask all inputs (especially password/email/tel), block `[data-zani-ignore]` / `[data-zani-no-track]` / `[data-zani-block]`, mask `[data-zani-mask]`.

## Retention

Default retention metadata is 30 days (`retention_days`). Deleting a recording removes D1 rows and R2 objects.
