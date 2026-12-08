import {
  useQuery,
  useQueryClient,
  useSuspenseInfiniteQuery,
} from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { BadgeCheckIcon, DownloadIcon, PlayIcon } from "lucide-react"
import { Suspense, useCallback, useState } from "react"

import { Segmented } from "@components/segmented"
import { Button } from "@components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@components/ui/sheet"
import { Skeleton } from "@components/ui/skeleton"
import { cn, formatRelative } from "@lib/utils"

import {
  activityQueryOptions,
  activityTypes,
  sessionDetailQueryOptions,
  type ActivityItem,
  type ActivityType,
  type StatsFilters,
  type StatsRange,
} from "../api"
import { downloadCsv } from "../lib/csv"
import { dimensionLabel } from "../lib/dimension-labels"
import { formatDurationMs, type FilterKey } from "../lib/search"
import { DimensionIcon } from "./dimension-icon"
import { ActivityFeedSkeleton } from "./skeletons"

const typeLabels: Record<ActivityType, string> = {
  all: "All",
  pageviews: "Pageviews",
  signups: "Signups",
}

function sourceName(source: string) {
  return dimensionLabel("source", source)
}

function ActorTag({
  actorType,
  actorProvider,
  actorVerified,
}: {
  actorType: string
  actorProvider: string
  actorVerified: boolean
}) {
  if (!actorType || actorType === "human") return null
  const label = actorProvider
    ? `${dimensionLabel("actor_provider", actorProvider)} · ${dimensionLabel("actor_type", actorType)}`
    : dimensionLabel("actor_type", actorType)
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[11px] font-normal text-muted-foreground">
      {label}
      {actorVerified ? (
        <BadgeCheckIcon aria-label="Verified" className="size-3 text-emerald-600" />
      ) : null}
    </span>
  )
}

function ItemBody({ item }: { item: ActivityItem }) {
  switch (item.kind) {
    case "pageview":
    case "event": {
      const place = [
        item.country ? dimensionLabel("country", item.country) : "",
        item.browser,
      ].filter(Boolean)
      return (
        <>
          <span className="flex min-w-0 items-center gap-1.5">
            {item.kind === "event" ? (
              <span className="truncate font-medium">{item.name}</span>
            ) : null}
            <span className="truncate font-mono">
              {item.kind === "event" ? `on ${item.path}` : item.path}
            </span>
            <ActorTag
              actorType={item.actorType}
              actorProvider={item.actorProvider}
              actorVerified={item.actorVerified}
            />
          </span>
          <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
            <DimensionIcon dimension="source" value={item.source} />
            <span className="truncate">
              from {item.referrer || sourceName(item.source)}
              {place.length > 0 ? ` · ${place.join(" · ")}` : ""}
            </span>
          </span>
        </>
      )
    }
    case "signup":
      return (
        <>
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-medium">
              New signup from {sourceName(item.lastSource)}
              {item.firstSource !== item.lastSource ? (
                <span className="font-normal text-muted-foreground">
                  {" "}
                  (first touch: {sourceName(item.firstSource)})
                </span>
              ) : null}
            </span>
            <ActorTag
              actorType={item.actorType}
              actorProvider={item.actorProvider}
              actorVerified={item.actorVerified}
            />
          </span>
          <span className="truncate text-muted-foreground">
            Landed on <span className="font-mono">{item.landing || "/"}</span>
            {item.country
              ? ` · ${dimensionLabel("country", item.country)}`
              : ""}
          </span>
        </>
      )
    default: {
      const exhaustive: never = item
      return exhaustive
    }
  }
}

function SessionDrawer({
  slug,
  siteId,
  sessionId,
  onClose,
  onFilter,
}: {
  slug: string
  siteId: string
  sessionId: string | null
  onClose: () => void
  onFilter: (key: FilterKey, value: string) => void
}) {
  const detail = useQuery({
    ...sessionDetailQueryOptions(slug, siteId, sessionId ?? ""),
    enabled: Boolean(sessionId),
  })
  const session = detail.data?.session
  const visitor = detail.data?.visitor
  const events = detail.data?.events ?? []

  return (
    <Sheet open={sessionId !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            Session
            {session ? (
              <ActorTag
                actorType={session.actorType}
                actorProvider={session.actorProvider}
                actorVerified={session.actorVerified}
              />
            ) : null}
          </SheetTitle>
          <SheetDescription>
            {session
              ? `${new Date(session.startedAt).toLocaleString()} · ${formatDurationMs(session.durationMs)}`
              : "Loading session timeline…"}
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-5 px-4 pb-8">
          {detail.isPending ? (
            <div className="space-y-2">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          ) : detail.isError || !session ? (
            <p className="text-sm text-muted-foreground">
              Could not load this session.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {session.recordingId ? (
                  <Button asChild size="xs">
                    <Link
                      to="/$slug/$siteId/replay"
                      params={{ slug, siteId }}
                      search={{ recordingId: session.recordingId }}
                    >
                      <PlayIcon data-icon="inline-start" />
                      Watch replay
                    </Link>
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => {
                    onFilter("path", session.entryPath)
                    onClose()
                  }}
                >
                  Filter by {session.entryPath}
                </Button>
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-lg border border-border/60 bg-muted/25 p-3 text-xs">
                <div>
                  <dt className="text-muted-foreground">Source</dt>
                  <dd className="mt-0.5 font-medium">
                    {sourceName(session.source)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Location</dt>
                  <dd className="mt-0.5 font-medium">
                    {[
                      session.city,
                      session.country
                        ? dimensionLabel("country", session.country)
                        : "",
                    ]
                      .filter(Boolean)
                      .join(", ") || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Device</dt>
                  <dd className="mt-0.5 font-medium">
                    {[session.device, session.browser, session.os]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">First touch</dt>
                  <dd className="mt-0.5 font-medium">
                    {visitor ? sourceName(visitor.firstSource) : "—"}
                  </dd>
                </div>
                {visitor?.email || visitor?.userId ? (
                  <div className="col-span-2">
                    <dt className="text-muted-foreground">Visitor</dt>
                    <dd className="mt-0.5 truncate font-mono">
                      {visitor.email || visitor.userId}
                    </dd>
                  </div>
                ) : null}
              </dl>

              <div>
                <h3 className="text-xs font-medium text-muted-foreground">
                  Timeline ({events.length})
                </h3>
                <ol className="mt-2 divide-y divide-border/50">
                  {events.map((event) => (
                    <li
                      key={event.id}
                      className="flex items-center gap-3 py-2 text-xs"
                    >
                      <span
                        className={cn(
                          "shrink-0 rounded px-1.5 py-0.5 font-mono text-[11px]",
                          event.name === "pageview"
                            ? "bg-muted text-muted-foreground"
                            : "bg-foreground text-background"
                        )}
                      >
                        {event.name}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-mono">
                        {event.path}
                      </span>
                      <time
                        dateTime={new Date(event.at).toISOString()}
                        className="shrink-0 font-mono text-muted-foreground tabular-nums"
                      >
                        {new Date(event.at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                          second: "2-digit",
                        })}
                      </time>
                    </li>
                  ))}
                </ol>
              </div>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}

function FeedList({
  slug,
  siteId,
  type,
  range,
  filters,
  live,
  framed,
  now,
  onInspect,
}: {
  slug: string
  siteId: string
  type: ActivityType
  framed: boolean
  range: StatsRange
  filters: StatsFilters
  live: boolean
  now: number
  onInspect: (sessionId: string) => void
}) {
  const { data, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useSuspenseInfiniteQuery(
      activityQueryOptions(slug, siteId, type, range, filters)
    )
  const items = data.pages.flatMap((page) => page.items)

  const sentinel = useCallback(
    (node: HTMLDivElement | null) => {
      if (!node || !hasNextPage || isFetchingNextPage) return
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry?.isIntersecting) void fetchNextPage()
        },
        { rootMargin: "320px" }
      )
      observer.observe(node)
      return () => observer.disconnect()
    },
    [hasNextPage, isFetchingNextPage, fetchNextPage]
  )

  if (items.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
        {live
          ? "Nothing in the last 30 minutes. Pageviews and signups show up here as they happen."
          : "Nothing in this range."}
      </p>
    )
  }

  return (
    <div
      className={cn(
        framed && "max-h-[480px] overflow-y-auto",
        framed &&
          hasNextPage &&
          "[mask-image:linear-gradient(to_bottom,black_calc(100%-6rem),transparent)]"
      )}
    >
      <ul className={cn(framed ? "divide-y divide-border/60" : "-mx-2")}>
        {items.map((item) => (
          <li key={`${item.kind}:${item.id}`}>
            <button
              type="button"
              disabled={!item.sessionId}
              onClick={() => item.sessionId && onInspect(item.sessionId)}
              className="flex w-full items-center gap-3 rounded-md px-2 py-2.5 text-left text-[13px] transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-default disabled:hover:bg-transparent"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <ItemBody item={item} />
              </span>
              {item.recordingId ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                  <PlayIcon className="size-2.5 fill-current" />
                  Replay
                </span>
              ) : null}
              <time
                dateTime={new Date(item.at).toISOString()}
                title={new Date(item.at).toLocaleString()}
                className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums"
              >
                {formatRelative(item.at, now)}
              </time>
            </button>
          </li>
        ))}
      </ul>
      {hasNextPage ? <div ref={sentinel} className="h-40" /> : null}
      {framed ? null : (
        <div
          aria-hidden
          className="pointer-events-none fixed inset-x-0 bottom-0 z-20 h-16 bg-gradient-to-t from-background/70 to-transparent"
        />
      )}
    </div>
  )
}

export function ActivityFeed(props: {
  slug: string
  siteId: string
  range: StatsRange
  filters: StatsFilters
  live: boolean
  framed: boolean
  now: number
  onSelect: (key: FilterKey, value: string) => void
}) {
  const queryClient = useQueryClient()
  const [type, setType] = useState<ActivityType>("all")
  const [sessionId, setSessionId] = useState<string | null>(null)

  function exportCsv() {
    const cached = queryClient.getQueryData(
      activityQueryOptions(
        props.slug,
        props.siteId,
        type,
        props.range,
        props.filters
      ).queryKey
    )
    const items = cached?.pages.flatMap((page) => page.items) ?? []
    if (items.length === 0) return
    downloadCsv(
      `${props.siteId}-activity.csv`,
      ["timestamp", "kind", "event", "path", "source", "country", "actor_type", "actor_provider"],
      items.map((item) =>
        item.kind === "signup"
          ? [
              new Date(item.at).toISOString(),
              item.kind,
              "signup",
              item.landing,
              item.lastSource,
              item.country,
              item.actorType,
              item.actorProvider,
            ]
          : [
              new Date(item.at).toISOString(),
              item.kind,
              item.name,
              item.path,
              item.source,
              item.country,
              item.actorType,
              item.actorProvider,
            ]
      )
    )
  }

  return (
    <section
      className={cn(
        "flex min-w-0 flex-col gap-3",
        props.framed && "rounded-2xl border border-border bg-card p-4 shadow-card"
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[15px] font-normal tracking-tight">Activity</h2>
        <div className="flex items-center gap-2">
          <Segmented
            label="Activity type"
            options={activityTypes}
            value={type}
            labels={typeLabels}
            onChange={setType}
            onHover={(next) => {
              void queryClient
                .infiniteQuery(
                  activityQueryOptions(
                    props.slug,
                    props.siteId,
                    next,
                    props.range,
                    props.filters
                  )
                )
                .catch(() => undefined)
            }}
          />
          {!props.framed ? (
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={exportCsv}
            >
              <DownloadIcon data-icon="inline-start" />
              CSV
            </Button>
          ) : null}
        </div>
      </div>
      <Suspense fallback={<ActivityFeedSkeleton rows={props.framed ? 6 : 8} />}>
        <FeedList
          slug={props.slug}
          siteId={props.siteId}
          type={type}
          range={props.range}
          filters={props.filters}
          live={props.live}
          framed={props.framed}
          now={props.now}
          onInspect={setSessionId}
        />
      </Suspense>
      <SessionDrawer
        slug={props.slug}
        siteId={props.siteId}
        sessionId={sessionId}
        onClose={() => setSessionId(null)}
        onFilter={props.onSelect}
      />
    </section>
  )
}
