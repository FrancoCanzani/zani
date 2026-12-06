import { zValidator } from "@hono/zod-validator"
import { eq } from "drizzle-orm"
import { Hono } from "hono"

import { site } from "../../../db/schema"
import { createDb } from "../../../lib/db"
import { allowRequest } from "../../../lib/rate-limit"
import { sha256Hex } from "../../../lib/utils"
import type { AppEnv } from "../../../types"

import { clientIp } from "./lib/identity"
import { ingestServerEvent } from "./lib/ingest-server"
import { serverCollectPayloadSchema } from "./lib/server-schema"

export const server = new Hono<AppEnv>().post(
  "/",
  zValidator("json", serverCollectPayloadSchema),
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
      limit: 600,
    })
    if (!allowed) {
      return c.json({ error: "rate_limited" as const }, 429)
    }

    const payload = c.req.valid("json")
    const fallbackIp = clientIp(c.req.raw)

    if ("events" in payload) {
      let accepted = 0
      let ignored = 0
      for (const item of payload.events) {
        const body = item.request?.ip
          ? item
          : { ...item, request: { ...item.request, ip: fallbackIp } }
        const result = await ingestServerEvent(
          db,
          c.env,
          matched,
          body,
          c.req.raw
        )
        if (result.ok) accepted += 1
        else if (result.error === "ignored") ignored += 1
      }
      return c.json({ accepted, ignored }, 200)
    }

    const body = payload.request?.ip
      ? payload
      : { ...payload, request: { ...payload.request, ip: fallbackIp } }
    const result = await ingestServerEvent(
      db,
      c.env,
      matched,
      body,
      c.req.raw
    )
    if (!result.ok) {
      if (result.error === "ignored") return c.body(null, 204)
      return c.json({ error: "invalid_event" as const }, 400)
    }

    return c.body(null, 204)
  }
)
