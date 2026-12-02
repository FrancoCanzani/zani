import { getRouteApi } from "@tanstack/react-router"

import { NewWorkspacePage } from "@features/workspaces/components/new-workspace-page"
import { needsDisplayName } from "@lib/auth/profile"

import { CompleteNamePage } from "./complete-name-page"

const routeApi = getRouteApi("/_authed")

export function WelcomePage() {
  const { session } = routeApi.useRouteContext()
  if (needsDisplayName(session.user)) return <CompleteNamePage />
  return (
    <NewWorkspacePage
      title="Name your workspace"
      description="Sites and the people who can see them live here."
      onboarding
    />
  )
}
