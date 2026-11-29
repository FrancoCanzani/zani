import { createFileRoute } from "@tanstack/react-router"

import { NewSitePage } from "@features/sites/components/new-site-page"

export const Route = createFileRoute("/_authed/$slug/new")({
  component: NewSitePage,
})
