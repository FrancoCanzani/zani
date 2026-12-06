import {
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query"
import { Link, Outlet, useNavigate } from "@tanstack/react-router"
import { ChevronDownIcon } from "lucide-react"
import { startTransition, useEffect, useState } from "react"
import { toast } from "sonner"
import { cn } from "cn"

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
  purgeSiteData,
  simulateSiteViews,
  siteSetupQueryOptions,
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
    includeBots,
    timeZone,
    patchSearch,
  } = useSiteSearch()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const totals = useSuspenseQuery(
    siteStatsQueryOptions(
      slug,
      siteId,
      undefined,
      range,
      filters,
      includeBots
    )
  )
  const { data: workspaceData } = useSuspenseQuery(workspaceQueryOptions(slug))
  const role = parseWorkspaceRole(workspaceData.workspace.role)
  const canManage = role !== null && canManageBusiness(role)
  const site = totals.data.site
  const revoked = site.revokedAt !== null
  const hasDashboard = totals.data.hasEvents && !revoked

  function toggleLive() {
    startTransition(() => {
      void navigate({
        to: "/$slug/$siteId",
        params: { slug, siteId },
        search: (prev) => ({ ...prev, live: !search.live }),
        resetScroll: false,
      })
    })
  }

  async function refreshSite() {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["site-stats", slug, siteId],
      }),
      queryClient.invalidateQueries({
        queryKey: ["site-actors", slug, siteId],
      }),
      queryClient.invalidateQueries({
        queryKey: ["site-conversions", slug, siteId],
      }),
      queryClient.invalidateQueries({
        queryKey: ["activity", slug, siteId],
      }),
      queryClient.invalidateQueries({
        queryKey: ["heatmap-pages", slug, siteId],
      }),
      queryClient.invalidateQueries({
        queryKey: ["heatmap-clicks", slug, siteId],
      }),
      queryClient.invalidateQueries({
        queryKey: ["heatmap-scroll", slug, siteId],
      }),
      queryClient.invalidateQueries({
        queryKey: ["heatmap-attention", slug, siteId],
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
      <div className="sticky top-0 z-20 -mx-4 bg-background/90 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/75 sm:-mx-6 sm:px-6">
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
                <DropdownMenuContent align="end" className="min-w-40">
                  <DropdownMenuItem
                    disabled={dummyBusy}
                    onSelect={() => simulate.mutate()}
                  >
                    Simulate traffic
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    variant="destructive"
                    disabled={dummyBusy}
                    onSelect={() => purge.mutate()}
                  >
                    Purge data
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
            <Button asChild variant="outline" size="xs">
              <Link to="/$slug/$siteId/settings" params={{ slug, siteId }}>
                Settings
              </Link>
            </Button>
          </div>
        </div>
        {hasDashboard ? (
          <FilterChipRow
            slug={slug}
            siteId={siteId}
            search={search}
            patchSearch={patchSearch}
            goalLabel={
              totals.data.goals?.find((row) => row.id === search.goal)?.label
            }
          />
        ) : null}
      </div>

      {revoked ? (
        <p className="text-sm text-muted-foreground">
          Collection is stopped. New pageviews are not recorded.
        </p>
      ) : null}

      {totals.data.hasEvents ? (
        <>
          <Outlet />
          <SiteNav slug={slug} siteId={siteId} />
        </>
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
