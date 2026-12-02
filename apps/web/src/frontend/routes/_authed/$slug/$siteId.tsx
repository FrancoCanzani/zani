import { Outlet, createFileRoute, notFound, redirect } from "@tanstack/react-router"

import { NotFoundScreen } from "@components/not-found-screen"

import { pathWithSegment } from "@features/workspaces/lib/workspace-path"
import { matchSite, sitesQueryOptions } from "@features/sites/api"

export const Route = createFileRoute("/_authed/$slug/$siteId")({
  notFoundComponent: NotFoundScreen,
  loader: async ({ context, params, location }) => {
    const loadSites = () =>
      context.queryClient.query({
        ...sitesQueryOptions(params.slug),
        staleTime: "static",
      })

    let { sites } = await loadSites()
    let site = matchSite(sites, params.siteId)
    if (!site) {
      context.queryClient.removeQueries({
        queryKey: sitesQueryOptions(params.slug).queryKey,
      })
      ;({ sites } = await loadSites())
      site = matchSite(sites, params.siteId)
    }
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
