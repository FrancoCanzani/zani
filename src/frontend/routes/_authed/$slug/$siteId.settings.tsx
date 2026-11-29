import { createFileRoute, notFound } from "@tanstack/react-router"

import { NotFoundScreen } from "@components/not-found-screen"
import { pendingScreen } from "@components/pending-screen"

import { stripeStatusQueryOptions } from "@features/revenue/api"
import { matchSite, sitesQueryOptions } from "@features/sites/api"
import { siteSettingsSearchSchema } from "@features/sites/lib/settings-search"
import { SiteSettingsPage } from "@features/sites/components/site-settings-page"
import { workspaceQueryOptions } from "@features/workspaces/api"

export const Route = createFileRoute("/_authed/$slug/$siteId/settings")({
  validateSearch: siteSettingsSearchSchema,
  pendingComponent: pendingScreen("Loading settings…"),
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
      context.queryClient.query({
        ...stripeStatusQueryOptions(params.slug, params.siteId),
        staleTime: "static",
      }),
    ])
  },
  component: SiteSettingsPage,
})
