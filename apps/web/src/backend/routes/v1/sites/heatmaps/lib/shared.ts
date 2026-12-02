import { and, eq, inArray, type SQL } from "drizzle-orm"

import { event, eventProp } from "../../../../../db/schema"
import type { Database } from "../../../../../lib/db"
import {
  eventRangeWhere,
  simulationScopeFromQuery,
  type SimulationScope,
} from "../../lib/range"
import { parseRange, type StatsRange } from "../../lib/stats"

export const clickEventNames = [
  "auto_click",
  "outbound_click",
  "file_download",
] as const

export const scrollEventName = "scroll_depth"

export const browserSessionKinds = ["browser_human", "browser_agent"] as const

export const gridWidth = 100
export const gridHeight = 120
export const maxClickEvents = 12_000
export const maxScrollEvents = 20_000

export type HeatmapFilters = {
  path?: string
  actorType?: string
  actorProvider?: string
  device?: string
  scope: SimulationScope
}

export function parseHeatmapQuery(query: {
  start: string
  end: string
  tz?: string
  path?: string
  actor_type?: string
  actor_provider?: string
  device?: string
  simulated?: string
  simulation_id?: string
}):
  | { ok: true; range: StatsRange; filters: HeatmapFilters }
  | { ok: false; message: string } {
  const parsed = parseRange({
    start: query.start,
    end: query.end,
  })
  if (!parsed.ok) return parsed
  return {
    ok: true,
    range: parsed.range,
    filters: {
      path: query.path?.trim() || undefined,
      actorType: query.actor_type?.trim() || undefined,
      actorProvider: query.actor_provider?.trim() || undefined,
      device: query.device?.trim() || undefined,
      scope: simulationScopeFromQuery(query),
    },
  }
}

export function heatmapEventWhere(
  siteId: string,
  range: StatsRange,
  filters: HeatmapFilters,
  names: readonly string[]
): SQL {
  const parts: Array<SQL | undefined> = [
    eventRangeWhere(siteId, range, filters.scope),
    inArray(event.name, [...names]),
    inArray(event.sessionKind, [...browserSessionKinds]),
  ]
  if (filters.path) parts.push(eq(event.path, filters.path))
  if (filters.actorType) parts.push(eq(event.actorType, filters.actorType))
  if (filters.actorProvider) {
    parts.push(eq(event.actorProvider, filters.actorProvider))
  }
  if (filters.device) parts.push(eq(event.device, filters.device))
  return and(...parts)!
}

export function parseSize(value: string | undefined): {
  width: number
  height: number
} | null {
  if (!value) return null
  const match = /^(\d{1,5})x(\d{1,5})$/.exec(value.trim())
  if (!match) return null
  const width = Number(match[1])
  const height = Number(match[2])
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null
  if (width < 32 || height < 32 || width > 20_000 || height > 40_000) {
    return null
  }
  return { width, height }
}

export function parseNumber(value: string | undefined): number | null {
  if (value === undefined || value === "") return null
  const n = Number(value)
  if (!Number.isFinite(n)) return null
  return n
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 0) {
    return Math.round(((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2)
  }
  return sorted[mid] ?? null
}

export function average(values: number[]): number | null {
  if (values.length === 0) return null
  const sum = values.reduce((total, value) => total + value, 0)
  return Math.round((sum / values.length) * 10) / 10
}

export async function loadEventProps(
  db: Database,
  siteId: string,
  eventIds: string[],
  keys: string[]
) {
  const byEvent = new Map<string, Map<string, string>>()
  if (eventIds.length === 0) return byEvent

  const chunkSize = 80
  for (let offset = 0; offset < eventIds.length; offset += chunkSize) {
    const chunk = eventIds.slice(offset, offset + chunkSize)
    const rows = await db
      .select({
        eventId: eventProp.eventId,
        key: eventProp.key,
        value: eventProp.value,
      })
      .from(eventProp)
      .where(
        and(
          eq(eventProp.siteId, siteId),
          inArray(eventProp.eventId, chunk),
          inArray(eventProp.key, keys)
        )
      )
    for (const row of rows) {
      const props = byEvent.get(row.eventId) ?? new Map<string, string>()
      props.set(row.key, row.value)
      byEvent.set(row.eventId, props)
    }
  }
  return byEvent
}
