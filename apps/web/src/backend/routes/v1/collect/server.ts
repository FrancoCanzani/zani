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
import { serverCollectBodySchema } from "./lib/server-schema"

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
    if (!body.request?.ip) {
      body.request = {
        ...body.request,
        ip: clientIp(c.req.raw),
      }
    }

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
