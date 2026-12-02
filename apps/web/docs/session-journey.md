# Session and journey model (Phase 3)

Dimensions stay separate:

| Dimension | Meaning |
| --- | --- |
| Visitor | Persistent browser identity (`zani_aid` / `anonymousId`) when available |
| Session | Bounded activity window |
| Actor | Classified entity (`human`, `agent`, `crawler`, …) |
| Source | Acquisition channel (UTM / referrer) |

An agent referral is a **source**, not automatically an agent **actor**. A crawler visit is not a browser session.

## Session kinds

| Kind | When |
| --- | --- |
| `browser_human` | Browser SDK, human traffic |
| `browser_agent` | Browser SDK (or task-linked browser) with agent classification |
| `crawler_visit` | Crawler / AI bot observations |
| `server_task` | Server ingest with explicit `taskId` |
| `server_activity` | Other server-originated activity |

## Sessionization

### Browser humans

- Visitor continuity: unchanged `zani_aid` → `anonymousId` → `event.visitor_id` (+ `visitor` upsert).
- Session: SDK persists `zani_sid` with a 30-minute inactivity timeout and sends `sessionId`.
- Fallback: existing `privacyIds` clock-bucket session when no client session id.
- Journey id equals session id.

### Browser agents

- Same visitor id when `anonymousId` is present.
- With `taskId`, journey/session are derived from the task (not from IP).
- Without `taskId`, uses client session / privacy fallback; `session_kind=browser_agent`.

### Crawler visits

- Not forced into browser sessions.
- Visitor id is **day + provider** scoped (no IP / raw UA permanence).
- Visit id groups requests from the same provider in a 15-minute window (low confidence).
- Unrelated providers never share a visit.

### Server tasks

- `taskId` (body or `actor.taskId`) becomes the journey/session key.
- Task identity is distinct from visitor identity; optional `anonymousId` still attaches when provided.

## Event fields (additive)

On `event`:

- `session_kind`
- `journey_id`
- `task_id`

Rebuildable rollup table `analytics_session` stores entry/exit/landing paths, event and pageview counts, actor, and ingest channel for journey analytics.

## Attribution

`visitor_identity` first/last touch and Stripe linking are unchanged. Phase 3 does not rewrite signup attribution.

## Limitations

- Crawler visit grouping is low-confidence (provider + time only).
- Historical events before migration keep default `session_kind=browser_human` and empty journey/task fields.
- Traffic KPI queries still use distinct `session_id` / human filters; the Agents dashboard is out of scope.
- No permanent identity is created from IP or User-Agent alone for crawlers/tasks.
