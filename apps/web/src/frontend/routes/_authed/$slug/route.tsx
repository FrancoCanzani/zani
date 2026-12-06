import { Outlet, createFileRoute, redirect } from "@tanstack/react-router"

import { WorkspacePendingSkeleton } from "@components/route-skeletons"

import { isUuid, pathWithSegment } from "@features/workspaces/lib/workspace-path"
import {
  workspaceQueryOptions,
  workspacesQueryOptions,
} from "@features/workspaces/api"
import { writeLastWorkspaceSlug } from "@features/workspaces/lib/last-workspace"

export const Route = createFileRoute("/_authed/$slug")({
  pendingComponent: WorkspacePendingSkeleton,
  loader: async ({ context, params, location }) => {
    const opaque = isUuid(params.slug)
    const wsListOptions = workspacesQueryOptions()
    const wsOptions = workspaceQueryOptions(params.slug)

    if (!opaque && context.queryClient.getQueryData(wsOptions.queryKey) === undefined) {
      const listState = context.queryClient.getQueryState(wsListOptions.queryKey)
      const listData = context.queryClient.getQueryData(wsListOptions.queryKey)
      const cached =
        listState?.isInvalidated !== true
          ? listData?.workspaces.find((item) => item.slug === params.slug)
          : undefined
      if (cached) {
        context.queryClient.setQueryData(wsOptions.queryKey, {
          workspace: cached,
        })
      }
    }

    const [workspaceData] = await Promise.all([
      context.queryClient.query({
        ...wsOptions,
        staleTime: opaque ? 0 : "static",
      }),
      context.queryClient.query({
        ...wsListOptions,
        staleTime: opaque ? 0 : "static",
      }),
    ])
    const canonical = workspaceData.workspace.slug
    writeLastWorkspaceSlug(canonical)
    if (canonical !== params.slug) {
      throw redirect({
        href: pathWithSegment(location, 1, canonical),
        replace: true,
      })
    }
  },
  component: Outlet,
})
