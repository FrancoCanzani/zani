import { createFileRoute } from "@tanstack/react-router"

import { NotFoundScreen } from "@components/not-found-screen"

import {
  sitesQueryOptions,
  sitesSummaryQueryOptions,
} from "@features/sites/api"
import { SitesPage } from "@features/sites/components/sites-page"
import { SitesPageSkeleton } from "@features/sites/components/skeletons"

export const Route = createFileRoute("/_authed/$slug/")({
  pendingComponent: SitesPageSkeleton,
  notFoundComponent: NotFoundScreen,
  loader: ({ context, params }) => {
    void context.queryClient
      .query(sitesQueryOptions(params.slug))
      .catch(() => undefined)
    void context.queryClient
      .query(sitesSummaryQueryOptions(params.slug))
      .catch(() => undefined)
  },
  component: SitesPage,
})
