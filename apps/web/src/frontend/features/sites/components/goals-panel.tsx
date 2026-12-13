import { useSuspenseQuery } from "@tanstack/react-query"

import {
  siteStatsQueryOptions,
  type StatsFilters,
  type StatsRange,
} from "../api"
import { formatRate } from "../lib/metrics"
import { BreakdownDialog } from "./breakdown-dialog"
import { AddGoalDialog } from "./add-goal-dialog"

const visibleRows = 8

export function GoalsPanel({
  slug,
  siteId,
  range,
  filters,
  activeGoalId,
  onSelect,
}: {
  slug: string
  siteId: string
  range: StatsRange
  filters: StatsFilters
  activeGoalId?: string
  onSelect: (goalId: string) => void
}) {
  const { data } = useSuspenseQuery(
    siteStatsQueryOptions(slug, siteId, undefined, range, filters)
  )
  const goals = data.goals ?? []
  const rows = goals.map((goal) => ({
    id: goal.id,
    label: goal.label,
    visitors: goal.uniques,
    conversionRate: goal.conversionRate,
  }))

  return (
    <section className="group/panel flex min-w-0 flex-col rounded-xl bg-panel dark:border dark:border-border p-4 dark:shadow-card">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-normal tracking-tight">Goals</h2>
        <div className="flex items-center">
          <AddGoalDialog slug={slug} siteId={siteId} />
          {rows.length > visibleRows && (
            <BreakdownDialog
              title="Goals"
              description="Visitors who reached each goal in the selected range."
              rows={rows}
              searchText={(goal) => goal.label}
            >
              {(matches) => (
                <GoalList
                  rows={matches}
                  activeGoalId={activeGoalId}
                  onSelect={onSelect}
                />
              )}
            </BreakdownDialog>
          )}
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="flex flex-1 items-center justify-center py-8 text-center text-xs text-muted-foreground">
          Goals measure actions like signups or visits to a thank-you page.
        </p>
      ) : (
        <GoalList
          rows={rows.slice(0, visibleRows)}
          activeGoalId={activeGoalId}
          onSelect={onSelect}
        />
      )}
    </section>
  )
}

function GoalList({
  rows,
  activeGoalId,
  onSelect,
}: {
  rows: Array<{
    id: string
    label: string
    visitors: number
    conversionRate: number | null
  }>
  activeGoalId?: string
  onSelect: (goalId: string) => void
}) {
  const max = Math.max(1, ...rows.map((row) => row.visitors))

  return (
    <div>
      <div className="mt-3 mb-1 flex h-6 items-center gap-3 border-b border-border/60 px-2 pb-1 text-xs text-muted-foreground">
        <span className="flex-1" />
        <span className="text-right">Visitors</span>
        <span className="w-16 text-right">Rate</span>
      </div>
      <ul className="space-y-0.5">
        {rows.map((row) => {
          const selected = activeGoalId === row.id
          return (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => onSelect(row.id)}
                className={`group relative flex h-[30px] w-full items-center gap-3 overflow-hidden rounded-md px-2 text-left text-[13px] transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${selected ? "bg-accent" : ""}`}
              >
                <span
                  aria-hidden
                  className="absolute inset-y-0 left-0 rounded-md bg-muted transition-[width]"
                  style={{ width: `${(row.visitors / max) * 100}%` }}
                />
                <span className="relative min-w-0 flex-1 truncate font-medium">
                  {row.label}
                </span>
                <span className="relative flex shrink-0 items-center justify-end tabular-nums">
                  <span className="text-right text-muted-foreground">
                    {row.visitors.toLocaleString()}
                  </span>
                  <span className="ml-3 w-16 text-right text-xs text-tertiary-foreground">
                    {formatRate(row.conversionRate)}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
