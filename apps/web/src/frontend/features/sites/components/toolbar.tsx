import { useMatchRoute } from "@tanstack/react-router"
import { XIcon } from "lucide-react"

import { Button } from "@components/ui/button"

import type { StatsRange } from "../api"
import { ComparePicker } from "./compare-picker"
import { FilterMenu } from "./filter-menu"
import { RangePicker } from "./range-picker"
import {
  activeFilterChips,
  actorFilterLabels,
  clearFilterPatch,
  filterKeys,
  filterLabels,
  filterOperatorLabels,
  parseFilterValues,
  rangeLabels,
  zonedParts,
  type ActorFilterValue,
  type FilterKey,
  type SiteSearch,
} from "../lib/search"

function dateInputValue(iso: string, timeZone: string) {
  const { year, month, day } = zonedParts(Date.parse(iso), timeZone)
  if ([year, month, day].some(Number.isNaN)) return ""
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

const customDay = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
})

function customRangeLabel(from: string, to: string) {
  const day = (value: string) =>
    customDay.format(new Date(`${value.slice(0, 10)}T12:00`))
  const start = day(from)
  const end = day(to)
  return start === end ? start : `${start} – ${end}`
}

function clearFiltersPatch(): Partial<SiteSearch> {
  const patch: Partial<SiteSearch> = { goal: undefined, goal_op: undefined }
  for (const key of filterKeys) {
    Object.assign(patch, clearFilterPatch(key))
  }
  return patch
}

function chipLabel(value: string) {
  const values = parseFilterValues(value)
  if (values.length <= 1) return values[0] || "(none)"
  return `${values[0]} +${values.length - 1}`
}

function rangeTriggerLabel(search: SiteSearch) {
  if (search.range === "custom" && search.from && search.to) {
    return customRangeLabel(search.from, search.to)
  }
  return rangeLabels[search.range]
}

type ToolbarSurface =
  | "traffic"
  | "activity"
  | "actors"
  | "replay"
  | "heatmaps"
  | "other"

function useToolbarSurface(slug: string, siteId: string): ToolbarSurface {
  const matchRoute = useMatchRoute()
  const params = { slug, siteId }
  if (
    matchRoute({
      to: "/$slug/$siteId/activity",
      params,
      fuzzy: false,
      includeSearch: false,
    })
  ) {
    return "activity"
  }
  if (
    matchRoute({
      to: "/$slug/$siteId/actors",
      params,
      fuzzy: false,
      includeSearch: false,
    })
  ) {
    return "actors"
  }
  if (
    matchRoute({
      to: "/$slug/$siteId/replay",
      params,
      fuzzy: false,
      includeSearch: false,
    })
  ) {
    return "replay"
  }
  if (
    matchRoute({
      to: "/$slug/$siteId/heatmaps",
      params,
      fuzzy: false,
      includeSearch: false,
    })
  ) {
    return "heatmaps"
  }
  if (
    matchRoute({
      to: "/$slug/$siteId",
      params,
      fuzzy: false,
      includeSearch: false,
    })
  ) {
    return "traffic"
  }
  return "other"
}

export function Toolbar({
  slug,
  siteId,
  search,
  range,
  timeZone,
  patchSearch,
}: {
  slug: string
  siteId: string
  search: SiteSearch
  range: StatsRange
  timeZone: string
  patchSearch: (patch: Partial<SiteSearch>) => void
}) {
  const surface = useToolbarSurface(slug, siteId)
  const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
  const showFilter = surface === "traffic" || surface === "activity"
  const showRange =
    surface === "traffic" ||
    surface === "activity" ||
    surface === "actors" ||
    surface === "heatmaps"
  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      {search.live && surface === "traffic" ? (
        <>
          <span className="flex h-[26px] items-center gap-2 rounded-[7px] bg-muted px-2.5 text-[12px] text-foreground">
            <span aria-hidden className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
            </span>
            Last 30 minutes
          </span>
          <Button
            type="button"
            size="xs"
            variant="ghost"
            onClick={() => patchSearch({ live: undefined })}
          >
            Back to {rangeLabels[search.range].toLowerCase()}
          </Button>
        </>
      ) : null}

      {!search.live && showFilter ? (
        <FilterMenu search={search} range={range} patchSearch={patchSearch} />
      ) : null}

      {!search.live && showRange ? (
        <>
          <RangePicker
            range={search.range}
            from={search.from ?? dateInputValue(range.start, timeZone)}
            to={search.to ?? dateInputValue(range.end, timeZone)}
            timeZone={timeZone}
            localTz={localTz}
            label={rangeTriggerLabel(search)}
            onPreset={(next) =>
              patchSearch({
                range: next,
                from: undefined,
                to: undefined,
                live: undefined,
              })
            }
            onLive={
              surface === "traffic"
                ? () => patchSearch({ live: true })
                : undefined
            }
            onCustom={(from, to) =>
              patchSearch({
                range: "custom",
                from,
                to,
                live: undefined,
              })
            }
            onTimeZone={(tz) => patchSearch({ tz })}
          />
          {search.range === "custom" ? (
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              aria-label="Clear custom range"
              className="-ml-1.5"
              onClick={() =>
                patchSearch({
                  range: undefined,
                  from: undefined,
                  to: undefined,
                })
              }
            >
              <XIcon />
            </Button>
          ) : null}
          {surface === "traffic" ? (
            <ComparePicker
              mode={search.compare}
              compareFrom={search.compareFrom}
              compareTo={search.compareTo}
              onMode={(mode) =>
                patchSearch({
                  compare: mode === "off" ? undefined : mode,
                  compareFrom: undefined,
                  compareTo: undefined,
                })
              }
              onCustom={(from, to) =>
                patchSearch({
                  compare: "custom",
                  compareFrom: from,
                  compareTo: to,
                })
              }
            />
          ) : null}
        </>
      ) : null}
    </div>
  )
}

export function FilterChipRow({
  slug,
  siteId,
  search,
  patchSearch,
  goalLabel,
}: {
  slug: string
  siteId: string
  search: SiteSearch
  patchSearch: (patch: Partial<SiteSearch>) => void
  goalLabel?: string
}) {
  const surface = useToolbarSurface(slug, siteId)
  const chips = activeFilterChips(search)
  if (surface !== "traffic" && surface !== "activity") return null
  if (chips.length === 0) return null

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      {chips.map((chip) => (
        <Button
          key={`${chip.key}:${chip.operator}:${chip.value}`}
          type="button"
          size="xs"
          variant="secondary"
          onClick={() =>
            patchSearch(
              chip.key === "goal"
                ? { goal: undefined, goal_op: undefined }
                : clearFilterPatch(chip.key as FilterKey)
            )
          }
        >
          <span className="text-muted-foreground">
            {filterLabels[chip.key]}
            {chip.key === "actor"
              ? ""
              : ` ${filterOperatorLabels[chip.operator]}`}
          </span>
          {chip.key === "goal"
            ? (goalLabel ?? "Goal")
            : chip.key === "actor" && chip.value in actorFilterLabels
              ? actorFilterLabels[chip.value as ActorFilterValue]
              : chipLabel(chip.value)}
          <XIcon data-icon="inline-end" />
        </Button>
      ))}
      {chips.length > 1 ? (
        <Button
          type="button"
          size="xs"
          variant="ghost"
          onClick={() => patchSearch(clearFiltersPatch())}
        >
          Clear
        </Button>
      ) : null}
    </div>
  )
}
