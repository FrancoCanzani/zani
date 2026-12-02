import { z } from "zod"

import { actorTypes } from "../../../../lib/actor/types"

const propValueSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.null(),
])

export const serverCollectTypes = [
  "page_view",
  "event",
  "agent_identify",
  "crawler",
] as const

export const serverCollectBodySchema = z.object({
  type: z.enum(serverCollectTypes),
  name: z.string().trim().max(32).optional(),
  timestamp: z.number().int().positive().optional(),
  actor: z
    .object({
      type: z.enum(actorTypes).optional(),
      provider: z.string().trim().max(64).optional(),
      agent: z.string().trim().max(128).optional(),
      runtime: z.string().trim().max(64).optional(),
      taskId: z.string().trim().max(128).optional(),
    })
    .optional(),
  page: z
    .object({
      url: z.string().trim().max(2048).optional(),
      path: z.string().trim().max(2048).optional(),
      referrer: z.string().trim().max(2048).optional(),
    })
    .optional(),
  request: z
    .object({
      userAgent: z.string().trim().max(512).optional(),
      ip: z.string().trim().max(64).optional(),
    })
    .optional(),
  properties: z.record(z.string(), propValueSchema).optional(),
  anonymousId: z.string().trim().uuid().optional(),
})

export type ServerCollectBody = z.infer<typeof serverCollectBodySchema>
