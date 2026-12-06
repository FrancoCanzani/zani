# Heatmaps

Heatmaps aggregate interaction events. Click, scroll, and attention are separate views of the same page, always for one device at a time.

## Sources

| Event | Role |
| --- | --- |
| `auto_click`, `outbound_click`, `file_download` | Click heatmap + element table |
| `scroll_depth` | Session max depth distribution |
| `attention` | Time the viewport spent on each 5% band of the page |
| `js_error` | Error clicks: a script error within 2 seconds after a click |

## Coordinates

Clicks store viewport `x`/`y` plus scroll offsets `sx`/`sy`. Aggregation normalizes to document space and buckets into a 100×120 density grid.

Only `source=pointer` clicks with valid coordinates and dimensions are plotted. Keyboard and programmatic interactions remain in the element table.

## API

Under `/api/v1/workspaces/:slug/sites/:siteId/heatmaps`:

- `GET /pages`
- `GET /clicks?path=`
- `GET /scroll?path=`
- `GET /attention?path=`

Shared filters: date range, `actor_type`, `actor_provider`, `device`.

Click maps split all, dead (non-control), rage (3 clicks within 1s and 48px), error, first, and last.

## Preview

The stage frames `https://{site.domain}{path}` at the median viewport width for the selected device, with height from the median document. The iframe is named `zani-heatmap` so the script does not record the person viewing the map. Scroll paints reach from the top of the page, with the average fold at the median viewport height. Attention paints time per 5% band. Hover reads the value under the pointer.
