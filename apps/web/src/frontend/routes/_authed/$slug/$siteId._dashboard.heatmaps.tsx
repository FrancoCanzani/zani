import { createFileRoute } from "@tanstack/react-router"

import {
  heatmapPagesQueryOptions,
  statsQueryFromSearch,
} from "@features/sites/api"
import { HeatmapsPage } from "@features/sites/components/heatmaps-page"
import { statsSearch } from "@features/sites/lib/search"

export const Route = createFileRoute(
  "/_authed/$slug/$siteId/_dashboard/heatmaps"
)({
  loaderDeps: ({ search }) => statsSearch(search),
  loader: async ({ context, params, deps }) => {
    const { range, filters, includeSimulated } = statsQueryFromSearch(deps)
    await context.queryClient.query(
      heatmapPagesQueryOptions(
        params.slug,
        params.siteId,
        range,
        filters,
        includeSimulated
      )
    )
  },
  component: HeatmapsPage,
})
