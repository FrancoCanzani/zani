import { getRouteApi } from "@tanstack/react-router"
import { useState } from "react"

import type { Workspace } from "@features/workspaces/api"
import { InviteMembersPage } from "@features/workspaces/components/invite-members-page"
import { NewWorkspacePage } from "@features/workspaces/components/new-workspace-page"
import { needsDisplayName } from "@lib/auth/profile"

import { CompleteNamePage } from "./complete-name-page"

const routeApi = getRouteApi("/_authed")

export function WelcomePage() {
  const { session } = routeApi.useRouteContext()
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  if (needsDisplayName(session.user)) return <CompleteNamePage />
  if (!workspace) {
    return (
      <NewWorkspacePage
        title="Name your workspace"
        description="Group your sites here. You can invite people later in settings."
        onboarding
        onCreated={setWorkspace}
      />
    )
  }
  return <InviteMembersPage workspace={workspace} />
}
