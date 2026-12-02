import { and, eq, ne, type SQL } from "drizzle-orm"

import { event } from "../../db/schema"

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

export function actorFieldsFromClassification(
  classification: ActorClassification
): {
  actorType: ActorType
  actorProvider: string
} {
  return {
    actorType: classification.type,
    actorProvider: classification.provider ?? "",
  }
}
