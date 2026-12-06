import { useSuspenseQuery } from "@tanstack/react-query"
import { Link, useLocation, useNavigate } from "@tanstack/react-router"
import { ArrowUpRightIcon, CheckIcon, ChevronDownIcon } from "lucide-react"
import { startTransition } from "react"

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
  const location = useLocation()
  const { data } = useSuspenseQuery(sitesQueryOptions(slug))
  const sites = data.sites
    .filter((site) => site.revokedAt === null || site.domain === domain)
    .sort((a, b) => a.domain.localeCompare(b.domain))
  const openHref =
    import.meta.env.DEV && domain === "localhost"
      ? "http://localhost:5180"
      : `https://${domain}`

  function switchTo(nextDomain: string) {
    if (nextDomain === domain) return
    const parts = location.pathname.split("/")
    parts[2] = nextDomain
    const params = new URLSearchParams(location.searchStr)
    params.delete("goal")
    params.delete("goal_op")
    params.delete("funnel")
    const search = params.toString()
    startTransition(() => {
      void navigate({
        href: `${parts.join("/")}${search ? `?${search}` : ""}`,
      })
    })
  }

  return (
    <div className="flex min-w-0 items-center gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex min-w-0 items-center gap-1 rounded-md text-lg font-medium tracking-tight hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span className="truncate">{domain}</span>
            <ChevronDownIcon className="size-4 shrink-0 opacity-60" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-80 w-56 overflow-y-auto">
          {sites.map((site) => (
            <DropdownMenuItem
              key={site.id}
              onSelect={() => switchTo(site.domain)}
            >
              <span className="min-w-0 flex-1 truncate">{site.domain}</span>
              {site.domain === domain ? <CheckIcon /> : null}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to="/$slug" params={{ slug }}>
              All sites
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <a
        href={openHref}
        target="_blank"
        rel="noreferrer"
        aria-label={`Open ${domain}`}
        className="text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowUpRightIcon className="size-4" />
      </a>
    </div>
  )
}
