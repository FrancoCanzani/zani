import { Skeleton } from "@components/ui/skeleton"

const barWidths = [90, 74, 62, 50, 41, 33, 25, 19]
const chartBarHeights = [28, 42, 36, 58, 66, 52, 74, 84, 68, 60, 76, 88, 72, 64]

export function SitesPageSkeleton() {
  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-9 w-24" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-[26px] w-28 rounded-[7px]" />
          <Skeleton className="h-8 w-20 rounded-md" />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className="flex flex-col justify-between overflow-hidden rounded-2xl border border-border bg-card shadow-card"
          >
            <div className="min-w-0 space-y-1.5 p-4 pb-0">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-3 w-36" />
            </div>
            <div className="flex items-baseline justify-between gap-3 px-4 pt-5 pb-3">
              <Skeleton className="h-5 w-20" />
              <Skeleton className="h-3.5 w-16" />
            </div>
            <div className="h-12 w-full" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function ChartAreaSkeleton({ framed = false }: { framed?: boolean }) {
  const inner = (
    <div className="relative flex h-72 w-full flex-col justify-between pt-4 pb-6">
      <div className="pointer-events-none absolute inset-x-0 top-4 bottom-8 flex flex-col justify-between">
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className="flex items-center gap-3"
          >
            <Skeleton className="h-2.5 w-7 shrink-0" />
            <div className="h-px flex-1 border-b border-dashed border-border/60" />
          </div>
        ))}
      </div>

      <div className="relative mt-auto flex h-44 items-end gap-2 pl-10 pr-2 pb-4">
        {chartBarHeights.map((height, index) => (
          <Skeleton
            key={index}
            className="flex-1 rounded-t-sm bg-muted/70"
            style={{ height: `${height}%` }}
          />
        ))}
      </div>

      <div className="flex justify-between pl-10 pr-2">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-2.5 w-10" />
        ))}
      </div>
    </div>
  )

  if (!framed) return inner
  return (
    <section className="rounded-2xl border border-border bg-card shadow-card p-4">
      {inner}
    </section>
  )
}

export function HeroStatsSkeleton() {
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      <div className="flex flex-wrap gap-1 p-1.5">
        {Array.from({ length: 5 }, (_, index) => (
          <div
            key={index}
            className="min-w-[6.5rem] flex-1 rounded-lg px-2.5 py-1.5"
          >
            <Skeleton className="h-3 w-16" />
            <div className="mt-1.5 flex items-baseline gap-2">
              <Skeleton className="h-6 w-16" />
              <Skeleton className="h-3.5 w-8" />
            </div>
          </div>
        ))}
      </div>
      <div className="px-3 pt-1 pb-3 sm:px-4">
        <ChartAreaSkeleton />
      </div>
    </section>
  )
}

export function BreakdownBodySkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div>
      <div className="mt-3 mb-1 flex h-6 items-center justify-between gap-3 border-b border-border/60 px-2 pb-1">
        <span className="flex-1" />
        <Skeleton className="h-3 w-12" />
      </div>
      <div className="space-y-0.5">
        {Array.from({ length: rows }, (_, index) => {
          const width = barWidths[index % barWidths.length] ?? 40
          return (
            <div
              key={index}
              className="relative flex h-[30px] items-center justify-between gap-3 overflow-hidden rounded-md px-2"
            >
              <div
                aria-hidden
                className="absolute inset-y-0 left-0 rounded-md bg-muted/45"
                style={{ width: `${width}%` }}
              />
              <div className="relative flex min-w-0 flex-1 items-center gap-2">
                <Skeleton className="size-3.5 shrink-0 rounded-full" />
                <Skeleton
                  className="h-3.5"
                  style={{ width: `${Math.max(24, width - 18)}%` }}
                />
              </div>
              <Skeleton className="relative h-3.5 w-10 shrink-0" />
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function MapSkeleton({ height = 294 }: { height?: number }) {
  return (
    <div
      className="relative mt-3 flex w-full items-center justify-center overflow-hidden rounded-md bg-muted/35"
      style={{ height }}
    >
      <div className="flex flex-col items-center gap-2 opacity-60">
        <Skeleton className="h-24 w-56 rounded-full sm:w-72" />
        <Skeleton className="h-3 w-24" />
      </div>
      <div className="absolute right-2 bottom-2 flex gap-1">
        <Skeleton className="h-6 w-6 rounded-md" />
        <Skeleton className="h-6 w-6 rounded-md" />
        <Skeleton className="h-6 w-11 rounded-md" />
      </div>
    </div>
  )
}

export function BreakdownCardSkeleton({
  title,
  map = false,
}: {
  title?: string
  map?: boolean
}) {
  return (
    <section className="flex min-w-0 flex-col rounded-2xl border border-border bg-card shadow-card p-4">
      <div className="flex items-center justify-between gap-3">
        {title ? (
          <h2 className="text-[15px] font-normal tracking-tight">{title}</h2>
        ) : (
          <Skeleton className="h-5 w-24" />
        )}
        <Skeleton className="h-6 w-28 rounded-md" />
      </div>
      {map ? <MapSkeleton /> : <BreakdownBodySkeleton />}
    </section>
  )
}

export function GoalsPanelSkeleton() {
  return (
    <section className="flex min-w-0 flex-col rounded-2xl border border-border bg-card shadow-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-normal tracking-tight">Goals</h2>
        <Skeleton className="h-6 w-16 rounded-md" />
      </div>
      <BreakdownBodySkeleton rows={4} />
    </section>
  )
}

export function FunnelStepsSkeleton() {
  return (
    <div className="grid gap-2 sm:grid-cols-3">
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="rounded-lg bg-muted/50 px-3 py-2.5">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="mt-2 h-7 w-16" />
          <Skeleton className="mt-2.5 h-1 w-full rounded-full" />
          <Skeleton className="mt-2 h-3 w-28" />
        </div>
      ))}
    </div>
  )
}

export function LiveDashboardSkeleton() {
  return (
    <>
      <div className="grid grid-cols-3 gap-2">
        {Array.from({ length: 3 }, (_, index) => (
          <div
            key={index}
            className="min-w-0 rounded-2xl border border-border bg-card shadow-card px-3 py-3"
          >
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="mt-2 h-7 w-16" />
          </div>
        ))}
      </div>
      <ChartAreaSkeleton framed />
      <div className="grid gap-3 md:grid-cols-2">
        <BreakdownCardSkeleton title="Pages" />
        <BreakdownCardSkeleton title="Sources" />
        <BreakdownCardSkeleton title="Countries" map />
        <GoalsPanelSkeleton />
      </div>
    </>
  )
}

export function SiteDashboardChromeSkeleton() {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5">
      <div className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Skeleton className="h-6 w-36" />
          <Skeleton className="h-4 w-28" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-7 w-20 rounded-md" />
          <Skeleton className="h-7 w-28 rounded-md" />
          <Skeleton className="size-7 rounded-md" />
        </div>
      </div>
      <HeroStatsSkeleton />
      <div className="grid gap-3 md:grid-cols-2">
        <BreakdownCardSkeleton title="Sources" />
        <BreakdownCardSkeleton title="Pages" />
        <BreakdownCardSkeleton title="Countries" map />
        <BreakdownCardSkeleton title="Devices" />
      </div>
    </div>
  )
}

export function ActivityFeedSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="-mx-2 divide-y divide-border/40">
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className="flex items-center justify-between gap-3 px-2 py-2.5"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Skeleton
              className="h-4"
              style={{ width: `${55 - (index % 4) * 8}%` }}
            />
            <div className="flex items-center gap-1.5">
              <Skeleton className="size-3.5 shrink-0 rounded-full" />
              <Skeleton
                className="h-3.5"
                style={{ width: `${68 - (index % 3) * 12}%` }}
              />
            </div>
          </div>
          <Skeleton className="h-3.5 w-14 shrink-0" />
        </div>
      ))}
    </div>
  )
}

export function ActivityPageSkeleton() {
  return (
    <div className="space-y-4">
      <section className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[15px] font-normal tracking-tight">Activity</h2>
          <Skeleton className="h-7 w-44 rounded-md" />
        </div>
        <ActivityFeedSkeleton />
      </section>
    </div>
  )
}

export function ReplayStageSkeleton() {
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      <div className="flex min-h-80 aspect-video w-full items-center justify-center bg-muted/30 p-6">
        <Skeleton className="size-12 rounded-full" />
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-border/60 px-3 py-2">
        <Skeleton className="size-6 rounded-md" />
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-6 w-24 rounded-md" />
        <Skeleton className="ml-auto h-6 w-14 rounded-md" />
      </div>
      <div className="px-3 pb-3">
        <Skeleton className="h-2 w-full rounded-full" />
      </div>
    </section>
  )
}

export function ReplayPageSkeleton() {
  return (
    <div className="grid gap-3 pb-24 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)] lg:items-start">
      <section className="flex min-w-0 flex-col rounded-2xl border border-border bg-card shadow-card p-4">
        <h2 className="text-[15px] font-normal tracking-tight">Sessions</h2>
        <div className="mt-3 mb-1 flex h-6 items-center justify-between gap-3 border-b border-border/60 px-2 pb-1 text-xs text-muted-foreground">
          <span className="flex-1" />
          <span className="w-16 text-right">Length</span>
        </div>
        <div className="space-y-1">
          {Array.from({ length: 6 }, (_, index) => (
            <div
              key={index}
              className="flex items-center justify-between gap-3 px-2 py-1.5"
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <Skeleton
                  className="h-4"
                  style={{ width: `${72 - (index % 3) * 14}%` }}
                />
                <Skeleton className="h-3 w-28" />
              </div>
              <Skeleton className="h-3.5 w-10 shrink-0" />
            </div>
          ))}
        </div>
      </section>
      <ReplayStageSkeleton />
    </div>
  )
}

export function SettingsSectionSkeleton({
  title,
  rows = 3,
}: {
  title?: string
  rows?: number
}) {
  return (
    <section className="rounded-2xl border border-border bg-card shadow-card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1.5">
          {title ? (
            <h2 className="text-[15px] font-normal tracking-tight">{title}</h2>
          ) : (
            <Skeleton className="h-5 w-24" />
          )}
          <Skeleton className="h-3.5 w-60" />
        </div>
        <Skeleton className="h-7 w-20 rounded-md" />
      </div>
      <div className="mt-4 divide-y divide-border/60">
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
          >
            <div className="min-w-0 space-y-1.5">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-44" />
            </div>
            <Skeleton className="h-7 w-16 rounded-md" />
          </div>
        ))}
      </div>
    </section>
  )
}

export function AiPageSkeleton() {
  return (
    <div className="space-y-3 pb-24">
      <section className="rounded-2xl border border-border bg-card p-1.5 shadow-card">
        <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="rounded-lg px-2.5 py-1.5">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="mt-1.5 h-6 w-14" />
            </div>
          ))}
        </div>
      </section>
      <div className="grid gap-3 md:grid-cols-2">
        <BreakdownCardSkeleton title="Platforms" />
        <BreakdownCardSkeleton title="Pages" />
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <BreakdownCardSkeleton title="Access" />
        <BreakdownCardSkeleton title="Recent visits" />
      </div>
    </div>
  )
}

export function SiteSettingsPageSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div className="space-y-3">
        <Skeleton className="h-4 w-10" />
        <div className="space-y-1.5">
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-4 w-36" />
        </div>
      </div>

      <div className="grid items-start gap-6 md:grid-cols-[10.5rem_minmax(0,1fr)]">
        <div className="flex gap-1 md:flex-col">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-8 w-20 rounded-md md:w-full" />
          ))}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <SettingsSectionSkeleton title="General" rows={2} />
          <SettingsSectionSkeleton title="Goals" rows={3} />
          <SettingsSectionSkeleton title="Funnels" rows={2} />
          <SettingsSectionSkeleton title="Properties" rows={3} />
        </div>
      </div>
    </div>
  )
}
