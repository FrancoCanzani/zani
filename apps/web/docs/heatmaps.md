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

The click canvas draws a safe page frame from median document dimensions. It does not iframe the live site.
