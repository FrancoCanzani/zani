import { zValidator } from "@hono/zod-validator"
import { eq } from "drizzle-orm"
import { Hono } from "hono"

import { event, eventProp, site } from "../../../db/schema"
import { createDb } from "../../../lib/db"
import { newId, sha256Hex } from "../../../lib/utils"
import type { AppEnv } from "../../../types"

import {
  actorFieldsFromClassification,
  classifyActor,
  isHumanActor,
  matchProviderSignature,
  resolveActorVerification,
  sanitizeSelfReportedActor,
} from "../../../lib/actor"
import { notifyFirstPageview } from "./lib/first-pageview"
import { clientIp } from "./lib/identity"
import {
  cityFromRequest,
  countryFromRequest,
  normalizeEvent,
  normalizePath,
  normalizeProps,
} from "./lib/normalize"
import { originAllowed, originHost } from "./lib/origin"
import { collectBodySchema } from "./lib/schema"
import { sessionize } from "./lib/sessionize"
import { touchAnalyticsSession } from "./lib/touch-session"
import { upsertVisitor, type FirstTouch } from "./lib/visitor"

function firstTouchFromBody(
  body: {
    firstPath?: string
    firstReferrer?: string
    firstUtmSource?: string
    firstUtmMedium?: string
    firstUtmCampaign?: string
    firstUtmContent?: string
    firstUtmTerm?: string
    path: string
    referrer?: string
    utmSource?: string
    utmMedium?: string
    utmCampaign?: string
    utmContent?: string
    utmTerm?: string
  },
  siteDomain: string
): FirstTouch {
  const path = normalizePath(body.firstPath ?? body.path) ?? ""
  const referrerRaw = body.firstReferrer ?? body.referrer
  let firstReferrerHost = ""
  let firstReferrerPath = ""
  if (referrerRaw?.trim()) {
    try {
      const url = new URL(referrerRaw.trim())
      const host = url.hostname.toLowerCase().replace(/\.$/, "")
      if (host && host !== siteDomain.toLowerCase()) {
        firstReferrerHost = host
        let referrerPath = url.pathname || "/"
        if (!referrerPath.startsWith("/")) referrerPath = `/${referrerPath}`
        if (referrerPath.length > 1024)
          referrerPath = referrerPath.slice(0, 1024)
        firstReferrerPath = referrerPath
      }
    } catch {
      // ignore malformed first referrer
    }
  }
  const utm = (value: string | undefined) => {
    if (!value) return ""
    const trimmed = value.trim().slice(0, 80)
    for (const char of trimmed) {
      if (char.charCodeAt(0) < 32) return ""
    }
    return trimmed
  }
  return {
    firstPath: path,
    firstReferrerHost,
    firstReferrerPath,
    firstUtmSource: utm(body.firstUtmSource ?? body.utmSource),
    firstUtmMedium: utm(body.firstUtmMedium ?? body.utmMedium),
    firstUtmCampaign: utm(body.firstUtmCampaign ?? body.utmCampaign),
    firstUtmContent: utm(body.firstUtmContent ?? body.utmContent),
    firstUtmTerm: utm(body.firstUtmTerm ?? body.utmTerm),
  }
}

export const post = new Hono<AppEnv>().post(
  "/",
  zValidator("json", collectBodySchema),
  async (c) => {
    const writeKey = c.req.header("x-write-key")?.trim()
    if (!writeKey) {
      return c.json({ error: "unauthorized" as const }, 401)
    }

    const db = createDb(c.env)
    const [matched] = await db
      .select()
      .from(site)
      .where(eq(site.writeKeyHash, await sha256Hex(writeKey)))
      .limit(1)

    if (!matched || matched.revokedAt !== null) {
      return c.json({ error: "unauthorized" as const }, 401)
    }

    const body = c.req.valid("json")
    if (!originAllowed(originHost(c.req.header("origin")), matched.domain)) {
      return c.json({ error: "origin" as const, domain: matched.domain }, 403)
    }

    const userAgent = c.req.header("user-agent") ?? ""
    const now = Date.now()

    if (body.anonymousId) {
      await upsertVisitor(db, {
        siteId: matched.id,
        anonymousId: body.anonymousId,
        now,
        firstTouch: firstTouchFromBody(body, matched.domain),
        userId: body.userId,
        email: body.email,
      })
    }

    const dims = normalizeEvent(body, {
      siteDomain: matched.domain,
      userAgent,
      country: countryFromRequest(c.req.raw),
      city: cityFromRequest(c.req.raw),
    })
    if (!dims) {
      return c.json({ error: "invalid_event" as const }, 400)
    }

    const eventId = newId()
    const props = normalizeProps(dims.name, body.props)
    const selfReported = sanitizeSelfReportedActor({
      type: body.actor?.type,
      provider: body.actor?.provider,
      claims: [
        ...(body.actor?.agent ? [`agent:${body.actor.agent}`] : []),
        ...(body.actor?.runtime ? [`runtime:${body.actor.runtime}`] : []),
        ...(body.actor?.taskId ? [`task:${body.actor.taskId}`] : []),
      ],
    })
    const ip = clientIp(c.req.raw)
    const verification = await resolveActorVerification({
      userAgent,
      ip,
      headers: {
        signature: c.req.header("signature") ?? undefined,
        signatureInput: c.req.header("signature-input") ?? undefined,
        signatureAgent: c.req.header("signature-agent") ?? undefined,
      },
    })
    const actor = classifyActor({
      userAgent,
      selfReported,
      verification,
    })
    const actorFields = actorFieldsFromClassification(actor)
    const session = await sessionize({
      secret: c.env.BETTER_AUTH_SECRET,
      siteId: matched.id,
      ip,
      userAgent,
      now,
      ingestChannel: "browser",
      actorType: actor.type,
      actorProvider: actor.provider,
      anonymousId: body.anonymousId,
      clientSessionId: body.sessionId,
      taskId: body.actor?.taskId,
    })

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

    const mergedProps = [...props]
    for (const prop of identityProps) {
      if (mergedProps.length >= 16) break
      if (mergedProps.some((row) => row.key === prop.key)) continue
      mergedProps.push(prop)
    }

    await db.insert(event).values({
      id: eventId,
      siteId: matched.id,
      timestamp: now,
      ...dims,
      visitorId: session.visitorId,
      sessionId: session.sessionId,
      journeyId: session.journeyId,
      sessionKind: session.sessionKind,
      taskId: session.taskId,
      ...actorFields,
      ingestChannel: "browser",
      simulationId: "",
    })

    await touchAnalyticsSession(db, {
      siteId: matched.id,
      session,
      actorType: actorFields.actorType,
      actorProvider: actorFields.actorProvider,
      actorVerified: actorFields.actorVerified,
      ingestChannel: "browser",
      timestamp: now,
      path: dims.path,
      eventName: dims.name,
      simulationId: "",
    })

    if (mergedProps.length > 0) {
      await db.insert(eventProp).values(
        mergedProps.map((prop) => ({
          id: newId(),
          eventId,
          siteId: matched.id,
          timestamp: now,
          key: prop.key,
          value: prop.value,
        }))
      )
    }

    if (dims.name === "pageview" && isHumanActor(actor.type)) {
      c.executionCtx.waitUntil(
        notifyFirstPageview(c.env, db, {
          site: matched,
          eventId,
          path: dims.path,
        }).catch((error: unknown) => {
          console.error("first pageview email failed", error)
        })
      )
    }

    return c.body(null, 204)
  }
)
