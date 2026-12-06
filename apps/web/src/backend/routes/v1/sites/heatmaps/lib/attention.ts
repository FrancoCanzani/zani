import { desc } from "drizzle-orm"

import { event } from "../../../../../db/schema"
import type { Database } from "../../../../../lib/db"
import type { StatsRange } from "../../lib/stats"

import {
  attentionEventName,
  heatmapEventWhere,
  loadEventProps,
  maxScrollEvents,
  median,
  parseSize,
  type HeatmapFilters,
} from "./shared"

const bandCount = 20

export async function loadAttentionHeatmap(
  db: Database,
  siteId: string,
  range: StatsRange,
  filters: HeatmapFilters
) {
  if (!filters.path) return emptyAttentionHeatmap("")

  const rows = await db
    .select({
      id: event.id,
      sessionId: event.sessionId,
    })
    .from(event)
    .where(heatmapEventWhere(siteId, range, filters, [attentionEventName]))
    .orderBy(desc(event.timestamp))
    .limit(maxScrollEvents)

  const propsByEvent = await loadEventProps(
    db,
    siteId,
    rows.map((row) => row.id),
    ["bands", "vp", "doc"]
  )

  const totals = new Array<number>(bandCount).fill(0)
  const sessionMs = new Map<string, number>()
  const docWidths: number[] = []
  const docHeights: number[] = []
  const vpWidths: number[] = []
  const vpHeights: number[] = []

  for (const row of rows) {
    const props = propsByEvent.get(row.id) ?? new Map<string, string>()
    const bands = parseBands(props.get("bands"))
    if (!bands) continue
    let rowMs = 0
    for (let index = 0; index < bandCount; index += 1) {
      const value = bands[index] ?? 0
      totals[index] = (totals[index] ?? 0) + value
      rowMs += value
    }
    sessionMs.set(row.sessionId, (sessionMs.get(row.sessionId) || 0) + rowMs)
    const doc = parseSize(props.get("doc"))
    const vp = parseSize(props.get("vp"))
    if (doc) {
      docWidths.push(doc.width)
      docHeights.push(doc.height)
    }
    if (vp) {
      vpWidths.push(vp.width)
      vpHeights.push(vp.height)
    }
  }

  const sessions = sessionMs.size
  const sessionTotal = [...sessionMs.values()].reduce((sum, value) => sum + value, 0)
  const averageSessionMs =
    sessions > 0 ? Math.round(sessionTotal / sessions) : null

  return {
    path: filters.path,
    sessions,
    events: rows.length,
    truncated: rows.length >= maxScrollEvents,
    averageSessionMs,
    bands: totals.map((total, index) => {
      const averageMs = sessions > 0 ? Math.round(total / sessions) : 0
      const share =
        averageSessionMs && averageSessionMs > 0
          ? Math.round((averageMs / averageSessionMs) * 1000) / 1000
          : 0
      return {
        depth: index * 5,
        averageMs,
        share,
      }
    }),
    page: {
      docWidth: median(docWidths),
      docHeight: median(docHeights),
      viewportWidth: median(vpWidths),
      viewportHeight: median(vpHeights),
    },
  }
}

function emptyAttentionHeatmap(path: string) {
  return {
    path,
    sessions: 0,
    events: 0,
    truncated: false,
    averageSessionMs: null as number | null,
    bands: Array.from({ length: bandCount }, (_, index) => ({
      depth: index * 5,
      averageMs: 0,
      share: 0,
    })),
    page: {
      docWidth: null as number | null,
      docHeight: null as number | null,
      viewportWidth: null as number | null,
      viewportHeight: null as number | null,
    },
  }
}

function parseBands(value: string | undefined): number[] | null {
  if (!value || value.length > 240) return null
  const parts = value.split(",")
  if (parts.length !== bandCount) return null
  const rows = parts.map((part) => Number(part))
  if (
    rows.some(
      (row) => !Number.isFinite(row) || row < 0 || row > 120_000
    )
  ) {
    return null
  }
  return rows
}
