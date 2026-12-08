import { eq } from "drizzle-orm"
import { Hono, type Context } from "hono"

import { site } from "../../../db/schema"
import { createDb } from "../../../lib/db"
import { allowRequest } from "../../../lib/rate-limit"
import { sha256Hex } from "../../../lib/utils"
import type { AppEnv } from "../../../types"

import { ingestServerEvent } from "./lib/ingest-server"
import {
  cloudflareRecordToServerEvent,
  decodeLogPayload,
  parseJsonRecords,
  vercelRecordToServerEvent,
} from "./lib/log-drains"
import type { ServerCollectBody } from "./lib/server-schema"

const maxRecordsPerDelivery = 500

function serverKeyFromRequest(c: Context<AppEnv>): string | null {
  const headerKey = c.req.header("x-server-key")?.trim()
  if (headerKey) return headerKey

  const auth = c.req.header("authorization")?.trim()
  if (auth && auth.toLowerCase().startsWith("bearer ")) {
    const token = auth.slice(7).trim()
    if (token) return token
  }
  return null
}

async function handleLogDrain(
  c: Context<AppEnv>,
  mapper: (record: unknown) => ServerCollectBody | null
) {
  const serverKey = serverKeyFromRequest(c)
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
    key: `logs:${matched.id}`,
    limit: 600,
  })
  if (!allowed) {
    return c.json({ error: "rate_limited" as const }, 429)
  }

  let text: string
  try {
    const raw = new Uint8Array(await c.req.arrayBuffer())
    text = await decodeLogPayload(raw)
  } catch {
    return c.json({ error: "invalid_payload" as const }, 400)
  }

  const records = parseJsonRecords(text).slice(0, maxRecordsPerDelivery)
  let accepted = 0
  let ignored = 0

  for (const record of records) {
    const body = mapper(record)
    if (!body) {
      ignored += 1
      continue
    }
    const result = await ingestServerEvent(db, c.env, matched, body, c.req.raw)
    if (result.ok) accepted += 1
    else ignored += 1
  }

  return c.json({ accepted, ignored }, 200)
}

export const logs = new Hono<AppEnv>()
  .post("/cloudflare", (c) =>
    handleLogDrain(c, cloudflareRecordToServerEvent)
  )
  .post("/vercel", (c) => handleLogDrain(c, vercelRecordToServerEvent))
