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
    ["depth", "max", "final"]
  )

  type SessionAgg = {
    actorType: string
    actorProvider: string
    maxDepth: number
  }
  const sessions = new Map<string, SessionAgg>()

  for (const row of rows) {
    const props = propsByEvent.get(row.id) ?? new Map<string, string>()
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
