import { createFileRoute } from "@tanstack/react-router"

import { preloadSiteStats } from "@features/sites/api"
import { statsSearch } from "@features/sites/lib/search"
import { SitePage } from "@features/sites/components/site-page"

export const Route = createFileRoute(
  "/_authed/$slug/$siteId/_dashboard/"
)({
  loaderDeps: ({ search }) => ({ ...statsSearch(search), live: search.live }),
  loader: async ({ context, params, deps: { live, ...search } }) => {
    if (live) return
    await preloadSiteStats(
      context.queryClient,
      params.slug,
      params.siteId,
      search
    )
  },
  component: SitePage,
})
