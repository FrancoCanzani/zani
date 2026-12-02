import type { QueryClient } from "@tanstack/react-query"

import { workspacesQueryOptions } from "../api"
import { readLastWorkspaceSlug } from "./last-workspace"

export async function resolveHomeSlug(queryClient: QueryClient) {
  const options = workspacesQueryOptions()
  // static reads ignore invalidation, so an invalidated list must be fetched again.
  const invalidated =
    queryClient.getQueryState(options.queryKey)?.isInvalidated === true
  const { workspaces } = await queryClient.query({
    ...options,
    staleTime: invalidated ? 0 : "static",
  })
  const last = readLastWorkspaceSlug()
  const match = workspaces.find((workspace) => workspace.slug === last)
  return match?.slug ?? workspaces[0]?.slug ?? null
}
