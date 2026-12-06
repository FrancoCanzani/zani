import { createFileRoute, stripSearchParams } from "@tanstack/react-router"

import { NotFoundScreen } from "@components/not-found-screen"

import { SiteLayout } from "@features/sites/components/site-layout"
import { SiteDashboardChromeSkeleton } from "@features/sites/components/skeletons"
import { siteSearchDefaults, siteSearchSchema } from "@features/sites/lib/search"
import { workspaceQueryOptions } from "@features/workspaces/api"

export const Route = createFileRoute(
  "/_authed/$slug/$siteId/_dashboard"
)({
  validateSearch: siteSearchSchema,
  search: { middlewares: [stripSearchParams(siteSearchDefaults)] },
  pendingComponent: SiteDashboardChromeSkeleton,
  notFoundComponent: NotFoundScreen,
  loader: async ({ context, params }) => {
    await context.queryClient.query({
      ...workspaceQueryOptions(params.slug),
      staleTime: "static",
    })
  },
  component: SiteLayout,
})
