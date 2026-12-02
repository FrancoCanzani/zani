import { desc } from "drizzle-orm"

import { event } from "../../../../../db/schema"
import type { Database } from "../../../../../lib/db"
import type { StatsRange } from "../../lib/stats"

import {
  average,
  clickEventNames,
  gridHeight,
  gridWidth,
  heatmapEventWhere,
  loadEventProps,
  maxClickEvents,
  median,
  parseNumber,
  parseSize,
  type HeatmapFilters,
} from "./shared"

type Source = "pointer" | "keyboard" | "programmatic" | "unknown"

type ElementAgg = {
  tag: string
  id: string
  cls: string
  label: string
  count: number
  sessions: Set<string>
  sources: Record<Source, number>
}

export async function loadClickHeatmap(
  db: Database,
  siteId: string,
  range: StatsRange,
  filters: HeatmapFilters
) {
  if (!filters.path) {
    return emptyClickHeatmap("")
  }

  const rows = await db
    .select({
      id: event.id,
      sessionId: event.sessionId,
      actorType: event.actorType,
      actorProvider: event.actorProvider,
      name: event.name,
      timestamp: event.timestamp,
    })
    .from(event)
    .where(heatmapEventWhere(siteId, range, filters, clickEventNames))
    .orderBy(desc(event.timestamp))
    .limit(maxClickEvents)

  const propsByEvent = await loadEventProps(
    db,
    siteId,
    rows.map((row) => row.id),
    ["x", "y", "sx", "sy", "vp", "doc", "source", "tag", "id", "cls", "label"]
  )

  const cells = new Map<string, number>()
  const elements = new Map<string, ElementAgg>()
  const sessions = new Set<string>()
  const plottedSessions = new Set<string>()
  const docWidths: number[] = []
  const docHeights: number[] = []
  const byActor = new Map<
    string,
    { clicks: number; plotted: number; sessions: Set<string> }
  >()
  const byProvider = new Map<
    string,
    { clicks: number; plotted: number; sessions: Set<string> }
  >()
  let plotted = 0
  let excluded = 0

  for (const row of rows) {
    sessions.add(row.sessionId)
    const actor = byActor.get(row.actorType) ?? {
      clicks: 0,
      plotted: 0,
      sessions: new Set<string>(),
    }
    actor.clicks += 1
    actor.sessions.add(row.sessionId)
    byActor.set(row.actorType, actor)

    const providerKey = row.actorProvider.trim()
    if (providerKey) {
      const provider = byProvider.get(providerKey) ?? {
        clicks: 0,
        plotted: 0,
        sessions: new Set<string>(),
      }
      provider.clicks += 1
      provider.sessions.add(row.sessionId)
      byProvider.set(providerKey, provider)
    }

    const props = propsByEvent.get(row.id) ?? new Map<string, string>()
    const source = normalizeSource(props.get("source"))
    const tag = (props.get("tag") || "").slice(0, 32)
    const id = (props.get("id") || "").slice(0, 64)
    const cls = (props.get("cls") || "").slice(0, 120)
    const label = sanitizeLabel(props.get("label") || "")
    const elementKey = `${tag}|${id}|${cls}|${label}`
    const element = elements.get(elementKey) ?? {
      tag,
      id,
      cls,
      label,
      count: 0,
      sessions: new Set<string>(),
      sources: { pointer: 0, keyboard: 0, programmatic: 0, unknown: 0 },
    }
    element.count += 1
    element.sessions.add(row.sessionId)
    element.sources[source] += 1
    elements.set(elementKey, element)

    const point = normalizeClick(props)
    if (!point) {
      excluded += 1
      continue
    }
    plotted += 1
    plottedSessions.add(row.sessionId)
    actor.plotted += 1
    if (providerKey) {
      const provider = byProvider.get(providerKey)
      if (provider) provider.plotted += 1
    }
    docWidths.push(point.docWidth)
    docHeights.push(point.docHeight)
    const key = `${point.gx}:${point.gy}`
    cells.set(key, (cells.get(key) || 0) + 1)
  }

  const maxCount = Math.max(0, ...cells.values())
  const cellRows = [...cells.entries()]
    .map(([key, count]) => {
      const [gx, gy] = key.split(":").map(Number)
      return {
        x: gx ?? 0,
        y: gy ?? 0,
        count,
        weight: maxCount > 0 ? Math.round((count / maxCount) * 1000) / 1000 : 0,
      }
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 2_500)

  return {
    path: filters.path,
    clicks: rows.length,
    sessions: sessions.size,
    plotted,
    plottedSessions: plottedSessions.size,
    excluded,
    truncated: rows.length >= maxClickEvents,
    grid: {
      width: gridWidth,
      height: gridHeight,
      cells: cellRows,
    },
    page: {
      docWidth: median(docWidths),
      docHeight: median(docHeights),
    },
    elements: [...elements.values()]
      .map((row) => ({
        tag: row.tag,
        id: row.id || undefined,
        cls: row.cls || undefined,
        label: row.label || undefined,
        count: row.count,
        sessions: row.sessions.size,
        sources: row.sources,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 40),
    byActor: [...byActor.entries()]
      .map(([actorType, row]) => ({
        actorType,
        clicks: row.clicks,
        plotted: row.plotted,
        sessions: row.sessions.size,
      }))
      .sort((a, b) => b.clicks - a.clicks),
    byProvider: [...byProvider.entries()]
      .map(([provider, row]) => ({
        provider,
        clicks: row.clicks,
        plotted: row.plotted,
        sessions: row.sessions.size,
      }))
      .sort((a, b) => b.clicks - a.clicks)
      .slice(0, 20),
    averageDocWidth: average(docWidths),
    averageDocHeight: average(docHeights),
  }
}

function emptyClickHeatmap(path: string) {
  return {
    path,
    clicks: 0,
    sessions: 0,
    plotted: 0,
    plottedSessions: 0,
    excluded: 0,
    truncated: false,
    grid: { width: gridWidth, height: gridHeight, cells: [] as Array<{
      x: number
      y: number
      count: number
      weight: number
    }> },
    page: { docWidth: null as number | null, docHeight: null as number | null },
    elements: [] as Array<{
      tag: string
      id?: string
      cls?: string
      label?: string
      count: number
      sessions: number
      sources: Record<Source, number>
    }>,
    byActor: [] as Array<{
      actorType: string
      clicks: number
      plotted: number
      sessions: number
    }>,
    byProvider: [] as Array<{
      provider: string
      clicks: number
      plotted: number
      sessions: number
    }>,
    averageDocWidth: null as number | null,
    averageDocHeight: null as number | null,
  }
}

function normalizeSource(value: string | undefined): Source {
  switch (value) {
    case "pointer":
    case "keyboard":
    case "programmatic":
      return value
    default:
      return "unknown"
  }
}

function sanitizeLabel(value: string) {
  return value.trim().slice(0, 80)
}

function normalizeClick(props: Map<string, string>): {
  gx: number
  gy: number
  docWidth: number
  docHeight: number
} | null {
  const source = normalizeSource(props.get("source"))
  // Only physical pointer interactions belong on the spatial heatmap.
  if (source !== "pointer") return null

  const x = parseNumber(props.get("x"))
  const y = parseNumber(props.get("y"))
  const doc = parseSize(props.get("doc"))
  const vp = parseSize(props.get("vp"))
  if (x === null || y === null || !doc || !vp) return null
  if (x < 0 || y < 0 || x > vp.width + 64 || y > vp.height + 64) return null

  const sx = parseNumber(props.get("sx")) ?? 0
  const sy = parseNumber(props.get("sy")) ?? 0
  // Without scroll offsets, treat as above-the-fold only when the click sits
  // inside the viewport and document height is close to the viewport.
  if (props.get("sx") === undefined || props.get("sy") === undefined) {
    if (doc.height > vp.height * 1.35) return null
  }

  const docX = x + Math.max(0, sx)
  const docY = y + Math.max(0, sy)
  if (docX > doc.width + 64 || docY > doc.height + 64) return null

  const gx = Math.min(
    gridWidth - 1,
    Math.max(0, Math.floor((docX / Math.max(doc.width, 1)) * gridWidth))
  )
  const gy = Math.min(
    gridHeight - 1,
    Math.max(0, Math.floor((docY / Math.max(doc.height, 1)) * gridHeight))
  )
  return { gx, gy, docWidth: doc.width, docHeight: doc.height }
}
