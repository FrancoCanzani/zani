# Actor traffic analytics (Phase 4)

Foundation analytics for humans, browser agents, crawlers, bots, and unknown actors.

## Endpoint

`GET /api/v1/workspaces/:slug/sites/:siteId/actors?start=&end=&grain=`

Workspace-scoped via existing session + membership middleware. Aggregates on the Worker; the SPA does not load raw events.

## Metric definitions

| Metric | Definition |
| --- | --- |
| Events | `count(*)` of `event` rows in range |
| Pageviews | Events with `name = 'pageview'` |
| Visitors | `count(distinct visitor_id)` only for `human`, and for `agent` when `session_kind` is `browser_agent` / `browser_human`; otherwise unavailable (`null`) |
| Journeys | Overview and comparison: `count(*)` of `analytics_session` rows in range (one row per sessionized unit, already scoped by `session_kind`). Event-level distincts (providers, pages) use `session_kind || ':' || (journey_id or session_id)` so browser sessions, crawler visits, and server tasks do not collapse together |
| Share | Actor/provider events ÷ total events in range |
| Provider trend | Same previous-period event delta as overview KPIs |
| Pages per journey | `avg(analytics_session.pageview_count)` where meaningful |
| Average duration | `avg(ended_at - started_at)` for browser-like sessions only |
| Completed / abandoned | Browser-like sessions with `pageview_count >= 2` / `<= 1` |
| Custom events | Events whose name is not `pageview`, `identify`, or `agent_identify` |
| Conversions | Count of events matching site conversion definitions (`site_conversion`). Unavailable (`null` / not configured) when none are defined. See `docs/conversion-attribution.md` |
| Revenue attributed | Not calculated for agents/crawlers; existing Stripe attribution unchanged |

### Previous-period percentage changes

- Uses the same duration immediately before the selected range (same convention as Traffic KPIs).
- Both periods zero → `0%`.
- Prior period zero and current positive → no percentage (UI shows `new`); avoids a misleading `100%`.
- Missing / non-finite values → no percentage.
- Deltas are not adjusted for actor-classification changes between periods.

## Dashboard

Site nav tab **Actors** (`/$slug/$siteId/actors`) reuses the shared date-range toolbar.

Sections: actor overview, providers, human vs agent/crawler comparison, page breakdown, journey landings/exits/paths/summaries, documented limitations.

Human Traffic analytics remain default-human and unchanged.

## Indexes

Migration `0003_actor_analytics_indexes.sql`:

- `event (site_id, actor_type, timestamp)`
- `event (site_id, actor_provider, timestamp)`
- `analytics_session (site_id, actor_type, started_at)`
