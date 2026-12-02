import { simulationModes } from "@zani-analytics/playground"
import { z } from "zod"

export const createSimulationBodySchema = z.object({
  scenarioId: z.string().trim().min(1).max(64),
  runs: z.number().int().min(1).max(20).default(1),
  speedMs: z.number().int().min(0).max(5_000).default(250),
  baseUrl: z.string().trim().url().max(2048).optional(),
})

export const progressBodySchema = z.object({
  status: z.enum(["running", "completed", "failed", "stopped"]).optional(),
  currentAction: z.string().trim().max(512).optional(),
  pagesVisited: z.array(z.string().max(2048)).max(200).optional(),
  eventsGenerated: z.number().int().min(0).optional(),
  errors: z.array(z.string().max(1024)).max(50).optional(),
  result: z.record(z.string(), z.unknown()).optional(),
})

export { simulationModes }
