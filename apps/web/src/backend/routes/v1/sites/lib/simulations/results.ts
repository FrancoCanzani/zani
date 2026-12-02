import { and, count, countDistinct, eq, sql } from "drizzle-orm"

import { scenarioById } from "@zani-analytics/playground"

import { analyticsSession, event } from "../../../../../db/schema"
import type { Database } from "../../../../../lib/db"

export async function buildSimulationResult(
  db: Database,
  siteId: string,
  simulationId: string,
  scenarioId: string,
  errors: string[]
) {
  const scenario = scenarioById(scenarioId)
  const [[totals], [pageviews], [journeys], paths] = await Promise.all([
    db
      .select({ events: count() })
      .from(event)
      .where(and(eq(event.siteId, siteId), eq(event.simulationId, simulationId))),
    db
      .select({ pageviews: count() })
      .from(event)
      .where(
        and(
          eq(event.siteId, siteId),
          eq(event.simulationId, simulationId),
          eq(event.name, "pageview")
        )
      ),
    db
      .select({
        journeys: countDistinct(
          sql`case when ${analyticsSession.journeyId} != '' then ${analyticsSession.journeyId} else ${analyticsSession.id} end`
        ),
      })
      .from(analyticsSession)
      .where(
        and(
          eq(analyticsSession.siteId, siteId),
          eq(analyticsSession.simulationId, simulationId)
        )
      ),
    db
      .selectDistinct({ path: event.path })
      .from(event)
      .where(and(eq(event.siteId, siteId), eq(event.simulationId, simulationId))),
  ])

  const conversionEvent = scenario?.expected.conversionEvent
  let conversions = 0
  if (conversionEvent) {
    const [row] = await db
      .select({ conversions: count() })
      .from(event)
      .where(
        and(
          eq(event.siteId, siteId),
          eq(event.simulationId, simulationId),
          eq(event.name, conversionEvent)
        )
      )
    conversions = Number(row?.conversions ?? 0)
  }

  const eventsGenerated = Number(totals?.events ?? 0)
  const pageviewCount = Number(pageviews?.pageviews ?? 0)
  const journeyCount = Number(journeys?.journeys ?? 0)
  const pagesVisited = paths.map((row) => row.path)

  const checks: Array<{ name: string; expected: string; actual: string; ok: boolean }> =
    []
  if (scenario?.expected.minEvents !== undefined) {
    checks.push({
      name: "minEvents",
      expected: `>= ${scenario.expected.minEvents}`,
      actual: String(eventsGenerated),
      ok: eventsGenerated >= scenario.expected.minEvents,
    })
  }
  if (scenario?.expected.minPageviews !== undefined) {
    checks.push({
      name: "minPageviews",
      expected: `>= ${scenario.expected.minPageviews}`,
      actual: String(pageviewCount),
      ok: pageviewCount >= scenario.expected.minPageviews,
    })
  }
  if (scenario?.expected.hasJourney) {
    checks.push({
      name: "hasJourney",
      expected: ">= 1",
      actual: String(journeyCount),
      ok: journeyCount >= 1,
    })
  }
  if (conversionEvent) {
    checks.push({
      name: "conversionEvent",
      expected: conversionEvent,
      actual: String(conversions),
      ok: conversions >= 1,
    })
  }

  return {
    eventsGenerated,
    pageviews: pageviewCount,
    journeys: journeyCount,
    pagesVisited,
    conversions,
    errors,
    checks,
    expectedNotes: scenario?.expected.notes ?? [],
    inspectPath: `activity?simulation_id=${encodeURIComponent(simulationId)}&simulated=true`,
  }
}
