import { desc } from "drizzle-orm"

import { event } from "../../../../../db/schema"
import type { Database } from "../../../../../lib/db"
import type { StatsRange } from "../../lib/stats"

import { classifySpatialClicks, isInertTarget, type SpatialClick } from "./kinds"
import {
  average,
  clickEventNames,
  errorEventName,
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

type KindCounts = {
  all: number
  dead: number
  rage: number
  error: number
  first: number
  last: number
}

type ElementAgg = KindCounts & {
  tag: string
  id: string
  cls: string
  label: string
  sessions: Set<string>
  sources: Record<Source, number>
  sumX: number
  sumY: number
  positioned: number
}

type Plotted = {
  sessionId: string
  timestamp: number
  actorType: string
  providerKey: string
  elementKey: string
  gx: number
  gy: number
  docX: number
  docY: number
  fractionX: number
  fractionY: number
  docWidth: number
  docHeight: number
  vpWidth: number
  vpHeight: number
  inert: boolean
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

  const errorRows = await db
    .select({
      sessionId: event.sessionId,
      timestamp: event.timestamp,
    })
    .from(event)
    .where(heatmapEventWhere(siteId, range, filters, [errorEventName]))
    .orderBy(desc(event.timestamp))
    .limit(8_000)

  const propsByEvent = await loadEventProps(
    db,
    siteId,
    rows.map((row) => row.id),
    [
      "x",
      "y",
      "sx",
      "sy",
      "vp",
      "doc",
      "source",
      "tag",
      "id",
      "cls",
      "label",
      "role",
      "href",
      "dead",
    ]
  )

  const errorsBySession = new Map<string, number[]>()
  for (const row of errorRows) {
    const list = errorsBySession.get(row.sessionId) ?? []
    list.push(row.timestamp)
    errorsBySession.set(row.sessionId, list)
  }
  for (const list of errorsBySession.values()) {
    list.sort((a, b) => a - b)
  }

  const elements = new Map<string, ElementAgg>()
  const sessions = new Set<string>()
  const plottedSessions = new Set<string>()
  const byActor = new Map<
    string,
    { clicks: number; plotted: number; sessions: Set<string> }
  >()
  const byProvider = new Map<
    string,
    { clicks: number; plotted: number; sessions: Set<string> }
  >()
  const plotted: Plotted[] = []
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
    const element = elements.get(elementKey) ?? emptyElement(tag, id, cls, label)
    element.all += 1
    element.sessions.add(row.sessionId)
    element.sources[source] += 1
    elements.set(elementKey, element)

    const point = normalizeClick(props)
    if (!point) {
      excluded += 1
      continue
    }
    plottedSessions.add(row.sessionId)
    actor.plotted += 1
    if (providerKey) {
      const provider = byProvider.get(providerKey)
      if (provider) provider.plotted += 1
    }
    const inert =
      props.get("dead") === "1" ||
      isInertTarget(tag, props.get("role") || "", props.get("href") || "")
    plotted.push({
      sessionId: row.sessionId,
      timestamp: row.timestamp,
      actorType: row.actorType,
      providerKey,
      elementKey,
      ...point,
      inert,
    })
  }

  const flags = classifySpatialClicks(
    plotted.map(
      (row): SpatialClick => ({
        sessionId: row.sessionId,
        timestamp: row.timestamp,
        x: row.docX,
        y: row.docY,
        inert: row.inert,
      })
    ),
    errorsBySession
  )

  const cells = new Map<string, KindCounts>()
  const docWidths: number[] = []
  const docHeights: number[] = []
  const vpWidths: number[] = []
  const vpHeights: number[] = []
  const counts: KindCounts = {
    all: 0,
    dead: 0,
    rage: 0,
    error: 0,
    first: 0,
    last: 0,
  }

  for (let index = 0; index < plotted.length; index += 1) {
    const row = plotted[index]!
    const flag = flags[index]!
    const element = elements.get(row.elementKey)
    const key = `${row.gx}:${row.gy}`
    const cell = cells.get(key) ?? emptyCounts()
    cell.all += 1
    addFlags(cell, flag)
    cells.set(key, cell)
    counts.all += 1
    addFlags(counts, flag)
    if (element) {
      addFlags(element, flag)
      element.sumX += row.fractionX
      element.sumY += row.fractionY
      element.positioned += 1
    }
    docWidths.push(row.docWidth)
    docHeights.push(row.docHeight)
    vpWidths.push(row.vpWidth)
    vpHeights.push(row.vpHeight)
  }

  const maxCount = Math.max(0, ...[...cells.values()].map((cell) => cell.all))
  const cellRows = [...cells.entries()]
    .map(([key, cell]) => {
      const [gx, gy] = key.split(":").map(Number)
      return {
        x: gx ?? 0,
        y: gy ?? 0,
        count: cell.all,
        weight: maxCount > 0 ? Math.round((cell.all / maxCount) * 1000) / 1000 : 0,
        ...optionalKinds(cell),
      }
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 2_500)

  return {
    path: filters.path,
    clicks: rows.length,
    sessions: sessions.size,
    plotted: plotted.length,
    plottedSessions: plottedSessions.size,
    excluded,
    truncated: rows.length >= maxClickEvents,
    counts,
    grid: {
      width: gridWidth,
      height: gridHeight,
      cells: cellRows,
    },
    page: {
      docWidth: median(docWidths),
      docHeight: median(docHeights),
      viewportWidth: median(vpWidths),
      viewportHeight: median(vpHeights),
    },
    elements: [...elements.values()]
      .map((row) => ({
        tag: row.tag,
        id: row.id || undefined,
        cls: row.cls || undefined,
        label: row.label || undefined,
        count: row.positioned > 0 ? row.positioned : row.all,
        sessions: row.sessions.size,
        sources: row.sources,
        x:
          row.positioned > 0
            ? Math.round((row.sumX / row.positioned) * 10_000) / 10_000
            : undefined,
        y:
          row.positioned > 0
            ? Math.round((row.sumY / row.positioned) * 10_000) / 10_000
            : undefined,
        ...optionalKinds(row),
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

function emptyCounts(): KindCounts {
  return { all: 0, dead: 0, rage: 0, error: 0, first: 0, last: 0 }
}

function emptyElement(
  tag: string,
  id: string,
  cls: string,
  label: string
): ElementAgg {
  return {
    ...emptyCounts(),
    tag,
    id,
    cls,
    label,
    sessions: new Set<string>(),
    sources: { pointer: 0, keyboard: 0, programmatic: 0, unknown: 0 },
    sumX: 0,
    sumY: 0,
    positioned: 0,
  }
}

function addFlags(
  target: KindCounts,
  flag: { dead: boolean; rage: boolean; error: boolean; first: boolean; last: boolean }
) {
  if (flag.dead) target.dead += 1
  if (flag.rage) target.rage += 1
  if (flag.error) target.error += 1
  if (flag.first) target.first += 1
  if (flag.last) target.last += 1
}

function optionalKinds(row: KindCounts) {
  return {
    ...(row.dead > 0 ? { dead: row.dead } : {}),
    ...(row.rage > 0 ? { rage: row.rage } : {}),
    ...(row.error > 0 ? { error: row.error } : {}),
    ...(row.first > 0 ? { first: row.first } : {}),
    ...(row.last > 0 ? { last: row.last } : {}),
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
    counts: emptyCounts(),
    grid: {
      width: gridWidth,
      height: gridHeight,
      cells: [] as Array<
        {
          x: number
          y: number
          count: number
          weight: number
        } & Partial<Record<"dead" | "rage" | "error" | "first" | "last", number>>
      >,
    },
    page: {
      docWidth: null as number | null,
      docHeight: null as number | null,
      viewportWidth: null as number | null,
      viewportHeight: null as number | null,
    },
    elements: [] as Array<{
      tag: string
      id?: string
      cls?: string
      label?: string
      count: number
      sessions: number
      sources: Record<Source, number>
      x?: number
      y?: number
      dead?: number
      rage?: number
      error?: number
      first?: number
      last?: number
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
  docX: number
  docY: number
  fractionX: number
  fractionY: number
  docWidth: number
  docHeight: number
  vpWidth: number
  vpHeight: number
} | null {
  const source = normalizeSource(props.get("source"))
  if (source !== "pointer") return null

  const x = parseNumber(props.get("x"))
  const y = parseNumber(props.get("y"))
  const doc = parseSize(props.get("doc"))
  const vp = parseSize(props.get("vp"))
  if (x === null || y === null || !doc || !vp) return null
  if (x < 0 || y < 0 || x > vp.width + 64 || y > vp.height + 64) return null

  const sx = parseNumber(props.get("sx")) ?? 0
  const sy = parseNumber(props.get("sy")) ?? 0
  if (props.get("sx") === undefined || props.get("sy") === undefined) {
    if (doc.height > vp.height * 1.35) return null
  }

  const docX = x + Math.max(0, sx)
  const docY = y + Math.max(0, sy)
  if (docX > doc.width + 64 || docY > doc.height + 64) return null

  const fractionX = docX / Math.max(doc.width, 1)
  const fractionY = docY / Math.max(doc.height, 1)
  const gx = Math.min(
    gridWidth - 1,
    Math.max(0, Math.floor(fractionX * gridWidth))
  )
  const gy = Math.min(
    gridHeight - 1,
    Math.max(0, Math.floor(fractionY * gridHeight))
  )
  return {
    gx,
    gy,
    docX,
    docY,
    fractionX,
    fractionY,
    docWidth: doc.width,
    docHeight: doc.height,
    vpWidth: vp.width,
    vpHeight: vp.height,
  }
}
