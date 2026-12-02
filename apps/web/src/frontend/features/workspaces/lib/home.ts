import type { QueryClient } from "@tanstack/react-query"

import { workspacesQueryOptions } from "../api"
import { readLastWorkspaceSlug } from "./last-workspace"

export async function resolveHomeSlug(queryClient: QueryClient) {
  const { workspaces } = await queryClient.query({
    ...workspacesQueryOptions(),
    staleTime: "static",
  })
  const last = readLastWorkspaceSlug()
  const match = workspaces.find((workspace) => workspace.slug === last)
  return match?.slug ?? workspaces[0]?.slug ?? null
}
