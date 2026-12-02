import { zValidator } from "@hono/zod-validator"
import { eq } from "drizzle-orm"
import { Hono } from "hono"

import { event, eventProp, site } from "../../../db/schema"
import {
  actorFieldsFromClassification,
  classifyActor,
  sanitizeSelfReportedActor,
} from "../../../lib/actor"
import { createDb } from "../../../lib/db"
import { allowRequest } from "../../../lib/rate-limit"
import { newId, sha256Hex } from "../../../lib/utils"
import type { AppEnv } from "../../../types"

import { isDocumentPath } from "./lib/document"
import { clientIp, privacyIds } from "./lib/identity"
import {
  cityFromRequest,
  countryFromRequest,
  normalizeEvent,
  normalizePath,
  normalizeProps,
} from "./lib/normalize"
import { serverCollectBodySchema } from "./lib/server-schema"

function eventNameFor(
  type: (typeof serverCollectBodySchema)["_output"]["type"],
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

function pathFromBody(body: {
  page?: { url?: string; path?: string }
}): string | null {
  if (body.page?.path) return normalizePath(body.page.path)
  if (body.page?.url) return normalizePath(body.page.url)
  return null
}

export const server = new Hono<AppEnv>().post(
  "/",
  zValidator("json", serverCollectBodySchema),
  async (c) => {
    const serverKey = c.req.header("x-server-key")?.trim()
    if (!serverKey) {
      return c.json({ error: "unauthorized" as const }, 401)
    }

    const db = createDb(c.env)
    const [matched] = await db
      .select()
      .from(site)
      .where(eq(site.serverKeyHash, await sha256Hex(serverKey)))
      .limit(1)

    if (!matched || matched.revokedAt !== null || !matched.serverKeyHash) {
      return c.json({ error: "unauthorized" as const }, 401)
    }

    const allowed = await allowRequest({
      key: `server:${matched.id}`,
      limit: 120,
    })
    if (!allowed) {
      return c.json({ error: "rate_limited" as const }, 429)
    }

    const body = c.req.valid("json")
    const name = eventNameFor(body.type, body.name)
    if (!name) {
      return c.json({ error: "invalid_event" as const }, 400)
    }

    const path = pathFromBody(body)
    if (!path) {
      return c.json({ error: "invalid_event" as const }, 400)
    }

    if (
      (body.type === "page_view" || body.type === "crawler") &&
      !isDocumentPath(path)
    ) {
      return c.body(null, 204)
    }

    // Classify from the observed request UA, not the ingesting client's UA (often curl).
    const userAgent = body.request?.userAgent?.trim() || ""
    const now = Date.now()
    const timestamp =
      body.timestamp && body.timestamp <= now + 60_000
        ? body.timestamp
        : now

    const ip = body.request?.ip?.trim() || clientIp(c.req.raw)
    const ids = await privacyIds({
      secret: c.env.BETTER_AUTH_SECRET,
      siteId: matched.id,
      ip,
      userAgent,
      now: timestamp,
    })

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
      ],
    })

    const actor = classifyActor({
      userAgent,
      selfReported,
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
        country: countryFromRequest(c.req.raw),
        city: cityFromRequest(c.req.raw),
      }
    )
    if (!dims) {
      return c.json({ error: "invalid_event" as const }, 400)
    }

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
    if (body.actor?.taskId) {
      identityProps.push({
        key: "task_id",
        value: body.actor.taskId.trim().slice(0, 255),
      })
    }
    if (actor.method === "self_reported") {
      identityProps.push({ key: "actor_verified", value: "false" })
    }
    identityProps.push({ key: "ingest", value: "server" })

    const props = [...baseProps]
    for (const prop of identityProps) {
      if (props.length >= 8) break
      if (props.some((row) => row.key === prop.key)) continue
      props.push(prop)
    }

    await db.insert(event).values({
      id: eventId,
      siteId: matched.id,
      timestamp,
      ...dims,
      visitorId: body.anonymousId ?? ids.visitorId,
      sessionId: ids.sessionId,
      ...actorFields,
      ingestChannel: "server",
    })

    if (props.length > 0) {
      await db.insert(eventProp).values(
        props.map((prop) => ({
          id: newId(),
          eventId,
          siteId: matched.id,
          timestamp,
          key: prop.key,
          value: prop.value,
        }))
      )
    }

    return c.body(null, 204)
  }
)
