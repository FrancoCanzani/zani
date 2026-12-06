import { useSuspenseQuery } from "@tanstack/react-query"
import { Link, useLocation, useNavigate, useRouter } from "@tanstack/react-router"
import { CheckIcon, ChevronDownIcon } from "lucide-react"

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
}: {
  slug: string
  domain: string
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
        <button
          type="button"
          className="flex min-w-0 items-center gap-1 rounded-md text-lg font-medium tracking-tight hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <span className="truncate">{domain}</span>
          <ChevronDownIcon className="size-3.5 shrink-0 opacity-60" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="max-h-80 w-auto min-w-36 overflow-y-auto p-1 text-xs"
      >
        {sites.map((site) => (
          <DropdownMenuItem
            key={site.id}
            className="rounded-md py-1 pr-2 pl-1.5 text-xs"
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
        <DropdownMenuItem asChild className="rounded-md py-1 pr-2 pl-1.5 text-xs">
          <Link to="/$slug" params={{ slug }}>
            All sites
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
