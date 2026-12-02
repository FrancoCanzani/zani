import { diagnosticStages, simulationModes } from "@zani-analytics/playground"
import { z } from "zod"

export const createSimulationBodySchema = z
  .object({
    scenarioId: z.string().trim().min(1).max(64).optional(),
    directions: z.string().trim().min(1).max(8_000).optional(),
    mode: z.enum(["human", "browser_agent"]).optional(),
    runs: z.number().int().min(1).max(20).default(1),
    speedMs: z.number().int().min(0).max(5_000).default(250),
    baseUrl: z.string().trim().url().max(2048).optional(),
  })
  .refine((value) => Boolean(value.scenarioId || value.directions), {
    message: "Provide a scenarioId or directions.",
  })

export const progressBodySchema = z.object({
  status: z.enum(["running", "completed", "failed", "stopped"]).optional(),
  currentAction: z.string().trim().max(512).optional(),
  pagesVisited: z.array(z.string().max(2048)).max(200).optional(),
  eventsGenerated: z.number().int().min(0).optional(),
  errors: z.array(z.string().max(1024)).max(50).optional(),
  diagnostics: z
    .array(
      z.object({
        stage: z.enum(diagnosticStages),
        level: z.enum(["error", "warning", "info"]),
        message: z.string().trim().max(1024),
        at: z.number().int().positive().optional(),
      })
    )
    .max(100)
    .optional(),
  result: z.record(z.string(), z.unknown()).optional(),
})

export const runnerTokenTtlMs = 2 * 60 * 60 * 1000

export { simulationModes }
