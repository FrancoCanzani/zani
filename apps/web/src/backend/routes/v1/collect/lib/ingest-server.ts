import { event, eventProp, site } from "../../../../db/schema"
import {
  actorFieldsFromClassification,
  classifyActor,
  matchProviderSignature,
  resolveActorVerification,
  sanitizeSelfReportedActor,
} from "../../../../lib/actor"
import type { createDb } from "../../../../lib/db"
import { newId } from "../../../../lib/utils"

import { isDocumentPath } from "./document"
import { clientIp } from "./identity"
import {
  cityFromRequest,
  countryFromRequest,
  normalizeEvent,
  normalizePath,
  normalizeProps,
} from "./normalize"
import type { ServerCollectBody } from "./server-schema"
import { sessionize } from "./sessionize"
import { touchAnalyticsSession } from "./touch-session"

type Db = ReturnType<typeof createDb>
type SiteRow = typeof site.$inferSelect

function eventNameFor(
  type: ServerCollectBody["type"],
  name: string | undefined
): string | null {
  switch (type) {
    case "page_view":
    case "crawler":
      return "pageview"
    case "agent_identify":
      return "agent_identify"
    case "event": {
      const trimmed = (name?.trim() || "").toLowerCase()
      if (!trimmed) return null
      return trimmed
    }
    default: {
      const exhaustive: never = type
      return exhaustive
    }
  }
}

function pathFromBody(body: ServerCollectBody): string | null {
  if (body.page?.path) return normalizePath(body.page.path)
  if (body.page?.url) return normalizePath(body.page.url)
  return null
}

export type IngestServerResult =
  | { ok: true; eventId: string; path: string; name: string }
  | { ok: false; error: "invalid_event" | "ignored" }

export async function ingestServerEvent(
  db: Db,
  env: Env,
  matched: SiteRow,
  body: ServerCollectBody,
  request?: Request
): Promise<IngestServerResult> {
  const name = eventNameFor(body.type, body.name)
  if (!name) return { ok: false, error: "invalid_event" }

  const path = pathFromBody(body)
  if (!path) return { ok: false, error: "invalid_event" }

  if (
    (body.type === "page_view" || body.type === "crawler") &&
    !isDocumentPath(path)
  ) {
    return { ok: false, error: "ignored" }
  }

  const userAgent = body.request?.userAgent?.trim() || ""
  const now = Date.now()
  const timestamp =
    body.timestamp && body.timestamp <= now + 60_000 ? body.timestamp : now
  const requestIp = request ? clientIp(request) : ""
  const ip = body.request?.ip?.trim() || requestIp || "127.0.0.1"

  const selfReported = sanitizeSelfReportedActor({
    type:
      body.actor?.type ??
      (body.type === "agent_identify"
        ? "agent"
        : body.type === "crawler"
          ? "crawler"
          : undefined),
    provider: body.actor?.provider,
    claims: [
      ...(body.actor?.agent ? [`agent:${body.actor.agent}`] : []),
      ...(body.actor?.runtime ? [`runtime:${body.actor.runtime}`] : []),
      ...(body.actor?.taskId ? [`task:${body.actor.taskId}`] : []),
      ...(body.taskId ? [`task:${body.taskId}`] : []),
    ],
  })
  const forwardedHeaders =
    body.request?.signature ||
    body.request?.signatureInput ||
    body.request?.signatureAgent
      ? {
          signature: body.request.signature,
          signatureInput: body.request.signatureInput,
          signatureAgent: body.request.signatureAgent,
        }
      : undefined
  const verification = await resolveActorVerification({
    userAgent,
    ip,
    headers: forwardedHeaders,
  })
  const actor = classifyActor({
    userAgent,
    selfReported,
    verification,
  })
  const actorFields = actorFieldsFromClassification(actor)

  const dims = normalizeEvent(
    {
      name,
      path,
      referrer: body.page?.referrer,
      props: body.properties,
    },
    {
      siteDomain: matched.domain,
      userAgent,
      country: request ? countryFromRequest(request) : "",
      city: request ? cityFromRequest(request) : "",
    }
  )
  if (!dims) return { ok: false, error: "invalid_event" }

  const session = await sessionize({
    secret: env.BETTER_AUTH_SECRET,
    siteId: matched.id,
    ip,
    userAgent,
    now: timestamp,
    ingestChannel: "server",
    actorType: actor.type,
    actorProvider: actor.provider,
    anonymousId: body.anonymousId,
    clientSessionId: body.sessionId,
    taskId: body.taskId || body.actor?.taskId,
    serverCollectType: body.type,
  })

  const eventId = newId()
  const baseProps = normalizeProps(dims.name, body.properties)
  const identityProps: Array<{ key: string; value: string }> = []
  if (body.actor?.agent) {
    identityProps.push({
      key: "agent",
      value: body.actor.agent.trim().slice(0, 255),
    })
  }
  if (body.actor?.runtime) {
    identityProps.push({
      key: "runtime",
      value: body.actor.runtime.trim().slice(0, 255),
    })
  }
  if (session.taskId) {
    identityProps.push({
      key: "task_id",
      value: session.taskId.slice(0, 255),
    })
  }
  const signature = matchProviderSignature(userAgent)
  if (signature?.purpose) {
    identityProps.push({
      key: "$actor_purpose",
      value: signature.purpose,
    })
  }
  if (body.status !== undefined) {
    identityProps.push({
      key: "$http_status",
      value: String(body.status),
    })
  }
  identityProps.push({ key: "ingest", value: "server" })

  const props = [...baseProps]
  for (const prop of identityProps) {
    if (props.length >= 16) break
    if (props.some((row) => row.key === prop.key)) continue
    props.push(prop)
  }

  const insertEvent = db.insert(event).values({
    id: eventId,
    siteId: matched.id,
    timestamp,
    ...dims,
    visitorId: session.visitorId,
    sessionId: session.sessionId,
    journeyId: session.journeyId,
    sessionKind: session.sessionKind,
    taskId: session.taskId,
    ...actorFields,
    ingestChannel: "server",
    simulationId: "",
  })

  const touch = touchAnalyticsSession(db, {
    siteId: matched.id,
    session,
    actorType: actorFields.actorType,
    actorProvider: actorFields.actorProvider,
    actorVerified: actorFields.actorVerified,
    ingestChannel: "server",
    timestamp,
    path: dims.path,
    eventName: dims.name,
    simulationId: "",
  })

  if (props.length > 0) {
    const insertProps = db.insert(eventProp).values(
      props.map((prop) => ({
        id: newId(),
        eventId,
        siteId: matched.id,
        timestamp,
        key: prop.key,
        value: prop.value,
      }))
    )
    await db.batch([insertEvent, touch, insertProps])
  } else {
    await db.batch([insertEvent, touch])
  }

  return { ok: true, eventId, path: dims.path, name: dims.name }
}
