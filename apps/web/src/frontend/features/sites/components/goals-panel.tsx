import { useSuspenseQuery } from "@tanstack/react-query"

import { Button } from "@components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@components/ui/sheet"

import { siteStatsQueryOptions, type StatsFilters, type StatsRange } from "../api"
import { AddGoalDialog } from "./add-goal-dialog"

const visibleRows = 8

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
  const { goal: _goal, goal_op: _goalOp, ...filtersWithoutGoal } = filters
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
  const rows = goals.map((goal) => ({
    id: goal.id,
    label: goal.label,
    visitors: goal.uniques,
  }))

  return (
    <section
      className={`flex min-w-0 flex-col rounded-xl border border-border/70 bg-card p-4 ${rows.length === 0 ? "md:col-span-2" : ""}`}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-medium tracking-tight">Goals</h2>
        <AddGoalDialog slug={slug} siteId={siteId} />
      </div>
      {rows.length === 0 ? (
        <p className="flex flex-1 items-center justify-center py-8 text-center text-xs text-muted-foreground">
          Track a signup or a thank-you page.
        </p>
      ) : (
        <div className="space-y-1">
          <GoalList
            rows={rows.slice(0, visibleRows)}
            activeGoalId={activeGoalId}
            onSelect={onSelect}
          />
          {rows.length > visibleRows ? (
            <Sheet>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  className="w-full text-muted-foreground"
                >
                  View all {rows.length.toLocaleString()}
                </Button>
              </SheetTrigger>
              <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-lg">
                <SheetHeader>
                  <SheetTitle>Goals</SheetTitle>
                  <SheetDescription>
                    Visitors who reached each goal in the selected range.
                  </SheetDescription>
                </SheetHeader>
                <div className="px-4 pb-6">
                  <GoalList
                    rows={rows}
                    activeGoalId={activeGoalId}
                    onSelect={onSelect}
                  />
                </div>
              </SheetContent>
            </Sheet>
          ) : null}
        </div>
      )}
    </section>
  )
}

function GoalList({
  rows,
  activeGoalId,
  onSelect,
}: {
  rows: Array<{ id: string; label: string; visitors: number }>
  activeGoalId?: string
  onSelect: (goalId: string) => void
}) {
  const max = Math.max(1, ...rows.map((row) => row.visitors))

  return (
    <div>
      <div className="mt-3 mb-1 flex h-6 items-center gap-3 border-b border-border/60 px-2 pb-1 text-xs text-muted-foreground">
        <span className="flex-1" />
        <span className="w-20 text-right">Visitors</span>
      </div>
      <ul className="space-y-0.5">
        {rows.map((row) => {
          const selected = activeGoalId === row.id
          return (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => onSelect(row.id)}
                className={`group relative flex h-[30px] w-full items-center gap-3 overflow-hidden rounded-md px-2 text-left text-[13px] transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${selected ? "bg-muted/70" : ""}`}
              >
                <span
                  aria-hidden
                  className="absolute inset-y-0 left-0 rounded-md bg-foreground/[0.06] transition-[width]"
                  style={{ width: `${(row.visitors / max) * 100}%` }}
                />
                <span className="relative min-w-0 flex-1 truncate font-medium">
                  {row.label}
                </span>
                <span className="relative w-20 text-right font-mono text-muted-foreground tabular-nums">
                  {row.visitors.toLocaleString()}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
