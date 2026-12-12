import {
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query"
import {
  Link,
  Outlet,
  notFound,
  useMatchRoute,
  useNavigate,
} from "@tanstack/react-router"
import { useEffect } from "react"
import { toast } from "sonner"

import { HeaderBlurMask } from "@components/layout/header-blur-mask"
import { Button } from "@components/ui/button"
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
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
  const { slug, siteId, search, range, filters, timeZone, patchSearch } =
    useSiteSearch()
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
    ...siteStatsQueryOptions(slug, siteId, undefined, range, filters),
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
  const dummyBusy = simulate.isPending || purge.isPending

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="sticky top-0 z-20 -mx-4 px-4 pt-4 sm:-mx-6 sm:px-6">
        <HeaderBlurMask />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <h1 className="-mx-2 min-w-0">
              <SiteSwitcher slug={slug} domain={site.domain}>
                {import.meta.env.DEV && !revoked && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      disabled={dummyBusy}
                      onSelect={() => simulate.mutate()}
                    >
                      {simulate.isPending ? "Simulating…" : "Simulate traffic"}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      variant="destructive"
                      disabled={dummyBusy}
                      onSelect={() => purge.mutate()}
                    >
                      {purge.isPending ? "Purging…" : "Purge dummy data"}
                    </DropdownMenuItem>
                  </>
                )}
              </SiteSwitcher>
            </h1>
            {hasDashboard && (
              <LivePill
                slug={slug}
                siteId={siteId}
                active={search.live}
                onToggle={toggleLive}
              />
            )}
          </div>
          {hasDashboard && (
            <Toolbar
              slug={slug}
              siteId={siteId}
              search={search}
              range={range}
              timeZone={timeZone}
              patchSearch={patchSearch}
            />
          )}
        </div>
        {hasDashboard && (
          <FilterChipRow
            slug={slug}
            siteId={siteId}
            search={search}
            patchSearch={patchSearch}
            goalLabel={
              totals.data?.goals?.find((row) => row.id === search.goal)?.label
            }
          />
        )}
      </div>

      {revoked ? (
        <p className="mt-4 text-sm text-muted-foreground">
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
          After publishing the tracking script, visit {domain}. This page
          updates automatically.
        </p>
      </div>
      {import.meta.env.DEV && domain === "localhost" ? (
        <Button asChild variant="outline" className="mt-6">
          <a href="http://localhost:5180" target="_blank" rel="noreferrer">
            Open demo
          </a>
        </Button>
      ) : null}
      {canManage ? (
        <Button asChild className="mt-5">
          <Link
            to="/$slug/$siteId/settings"
            params={{ slug, siteId }}
            hash="install"
          >
            View installation instructions
          </Link>
        </Button>
      ) : (
        <p className="mt-6 text-sm text-muted-foreground">
          Ask an owner or admin to check the installation.
        </p>
      )}
    </section>
  )
}
