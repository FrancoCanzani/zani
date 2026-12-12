import type {
  ActorType,
  IngestChannel,
  SessionKind,
} from "@zani-analytics/shared"

import { sha256Hex } from "../../../../lib/utils"

import { privacyIds } from "./identity"

const crawlerVisitMs = 15 * 60 * 1000
const dayMs = 24 * 60 * 60 * 1000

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
    const visitorId =
      input.anonymousId ??
      (await digestId(input.secret, [input.siteId, "task-visitor", taskId]))
    return {
      visitorId,
      sessionId: await digestId(input.secret, [
        journeyId,
        input.ingestChannel,
        visitorId,
      ]),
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

  const fallback =
    input.anonymousId && input.clientSessionId
      ? { visitorId: input.anonymousId, sessionId: input.clientSessionId }
      : await privacyIds(input)
  const visitorId = input.anonymousId ?? fallback.visitorId
  const sessionKind =
    input.ingestChannel === "server"
      ? "server_activity"
      : isAgent
        ? "browser_agent"
        : "browser_human"
  const sessionId = await digestId(input.secret, [
    input.siteId,
    sessionKind,
    input.actorType,
    visitorId,
    input.clientSessionId ?? fallback.sessionId,
  ])

  return { visitorId, sessionId, journeyId: sessionId, sessionKind, taskId: "" }
}
