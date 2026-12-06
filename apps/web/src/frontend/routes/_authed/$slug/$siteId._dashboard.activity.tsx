import { createFileRoute } from "@tanstack/react-router"

import { activityQueryOptions, statsQueryFromSearch } from "@features/sites/api"
import { ActivityPage } from "@features/sites/components/activity-page"
import { ActivityPageSkeleton } from "@features/sites/components/skeletons"
import { statsSearch } from "@features/sites/lib/search"

export const Route = createFileRoute(
  "/_authed/$slug/$siteId/_dashboard/activity"
)({
  pendingComponent: ActivityPageSkeleton,
  loaderDeps: ({ search }) => statsSearch(search),
  loader: ({ context, params, deps }) => {
    const { range, filters } = statsQueryFromSearch(deps)
    void context.queryClient
      .infiniteQuery(
        activityQueryOptions(
          params.slug,
          params.siteId,
          "all",
          range,
          filters
        )
      )
      .catch(() => undefined)
  },
  component: ActivityPage,
})
