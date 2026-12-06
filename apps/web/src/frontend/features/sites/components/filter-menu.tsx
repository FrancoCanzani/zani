import { useQuery } from "@tanstack/react-query"
import { Command as CommandPrimitive } from "cmdk"
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { useState } from "react"
import { cn } from "cn"

import { Button } from "@components/ui/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
} from "@components/ui/command"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@components/ui/dropdown-menu"
import { Skeleton } from "@components/ui/skeleton"

import {
  conversionDefinitionsQueryOptions,
  siteStatsQueryOptions,
  type StatsRange,
} from "../api"
import { DimensionIcon, dimensionLabel } from "./dimension-icon"
import type { Breakdown } from "../lib/panels"
import {
  activeFilterChips,
  actorFilterLabels,
  actorFilterValues,
  filterOperatorLabels,
  filterOperators,
  operatorFromSearch,
  parseFilterValues,
  type ActorFilterValue,
  type FilterOperator,
  type OperatorFilterKey,
  type SiteSearch,
  type StatsFilters,
} from "../lib/search"
import { useSiteSearch } from "../lib/use-site-search"

type FilterOption = {
  filterKey: OperatorFilterKey
  breakdown: Breakdown
  label: string
}

type FilterCategory = {
  id: string
  label: string
  options: FilterOption[]
}

const filterCategories: FilterCategory[] = [
  {
    id: "page",
    label: "Page",
    options: [{ filterKey: "path", breakdown: "path", label: "Path" }],
  },
  {
    id: "source",
    label: "Source",
    options: [
      { filterKey: "source", breakdown: "source", label: "Channel" },
      { filterKey: "referrer", breakdown: "referrer", label: "Referrer" },
      {
        filterKey: "referrer_path",
        breakdown: "referrer_path",
        label: "Referrer path",
      },
    ],
  },
  {
    id: "location",
    label: "Location",
    options: [
      { filterKey: "country", breakdown: "country", label: "Country" },
      { filterKey: "city", breakdown: "city", label: "City" },
    ],
  },
  {
    id: "screen",
    label: "Screen",
    options: [
      { filterKey: "screen", breakdown: "screen", label: "Screen" },
      { filterKey: "device", breakdown: "device", label: "Device" },
    ],
  },
  {
    id: "browser",
    label: "Browser",
    options: [
      { filterKey: "browser", breakdown: "browser", label: "Browser" },
    ],
  },
  {
    id: "os",
    label: "Operating system",
    options: [{ filterKey: "os", breakdown: "os", label: "OS" }],
  },
  {
    id: "utm",
    label: "UTM tags",
    options: [
      { filterKey: "utm_source", breakdown: "utm_source", label: "UTM source" },
      { filterKey: "utm_medium", breakdown: "utm_medium", label: "UTM medium" },
      {
        filterKey: "utm_campaign",
        breakdown: "utm_campaign",
        label: "UTM campaign",
      },
      {
        filterKey: "utm_content",
        breakdown: "utm_content",
        label: "UTM content",
      },
      { filterKey: "utm_term", breakdown: "utm_term", label: "UTM term" },
    ],
  },
  {
    id: "event",
    label: "Event",
    options: [
      { filterKey: "event", breakdown: "event", label: "Event name" },
    ],
  },
  {
    id: "property",
    label: "Property",
    options: [
      { filterKey: "prop", breakdown: "prop_key", label: "Property" },
      {
        filterKey: "prop_value",
        breakdown: "prop_value",
        label: "Property value",
      },
    ],
  },
]

type FilterPanel =
  | { view: "groups" }
  | { view: "dimensions"; category: FilterCategory }
  | { view: "values"; category: FilterCategory; option: FilterOption }
  | { view: "actor" }
  | { view: "goal" }

const goalOperators = ["is", "is_not"] as const satisfies ReadonlyArray<FilterOperator>

export function FilterMenu({
  search,
  range,
  patchSearch,
}: {
  search: SiteSearch
  range: StatsRange
  patchSearch: (patch: Partial<SiteSearch>) => void
}) {
  const { slug, siteId, filters, includeBots, setFilter } = useSiteSearch()
  const [open, setOpen] = useState(false)
  const [panel, setPanel] = useState<FilterPanel>({ view: "groups" })
  const activeCount = activeFilterChips(search).length
  const wide = panel.view === "values" || panel.view === "goal"
  const flush =
    panel.view === "values" ||
    panel.view === "goal" ||
    panel.view === "actor"

  function close() {
    setOpen(false)
    setPanel({ view: "groups" })
  }

  function openCategory(category: FilterCategory) {
    const only = category.options[0]
    if (category.options.length === 1 && only) {
      setPanel({ view: "values", category, option: only })
      return
    }
    setPanel({ view: "dimensions", category })
  }

  function applyActor(value: ActorFilterValue) {
    patchSearch({
      actor: value,
      bots: undefined,
    })
    close()
  }

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setPanel({ view: "groups" })
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant={activeCount > 0 ? "secondary" : "outline"}
          size="xs"
          className="gap-1.5"
        >
          Filter
          {activeCount > 0 ? (
            <span className="font-mono tabular-nums">{activeCount}</span>
          ) : null}
          <ChevronDownIcon
            data-icon="inline-end"
            className={cn(
              "opacity-60 transition-transform",
              open && "rotate-180"
            )}
          />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className={cn(
          wide ? "w-72" : panel.view === "actor" ? "w-56" : "min-w-44",
          flush && "p-0"
        )}
      >
        {panel.view === "groups" ? (
          <>
            {filterCategories.map((category) => (
              <DropdownMenuItem
                key={category.id}
                onSelect={(event) => {
                  event.preventDefault()
                  openCategory(category)
                }}
              >
                <span className="flex-1">{category.label}</span>
                <ChevronRightIcon className="opacity-60" />
              </DropdownMenuItem>
            ))}
            <DropdownMenuItem
              onSelect={(event) => {
                event.preventDefault()
                setPanel({ view: "actor" })
              }}
            >
              <span className="flex-1">Actor</span>
              <ChevronRightIcon className="opacity-60" />
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={(event) => {
                event.preventDefault()
                setPanel({ view: "goal" })
              }}
            >
              <span className="flex-1">Goal</span>
              <ChevronRightIcon className="opacity-60" />
            </DropdownMenuItem>
          </>
        ) : null}
        {panel.view === "dimensions" ? (
          <>
            <PanelBack
              label={panel.category.label}
              onBack={() => setPanel({ view: "groups" })}
            />
            {panel.category.options.map((option) => (
              <DropdownMenuItem
                key={option.filterKey}
                onSelect={(event) => {
                  event.preventDefault()
                  setPanel({
                    view: "values",
                    category: panel.category,
                    option,
                  })
                }}
              >
                <span className="flex-1">{option.label}</span>
                <ChevronRightIcon className="opacity-60" />
              </DropdownMenuItem>
            ))}
          </>
        ) : null}
        {panel.view === "values" ? (
          <>
            <PanelBack
              label={
                panel.category.options.length === 1
                  ? panel.category.label
                  : panel.option.label
              }
              onBack={() =>
                setPanel(
                  panel.category.options.length === 1
                    ? { view: "groups" }
                    : { view: "dimensions", category: panel.category }
                )
              }
            />
            <FilterValueCommand
              slug={slug}
              siteId={siteId}
              range={range}
              filters={filters}
              includeBots={includeBots}
              option={panel.option}
              selected={parseFilterValues(search[panel.option.filterKey])}
              operator={operatorFromSearch(search, panel.option.filterKey)}
              onApply={(values, operator) => {
                setFilter(panel.option.filterKey, values, operator)
                close()
              }}
            />
          </>
        ) : null}
        {panel.view === "actor" ? (
          <>
            <PanelBack
              label="Actor"
              onBack={() => setPanel({ view: "groups" })}
            />
            <ActorFilterCommand
              selected={search.actor}
              onSelect={applyActor}
            />
          </>
        ) : null}
        {panel.view === "goal" ? (
          <>
            <PanelBack
              label="Goal"
              onBack={() => setPanel({ view: "groups" })}
            />
            <GoalFilterCommand
              slug={slug}
              siteId={siteId}
              selected={search.goal}
              operator={search.goal_op === "is_not" ? "is_not" : "is"}
              onApply={(goalId, operator) => {
                patchSearch({
                  goal: goalId,
                  goal_op:
                    goalId === undefined || operator === "is"
                      ? undefined
                      : "is_not",
                })
                close()
              }}
            />
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function PanelBack({ label, onBack }: { label: string; onBack: () => void }) {
  return (
    <div className="border-b border-border/60 p-1">
      <button
        type="button"
        className="flex h-7 w-full items-center gap-1.5 rounded-md px-1.5 text-xs font-medium hover:bg-muted/60"
        onClick={onBack}
      >
        <ChevronLeftIcon className="size-3.5 opacity-60" />
        {label}
      </button>
    </div>
  )
}

function ActorFilterCommand({
  selected,
  onSelect,
}: {
  selected: ActorFilterValue | undefined
  onSelect: (value: ActorFilterValue) => void
}) {
  return (
    <Command shouldFilter>
      <CommandList>
        <CommandGroup>
          {actorFilterValues.map((value) => (
            <CommandItem
              key={value}
              value={`${actorFilterLabels[value]} ${value}`}
              data-checked={selected === value ? true : undefined}
              onSelect={() => onSelect(value)}
            >
              <span className="min-w-0 flex-1 truncate">
                {actorFilterLabels[value]}
              </span>
              {value === "all" ? (
                <span className="text-xs text-muted-foreground">
                  humans + agents + bots
                </span>
              ) : null}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </Command>
  )
}

function FilterValueCommand({
  slug,
  siteId,
  range,
  filters,
  includeBots,
  option,
  selected,
  operator,
  operators = filterOperators,
  onApply,
}: {
  slug: string
  siteId: string
  range: StatsRange
  filters: StatsFilters
  includeBots: boolean
  option: FilterOption
  selected: string[]
  operator: FilterOperator
  operators?: readonly FilterOperator[]
  onApply: (values: string[], operator: FilterOperator) => void
}) {
  const [query, setQuery] = useState("")
  const [draftOperator, setDraftOperator] = useState<FilterOperator>(operator)
  const [draftSelected, setDraftSelected] = useState(selected)
  const { data, isPending } = useQuery(
    siteStatsQueryOptions(
      slug,
      siteId,
      option.breakdown,
      range,
      filters,
      includeBots
    )
  )
  const rows = (data?.points ?? []).map((point) => ({
    value: point.series,
    visitors: point.visitors,
  }))
  const trimmed = query.trim()
  const hasExact = rows.some((row) => row.value === trimmed)
  const allowCustom =
    trimmed.length > 0 &&
    !hasExact &&
    (option.filterKey === "path" ||
      option.filterKey === "referrer" ||
      option.filterKey === "referrer_path" ||
      option.filterKey === "event" ||
      option.filterKey === "prop" ||
      option.filterKey === "prop_value" ||
      option.filterKey.startsWith("utm_"))

  function toggleValue(value: string) {
    setDraftSelected((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : draftOperator === "contains" || draftOperator === "not_contains"
          ? [value]
          : [...current, value]
    )
  }

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap gap-1 border-b border-border/60 p-1.5">
        {operators.map((value) => (
          <button
            key={value}
            type="button"
            className={cn(
              "rounded-md px-1.5 py-0.5 text-[11px] transition-colors",
              draftOperator === value
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            )}
            onClick={() => {
              setDraftOperator(value)
              if (value === "contains" || value === "not_contains") {
                setDraftSelected((current) => current.slice(0, 1))
              }
            }}
          >
            {filterOperatorLabels[value]}
          </button>
        ))}
      </div>
      <Command shouldFilter>
        <div className="p-1 pb-0">
          <CommandPrimitive.Input
            value={query}
            onValueChange={setQuery}
            autoFocus
            placeholder={`Filter ${option.label.toLowerCase()}…`}
            className="h-7 w-full rounded-md border border-input/30 bg-input/30 px-2 text-xs outline-hidden placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
          />
        </div>
        <CommandList>
          {isPending ? (
            <div className="space-y-1.5 p-2">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          ) : (
            <>
              <CommandEmpty>No matching values.</CommandEmpty>
              <CommandGroup>
                {allowCustom ? (
                  <CommandItem
                    value={`custom:${trimmed}`}
                    onSelect={() => toggleValue(trimmed)}
                  >
                    Use “{trimmed}”
                  </CommandItem>
                ) : null}
                {rows.map((row) => {
                  const label = dimensionLabel(option.breakdown, row.value)
                  return (
                    <CommandItem
                      key={row.value || "(none)"}
                      value={`${label} ${row.value}`}
                      data-checked={
                        draftSelected.includes(row.value) ? true : undefined
                      }
                      onSelect={() => toggleValue(row.value)}
                    >
                      <DimensionIcon
                        dimension={option.breakdown}
                        value={row.value}
                      />
                      <span className="min-w-0 flex-1 truncate">{label}</span>
                      <span className="font-mono text-xs text-muted-foreground tabular-nums">
                        {row.visitors.toLocaleString()}
                      </span>
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            </>
          )}
        </CommandList>
      </Command>
      <div className="flex items-center gap-1.5 border-t border-border/60 p-1.5">
        <Button
          type="button"
          size="xs"
          variant="ghost"
          disabled={draftSelected.length === 0}
          onClick={() => onApply([], "is")}
        >
          Clear
        </Button>
        <Button
          type="button"
          size="xs"
          className="ml-auto"
          disabled={draftSelected.length === 0}
          onClick={() => onApply(draftSelected, draftOperator)}
        >
          Apply
        </Button>
      </div>
    </div>
  )
}

function GoalFilterCommand({
  slug,
  siteId,
  selected,
  operator,
  onApply,
}: {
  slug: string
  siteId: string
  selected: string | undefined
  operator: (typeof goalOperators)[number]
  onApply: (
    goalId: string | undefined,
    operator: (typeof goalOperators)[number]
  ) => void
}) {
  const [draftOperator, setDraftOperator] = useState(operator)
  const [draftId, setDraftId] = useState(selected)
  const definitions = useQuery(conversionDefinitionsQueryOptions(slug, siteId))
  const rows = definitions.data?.definitions ?? []

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap gap-1 border-b border-border/60 p-1.5">
        {goalOperators.map((value) => (
          <button
            key={value}
            type="button"
            className={cn(
              "rounded-md px-1.5 py-0.5 text-[11px] transition-colors",
              draftOperator === value
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            )}
            onClick={() => setDraftOperator(value)}
          >
            {filterOperatorLabels[value]}
          </button>
        ))}
      </div>
      {definitions.isPending ? (
        <div className="space-y-1.5 p-2">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      ) : definitions.isError ? (
        <p className="px-3 py-6 text-center text-xs text-muted-foreground">
          Could not load goals.
        </p>
      ) : rows.length === 0 ? (
        <p className="px-3 py-6 text-center text-xs text-muted-foreground">
          No goals yet.
        </p>
      ) : (
        <Command shouldFilter>
          <CommandList>
            <CommandGroup>
              {rows.map((row) => (
                <CommandItem
                  key={row.id}
                  value={`${row.label} ${row.kind === "page" ? row.pathPattern : row.eventName}`}
                  data-checked={draftId === row.id ? true : undefined}
                  onSelect={() => setDraftId(row.id)}
                >
                  <span className="min-w-0 flex-1 truncate">{row.label}</span>
                  <span className="max-w-28 truncate text-xs text-muted-foreground">
                    {row.kind === "page" ? row.pathPattern : row.eventName}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      )}
      <div className="flex items-center gap-1.5 border-t border-border/60 p-1.5">
        <Button
          type="button"
          size="xs"
          variant="ghost"
          disabled={draftId === undefined}
          onClick={() => onApply(undefined, "is")}
        >
          Clear
        </Button>
        <Button
          type="button"
          size="xs"
          className="ml-auto"
          disabled={draftId === undefined}
          onClick={() => {
            if (draftId) onApply(draftId, draftOperator)
          }}
        >
          Apply
        </Button>
      </div>
    </div>
  )
}
