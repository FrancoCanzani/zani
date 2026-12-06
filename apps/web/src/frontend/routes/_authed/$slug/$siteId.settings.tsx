import { createFileRoute, notFound } from "@tanstack/react-router"

import { NotFoundScreen } from "@components/not-found-screen"

import {
  conversionDefinitionsQueryOptions,
  matchSite,
  siteFunnelsQueryOptions,
  sitePropertiesQueryOptions,
  sitesQueryOptions,
} from "@features/sites/api"
import { SiteSettingsPage } from "@features/sites/components/site-settings-page"
import { SiteSettingsPageSkeleton } from "@features/sites/components/skeletons"
import { workspaceQueryOptions } from "@features/workspaces/api"

export const Route = createFileRoute("/_authed/$slug/$siteId/settings")({
  pendingComponent: SiteSettingsPageSkeleton,
  notFoundComponent: NotFoundScreen,
  loader: async ({ context, params }) => {
    const sitesData = await context.queryClient.query({
      ...sitesQueryOptions(params.slug),
      staleTime: "static",
    })
    if (!matchSite(sitesData.sites, params.siteId)) {
      throw notFound()
    }
    await context.queryClient.query({
      ...workspaceQueryOptions(params.slug),
      staleTime: "static",
    })
    const swallow = () => undefined
    void context.queryClient
      .query(conversionDefinitionsQueryOptions(params.slug, params.siteId))
      .catch(swallow)
    void context.queryClient
      .query(siteFunnelsQueryOptions(params.slug, params.siteId))
      .catch(swallow)
    void context.queryClient
      .query(sitePropertiesQueryOptions(params.slug, params.siteId))
      .catch(swallow)
  },
  component: SiteSettingsPage,
})
