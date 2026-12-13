import { Skeleton } from "@components/ui/skeleton"

const barWidths = [90, 74, 62, 50, 41, 33, 25, 19]
const chartBarHeights = [28, 42, 36, 58, 66, 52, 74, 84, 68, 60, 76, 88, 72, 64]

export function SitesPageSkeleton() {
  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Skeleton className="h-9 w-24" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-[26px] w-28 rounded-[7px]" />
          <Skeleton className="h-[26px] w-16 rounded-[7px]" />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <div
            key={index}
            className="flex flex-col justify-between overflow-hidden rounded-xl bg-panel dark:border dark:border-border dark:shadow-card"
          >
            <div className="min-w-0 space-y-1.5 p-3 pb-0">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-3 w-36" />
            </div>
            <div className="flex items-baseline justify-between gap-3 px-3 pt-3 pb-1">
              <Skeleton className="h-5 w-20" />
              <Skeleton className="h-3.5 w-16" />
            </div>
            <div className="h-10 w-full" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function ChartAreaSkeleton({ framed = false }: { framed?: boolean }) {
  const inner = (
    <div className="relative flex h-60 w-full flex-col justify-between pt-4 pb-6">
      <div className="pointer-events-none absolute inset-x-0 top-4 bottom-8 flex flex-col justify-between">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="flex items-center gap-3">
            <Skeleton className="h-2.5 w-7 shrink-0" />
            <div className="h-px flex-1 border-b border-dashed border-border/60" />
          </div>
        ))}
      </div>

      <div className="relative mt-auto flex h-36 items-end gap-2 pl-10 pr-2 pb-4">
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
          <Skeleton key={index} className="h-2.5 w-8 sm:w-10" />
        ))}
      </div>
    </div>
  )

  if (!framed) return inner
  return (
    <section className="rounded-xl bg-panel dark:border dark:border-border dark:shadow-card p-4">
      {inner}
    </section>
  )
}

export function HeroStatsSkeleton({ goal = false }: { goal?: boolean }) {
  return (
    <section className="overflow-hidden rounded-xl bg-panel dark:border dark:border-border dark:shadow-card">
      <div
        className={`grid grid-cols-2 gap-1 p-1.5 ${goal ? "sm:grid-cols-3" : "md:grid-cols-3 min-[54rem]:grid-cols-6"}`}
      >
        {Array.from({ length: goal ? 3 : 6 }, (_, index) => (
          <div
            key={index}
            className={`min-w-0 rounded-lg px-2 py-1.5 ${goal ? "last:col-span-full sm:last:col-auto" : ""}`}
          >
            <Skeleton className="my-[3px] h-3 w-16" />
            <div className="mt-[5px] flex h-6 items-center gap-1.5">
              <Skeleton className="h-5 w-14" />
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

export function BreakdownBodySkeleton({
  rows = 8,
  showTotal = true,
}: {
  rows?: number
  showTotal?: boolean
}) {
  return (
    <div>
      <div className="mt-3 mb-1 flex h-6 items-center justify-between gap-3 border-b border-border/60 px-2 pb-1">
        <span className="flex-1" />
        <Skeleton className="h-3 w-12" />
        <Skeleton className="h-3 w-10" />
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
              <Skeleton className="h-3.5 w-10 shrink-0" />
              <Skeleton className="h-3.5 w-10 shrink-0" />
            </div>
          )
        })}
      </div>
      {showTotal && (
        <div className="mt-1 flex h-7 items-center justify-between border-t border-border/60 px-2">
          <Skeleton className="h-3.5 w-8" />
          <Skeleton className="h-3.5 w-12" />
        </div>
      )}
    </div>
  )
}

export function MapSkeleton({ height = 326 }: { height?: number }) {
  return (
    <div
      className="relative flex w-full items-center justify-center overflow-hidden rounded-md bg-muted/35"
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
  showTotal = true,
}: {
  title?: string
  map?: boolean
  showTotal?: boolean
}) {
  return (
    <section className="flex min-w-0 flex-col rounded-xl bg-panel dark:border dark:border-border dark:shadow-card p-4">
      <div className="flex items-center justify-between gap-3">
        {title ? (
          <h2 className="text-[15px] font-normal tracking-tight">{title}</h2>
        ) : (
          <Skeleton className="h-5 w-24" />
        )}
        <Skeleton className="h-6 w-28 rounded-md" />
      </div>
      {map ? <MapSkeleton /> : <BreakdownBodySkeleton showTotal={showTotal} />}
    </section>
  )
}

export function GoalsPanelSkeleton() {
  return (
    <section className="flex min-w-0 flex-col rounded-xl bg-panel dark:border dark:border-border dark:shadow-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-normal tracking-tight">Goals</h2>
        <Skeleton className="h-6 w-16 rounded-md" />
      </div>
      <BreakdownBodySkeleton rows={4} showTotal={false} />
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
            className="min-w-0 rounded-xl bg-panel dark:border dark:border-border dark:shadow-card px-3 py-3"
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
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-col gap-2 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Skeleton className="h-7 w-16" />
          <Skeleton className="h-7 w-24" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-5 w-32" />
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

export function SettingsSectionSkeleton({ title }: { title: string }) {
  return (
    <section className="min-w-0 rounded-xl bg-panel p-4 dark:border dark:shadow-card">
      <h2 className="text-[15px] font-normal tracking-tight">{title}</h2>
      <Skeleton className="mt-4 h-4 w-48 max-w-full" />
      <Skeleton className="mt-2 h-4 w-32 max-w-full" />
    </section>
  )
}

export function AiPageSkeleton() {
  return (
    <div className="space-y-3 pb-24">
      <section className="rounded-xl bg-panel dark:border dark:border-border p-1.5 dark:shadow-card">
        <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="rounded-lg px-2 py-1.5">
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
        <BreakdownCardSkeleton title="Access" showTotal={false} />
        <BreakdownCardSkeleton title="Recent visits" showTotal={false} />
      </div>
    </div>
  )
}

export function SiteSettingsPageSkeleton() {
  return (
    <div className="flex flex-col gap-4 pt-4">
      <Skeleton className="h-7 w-44" />
      <div className="grid min-w-0 items-start gap-2 md:grid-cols-[9rem_minmax(0,1fr)] md:gap-9">
        <div className="flex gap-1 overflow-hidden py-2 md:flex-col md:py-0">
          {Array.from({ length: 7 }, (_, index) => (
            <Skeleton key={index} className="h-7.5 w-24 shrink-0 rounded-md" />
          ))}
        </div>
        <div className="grid min-w-0 gap-5">
          <div className="flex flex-col gap-3 rounded-xl bg-panel p-4 sm:flex-row sm:items-end sm:gap-4">
            {["Site name", "Domain"].map((label) => (
              <div key={label} className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-16" />
                <Skeleton className="h-8 w-full rounded-md" />
              </div>
            ))}
            <Skeleton className="h-8 w-14 self-end rounded-md" />
          </div>
          <SettingsSectionSkeleton title="Browser script" />
          <SettingsSectionSkeleton title="Server tracking" />
          <SettingsSectionSkeleton title="Goals" />
          <SettingsSectionSkeleton title="Funnels" />
        </div>
      </div>
    </div>
  )
}
