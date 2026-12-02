# Automatic interaction tracking (Phase 7)

The browser SDK can optionally collect clicks, outbound links, scroll depth, forms, downloads, JS/resource errors, and basic web vitals.

Session replay and heatmaps are **not** implemented here — this phase only collects the event stream those products will use later.

## Defaults

| Capability | Default |
| --- | --- |
| Automatic pageviews | On |
| Clicks / outbound / scroll / forms / downloads | Off |
| JS / resource errors | Off |
| Performance vitals | Off |

Enable via `createClient({ autoTrack: { ... } })` or script `data-interactions`.

## Privacy

- Never reads password or sensitive input values
- Ignores `[data-zani-ignore]` / `[data-zani-no-track]`
- Truncates labels and strips query strings from captured URLs
- Form success is never inferred from a button click alone (`confirmed: false` on submit)

## Continuity

Auto events use the same `track()` → `/api/v1/collect` path as custom events, so visitor id, session id, sticky `agent.identify`, and Playground `simulationId` injection all apply unchanged. Actor classification stays server-authoritative.

## Form success

`form_submitted` always sets `confirmed: false`. When an application can observe real success (API 2xx, thank-you state), it should call `zani.track("form_success", { form, confirmed: true })` itself.

## Prop budget

Collect accepts up to **16** props per event (raised from 8) so interaction payloads fit without a parallel schema.

## Pageviews

Automatic pageviews remain on by default and record `nav` (`load` | `pushstate` | `replacestate` | `popstate` | `hashchange`). Initial loads may also include `nav_type` and `ttfb` from Navigation Timing when available.
