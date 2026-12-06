import { and, asc, eq, inArray } from "drizzle-orm"

import {
  event,
  siteConversion,
  siteFunnel,
  siteFunnelStep,
} from "../../../../db/schema"
import type { Database } from "../../../../lib/db"

import { conversionMatchCondition, parseConversionKind } from "./conversions"
import { asNumber } from "./stats"

const sequentialWindowMs = 24 * 60 * 60 * 1000
const eventLimit = 20_000

export type FunnelStepRecord = {
  position: number
  conversionId: string
  label: string
  kind: "event" | "page"
  eventName: string
  pathPattern: string
}

export type FunnelRecord = {
  id: string
  name: string
  createdAt: number
  steps: FunnelStepRecord[]
}

export type FunnelReportStep = {
  position: number
  label: string
  visitors: number
  dropoff: number
  rate: number | null
}

type StepMatch = {
  kind: "event" | "page"
  eventName: string
  pathPattern: string
}

export async function listFunnels(
  db: Database,
  siteId: string
): Promise<FunnelRecord[]> {
  const funnels = await db
    .select({
      id: siteFunnel.id,
      name: siteFunnel.name,
      createdAt: siteFunnel.createdAt,
    })
    .from(siteFunnel)
    .where(eq(siteFunnel.siteId, siteId))
    .orderBy(asc(siteFunnel.createdAt))

  if (funnels.length === 0) return []

  const steps = await db
    .select({
      funnelId: siteFunnelStep.funnelId,
      position: siteFunnelStep.position,
      conversionId: siteConversion.id,
      label: siteConversion.label,
      kind: siteConversion.kind,
      eventName: siteConversion.eventName,
      pathPattern: siteConversion.pathPattern,
    })
    .from(siteFunnelStep)
    .innerJoin(
      siteConversion,
      eq(siteFunnelStep.conversionId, siteConversion.id)
    )
    .where(
      inArray(
        siteFunnelStep.funnelId,
        funnels.map((row) => row.id)
      )
    )
    .orderBy(asc(siteFunnelStep.position))

  const byFunnel = new Map<string, FunnelStepRecord[]>()
  for (const step of steps) {
    const list = byFunnel.get(step.funnelId) ?? []
    list.push({
      position: step.position,
      conversionId: step.conversionId,
      label: step.label,
      kind: parseConversionKind(step.kind),
      eventName: step.eventName,
      pathPattern: step.pathPattern,
    })
    byFunnel.set(step.funnelId, list)
  }

  return funnels.map((row) => ({
    ...row,
    steps: byFunnel.get(row.id) ?? [],
  }))
}

export async function loadFunnelReport(
  db: Database,
  where: ReturnType<typeof and>,
  steps: FunnelStepRecord[]
): Promise<{ steps: FunnelReportStep[]; truncated: boolean }> {
  const empty = steps.map((step, index) => ({
    position: step.position,
    label: step.label,
    visitors: 0,
    dropoff: 0,
    rate: index === 0 ? null : 0,
  }))
  if (steps.length < 2) {
    return { steps: empty, truncated: false }
  }

  const match = conversionMatchCondition(steps)
  if (!match) return { steps: empty, truncated: false }

  const rows = await db
    .select({
      visitorId: event.visitorId,
      timestamp: event.timestamp,
      name: event.name,
      path: event.path,
    })
    .from(event)
    .where(and(where, match))
    .orderBy(asc(event.visitorId), asc(event.timestamp))
    .limit(eventLimit + 1)

  const truncated = rows.length > eventLimit
  const sample = truncated ? rows.slice(0, eventLimit) : rows
  const counts = countVisitors(sample, steps)
  const entered = counts[0] ?? 0

  return {
    truncated,
    steps: steps.map((step, index) => {
      const visitors = counts[index] ?? 0
      const previous = index === 0 ? visitors : (counts[index - 1] ?? 0)
      return {
        position: step.position,
        label: step.label,
        visitors,
        dropoff: index === 0 ? 0 : Math.max(0, previous - visitors),
        rate: index === 0 || entered === 0 ? null : visitors / entered,
      }
    }),
  }
}

function countVisitors(
  rows: Array<{
    visitorId: string
    timestamp: number
    name: string
    path: string
  }>,
  steps: StepMatch[]
) {
  const counts = steps.map(() => 0)
  let currentId = ""
  let current: Array<{ timestamp: number; matched: Set<number> }> = []

  function flush() {
    if (current.length === 0) return
    const reached = maxReached(current, steps.length)
    for (let index = 0; index < reached; index += 1) {
      counts[index] = (counts[index] ?? 0) + 1
    }
  }

  for (const row of rows) {
    if (!row.visitorId) continue
    if (row.visitorId !== currentId) {
      flush()
      currentId = row.visitorId
      current = []
    }
    const matched = new Set<number>()
    steps.forEach((step, index) => {
      if (eventMatchesStep(row, step)) matched.add(index)
    })
    if (matched.size === 0) continue
    current.push({ timestamp: asNumber(row.timestamp), matched })
  }
  flush()
  return counts
}

function maxReached(
  events: Array<{ timestamp: number; matched: Set<number> }>,
  stepCount: number
) {
  let best = 0
  for (let start = 0; start < events.length; start += 1) {
    if (!events[start]?.matched.has(0)) continue
    const openedAt = events[start]!.timestamp
    let step = 1
    for (
      let cursor = start + 1;
      cursor < events.length && step < stepCount;
      cursor += 1
    ) {
      const next = events[cursor]
      if (!next || next.timestamp - openedAt > sequentialWindowMs) break
      if (next.matched.has(step)) step += 1
    }
    if (step > best) best = step
    if (best === stepCount) return best
  }
  return best
}

function eventMatchesStep(
  row: { name: string; path: string },
  step: StepMatch
) {
  if (step.kind === "page") {
    return (
      row.name === "pageview" && pathMatches(step.pathPattern, row.path)
    )
  }
  return step.eventName !== "" && row.name === step.eventName
}

function pathMatches(pattern: string, path: string) {
  const trimmed = pattern.trim()
  if (!trimmed) return true
  const source = trimmed
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*")
  return new RegExp(`^${source}$`).test(path)
}
