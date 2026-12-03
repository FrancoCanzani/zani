import { useSuspenseQuery } from "@tanstack/react-query"

import { siteStatsQueryOptions, type StatsFilters, type StatsRange } from "../api"

export function GoalsPanel({
  slug,
  siteId,
  range,
  filters,
  includeBots,
  activeGoalId,
  onSelect,
}: {
  slug: string
  siteId: string
  range: StatsRange
  filters: StatsFilters
  includeBots: boolean
  activeGoalId?: string
  onSelect: (goalId: string) => void
}) {
  const { goal: _goal, ...filtersWithoutGoal } = filters
  const { data } = useSuspenseQuery(
    siteStatsQueryOptions(
      slug,
      siteId,
      undefined,
      range,
      filtersWithoutGoal,
      includeBots
    )
  )
  const goals = data.goals ?? []

  return (
    <section className="rounded-xl border border-border/70 bg-card p-3 sm:p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-medium">Goals</h2>
        <span className="text-[11px] text-muted-foreground">
          {goals.length === 0 ? "Not configured" : `${goals.length} defined`}
        </span>
      </div>

      {goals.length === 0 ? (
        <p className="mt-3 text-[13px] text-muted-foreground">
          Add event or page goals in site settings to track conversions here.
        </p>
      ) : (
        <>
          <div className="mt-3 mb-1 flex h-6 items-center gap-3 border-b border-border/60 px-2 pb-1 text-xs text-muted-foreground">
            <span className="flex-1" />
            <span className="w-16 text-right">Uniques</span>
            <span className="w-14 text-right">Total</span>
            <span className="w-12 text-right">CR</span>
          </div>
          <ul className="space-y-0.5">
            {goals.map((goal) => {
              const selected = activeGoalId === goal.id
              const max = Math.max(1, ...goals.map((row) => row.uniques))
              return (
                <li key={goal.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(goal.id)}
                    className={`group relative flex h-[34px] w-full items-center gap-3 overflow-hidden rounded-md px-2 text-left text-[13px] transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${selected ? "bg-muted/70" : ""}`}
                  >
                    <span
                      aria-hidden
                      className="absolute inset-y-0 left-0 rounded-md bg-foreground/[0.06]"
                      style={{ width: `${(goal.uniques / max) * 100}%` }}
                    />
                    <span className="relative min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {goal.label}
                      </span>
                      <span className="block truncate font-mono text-[11px] text-muted-foreground">
                        {goal.kind === "page" ? "Page" : "Event"} · {goal.match}
                      </span>
                    </span>
                    <span className="relative w-16 text-right font-mono text-muted-foreground tabular-nums">
                      {goal.uniques.toLocaleString()}
                    </span>
                    <span className="relative w-14 text-right font-mono text-muted-foreground tabular-nums">
                      {goal.total.toLocaleString()}
                    </span>
                    <span className="relative w-12 text-right font-mono text-muted-foreground tabular-nums">
                      {goal.conversionRate == null
                        ? "—"
                        : `${Math.round(goal.conversionRate * 1000) / 10}%`}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}
