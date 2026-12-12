import { zValidator } from "@hono/zod-validator"
import type { BatchItem } from "drizzle-orm/batch"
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
  normalizeUtm,
  referrerParts,
} from "./lib/normalize"
import { originAllowed, originHost } from "./lib/origin"
import { collectBodySchema, type CollectBody } from "./lib/schema"
import { sessionize } from "./lib/sessionize"
import { touchAnalyticsSession } from "./lib/touch-session"
import { upsertVisitor, type FirstTouch } from "./lib/visitor"

export function firstTouchFromBody(
  body: CollectBody,
  siteDomain: string
): FirstTouch {
  const snapshot = body.firstPath !== undefined
  const referrer = referrerParts(
    snapshot ? body.firstReferrer : body.referrer,
    siteDomain
  )
  return {
    firstPath: normalizePath(body.firstPath ?? body.path) ?? "",
    firstReferrerHost: referrer.host,
    firstReferrerPath: referrer.path,
    firstUtmSource: normalizeUtm(
      snapshot ? body.firstUtmSource : body.utmSource
    ),
    firstUtmMedium: normalizeUtm(
      snapshot ? body.firstUtmMedium : body.utmMedium
    ),
    firstUtmCampaign: normalizeUtm(
      snapshot ? body.firstUtmCampaign : body.utmCampaign
    ),
    firstUtmContent: normalizeUtm(
      snapshot ? body.firstUtmContent : body.utmContent
    ),
    firstUtmTerm: normalizeUtm(snapshot ? body.firstUtmTerm : body.utmTerm),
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

    const dims = normalizeEvent(body, {
      siteDomain: matched.domain,
      userAgent,
      country: countryFromRequest(c.req.raw),
      city: cityFromRequest(c.req.raw),
    })
    if (!dims) {
      return c.json({ error: "invalid_event" as const }, 400)
    }

    const eventId = body.eventId
      ? await sha256Hex(matched.id + "\0" + body.eventId)
      : newId()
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

    const insertEvent = db.insert(event).values({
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

    const touch = touchAnalyticsSession(db, {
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

    const writes: BatchItem<"sqlite">[] = [touch]
    if (body.anonymousId) {
      writes.push(
        upsertVisitor(db, {
          siteId: matched.id,
          anonymousId: body.anonymousId,
          now,
          firstTouch: firstTouchFromBody(body, matched.domain),
          userId: body.userId,
          email: body.email,
        })
      )
    }

    if (mergedProps.length > 0) {
      writes.push(
        db.insert(eventProp).values(
          mergedProps.map((prop) => ({
            id: newId(),
            eventId,
            siteId: matched.id,
            timestamp: now,
            key: prop.key,
            value: prop.value,
          }))
        )
      )
    }

    try {
      await db.batch([insertEvent, ...writes])
    } catch (error) {
      if (!body.eventId) throw error
      const [stored] = await db
        .select({ siteId: event.siteId })
        .from(event)
        .where(eq(event.id, eventId))
      if (stored?.siteId !== matched.id) throw error
      return c.body(null, 204)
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
