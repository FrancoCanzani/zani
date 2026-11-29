import { createFileRoute, redirect } from "@tanstack/react-router"

import { AppShell } from "@components/layout/app-shell"
import { resolveHomeSlug } from "@features/workspaces/lib/home"
import { needsDisplayName } from "@lib/auth/profile"

export const Route = createFileRoute("/_authed")({
  beforeLoad: async ({ context, location }) => {
    if (!context.session) {
      throw redirect({
        to: "/sign-in",
        search: {
          redirect: location.href,
        },
      })
    }

    const onWelcome = location.pathname === "/welcome"
    if (needsDisplayName(context.session.user)) {
      if (!onWelcome) {
        throw redirect({ to: "/welcome" })
      }
      return { session: context.session }
    }

    const slug = await resolveHomeSlug(context.queryClient)
    if (!slug) {
      if (!onWelcome) {
        throw redirect({ to: "/welcome" })
      }
      return { session: context.session }
    }

    if (onWelcome) {
      throw redirect({ to: "/$slug", params: { slug } })
    }

    return { session: context.session }
  },
  component: AppShell,
})
