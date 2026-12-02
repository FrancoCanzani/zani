import { z } from "zod"

const filterValue = z.string().max(2048)

export const heatmapsQuerySchema = z.object({
  start: z.string().trim().min(1),
  end: z.string().trim().min(1),
  tz: z.string().trim().min(1).max(64).optional(),
  path: filterValue.optional(),
  actor_type: z.enum(["human", "agent", "bot", "crawler", "unknown"]).optional(),
  actor_provider: filterValue.optional(),
  device: filterValue.optional(),
  simulated: z.enum(["0", "1"]).optional(),
  simulation_id: filterValue.optional(),
})

export const heatmapPagesQuerySchema = heatmapsQuerySchema.omit({ path: true })
