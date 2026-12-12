import { Outlet, getRouteApi, useRouterState } from "@tanstack/react-router"
import { cn } from "cn"

import { BrandMark } from "@components/brand-mark"
import { HeaderBlurMask } from "@components/layout/header-blur-mask"

import { UserMenu } from "@features/account/components/user-menu"
import { isSitePath } from "@features/workspaces/lib/workspace-path"

const routeApi = getRouteApi("/_authed")

export function AppShell() {
  const { session } = routeApi.useRouteContext()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const bare =
    !session || pathname === "/welcome" || pathname.startsWith("/invites/")
  const padForSiteNav = isSitePath(pathname)

  if (bare) {
    return <Outlet />
  }

  return (
    <div className="flex min-h-svh flex-col">
      <header
        className={cn(
          "h-14",
          padForSiteNav ? "bg-background" : "sticky top-0 z-20"
        )}
      >
        {padForSiteNav ? null : <HeaderBlurMask />}
        <div className="mx-auto flex h-full w-full max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
          <BrandMark to="/" className="shrink-0 text-3xl" />
          <div className="-mr-2 flex max-w-[50%] sm:max-w-48">
            <UserMenu name={session.user.name} email={session.user.email} />
          </div>
        </div>
      </header>
      <main
        className={cn(
          "mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 sm:px-6",
          padForSiteNav ? "pb-24" : "py-6"
        )}
      >
        <Outlet />
      </main>
    </div>
  )
}
