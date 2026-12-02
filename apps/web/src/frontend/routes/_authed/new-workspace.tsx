import { createFileRoute } from "@tanstack/react-router"

import { pendingScreen } from "@components/pending-screen"

import { workspacesQueryOptions } from "@features/workspaces/api"
import { CreateWorkspacePage } from "@features/workspaces/components/new-workspace-page"

export const Route = createFileRoute("/_authed/new-workspace")({
  pendingComponent: pendingScreen("Loading…"),
  loader: async ({ context }) => {
    await context.queryClient.query({
      ...workspacesQueryOptions(),
      staleTime: "static",
    })
  },
  component: CreateWorkspacePage,
})
