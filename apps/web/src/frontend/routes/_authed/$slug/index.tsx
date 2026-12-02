import { createFileRoute } from "@tanstack/react-router"

import { NotFoundScreen } from "@components/not-found-screen"
import { pendingScreen } from "@components/pending-screen"

import { SitesPage } from "@features/sites/components/sites-page"
import {
  sitesQueryOptions,
  sitesSummaryQueryOptions,
} from "@features/sites/api"

export const Route = createFileRoute("/_authed/$slug/")({
  pendingComponent: pendingScreen("Loading sites…"),
  notFoundComponent: NotFoundScreen,
  loader: async ({ context, params }) => {
    await Promise.all([
      context.queryClient.query(sitesQueryOptions(params.slug)),
      context.queryClient.query(sitesSummaryQueryOptions(params.slug)),
    ])
  },
  component: SitesPage,
})
