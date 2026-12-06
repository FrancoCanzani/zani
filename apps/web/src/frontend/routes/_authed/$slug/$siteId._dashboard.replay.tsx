import { createFileRoute } from "@tanstack/react-router"
import { z } from "zod"

import { recordingsQueryOptions } from "@features/sites/api"
import { ReplayPage } from "@features/sites/components/replay-page"
import { ReplayPageSkeleton } from "@features/sites/components/skeletons"

const searchSchema = z.object({
  recordingId: z.string().uuid().optional(),
  sessionId: z.string().uuid().optional(),
})

export const Route = createFileRoute(
  "/_authed/$slug/$siteId/_dashboard/replay"
)({
  pendingComponent: ReplayPageSkeleton,
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => ({
    sessionId: search.sessionId,
    path: search.path,
    actor: search.actor,
  }),
  loader: ({ context, params, deps }) => {
    const actorType =
      deps.actor === "all" ? undefined : (deps.actor ?? "human")
    void context.queryClient
      .infiniteQuery(
        recordingsQueryOptions(params.slug, params.siteId, {
          sessionId: deps.sessionId,
          path: deps.path,
          actorType,
        })
      )
      .catch(() => undefined)
  },
  component: ReplayPage,
})
