import { createFileRoute } from "@tanstack/react-router"

import { prefetchSiteStats } from "@features/sites/api"
import { SitePage } from "@features/sites/components/site-page"
import { statsSearch } from "@features/sites/lib/search"

export const Route = createFileRoute(
  "/_authed/$slug/$siteId/_dashboard/"
)({
  loaderDeps: ({ search }) => ({
    ...statsSearch(search),
    compare: search.compare,
    compareFrom: search.compareFrom,
    compareTo: search.compareTo,
    live: search.live,
  }),
  loader: ({ context, params, deps: { live, ...search }, cause }) => {
    if (live) return
    prefetchSiteStats(context.queryClient, params.slug, params.siteId, search, {
      includeBreakdowns: cause !== "preload",
    })
  },
  component: SitePage,
})
