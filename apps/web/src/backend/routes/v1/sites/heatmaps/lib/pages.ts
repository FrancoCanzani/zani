import { desc, sql } from "drizzle-orm"

import { event } from "../../../../../db/schema"
import type { Database } from "../../../../../lib/db"
import type { StatsRange } from "../../lib/stats"

import {
  attentionEventName,
  clickEventNames,
  heatmapEventWhere,
  scrollEventName,
  type HeatmapFilters,
} from "./shared"

export async function loadHeatmapPages(
  db: Database,
  siteId: string,
  range: StatsRange,
  filters: HeatmapFilters
) {
  const where = heatmapEventWhere(
    siteId,
    range,
    { ...filters, path: undefined },
    [...clickEventNames, scrollEventName, attentionEventName]
  )

  const rows = await db
    .select({
      path: event.path,
      clicks: sql<number>`sum(case when ${event.name} in ('auto_click', 'outbound_click', 'file_download') then 1 else 0 end)`,
      scrollEvents: sql<number>`sum(case when ${event.name} = 'scroll_depth' then 1 else 0 end)`,
      sessions: sql<number>`count(distinct ${event.sessionId})`,
      lastAt: sql<number>`max(${event.timestamp})`,
    })
    .from(event)
    .where(where)
    .groupBy(event.path)
    .orderBy(desc(sql`count(*)`))
    .limit(100)

  return rows.map((row) => ({
    path: row.path,
    clicks: Number(row.clicks) || 0,
    scrollEvents: Number(row.scrollEvents) || 0,
    sessions: Number(row.sessions) || 0,
    lastAt: Number(row.lastAt) || 0,
  }))
}
