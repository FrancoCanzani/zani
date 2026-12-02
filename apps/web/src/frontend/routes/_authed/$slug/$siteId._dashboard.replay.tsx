import { createFileRoute } from "@tanstack/react-router"
import { z } from "zod"

import { recordingsQueryOptions } from "@features/sites/api"
import { ReplayPage } from "@features/sites/components/replay-page"

const searchSchema = z.object({
  recordingId: z.string().uuid().optional(),
  sessionId: z.string().uuid().optional(),
  journeyId: z.string().optional(),
  simulationId: z.string().uuid().optional(),
  actorType: z.enum(["human", "agent", "crawler"]).optional(),
})

export const Route = createFileRoute(
  "/_authed/$slug/$siteId/_dashboard/replay"
)({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => search,
  loader: async ({ context, params, deps }) => {
    await context.queryClient.ensureInfiniteQueryData(
      recordingsQueryOptions(params.slug, params.siteId, {
        sessionId: deps.sessionId,
        journeyId: deps.journeyId,
        simulationId: deps.simulationId,
        actorType: deps.actorType,
      })
    )
  },
  component: ReplayPage,
})
