import { z } from "zod"

const uuid = z.string().uuid()

export const recordingStartSchema = z.object({
  action: z.literal("start"),
  recordingId: uuid,
  sessionId: uuid,
  anonymousId: uuid.optional(),
  path: z.string().trim().min(1).max(2048).optional(),
  simulationId: uuid.optional(),
  actor: z
    .object({
      type: z.enum(["human", "agent", "crawler"]).optional(),
      provider: z.string().trim().max(64).optional(),
      agent: z.string().trim().max(128).optional(),
      runtime: z.string().trim().max(64).optional(),
      taskId: z.string().trim().max(128).optional(),
    })
    .optional(),
})

export const recordingChunkSchema = z.object({
  action: z.literal("chunk"),
  recordingId: uuid,
  seq: z.number().int().min(0).max(100_000),
  events: z.array(z.unknown()).min(1).max(2_000),
  startedAt: z.number().int().positive(),
  endedAt: z.number().int().positive(),
  simulationId: uuid.optional(),
})

export const recordingFinalizeSchema = z.object({
  action: z.literal("finalize"),
  recordingId: uuid,
  status: z.enum(["completed", "incomplete", "failed"]).default("completed"),
  endedAt: z.number().int().positive().optional(),
  simulationId: uuid.optional(),
})

export const recordingIngestSchema = z.discriminatedUnion("action", [
  recordingStartSchema,
  recordingChunkSchema,
  recordingFinalizeSchema,
])

export const recordingsListQuerySchema = z.object({
  cursor: z.string().trim().max(128).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  sessionId: uuid.optional(),
  journeyId: z.string().trim().max(128).optional(),
  simulationId: uuid.optional(),
  actorType: z.enum(["human", "agent", "crawler"]).optional(),
})
