import { createFileRoute } from "@tanstack/react-router"

import { siteAiQueryOptions, statsQueryFromSearch } from "@features/sites/api"
import { AiPage } from "@features/sites/components/ai-page"
import { AiPageSkeleton } from "@features/sites/components/skeletons"
import { statsSearch } from "@features/sites/lib/search"

export const Route = createFileRoute(
  "/_authed/$slug/$siteId/_dashboard/ai"
)({
  pendingComponent: AiPageSkeleton,
  loaderDeps: ({ search }) => statsSearch(search),
  loader: ({ context, params, deps }) => {
    const { range } = statsQueryFromSearch(deps)
    void context.queryClient
      .query(
        siteAiQueryOptions(params.slug, params.siteId, range, deps.goal)
      )
      .catch(() => undefined)
  },
  component: AiPage,
})
