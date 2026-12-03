import { useSuspenseQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { Suspense, type ReactNode } from "react"

import { Skeleton } from "@components/ui/skeleton"

import {
  actorsAnalyticsQueryOptions,
  changePercent,
  type ActorsAnalytics,
  type ConversionsAnalytics,
} from "../api"
import { useSiteSearch } from "../lib/use-site-search"
import { PageHeader } from "./page-header"

const actorLabels: Record<string, string> = {
  human: "Human",
  agent: "Agent",
  crawler: "Crawler",
  bot: "Bot",
  unknown: "Unknown",
}

function formatShare(value: number) {
  if (value <= 0) return "0%"
  if (value < 0.1) return `${(value * 100).toFixed(1)}%`
  return `${Math.round(value * 100)}%`
}

function formatDuration(ms: number | null) {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return "—"
  const seconds = Math.round(ms / 1000)
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes}m`
  return `${Math.round(minutes / 60)}h`
}

function formatNullable(value: number | null, digits = 0) {
  if (value == null || Number.isNaN(value)) return "—"
  if (digits > 0) return value.toFixed(digits)
  return Math.round(value).toLocaleString()
}

function Delta({ current, previous }: { current: number; previous: number }) {
  if (previous === 0 && current > 0) {
    return (
      <span className="font-mono text-[12px] tabular-nums text-muted-foreground">
        new
      </span>
    )
  }
  const delta = changePercent(current, previous)
  if (delta == null) return null
  return (
    <span
      className={`font-mono text-[12px] tabular-nums ${
        delta > 0
          ? "text-emerald-700"
          : delta < 0
            ? "text-red-700"
            : "text-muted-foreground"
      }`}
    >
      {delta > 0 ? "↑" : delta < 0 ? "↓" : ""}
      {Math.abs(delta)}%
    </span>
  )
}

function Section({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-[15px] font-medium tracking-tight">{title}</h2>
        {description ? (
          <p className="text-[13px] text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {children}
    </section>
  )
}

function pageviewsFor(
  overview: ActorsAnalytics["overview"],
  actorType: ActorsAnalytics["overview"][number]["actorType"]
) {
  return overview.find((row) => row.actorType === actorType)?.pageviews ?? 0
}

function previousPageviewsFor(
  overview: ActorsAnalytics["overview"],
  actorType: ActorsAnalytics["overview"][number]["actorType"]
) {
  return (
    overview.find((row) => row.actorType === actorType)?.previous.pageviews ?? 0
  )
}

function ActorsBody({
  data,
  slug,
  siteId,
}: {
  data: ActorsAnalytics
  slug: string
  siteId: string
}) {
  const empty = data.totals.events === 0

  if (empty) {
    return (
      <div className="rounded-xl border border-dashed border-border/80 px-4 py-10 text-center text-[13px] text-muted-foreground">
        No actor traffic in this range yet.
      </div>
    )
  }

  const humanPageviews = pageviewsFor(data.overview, "human")
  // Non-human = agent + crawler + bot (excludes unknown).
  const automatedPageviews =
    pageviewsFor(data.overview, "agent") +
    pageviewsFor(data.overview, "crawler") +
    pageviewsFor(data.overview, "bot")
  const previousHumanPageviews = previousPageviewsFor(data.overview, "human")
  const previousAutomatedPageviews =
    previousPageviewsFor(data.overview, "agent") +
    previousPageviewsFor(data.overview, "crawler") +
    previousPageviewsFor(data.overview, "bot")
  const classifiedPageviews = humanPageviews + automatedPageviews
  const nonHumanShare =
    classifiedPageviews > 0 ? automatedPageviews / classifiedPageviews : 0
  const previousClassified =
    previousHumanPageviews + previousAutomatedPageviews
  const previousNonHumanShare =
    previousClassified > 0
      ? previousAutomatedPageviews / previousClassified
      : 0

  return (
    <div className="space-y-8">
      <Section
        title="Agents vs humans"
        description="Non-human share uses pageviews classified as agent, crawler, or bot. Unknown is excluded from the percentage."
      >
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="rounded-xl border border-border/70 bg-background px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[12px] text-muted-foreground">Humans</div>
              <Delta
                current={humanPageviews}
                previous={previousHumanPageviews}
              />
            </div>
            <div className="mt-1 font-mono text-[18px] tabular-nums">
              {humanPageviews.toLocaleString()}
            </div>
            <div className="mt-1 text-[12px] text-muted-foreground">
              pageviews
            </div>
          </div>
          <div className="rounded-xl border border-border/70 bg-background px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[12px] text-muted-foreground">
                Agents & bots
              </div>
              <Delta
                current={automatedPageviews}
                previous={previousAutomatedPageviews}
              />
            </div>
            <div className="mt-1 font-mono text-[18px] tabular-nums">
              {automatedPageviews.toLocaleString()}
            </div>
            <div className="mt-1 text-[12px] text-muted-foreground">
              agent + crawler + bot pageviews
            </div>
          </div>
          <div className="rounded-xl border border-border/70 bg-background px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[12px] text-muted-foreground">
                Non-human share
              </div>
              <Delta
                current={Math.round(nonHumanShare * 1000)}
                previous={Math.round(previousNonHumanShare * 1000)}
              />
            </div>
            <div className="mt-1 font-mono text-[18px] tabular-nums">
              {formatShare(nonHumanShare)}
            </div>
            <div className="mt-1 text-[12px] text-muted-foreground">
              of classified pageviews
            </div>
          </div>
        </div>
      </Section>

      <Section
        title="Traffic by actor"
        description="Share is based on events. Unique visitors are only shown where durable visitor ids exist."
      >
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {data.overview.map((row) => (
            <div
              key={row.actorType}
              className="rounded-xl border border-border/70 bg-background px-3 py-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-[12px] text-muted-foreground">
                  {actorLabels[row.actorType] ?? row.actorType}
                </div>
                <Delta current={row.events} previous={row.previous.events} />
              </div>
              <div className="mt-1 font-mono text-[18px] tabular-nums">
                {row.events.toLocaleString()}
              </div>
              <div className="mt-1 space-y-0.5 text-[12px] text-muted-foreground">
                <div>{formatShare(row.share)} of events</div>
                <div>{row.pageviews.toLocaleString()} pageviews</div>
                <div>
                  {formatNullable(row.visitors)} visitors ·{" "}
                  {row.journeys.toLocaleString()} journeys
                </div>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section
        title="Providers"
        description="Detected actor providers. Visitors stay unavailable for crawler-only providers."
      >
        <div className="overflow-x-auto rounded-xl border border-border/70">
          <table className="w-full min-w-[40rem] text-left text-[13px]">
            <thead className="border-b border-border/70 text-[11px] text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Provider</th>
                <th className="px-3 py-2 font-medium">Events</th>
                <th className="px-3 py-2 font-medium">Pageviews</th>
                <th className="px-3 py-2 font-medium">Journeys</th>
                <th className="px-3 py-2 font-medium">Visitors</th>
                <th className="px-3 py-2 font-medium">Share</th>
                <th className="px-3 py-2 font-medium">Trend</th>
              </tr>
            </thead>
            <tbody>
              {data.providers.map((row) => (
                <tr
                  key={row.provider}
                  className="border-b border-border/50 last:border-0"
                >
                  <td className="px-3 py-2 font-medium">{row.provider}</td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {row.events.toLocaleString()}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {row.pageviews.toLocaleString()}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {row.journeys.toLocaleString()}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {formatNullable(row.visitors)}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {formatShare(row.share)}
                  </td>
                  <td className="px-3 py-2">
                    <Delta
                      current={row.events}
                      previous={row.previous.events}
                    />
                  </td>
                </tr>
              ))}
              {data.providers.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-3 py-6 text-center text-muted-foreground"
                  >
                    No provider signals in this range.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Human vs agent / crawler">
        <div className="overflow-x-auto rounded-xl border border-border/70">
          <table className="w-full min-w-[40rem] text-left text-[13px]">
            <thead className="border-b border-border/70 text-[11px] text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Metric</th>
                <th className="px-3 py-2 font-medium">Human</th>
                <th className="px-3 py-2 font-medium">Agent</th>
                <th className="px-3 py-2 font-medium">Crawler</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ["Pageviews", "pageviews"],
                  ["Journeys", "journeys"],
                  ["Pages per journey", "pagesPerJourney"],
                  ["Average duration", "averageDurationMs"],
                  ["Custom events", "customEvents"],
                  ["Conversions", "conversions"],
                ] as const
              ).map(([label, key]) => (
                <tr
                  key={key}
                  className="border-b border-border/50 last:border-0"
                >
                  <td className="px-3 py-2">{label}</td>
                  {(["human", "agent", "crawler"] as const).map((side) => {
                    const value = data.comparison[side][key]
                    let text = "—"
                    if (key === "averageDurationMs") {
                      text = formatDuration(
                        typeof value === "number" ? value : null
                      )
                    } else if (key === "pagesPerJourney") {
                      text = formatNullable(
                        typeof value === "number" ? value : null,
                        1
                      )
                    } else if (typeof value === "number") {
                      text = value.toLocaleString()
                    }
                    return (
                      <td
                        key={side}
                        className="px-3 py-2 font-mono tabular-nums"
                      >
                        {text}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section
        title="Pages"
        description="Human defaults stay on Traffic. This view compares actor pageviews on each path."
      >
        <div className="overflow-x-auto rounded-xl border border-border/70">
          <table className="w-full min-w-[48rem] text-left text-[13px]">
            <thead className="border-b border-border/70 text-[11px] text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Path</th>
                <th className="px-3 py-2 font-medium">Human</th>
                <th className="px-3 py-2 font-medium">Agent</th>
                <th className="px-3 py-2 font-medium">Crawler</th>
                <th className="px-3 py-2 font-medium">Unknown</th>
                <th className="px-3 py-2 font-medium">Journeys</th>
                <th className="px-3 py-2 font-medium">Top providers</th>
              </tr>
            </thead>
            <tbody>
              {data.pages.map((row) => (
                <tr
                  key={row.path}
                  className="border-b border-border/50 last:border-0"
                >
                  <td className="max-w-[16rem] truncate px-3 py-2 font-medium">
                    {row.path}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {row.humanPageviews.toLocaleString()}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {row.agentPageviews.toLocaleString()}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {row.crawlerPageviews.toLocaleString()}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {(
                      row.unknownPageviews + row.botPageviews
                    ).toLocaleString()}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {row.journeys.toLocaleString()}
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {row.providers
                      .map((item) => `${item.provider} (${item.pageviews})`)
                      .join(", ") || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section
        title="Journeys"
        description="Browser journeys, crawler visits, and server tasks. Duration is measured for browser-like sessions only."
      >
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="overflow-x-auto rounded-xl border border-border/70">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-border/70 text-[11px] text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Landing</th>
                  <th className="px-3 py-2 font-medium">Actor</th>
                  <th className="px-3 py-2 font-medium">Journeys</th>
                </tr>
              </thead>
              <tbody>
                {data.journeys.landings.map((row) => (
                  <tr
                    key={`${row.actorType}:${row.path}`}
                    className="border-b border-border/50 last:border-0"
                  >
                    <td className="max-w-[14rem] truncate px-3 py-2">
                      {row.path}
                    </td>
                    <td className="px-3 py-2">
                      {actorLabels[row.actorType] ?? row.actorType}
                    </td>
                    <td className="px-3 py-2 font-mono tabular-nums">
                      {row.journeys.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="overflow-x-auto rounded-xl border border-border/70">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-border/70 text-[11px] text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Exit</th>
                  <th className="px-3 py-2 font-medium">Actor</th>
                  <th className="px-3 py-2 font-medium">Journeys</th>
                </tr>
              </thead>
              <tbody>
                {data.journeys.exits.map((row) => (
                  <tr
                    key={`${row.actorType}:${row.path}`}
                    className="border-b border-border/50 last:border-0"
                  >
                    <td className="max-w-[14rem] truncate px-3 py-2">
                      {row.path}
                    </td>
                    <td className="px-3 py-2">
                      {actorLabels[row.actorType] ?? row.actorType}
                    </td>
                    <td className="px-3 py-2 font-mono tabular-nums">
                      {row.journeys.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-border/70">
          <table className="w-full min-w-[40rem] text-left text-[13px]">
            <thead className="border-b border-border/70 text-[11px] text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Kind</th>
                <th className="px-3 py-2 font-medium">Actor</th>
                <th className="px-3 py-2 font-medium">Journeys</th>
                <th className="px-3 py-2 font-medium">Pages / journey</th>
                <th className="px-3 py-2 font-medium">Avg duration</th>
                <th className="px-3 py-2 font-medium">Completed</th>
                <th className="px-3 py-2 font-medium">Abandoned</th>
              </tr>
            </thead>
            <tbody>
              {data.journeys.summaries.map((row) => (
                <tr
                  key={`${row.sessionKind}:${row.actorType}`}
                  className="border-b border-border/50 last:border-0"
                >
                  <td className="px-3 py-2 font-mono text-[12px]">
                    {row.sessionKind}
                  </td>
                  <td className="px-3 py-2">
                    {actorLabels[row.actorType] ?? row.actorType}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {row.journeys.toLocaleString()}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {formatNullable(row.pagesPerJourney, 1)}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {formatDuration(row.averageDurationMs)}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {formatNullable(row.completed)}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {formatNullable(row.abandoned)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="overflow-x-auto rounded-xl border border-border/70">
          <table className="w-full min-w-[36rem] text-left text-[13px]">
            <thead className="border-b border-border/70 text-[11px] text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Entry → exit</th>
                <th className="px-3 py-2 font-medium">Kind</th>
                <th className="px-3 py-2 font-medium">Actor</th>
                <th className="px-3 py-2 font-medium">Journeys</th>
              </tr>
            </thead>
            <tbody>
              {data.journeys.paths.map((row) => (
                <tr
                  key={`${row.sessionKind}:${row.actorType}:${row.entryPath}:${row.exitPath}`}
                  className="border-b border-border/50 last:border-0"
                >
                  <td className="px-3 py-2">
                    <span className="font-medium">{row.entryPath}</span>
                    <span className="text-muted-foreground"> → </span>
                    <span className="font-medium">{row.exitPath}</span>
                  </td>
                  <td className="px-3 py-2 font-mono text-[12px]">
                    {row.sessionKind}
                  </td>
                  <td className="px-3 py-2">
                    {actorLabels[row.actorType] ?? row.actorType}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {row.journeys.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <ConversionsSection
        data={data.conversions}
        slug={slug}
        siteId={siteId}
      />
    </div>
  )
}

function formatRate(value: number | null) {
  if (value == null || !Number.isFinite(value)) return "—"
  return `${(value * 100).toFixed(value < 0.1 ? 1 : 0)}%`
}

function ConversionsSection({
  data,
  slug,
  siteId,
}: {
  data: ConversionsAnalytics
  slug: string
  siteId: string
}) {
  if (!data.configured || !data.overview) {
    return (
      <Section
        title="Conversions"
        description="Configure named conversion events in site settings."
      >
        <div className="rounded-xl border border-dashed border-border/80 px-4 py-8 text-center text-[13px] text-muted-foreground">
          Conversion tracking is not configured. Ordinary custom events are not
          counted as conversions.
        </div>
      </Section>
    )
  }

  const overview = data.overview

  return (
    <Section
      title="Conversions"
      description={`Definitions: ${data.definitions.map((row) => row.eventName).join(", ")}. Rate uses eligible journeys only (browser humans/agents and server tasks).`}
    >
      <div className="grid gap-2 sm:grid-cols-3">
        <div className="rounded-xl border border-border/70 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[12px] text-muted-foreground">Conversions</div>
            <Delta
              current={overview.conversions}
              previous={overview.previousConversions}
            />
          </div>
          <div className="mt-1 font-mono text-[18px] tabular-nums">
            {overview.conversions.toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-border/70 px-3 py-2.5">
          <div className="text-[12px] text-muted-foreground">
            Conversion rate
          </div>
          <div className="mt-1 font-mono text-[18px] tabular-nums">
            {formatRate(overview.conversionRate)}
          </div>
          <div className="mt-1 text-[12px] text-muted-foreground">
            {overview.eligibleJourneys.toLocaleString()} eligible journeys
          </div>
        </div>
        <div className="rounded-xl border border-border/70 px-3 py-2.5">
          <div className="text-[12px] text-muted-foreground">
            Previous conversions
          </div>
          <div className="mt-1 font-mono text-[18px] tabular-nums">
            {overview.previousConversions.toLocaleString()}
          </div>
        </div>
      </div>
      <p className="text-[12px] text-muted-foreground">
        Actor conversion tables use site conversion definitions and count eligible
        journeys only.
      </p>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="overflow-x-auto rounded-xl border border-border/70">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-border/70 text-[11px] text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Actor</th>
                <th className="px-3 py-2 font-medium">Conversions</th>
                <th className="px-3 py-2 font-medium">Eligible</th>
                <th className="px-3 py-2 font-medium">Rate</th>
              </tr>
            </thead>
            <tbody>
              {data.byActor.map((row) => (
                <tr
                  key={row.actorType}
                  className="border-b border-border/50 last:border-0"
                >
                  <td className="px-3 py-2">
                    {actorLabels[row.actorType] ?? row.actorType}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {row.conversions.toLocaleString()}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {formatNullable(row.eligibleJourneys)}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {formatRate(row.conversionRate)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="overflow-x-auto rounded-xl border border-border/70">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-border/70 text-[11px] text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Provider</th>
                <th className="px-3 py-2 font-medium">Conversions</th>
                <th className="px-3 py-2 font-medium">Share</th>
              </tr>
            </thead>
            <tbody>
              {data.byProvider.map((row) => (
                <tr
                  key={row.provider}
                  className="border-b border-border/50 last:border-0"
                >
                  <td className="px-3 py-2 font-medium">{row.provider}</td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {row.conversions.toLocaleString()}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {formatShare(row.share)}
                  </td>
                </tr>
              ))}
              {data.byProvider.length === 0 ? (
                <tr>
                  <td
                    colSpan={3}
                    className="px-3 py-6 text-center text-muted-foreground"
                  >
                    No provider-tagged conversions.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border/70">
        <table className="w-full min-w-[40rem] text-left text-[13px]">
          <thead className="border-b border-border/70 text-[11px] text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Landing</th>
              <th className="px-3 py-2 font-medium">Actor</th>
              <th className="px-3 py-2 font-medium">Conversions</th>
            </tr>
          </thead>
          <tbody>
            {data.byLanding.map((row) => (
              <tr
                key={`${row.actorType}:${row.path}`}
                className="border-b border-border/50 last:border-0"
              >
                <td className="max-w-[16rem] truncate px-3 py-2 font-medium">
                  {row.path}
                </td>
                <td className="px-3 py-2">
                  {actorLabels[row.actorType] ?? row.actorType}
                </td>
                <td className="px-3 py-2 font-mono tabular-nums">
                  {row.conversions.toLocaleString()}
                </td>
              </tr>
            ))}
            {data.byLanding.length === 0 ? (
              <tr>
                <td
                  colSpan={3}
                  className="px-3 py-6 text-center text-muted-foreground"
                >
                  No associated landing pages.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border/70">
        <table className="w-full min-w-[48rem] text-left text-[13px]">
          <thead className="border-b border-border/70 text-[11px] text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Journey</th>
              <th className="px-3 py-2 font-medium">Event</th>
              <th className="px-3 py-2 font-medium">Kind</th>
              <th className="px-3 py-2 font-medium">Actor</th>
              <th className="px-3 py-2 font-medium">Confidence</th>
              <th className="px-3 py-2 font-medium">Count</th>
            </tr>
          </thead>
          <tbody>
            {data.journeys.map((row) => (
              <tr
                key={`${row.journeyId}:${row.eventName}:${row.sessionKind}`}
                className="border-b border-border/50 last:border-0"
              >
                <td className="max-w-[12rem] truncate px-3 py-2 font-mono text-[12px]">
                  <Link
                    to="/$slug/$siteId/replay"
                    params={{ slug, siteId }}
                    search={{ journeyId: row.journeyId }}
                    className="underline-offset-2 hover:underline"
                  >
                    {row.journeyId}
                  </Link>
                </td>
                <td className="px-3 py-2 font-mono text-[12px]">
                  {row.eventName}
                </td>
                <td className="px-3 py-2 font-mono text-[12px]">
                  {row.sessionKind}
                </td>
                <td className="px-3 py-2">
                  {actorLabels[row.actorType] ?? row.actorType}
                </td>
                <td className="px-3 py-2 font-mono text-[12px]">
                  {row.confidence}
                </td>
                <td className="px-3 py-2 font-mono tabular-nums">
                  {row.conversions.toLocaleString()}
                </td>
              </tr>
            ))}
            {data.journeys.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-3 py-6 text-center text-muted-foreground"
                >
                  No conversion journeys in this range.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {data.trends.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-border/70">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-border/70 text-[11px] text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Day</th>
                <th className="px-3 py-2 font-medium">Conversions</th>
              </tr>
            </thead>
            <tbody>
              {data.trends.map((row) => (
                <tr
                  key={row.bucket}
                  className="border-b border-border/50 last:border-0"
                >
                  <td className="px-3 py-2 font-mono text-[12px]">
                    {new Date(row.bucket).toISOString().slice(0, 10)}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {row.conversions.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </Section>
  )
}

function ActorsContent() {
  const { slug, siteId, range, filters } = useSiteSearch()
  const { data } = useSuspenseQuery(
    actorsAnalyticsQueryOptions(slug, siteId, range, filters)
  )

  return (
    <div className="flex w-full flex-col gap-4 pb-28">
      <PageHeader
        title="Actors"
        description="How humans, agents, crawlers, and unknown traffic use this site."
      />
      <ActorsBody data={data} slug={slug} siteId={siteId} />
    </div>
  )
}

export function ActorsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex w-full flex-col gap-4 pb-28">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <ActorsContent />
    </Suspense>
  )
}
