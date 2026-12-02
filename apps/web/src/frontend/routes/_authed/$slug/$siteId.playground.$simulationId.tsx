import { createFileRoute, notFound } from "@tanstack/react-router"

import { NotFoundScreen } from "@components/not-found-screen"
import { pendingScreen } from "@components/pending-screen"

import {
  matchSite,
  playgroundSimulationQueryOptions,
  sitesQueryOptions,
} from "@features/sites/api"
import { PlaygroundDetailPage } from "@features/sites/components/playground-detail-page"
import { workspaceQueryOptions } from "@features/workspaces/api"

export const Route = createFileRoute(
  "/_authed/$slug/$siteId/playground/$simulationId"
)({
  pendingComponent: pendingScreen("Loading simulation…"),
  notFoundComponent: NotFoundScreen,
  loader: async ({ context, params }) => {
    const sitesData = await context.queryClient.query({
      ...sitesQueryOptions(params.slug),
      staleTime: "static",
    })
    if (!matchSite(sitesData.sites, params.siteId)) {
      throw notFound()
    }
    await Promise.all([
      context.queryClient.query({
        ...workspaceQueryOptions(params.slug),
        staleTime: "static",
      }),
      context.queryClient.query(
        playgroundSimulationQueryOptions(
          params.slug,
          params.siteId,
          params.simulationId
        )
      ),
    ])
  },
  component: PlaygroundDetailPage,
})
