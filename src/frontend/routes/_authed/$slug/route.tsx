import { Outlet, createFileRoute, redirect } from "@tanstack/react-router"

import { pendingScreen } from "@components/pending-screen"

import { isUuid, pathWithSegment } from "@features/workspaces/lib/workspace-path"
import {
  workspaceQueryOptions,
  workspacesQueryOptions,
} from "@features/workspaces/api"
import { writeLastWorkspaceSlug } from "@features/workspaces/lib/last-workspace"

export const Route = createFileRoute("/_authed/$slug")({
  pendingComponent: pendingScreen("Loading…"),
  loader: async ({ context, params, location }) => {
    const opaque = isUuid(params.slug)
    const [workspaceData] = await Promise.all([
      context.queryClient.query({
        ...workspaceQueryOptions(params.slug),
        staleTime: opaque ? 0 : "static",
      }),
      context.queryClient.query({
        ...workspacesQueryOptions(),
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
