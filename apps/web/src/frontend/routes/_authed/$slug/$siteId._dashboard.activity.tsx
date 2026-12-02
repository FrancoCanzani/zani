import { createFileRoute } from "@tanstack/react-router"

import { activityQueryOptions, statsQueryFromSearch } from "@features/sites/api"
import { ActivityPage } from "@features/sites/components/activity-page"
import { statsSearch } from "@features/sites/lib/search"

export const Route = createFileRoute(
  "/_authed/$slug/$siteId/_dashboard/activity"
)({
  loaderDeps: ({ search }) => statsSearch(search),
  loader: async ({ context, params, deps }) => {
    const { range, filters, includeBots, includeSimulated } =
      statsQueryFromSearch(deps)
    await context.queryClient.infiniteQuery(
      activityQueryOptions(
        params.slug,
        params.siteId,
        "all",
        range,
        filters,
        includeBots,
        includeSimulated
      )
    )
  },
  component: ActivityPage,
})
