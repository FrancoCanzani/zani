import {
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query"
import { Outlet, notFound, useMatchRoute, useNavigate } from "@tanstack/react-router"
import { ChevronDownIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { cn } from "cn"

import { HeaderBlurMask } from "@components/layout/header-blur-mask"
import { Button } from "@components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@components/ui/dropdown-menu"
import { workspaceQueryOptions } from "@features/workspaces/api"
import {
  canManageBusiness,
  parseWorkspaceRole,
} from "@features/workspaces/lib/role"

import {
  matchSite,
  purgeSiteData,
  simulateSiteViews,
  siteSetupQueryOptions,
  sitesQueryOptions,
  siteStatsQueryOptions,
} from "../api"
import { LivePill } from "./live-dashboard"
import { SiteNav } from "./site-nav"
import { SiteSwitcher } from "./site-switcher"
import { FilterChipRow, Toolbar } from "./toolbar"
import { useSiteSearch } from "../lib/use-site-search"

export function SiteLayout() {
  const {
    slug,
    siteId,
    search,
    range,
    filters,
    timeZone,
    patchSearch,
  } = useSiteSearch()
  const navigate = useNavigate()
  const matchRoute = useMatchRoute()
  const queryClient = useQueryClient()

  const { data: sitesData } = useSuspenseQuery(sitesQueryOptions(slug))
  const site = matchSite(sitesData.sites, siteId)
  if (!site) throw notFound()

  const { data: workspaceData } = useSuspenseQuery(workspaceQueryOptions(slug))
  const role = parseWorkspaceRole(workspaceData.workspace.role)
  const canManage = role !== null && canManageBusiness(role)

  const onTraffic = Boolean(
    matchRoute({
      to: "/$slug/$siteId",
      params: { slug, siteId },
      fuzzy: false,
      includeSearch: false,
    })
  )
  const totals = useQuery({
    ...siteStatsQueryOptions(
      slug,
      siteId,
      undefined,
      range,
      filters
    ),
    enabled: onTraffic || Boolean(search.goal),
  })
  const revoked = site.revokedAt !== null
  const noEvents = totals.data?.hasEvents === false
  const hasDashboard = !revoked && !noEvents

  function toggleLive() {
    void navigate({
      to: "/$slug/$siteId",
      params: { slug, siteId },
      search: (prev) => ({ ...prev, live: !search.live }),
      resetScroll: false,
    })
  }

  async function refreshSite() {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["site-stats", slug, siteId],
      }),
      queryClient.invalidateQueries({
        queryKey: ["site-ai", slug, siteId],
      }),
      queryClient.invalidateQueries({
        queryKey: ["site-conversions", slug, siteId],
      }),
      queryClient.invalidateQueries({
        queryKey: ["activity", slug, siteId],
      }),
      queryClient.invalidateQueries({
        queryKey: ["site-setup", slug, siteId],
      }),
      queryClient.invalidateQueries({ queryKey: ["sites-summary", slug] }),
    ])
  }

  const simulate = useMutation({
    mutationFn: () => simulateSiteViews(slug, siteId),
    onSuccess: async (result) => {
      toast.success(
        `Simulated ${result.inserted.toLocaleString()} events and ${result.signups} signups`
      )
      await refreshSite()
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })
  const purge = useMutation({
    mutationFn: () => purgeSiteData(slug, siteId),
    onSuccess: async () => {
      toast.success("Dummy data removed")
      await refreshSite()
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })
  const [dummyOpen, setDummyOpen] = useState(false)
  const dummyBusy = simulate.isPending || purge.isPending

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5">
      <div className="sticky top-0 z-20 -mx-4 px-4 py-3 sm:-mx-6 sm:px-6">
        <HeaderBlurMask />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="min-w-0">
              <SiteSwitcher slug={slug} domain={site.domain} />
            </h1>
            {hasDashboard ? (
              <LivePill
                slug={slug}
                siteId={siteId}
                active={search.live}
                onToggle={toggleLive}
              />
            ) : null}
          </div>
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
            {hasDashboard ? (
              <Toolbar
                slug={slug}
                siteId={siteId}
                search={search}
                range={range}
                timeZone={timeZone}
                patchSearch={patchSearch}
              />
            ) : null}
            {import.meta.env.DEV ? (
              <DropdownMenu open={dummyOpen} onOpenChange={setDummyOpen}>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    className="gap-1.5"
                    disabled={dummyBusy || revoked}
                  >
                    {simulate.isPending
                      ? "Simulating…"
                      : purge.isPending
                        ? "Purging…"
                        : "Dummy data"}
                    <ChevronDownIcon
                      data-icon="inline-end"
                      className={cn(
                        "opacity-60 transition-transform",
                        dummyOpen && "rotate-180"
                      )}
                    />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-auto min-w-36 p-1 text-xs"
                >
                  <DropdownMenuItem
                    className="rounded-md py-1 pr-2 pl-1.5 text-xs"
                    disabled={dummyBusy}
                    onSelect={() => simulate.mutate()}
                  >
                    Simulate traffic
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="rounded-md py-1 pr-2 pl-1.5 text-xs"
                    variant="destructive"
                    disabled={dummyBusy}
                    onSelect={() => purge.mutate()}
                  >
                    Purge data
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        </div>
        {hasDashboard ? (
          <FilterChipRow
            slug={slug}
            siteId={siteId}
            search={search}
            patchSearch={patchSearch}
            goalLabel={
              totals.data?.goals?.find((row) => row.id === search.goal)?.label
            }
          />
        ) : null}
      </div>

      {revoked ? (
        <p className="text-sm text-muted-foreground">
          Collection is stopped. New pageviews are not recorded.
        </p>
      ) : null}

      {!noEvents ? (
        <Outlet />
      ) : revoked ? (
        <p className="text-sm text-muted-foreground">
          No pageviews were recorded.
        </p>
      ) : (
        <WaitingForViews
          domain={site.domain}
          canManage={canManage}
          slug={slug}
          siteId={siteId}
        />
      )}
      <SiteNav slug={slug} siteId={siteId} />
    </div>
  )
}

const waitPollMs = 4_000

function WaitingForViews({
  domain,
  canManage,
  slug,
  siteId,
}: {
  domain: string
  canManage: boolean
  slug: string
  siteId: string
}) {
  const queryClient = useQueryClient()
  const { data } = useQuery({
    ...siteSetupQueryOptions(slug, siteId),
    refetchInterval: (query) =>
      query.state.data?.setup.firstPageviewAt ? false : waitPollMs,
  })
  const installed = Boolean(data?.setup.firstPageviewAt)

  useEffect(() => {
    if (!installed) return
    void queryClient.invalidateQueries({
      queryKey: ["site-stats", slug, siteId],
    })
  }, [installed, queryClient, slug, siteId])

  return (
    <section className="flex flex-1 flex-col items-center justify-center px-6 pb-16 text-center">
      <div className="max-w-xs space-y-2">
        <h2 className="text-xl font-medium tracking-tight">
          Waiting for the first pageview
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Traffic from {domain} shows up here once the script is live.
        </p>
      </div>
      {import.meta.env.DEV && domain === "localhost" ? (
        <Button asChild variant="outline" className="mt-6">
          <a href="http://localhost:5180" target="_blank" rel="noreferrer">
            Open demo
          </a>
        </Button>
      ) : null}
      {canManage ? null : (
        <p className="mt-6 text-sm text-muted-foreground">
          Ask an owner to reconnect the script in Settings.
        </p>
      )}
    </section>
  )
}
