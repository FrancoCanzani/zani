import type { ReactNode } from "react"
import { useSuspenseQuery } from "@tanstack/react-query"
import {
  Link,
  useLocation,
  useNavigate,
  useRouter,
} from "@tanstack/react-router"
import { CheckIcon } from "lucide-react"

import { Button } from "@components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@components/ui/dropdown-menu"

import { sitesQueryOptions } from "../api"

export function SiteSwitcher({
  slug,
  domain,
  children,
}: {
  slug: string
  domain: string
  children?: ReactNode
}) {
  const navigate = useNavigate()
  const router = useRouter()
  const location = useLocation()
  const { data } = useSuspenseQuery(sitesQueryOptions(slug))
  const sites = data.sites
    .filter((site) => site.revokedAt === null || site.domain === domain)
    .sort((a, b) => a.domain.localeCompare(b.domain))

  function hrefFor(nextDomain: string) {
    const parts = location.pathname.split("/")
    parts[2] = nextDomain
    const params = new URLSearchParams(location.searchStr)
    params.delete("goal")
    params.delete("goal_op")
    params.delete("funnel")
    const search = params.toString()
    return `${parts.join("/")}${search ? `?${search}` : ""}`
  }

  function switchTo(nextDomain: string) {
    if (nextDomain === domain) return
    void navigate({ href: hrefFor(nextDomain) })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="toolbar"
          className="max-w-full font-semibold"
        >
          <span className="truncate" title={domain}>
            {domain}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="max-h-80 w-auto min-w-36 overflow-y-auto"
      >
        {sites.map((site) => (
          <DropdownMenuItem
            key={site.id}
            onPointerEnter={() => {
              if (site.domain === domain) return
              void router.preloadRoute({ to: hrefFor(site.domain) })
            }}
            onSelect={() => switchTo(site.domain)}
          >
            <span className="min-w-0 flex-1 truncate">{site.domain}</span>
            {site.domain === domain ? <CheckIcon className="size-3.5" /> : null}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/$slug" params={{ slug }}>
            All sites
          </Link>
        </DropdownMenuItem>
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
