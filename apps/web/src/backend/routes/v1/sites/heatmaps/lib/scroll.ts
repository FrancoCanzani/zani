import { desc } from "drizzle-orm"

import { event } from "../../../../../db/schema"
import type { Database } from "../../../../../lib/db"
import type { StatsRange } from "../../lib/stats"

import {
  average,
  heatmapEventWhere,
  loadEventProps,
  maxScrollEvents,
  median,
  parseNumber,
  parseSize,
  scrollEventName,
  type HeatmapFilters,
} from "./shared"

const milestones = [25, 50, 75, 90, 100] as const

export async function loadScrollHeatmap(
  db: Database,
  siteId: string,
  range: StatsRange,
  filters: HeatmapFilters
) {
  if (!filters.path) {
    return emptyScrollHeatmap("")
  }

  const rows = await db
    .select({
      id: event.id,
      sessionId: event.sessionId,
      actorType: event.actorType,
      actorProvider: event.actorProvider,
    })
    .from(event)
    .where(heatmapEventWhere(siteId, range, filters, [scrollEventName]))
    .orderBy(desc(event.timestamp))
    .limit(maxScrollEvents)

  const propsByEvent = await loadEventProps(
    db,
    siteId,
    rows.map((row) => row.id),
    ["depth", "max", "final", "vp", "doc"]
  )

  type SessionAgg = {
    actorType: string
    actorProvider: string
    maxDepth: number
  }
  const sessions = new Map<string, SessionAgg>()
  const docWidths: number[] = []
  const docHeights: number[] = []
  const vpWidths: number[] = []
  const vpHeights: number[] = []
  const foldRatios: number[] = []

  for (const row of rows) {
    const props = propsByEvent.get(row.id) ?? new Map<string, string>()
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
    if (doc && vp && doc.height > 0) foldRatios.push(vp.height / doc.height)
    const depth =
      parseNumber(props.get("max")) ?? parseNumber(props.get("depth"))
    if (depth === null || depth < 0 || depth > 100) continue
    const current = sessions.get(row.sessionId)
    if (!current) {
      sessions.set(row.sessionId, {
        actorType: row.actorType,
        actorProvider: row.actorProvider,
        maxDepth: depth,
      })
      continue
    }
    if (depth > current.maxDepth) current.maxDepth = depth
  }

  const allDepths = [...sessions.values()].map((row) => row.maxDepth)
  const byActorMap = new Map<string, number[]>()
  for (const row of sessions.values()) {
    const list = byActorMap.get(row.actorType) ?? []
    list.push(row.maxDepth)
    byActorMap.set(row.actorType, list)
  }

  return {
    path: filters.path,
    sessions: sessions.size,
    events: rows.length,
    truncated: rows.length >= maxScrollEvents,
    averageDepth: average(allDepths),
    medianDepth: median(allDepths),
    fold:
      foldRatios.length > 0
        ? Math.round(
            Math.min(100, Math.max(0, (median(foldRatios) ?? 0) * 100))
          )
        : null,
    page: {
      docWidth: median(docWidths),
      docHeight: median(docHeights),
      viewportWidth: median(vpWidths),
      viewportHeight: median(vpHeights),
    },
    milestones: milestoneRates(allDepths),
    distribution: depthDistribution(allDepths),
    byActor: [...byActorMap.entries()]
      .map(([actorType, depths]) => ({
        actorType,
        sessions: depths.length,
        averageDepth: average(depths),
        medianDepth: median(depths),
        milestones: milestoneRates(depths),
      }))
      .sort((a, b) => b.sessions - a.sessions),
  }
}

function emptyScrollHeatmap(path: string) {
  return {
    path,
    sessions: 0,
    events: 0,
    truncated: false,
    averageDepth: null as number | null,
    medianDepth: null as number | null,
    fold: null as number | null,
    page: {
      docWidth: null as number | null,
      docHeight: null as number | null,
      viewportWidth: null as number | null,
      viewportHeight: null as number | null,
    },
    milestones: milestones.map((depth) => ({
      depth,
      sessions: 0,
      rate: 0,
    })),
    distribution: [] as Array<{ depth: number; sessions: number; rate: number }>,
    byActor: [] as Array<{
      actorType: string
      sessions: number
      averageDepth: number | null
      medianDepth: number | null
      milestones: Array<{ depth: number; sessions: number; rate: number }>
    }>,
  }
}

function milestoneRates(depths: number[]) {
  const total = depths.length
  return milestones.map((depth) => {
    const sessions = depths.filter((value) => value >= depth).length
    return {
      depth,
      sessions,
      rate: total > 0 ? Math.round((sessions / total) * 1000) / 1000 : 0,
    }
  })
}

function depthDistribution(depths: number[]) {
  const total = depths.length
  const buckets: number[] = []
  for (let depth = 0; depth <= 100; depth += 5) buckets.push(depth)
  return buckets.map((depth) => {
    const sessions = depths.filter((value) => value >= depth).length
    return {
      depth,
      sessions,
      rate: total > 0 ? Math.round((sessions / total) * 1000) / 1000 : 0,
    }
  })
}
