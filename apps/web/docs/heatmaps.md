# Click & scroll heatmaps (Phase 9)

Heatmaps aggregate existing Phase 7 interaction events. No second click/scroll tracker.

## Sources

| Event | Role |
| --- | --- |
| `auto_click`, `outbound_click`, `file_download` | Click heatmap + element table |
| `scroll_depth` | Session max depth distribution |

## Coordinates

Clicks store viewport `x`/`y` plus scroll offsets `sx`/`sy`. Aggregation normalizes to document space and buckets into a 100×120 density grid.

Only `source=pointer` clicks with valid coordinates and dimensions are plotted. Keyboard and programmatic interactions remain in the element table.

## API

Under `/api/v1/workspaces/:slug/sites/:siteId/heatmaps`:

- `GET /pages`
- `GET /clicks?path=`
- `GET /scroll?path=`

Shared filters: date range, `actor_type`, `actor_provider`, `device`, `simulated` / `simulation_id`. Simulations are excluded by default.

## Preview

The click canvas overlays density on a live iframe of `https://{site.domain}{path}` when the target allows framing. Median document width/height from observed sessions size the stage. If framing is blocked, density still draws on a fallback frame.

Scroll mode scrolls that same preview to the median depth (agent median when the actor filter is agents) and paints a depth band on the page.
