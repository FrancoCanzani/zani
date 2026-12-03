import { getRouteApi, useNavigate } from "@tanstack/react-router"
import { startTransition } from "react"

import { statsQueryFromSearch } from "../api"
import {
  dependentFilters,
  joinFilterValues,
  operatorFromSearch,
  operatorKey,
  parseFilterValues,
  type FilterKey,
  type FilterOperator,
  type OperatorFilterKey,
  type SiteSearch,
} from "./search"

const routeApi = getRouteApi("/_authed/$slug/$siteId/_dashboard")

export function useSiteSearch() {
  const { slug, siteId } = routeApi.useParams()
  const search = routeApi.useSearch()
  const navigate = useNavigate()

  function patchSearch(patch: Partial<SiteSearch>) {
    startTransition(() => {
      void navigate({
        to: ".",
        search: () => {
          const next = { ...search, ...patch }
          for (const key of Object.keys(patch) as Array<keyof SiteSearch>) {
            if (patch[key] === undefined) delete next[key]
          }
          return next
        },
        resetScroll: false,
      })
    })
  }

  function toggleFilter(key: FilterKey, value: string) {
    if (key === "actor") {
      patchSearch({
        ...dependentFilters(key),
        actor: search.actor === value ? undefined : (value as never),
      })
      return
    }

    const current = parseFilterValues(search[key])
    const operator = operatorFromSearch(search, key)
    const exists = current.includes(value)
    const nextValues =
      operator === "is" || operator === "is_not"
        ? exists
          ? current.filter((item) => item !== value)
          : [...current, value]
        : exists
          ? []
          : [value]

    patchSearch({
      ...dependentFilters(key),
      [key]: joinFilterValues(nextValues),
      [operatorKey(key)]:
        nextValues.length === 0
          ? undefined
          : operator === "is"
            ? undefined
            : operator,
    })
  }

  function setFilter(
    key: OperatorFilterKey,
    values: string[],
    operator: FilterOperator = "is"
  ) {
    patchSearch({
      ...dependentFilters(key),
      [key]: joinFilterValues(values),
      [operatorKey(key)]:
        values.length === 0 || operator === "is" ? undefined : operator,
    })
  }

  return {
    slug,
    siteId,
    search,
    timeZone: search.tz || "UTC",
    ...statsQueryFromSearch(search),
    patchSearch,
    toggleFilter,
    setFilter,
  }
}
