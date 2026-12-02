import { zValidator } from "@hono/zod-validator"
import { eq } from "drizzle-orm"
import { Hono } from "hono"

import { event, eventProp, site } from "../../../db/schema"
import { createDb } from "../../../lib/db"
import { newId, sha256Hex } from "../../../lib/utils"
import type { AppEnv } from "../../../types"

import { botBrowser, isBot } from "./lib/bot"
import { notifyFirstPageview } from "./lib/first-pageview"
import { clientIp, privacyIds } from "./lib/identity"
import {
  cityFromRequest,
  countryFromRequest,
  normalizeEvent,
  normalizeProps,
} from "./lib/normalize"
import { originAllowed, originHost } from "./lib/origin"
import { collectBodySchema } from "./lib/schema"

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

    if (!originAllowed(originHost(c.req.header("origin")), matched.domain)) {
      return c.json({ error: "origin" as const, domain: matched.domain }, 403)
    }

    const body = c.req.valid("json")
    const userAgent = c.req.header("user-agent") ?? ""
    const now = Date.now()
    const ids = await privacyIds({
      secret: c.env.BETTER_AUTH_SECRET,
      siteId: matched.id,
      ip: clientIp(c.req.raw),
      userAgent,
      now,
    })
    const visitorId = body.anonymousId ?? ids.visitorId
    const sessionId = ids.sessionId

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
    const browser = isBot(userAgent) ? botBrowser : dims.browser

    await db.insert(event).values({
      id: eventId,
      siteId: matched.id,
      timestamp: now,
      ...dims,
      visitorId,
      sessionId,
      browser,
    })

    if (props.length > 0) {
      await db.insert(eventProp).values(
        props.map((prop) => ({
          id: newId(),
          eventId,
          siteId: matched.id,
          timestamp: now,
          key: prop.key,
          value: prop.value,
        }))
      )
    }

    if (dims.name === "pageview" && browser !== botBrowser) {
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
