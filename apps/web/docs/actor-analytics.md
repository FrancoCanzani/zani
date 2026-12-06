Actor type is a filter on Traffic. The toolbar dropdown sets `actor` on the shared site search (`human`, `agent`, `crawler`, `bot`, `unknown`, `all`). With nothing selected, stats stay on human traffic.

Stats, activity, funnels, and replay read that filter through the existing query. There is no separate Actors page.

## Dashboard

Traffic (`/$slug/$siteId`) has an Actor dropdown beside Filter. Human is the default and is omitted from the URL. All actors includes humans, agents, crawlers, and bots.

## Indexes

Migration `0003_actor_analytics_indexes.sql`:

- `event (site_id, actor_type, timestamp)`
- `event (site_id, actor_provider, timestamp)`
- `analytics_session (site_id, actor_type, started_at)`
