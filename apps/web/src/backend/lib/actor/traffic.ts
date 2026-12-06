import { and, eq, ne, type SQL } from "drizzle-orm"

import { analyticsSession, event } from "../../db/schema"

import type { ActorClassification, ActorType } from "./types"

export const legacyBotBrowser = "bot"

export function humanTrafficCondition(
  actorTypeColumn: typeof event.actorType = event.actorType,
  browserColumn: typeof event.browser = event.browser
): SQL {
  // Legacy rows wrote browser='bot' before actor_type existed; keep excluding them.
  return and(
    eq(actorTypeColumn, "human"),
    ne(browserColumn, legacyBotBrowser)
  )!
}

export function actorTrafficCondition(
  actorType: ActorType,
  actorTypeColumn: typeof event.actorType = event.actorType,
  browserColumn: typeof event.browser = event.browser
): SQL {
  if (actorType === "human") {
    return humanTrafficCondition(actorTypeColumn, browserColumn)
  }
  return eq(actorTypeColumn, actorType)
}

export function liveEventCondition(
  simulationIdColumn: typeof event.simulationId = event.simulationId
): SQL {
  return eq(simulationIdColumn, "")
}

export function liveSessionCondition(
  simulationIdColumn: typeof analyticsSession.simulationId = analyticsSession.simulationId
): SQL {
  return eq(simulationIdColumn, "")
}

export function actorFieldsFromClassification(
  classification: ActorClassification
): {
  actorType: ActorType
  actorProvider: string
  actorVerified: number
} {
  return {
    actorType: classification.type,
    actorProvider: classification.provider ?? "",
    actorVerified: classification.verified ? 1 : 0,
  }
}
