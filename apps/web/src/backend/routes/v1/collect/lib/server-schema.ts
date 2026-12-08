import { actorTypes, serverCollectTypes } from "@zani-analytics/shared"
import { z } from "zod"

const propValueSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.null(),
])

export { serverCollectTypes }

export const serverCollectBodySchema = z.object({
  type: z.enum(serverCollectTypes),
  name: z.string().trim().max(32).optional(),
  timestamp: z.number().int().positive().optional(),
  status: z.number().int().min(100).max(599).optional(),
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
      signature: z.string().trim().max(1024).optional(),
      signatureInput: z.string().trim().max(1024).optional(),
      signatureAgent: z.string().trim().max(512).optional(),
    })
    .optional(),
  properties: z.record(z.string(), propValueSchema).optional(),
  anonymousId: z.string().trim().uuid().optional(),
  sessionId: z.string().trim().uuid().optional(),
  taskId: z.string().trim().max(128).optional(),
})

export type ServerCollectBody = z.infer<typeof serverCollectBodySchema>

export const serverCollectPayloadSchema = z.union([
  serverCollectBodySchema,
  z.object({
    events: z.array(serverCollectBodySchema).min(1).max(50),
  }),
])

export type ServerCollectPayload = z.infer<typeof serverCollectPayloadSchema>
