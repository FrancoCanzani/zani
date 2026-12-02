import { createFileRoute, notFound } from "@tanstack/react-router"

import { NotFoundScreen } from "@components/not-found-screen"
import { pendingScreen } from "@components/pending-screen"

import {
  matchSite,
  playgroundScenariosQueryOptions,
  playgroundSimulationsQueryOptions,
  sitesQueryOptions,
} from "@features/sites/api"
import { PlaygroundPage } from "@features/sites/components/playground-page"
import { workspaceQueryOptions } from "@features/workspaces/api"

export const Route = createFileRoute("/_authed/$slug/$siteId/playground")({
  pendingComponent: pendingScreen("Loading playground…"),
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
        playgroundScenariosQueryOptions(params.slug, params.siteId)
      ),
      context.queryClient.query(
        playgroundSimulationsQueryOptions(params.slug, params.siteId)
      ),
    ])
  },
  component: PlaygroundPage,
})
