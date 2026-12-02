# Conversion and journey attribution (Phase 5)

Explicit conversion definitions and event-to-journey association for actor analytics.

## Conversion definitions

Table `site_conversion`: `id`, `site_id`, `event_name`, `label`, `created_at`.

- Multiple named conversion events per site.
- Event names follow collect conventions (`a-z0-9_-`, max 32).
- Reserved system names (`pageview`, `identify`, `agent_identify`) cannot be conversions.
- Suggested default in the UI: `signup` (not auto-seeded).
- If a site has no definitions, conversion analytics report `configured: false` instead of zeroed metrics.

CRUD:

- `GET /api/v1/workspaces/:slug/sites/:siteId/conversions`
- `POST /api/v1/workspaces/:slug/sites/:siteId/conversions`
- `PATCH /api/v1/workspaces/:slug/sites/:siteId/conversions/:conversionId`
- `DELETE /api/v1/workspaces/:slug/sites/:siteId/conversions/:conversionId`

Event properties remain stored on `event_prop` for future segmentation; they are not required for conversion matching.

## Journey association

Association uses only fields present on the converting event after sessionization:

| Confidence | Rule |
| --- | --- |
| `explicit_task` | Non-empty `task_id` and session kind `server_task` or `browser_agent` |
| `explicit_journey` | Non-empty `journey_id` |
| `explicit_session` | Non-empty `session_id` |
| `unassociated` | No usable id |

Never inferred from IP, user-agent, referrer, acquisition source, or “most recent session”.

Landing-page breakdown joins `analytics_session` on `event.session_id = analytics_session.id` when present; otherwise falls back to the conversion event path.

## Metric definitions

| Metric | Definition |
| --- | --- |
| Conversions | Count of `event` rows in range whose `name` is in the site’s conversion definitions |
| Custom events | Non-system events that are not treated as conversions unless listed |
| Eligible journeys | `analytics_session` rows with kind `browser_human`, `browser_agent`, or `server_task` |
| Conversion rate | Conversions from eligible session kinds (`browser_human`, `browser_agent`, `server_task`) ÷ eligible journeys; `null` when eligible is 0. Total conversion counts still include every matching event name. Crawler / bot / `server_activity` are excluded from the rate numerator and denominator |
| Actor / provider / landing / journey breakdowns | Grouped counts of matching conversion events |
| Trends | Daily buckets of conversion counts in range |
| Revenue attributed | Always unavailable (`null`) in this view |

Previous-period comparisons reuse the equal-length window before the selected range. Percentage changes omit a value when the prior period is zero and current is positive.

## Revenue attribution

- Existing human Stripe attribution (identify → `visitor_identity` → `stripe_customer` → movements) is unchanged.
- Agent/crawler revenue is not attributed here.
- ChatGPT / AI referral as acquisition source never implies agent revenue.
- Reliable agent journey → revenue would need identify/`userRef`/`email` on the same visitor as the converting journey before Stripe linking; that instrumentation is not assumed in Phase 5.

## Indexes

Migration `0004_site_conversions.sql`:

- `site_conversion` table + unique `(site_id, event_name)`
- `event (site_id, name, timestamp)` for conversion name filters
