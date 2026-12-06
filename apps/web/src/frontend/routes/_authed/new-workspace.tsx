import { createFileRoute } from "@tanstack/react-router"

import { WorkspacePendingSkeleton } from "@components/route-skeletons"

import { workspacesQueryOptions } from "@features/workspaces/api"
import { CreateWorkspacePage } from "@features/workspaces/components/new-workspace-page"

export const Route = createFileRoute("/_authed/new-workspace")({
  pendingComponent: WorkspacePendingSkeleton,
  loader: async ({ context }) => {
    await context.queryClient.query({
      ...workspacesQueryOptions(),
      staleTime: "static",
    })
  },
  component: CreateWorkspacePage,
})
