import { createFileRoute, redirect } from "@tanstack/react-router"

import { GuestHome } from "@features/home/components/guest-home"
import { resolveHomeSlug } from "@features/workspaces/lib/home"
import { needsDisplayName } from "@lib/auth/profile"

export const Route = createFileRoute("/")({
  beforeLoad: async ({ context }) => {
    if (!context.session) {
      return
    }

    if (needsDisplayName(context.session.user)) {
      throw redirect({ to: "/welcome" })
    }

    const slug = await resolveHomeSlug(context.queryClient)
    if (!slug) {
      throw redirect({ to: "/welcome" })
    }

    throw redirect({ to: "/$slug", params: { slug } })
  },
  component: GuestHome,
})
