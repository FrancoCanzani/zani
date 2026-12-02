import { createFileRoute } from "@tanstack/react-router"

import {
  actorsAnalyticsQueryOptions,
  statsQueryFromSearch,
} from "@features/sites/api"
import { ActorsPage } from "@features/sites/components/actors-page"
import { statsSearch } from "@features/sites/lib/search"

export const Route = createFileRoute(
  "/_authed/$slug/$siteId/_dashboard/actors"
)({
  loaderDeps: ({ search }) => statsSearch(search),
  loader: async ({ context, params, deps }) => {
    const { range, filters } = statsQueryFromSearch(deps)
    await context.queryClient.query(
      actorsAnalyticsQueryOptions(params.slug, params.siteId, range, filters)
    )
  },
  component: ActorsPage,
})
