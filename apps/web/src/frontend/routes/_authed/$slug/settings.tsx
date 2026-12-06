import { createFileRoute } from "@tanstack/react-router"

import { NotFoundScreen } from "@components/not-found-screen"
import { WorkspaceSettingsSkeleton } from "@components/route-skeletons"

import {
  workspaceInvitesQueryOptions,
  workspaceMembersQueryOptions,
  workspaceQueryOptions,
} from "@features/workspaces/api"
import { WorkspaceSettingsPage } from "@features/workspaces/components/workspace-settings-page"
import { canInvite, parseWorkspaceRole } from "@features/workspaces/lib/role"

export const Route = createFileRoute("/_authed/$slug/settings")({
  pendingComponent: WorkspaceSettingsSkeleton,
  notFoundComponent: NotFoundScreen,
  loader: async ({ context, params }) => {
    const workspaceData = await context.queryClient.query({
      ...workspaceQueryOptions(params.slug),
      staleTime: "static",
    })
    const role = parseWorkspaceRole(workspaceData.workspace.role)
    void context.queryClient
      .query({
        ...workspaceMembersQueryOptions(params.slug),
        staleTime: "static",
      })
      .catch(() => undefined)
    if (role && canInvite(role)) {
      void context.queryClient
        .query({
          ...workspaceInvitesQueryOptions(params.slug),
          staleTime: "static",
        })
        .catch(() => undefined)
    }
  },
  component: WorkspaceSettingsPage,
})
