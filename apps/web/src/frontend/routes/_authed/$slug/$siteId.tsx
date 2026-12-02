import { Outlet, createFileRoute, notFound, redirect } from "@tanstack/react-router"

import { NotFoundScreen } from "@components/not-found-screen"

import { pathWithSegment } from "@features/workspaces/lib/workspace-path"
import { matchSite, sitesQueryOptions } from "@features/sites/api"

export const Route = createFileRoute("/_authed/$slug/$siteId")({
  notFoundComponent: NotFoundScreen,
  loader: async ({ context, params, location }) => {
    const options = sitesQueryOptions(params.slug)
    const invalidated =
      context.queryClient.getQueryState(options.queryKey)?.isInvalidated ===
      true
    const { sites } = await context.queryClient.query({
      ...options,
      staleTime: invalidated ? 0 : "static",
    })
    const site = matchSite(sites, params.siteId)
    if (!site) throw notFound()
    if (params.siteId === site.domain) return

    const index = location.pathname.split("/").indexOf(params.siteId)
    throw redirect({
      href: pathWithSegment(
        location,
        index === -1 ? 2 : index,
        site.domain
      ),
      replace: true,
    })
  },
  component: Outlet,
})
