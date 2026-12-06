import type { QueryClient } from "@tanstack/react-query"
import { createRootRouteWithContext } from "@tanstack/react-router"

import { NotFoundScreen } from "@components/not-found-screen"
import { AppBootSkeleton } from "@components/route-skeletons"
import { RootLayout } from "@components/root-layout"
import { authClient } from "@lib/auth/client"
import { sessionQueryOptions } from "@lib/auth/session"

import "@/globals.css"

type Session = NonNullable<
  Awaited<ReturnType<typeof authClient.getSession>>["data"]
>

export type RouterContext = {
  queryClient: QueryClient
  session: Session | null
}

export const Route = createRootRouteWithContext<RouterContext>()({
  beforeLoad: async ({ context }) => {
    const session = await context.queryClient.query({
      ...sessionQueryOptions,
      staleTime: "static",
    })
    return { session }
  },
  pendingComponent: AppBootSkeleton,
  notFoundComponent: NotFoundScreen,
  component: RootLayout,
})
