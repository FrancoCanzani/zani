import { and, eq, gte, lt } from "drizzle-orm"

import { liveEventCondition, liveSessionCondition } from "../../../../lib/actor"
import { analyticsSession, event } from "../../../../db/schema"

import type { StatsRange } from "./stats"

export const systemEventNames = ["pageview", "identify", "agent_identify"] as const

export type SimulationScope = {
  includeSimulated?: boolean
  simulationId?: string
}

export function eventRangeWhere(
  siteId: string,
  range: StatsRange,
  scope?: SimulationScope
) {
  const simulationId = scope?.simulationId?.trim()
  return and(
    eq(event.siteId, siteId),
    gte(event.timestamp, range.start),
    lt(event.timestamp, range.end),
    simulationId
      ? eq(event.simulationId, simulationId)
      : scope?.includeSimulated
        ? undefined
        : liveEventCondition()
  )
}

export function sessionRangeWhere(
  siteId: string,
  range: StatsRange,
  scope?: SimulationScope
) {
  const simulationId = scope?.simulationId?.trim()
  return and(
    eq(analyticsSession.siteId, siteId),
    gte(analyticsSession.startedAt, range.start),
    lt(analyticsSession.startedAt, range.end),
    simulationId
      ? eq(analyticsSession.simulationId, simulationId)
      : scope?.includeSimulated
        ? undefined
        : liveSessionCondition()
  )
}

export function simulationScopeFromQuery(query: {
  simulated?: string
  simulation_id?: string
}): SimulationScope {
  const simulationId = query.simulation_id?.trim()
  return {
    simulationId: simulationId || undefined,
    includeSimulated: query.simulated === "1" || Boolean(simulationId),
  }
}
