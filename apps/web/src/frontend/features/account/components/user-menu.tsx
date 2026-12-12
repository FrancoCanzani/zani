import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query"
import { Link, useRouter, useRouterState } from "@tanstack/react-router"
import { CheckIcon } from "lucide-react"

import { Button } from "@components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@components/ui/dropdown-menu"
import { workspaceSlugFromPath } from "@features/workspaces/lib/workspace-path"
import { workspacesQueryOptions } from "@features/workspaces/api"
import { authClient } from "@lib/auth/client"

type UserMenuProps = {
  name: string
  email: string
}

export function UserMenu({ name, email }: UserMenuProps) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const current = workspaceSlugFromPath(pathname)
  const { data } = useSuspenseQuery(workspacesQueryOptions())

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="toolbar"
          className="min-w-0 shrink text-muted-foreground"
        >
          <span className="truncate">{name || email}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="bottom" align="end" className="min-w-44">
        {data.workspaces.map((workspace) => (
          <DropdownMenuItem key={workspace.id} asChild>
            <Link to="/$slug" params={{ slug: workspace.slug }}>
              <span className="truncate">{workspace.name}</span>
              {workspace.slug === current ? (
                <CheckIcon className="ml-auto size-3.5" />
              ) : null}
            </Link>
          </DropdownMenuItem>
        ))}
        {current ? (
          <DropdownMenuItem asChild>
            <Link to="/$slug/settings" params={{ slug: current }}>
              Workspace settings
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem asChild>
          <Link to="/new-workspace">New workspace</Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/account">Account</Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          variant="destructive"
          onClick={() => {
            void authClient.signOut({
              fetchOptions: {
                onSuccess: async () => {
                  queryClient.clear()
                  await router.invalidate()
                  await router.navigate({ to: "/sign-in" })
                },
              },
            })
          }}
        >
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
