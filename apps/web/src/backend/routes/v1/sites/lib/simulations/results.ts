import { and, count, countDistinct, eq, sql } from "drizzle-orm"
import type { SimulationCheck, SimulationDiagnostic } from "@zani-analytics/playground"
import { scenarioById } from "@zani-analytics/playground"

import { event, siteConversion } from "../../../../../db/schema"
import type { Database } from "../../../../../lib/db"

function providerMatches(actual: string, expected: string) {
  const left = actual.trim().toLowerCase()
  const right = expected.trim().toLowerCase()
  if (!right) return true
  return left === right || left.endsWith(`:${right}`) || left.includes(right)
}

export async function buildSimulationResult(
  db: Database,
  siteId: string,
  simulationId: string,
  scenarioId: string,
  errors: string[],
  diagnostics: SimulationDiagnostic[] = []
) {
  const scenario = scenarioById(scenarioId)
  const [[totals], [pageviews], [journeys], paths, eventNameRows, actorRows] =
    await Promise.all([
      db
        .select({ events: count() })
        .from(event)
        .where(
          and(eq(event.siteId, siteId), eq(event.simulationId, simulationId))
        ),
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
            sql`case when ${event.journeyId} != '' then ${event.journeyId} else ${event.sessionId} end`
          ),
        })
        .from(event)
        .where(
          and(eq(event.siteId, siteId), eq(event.simulationId, simulationId))
        ),
      db
        .selectDistinct({ path: event.path })
        .from(event)
        .where(
          and(eq(event.siteId, siteId), eq(event.simulationId, simulationId))
        ),
      db
        .selectDistinct({ name: event.name })
        .from(event)
        .where(
          and(eq(event.siteId, siteId), eq(event.simulationId, simulationId))
        ),
      db
        .select({
          actorType: event.actorType,
          actorProvider: event.actorProvider,
          events: count(),
        })
        .from(event)
        .where(
          and(eq(event.siteId, siteId), eq(event.simulationId, simulationId))
        )
        .groupBy(event.actorType, event.actorProvider),
    ])

  const conversionEvent = scenario?.expected.conversionEvent
  const conversionRequired = scenario?.expected.conversionRequired === true
  let conversions = 0
  let conversionDefined = false
  if (conversionEvent) {
    const [definition] = await db
      .select({ id: siteConversion.id })
      .from(siteConversion)
      .where(
        and(
          eq(siteConversion.siteId, siteId),
          eq(siteConversion.eventName, conversionEvent)
        )
      )
      .limit(1)
    conversionDefined = Boolean(definition)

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
  const observedNames = new Set(eventNameRows.map((row) => row.name))
  const dominantActor = actorRows.sort(
    (left, right) => Number(right.events) - Number(left.events)
  )[0]

  const checks: SimulationCheck[] = []
  if (scenario?.expected.minEvents !== undefined) {
    const ok = eventsGenerated >= scenario.expected.minEvents
    checks.push({
      name: "minEvents",
      expected: `>= ${scenario.expected.minEvents}`,
      actual: String(eventsGenerated),
      verdict: ok ? "passed" : "failed",
    })
  }
  if (scenario?.expected.minPageviews !== undefined) {
    const ok = pageviewCount >= scenario.expected.minPageviews
    checks.push({
      name: "minPageviews",
      expected: `>= ${scenario.expected.minPageviews}`,
      actual: String(pageviewCount),
      verdict: ok ? "passed" : "failed",
    })
  }
  if (scenario?.expected.hasJourney) {
    const ok = journeyCount >= 1
    checks.push({
      name: "hasJourney",
      expected: ">= 1",
      actual: String(journeyCount),
      verdict: ok ? "passed" : "failed",
    })
  }
  if (scenario?.expected.journeyCount !== undefined) {
    const ok = journeyCount === scenario.expected.journeyCount
    checks.push({
      name: "journeyCount",
      expected: String(scenario.expected.journeyCount),
      actual: String(journeyCount),
      verdict: ok ? "passed" : "failed",
    })
  }
  if (scenario?.expected.eventNames?.length) {
    const missing = scenario.expected.eventNames.filter(
      (name) => !observedNames.has(name)
    )
    checks.push({
      name: "eventNames",
      expected: scenario.expected.eventNames.join(", "),
      actual:
        missing.length === 0
          ? "all present"
          : `missing: ${missing.join(", ")}`,
      verdict: missing.length === 0 ? "passed" : "failed",
    })
  }
  if (scenario?.expected.actorType) {
    const seen = actorRows
      .filter((row) => Number(row.events) > 0)
      .map((row) => row.actorType)
    const ok = seen.includes(scenario.expected.actorType)
    checks.push({
      name: "actorType",
      expected: scenario.expected.actorType,
      actual: ok
        ? scenario.expected.actorType
        : seen.join(", ") || "none",
      verdict: ok ? "passed" : "failed",
    })
  }
  if (scenario?.expected.actorProvider) {
    const providers = actorRows
      .filter((row) => Number(row.events) > 0)
      .map((row) => row.actorProvider || "")
    const matched =
      providers.find((value) =>
        providerMatches(value, scenario.expected.actorProvider || "")
      ) || ""
    checks.push({
      name: "actorProvider",
      expected: scenario.expected.actorProvider,
      actual: matched || providers.filter(Boolean).join(", ") || "none",
      verdict: matched ? "passed" : "failed",
    })
  }
  if (conversionEvent) {
    if (!conversionDefined && !conversionRequired) {
      checks.push({
        name: "conversionEvent",
        expected: conversionEvent,
        actual: "conversion definition not configured",
        verdict: "not_applicable",
      })
    } else if (!conversionDefined && conversionRequired) {
      checks.push({
        name: "conversionEvent",
        expected: conversionEvent,
        actual: "conversion definition missing",
        verdict: "failed",
      })
    } else {
      checks.push({
        name: "conversionEvent",
        expected: `>= 1 ${conversionEvent}`,
        actual: String(conversions),
        verdict: conversions >= 1 ? "passed" : "failed",
      })
    }
  }

  const failedChecks = checks.filter((row) => row.verdict === "failed").length
  const aggregationDiagnostics: SimulationDiagnostic[] = []
  if (eventsGenerated === 0 && scenario?.actions.length) {
    aggregationDiagnostics.push({
      stage: "event_collection",
      level: "error",
      message: "No events stored for this simulation id",
      at: Date.now(),
    })
  }
  if (
    scenario?.expected.eventNames?.some((name) => !observedNames.has(name))
  ) {
    aggregationDiagnostics.push({
      stage: "aggregation",
      level: "warning",
      message: "One or more expected event names are missing from stored events",
      at: Date.now(),
    })
  }

  return {
    eventsGenerated,
    pageviews: pageviewCount,
    journeys: journeyCount,
    pagesVisited,
    conversions,
    actorType: dominantActor?.actorType ?? "",
    actorProvider: dominantActor?.actorProvider ?? "",
    eventNames: [...observedNames],
    errors,
    diagnostics: [...diagnostics, ...aggregationDiagnostics],
    checks,
    expectedNotes: scenario?.expected.notes ?? [],
    failedChecks,
    inspectPath: `activity?simulation_id=${encodeURIComponent(simulationId)}&simulated=true`,
  }
}
