import type { ActorType, IngestChannel, SessionKind } from "@zani-analytics/shared"

import { sha256Hex } from "../../../../lib/utils"

import { privacyIds } from "./identity"

const crawlerVisitMs = 15 * 60 * 1000
const dayMs = 24 * 60 * 60 * 1000
export const browserSessionTimeoutMs = 30 * 60 * 1000

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export type SessionizeInput = {
  secret: string
  siteId: string
  ip: string
  userAgent: string
  now: number
  ingestChannel: IngestChannel
  actorType: ActorType
  actorProvider?: string
  anonymousId?: string
  clientSessionId?: string
  taskId?: string
  serverCollectType?: "page_view" | "event" | "agent_identify" | "crawler"
}

export type SessionizeResult = {
  visitorId: string
  sessionId: string
  journeyId: string
  sessionKind: SessionKind
  taskId: string
}

async function digestId(
  secret: string,
  parts: Array<string | number>
): Promise<string> {
  const hex = await sha256Hex([secret, ...parts.map(String)].join("\0"))
  return hex.slice(0, 32)
}

function normalizeTaskId(value: string | undefined): string {
  if (!value) return ""
  return value.trim().slice(0, 128)
}

function isUuid(value: string | undefined): value is string {
  return Boolean(value && uuidPattern.test(value))
}

export async function sessionize(
  input: SessionizeInput
): Promise<SessionizeResult> {
  const taskId = normalizeTaskId(input.taskId)
  const provider = (input.actorProvider || "").trim().toLowerCase()
  const isCrawler =
    input.actorType === "crawler" || input.serverCollectType === "crawler"
  const isAgent =
    input.actorType === "agent" || input.serverCollectType === "agent_identify"

  if (taskId) {
    const journeyId = await digestId(input.secret, [
      input.siteId,
      "task",
      taskId,
    ])
    const visitorId = isUuid(input.anonymousId)
      ? input.anonymousId
      : await digestId(input.secret, [input.siteId, "task-visitor", taskId])
    return {
      visitorId,
      sessionId: journeyId,
      journeyId,
      sessionKind:
        input.ingestChannel === "server" ? "server_task" : "browser_agent",
      taskId,
    }
  }

  if (isCrawler) {
    const day = Math.floor(input.now / dayMs)
    const visitBucket = Math.floor(input.now / crawlerVisitMs)
    const providerKey = provider || "unknown"
    // Day-scoped + provider-scoped only — not IP or raw UA permanence.
    const visitorId = await digestId(input.secret, [
      input.siteId,
      "crawler-visitor",
      providerKey,
      day,
    ])
    const sessionId = await digestId(input.secret, [
      input.siteId,
      "crawler-visit",
      providerKey,
      visitBucket,
    ])
    return {
      visitorId,
      sessionId,
      journeyId: sessionId,
      sessionKind: "crawler_visit",
      taskId: "",
    }
  }

  const fallback = await privacyIds({
    secret: input.secret,
    siteId: input.siteId,
    ip: input.ip,
    userAgent: input.userAgent,
    now: input.now,
  })

  const visitorId = isUuid(input.anonymousId)
    ? input.anonymousId
    : fallback.visitorId

  const sessionId = isUuid(input.clientSessionId)
    ? input.clientSessionId
    : fallback.sessionId

  if (input.ingestChannel === "server") {
    return {
      visitorId,
      sessionId,
      journeyId: sessionId,
      sessionKind: "server_activity",
      taskId: "",
    }
  }

  return {
    visitorId,
    sessionId,
    journeyId: sessionId,
    sessionKind: isAgent ? "browser_agent" : "browser_human",
    taskId: "",
  }
}
