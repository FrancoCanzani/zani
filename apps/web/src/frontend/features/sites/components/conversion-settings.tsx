import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@components/ui/button"
import { Field, FieldLabel } from "@components/ui/field"
import { Input } from "@components/ui/input"

import {
  conversionDefinitionsQueryOptions,
  createConversionDefinition,
  deleteConversionDefinition,
} from "../api"

type GoalKind = "event" | "page"

export function ConversionSettings({
  slug,
  siteId,
  canManage,
}: {
  slug: string
  siteId: string
  canManage: boolean
}) {
  const queryClient = useQueryClient()
  const { data } = useSuspenseQuery(
    conversionDefinitionsQueryOptions(slug, siteId)
  )
  const [kind, setKind] = useState<GoalKind>("event")
  const [eventName, setEventName] = useState("")
  const [pathPattern, setPathPattern] = useState("")
  const [label, setLabel] = useState("")

  const create = useMutation({
    mutationFn: () =>
      kind === "event"
        ? createConversionDefinition(slug, siteId, {
            kind: "event",
            eventName: eventName.trim().toLowerCase(),
            label: label.trim() || eventName.trim(),
          })
        : createConversionDefinition(slug, siteId, {
            kind: "page",
            pathPattern: pathPattern.trim(),
            label: label.trim() || pathPattern.trim(),
          }),
    onSuccess: async () => {
      setEventName("")
      setPathPattern("")
      setLabel("")
      await queryClient.invalidateQueries({
        queryKey: ["site-conversions", slug, siteId],
      })
      await queryClient.invalidateQueries({
        queryKey: ["site-actors", slug, siteId],
      })
      await queryClient.invalidateQueries({
        queryKey: ["site-stats", slug, siteId],
      })
      toast.success("Goal added.")
    },
    onError: (error) => toast.error(error.message),
  })

  const remove = useMutation({
    mutationFn: (conversionId: string) =>
      deleteConversionDefinition(slug, siteId, conversionId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["site-conversions", slug, siteId],
      })
      await queryClient.invalidateQueries({
        queryKey: ["site-actors", slug, siteId],
      })
      await queryClient.invalidateQueries({
        queryKey: ["site-stats", slug, siteId],
      })
      toast.success("Goal removed.")
    },
    onError: (error) => toast.error(error.message),
  })

  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-sm text-muted-foreground">Goals</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Track conversions from custom events or visits to a page path. Goals
          appear on Traffic and power Actors conversion analytics.
        </p>
      </div>

      {data.definitions.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border/80 px-3 py-4 text-[13px] text-muted-foreground">
          No goals yet. A common starting point is the{" "}
          <span className="font-mono">signup</span> event or a thank-you page.
        </p>
      ) : (
        <ul className="divide-y divide-border/60 rounded-xl border border-border/70">
          {data.definitions.map((row) => (
            <li
              key={row.id}
              className="flex items-center justify-between gap-3 px-3 py-2.5 text-[13px]"
            >
              <div>
                <div className="font-medium">{row.label}</div>
                <div className="font-mono text-[12px] text-muted-foreground">
                  {row.kind === "page"
                    ? `Page · ${row.pathPattern}`
                    : `Event · ${row.eventName}`}
                </div>
              </div>
              {canManage ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(row.id)}
                >
                  Remove
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {canManage ? (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (kind === "event" && !eventName.trim()) return
            if (kind === "page" && !pathPattern.trim()) return
            create.mutate()
          }}
        >
          <div className="flex flex-wrap gap-1">
            {(
              [
                ["event", "Custom event"],
                ["page", "Page"],
              ] as const
            ).map(([value, text]) => (
              <button
                key={value}
                type="button"
                className={`rounded-md px-2 py-1 text-[12px] transition-colors ${
                  kind === value
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:bg-muted/60"
                }`}
                onClick={() => setKind(value)}
              >
                {text}
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {kind === "event" ? (
              <Field>
                <FieldLabel htmlFor="conversion-event">Event name</FieldLabel>
                <Input
                  id="conversion-event"
                  value={eventName}
                  onChange={(event) => setEventName(event.target.value)}
                  placeholder="signup"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={32}
                />
              </Field>
            ) : (
              <Field>
                <FieldLabel htmlFor="conversion-path">Page path</FieldLabel>
                <Input
                  id="conversion-path"
                  value={pathPattern}
                  onChange={(event) => setPathPattern(event.target.value)}
                  placeholder="/thanks or /checkout/*"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={2048}
                />
              </Field>
            )}
            <Field>
              <FieldLabel htmlFor="conversion-label">Label</FieldLabel>
              <Input
                id="conversion-label"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                placeholder={kind === "event" ? "Signup" : "Thank you"}
                autoComplete="off"
                maxLength={80}
              />
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" size="sm" disabled={create.isPending}>
              Add goal
            </Button>
            {kind === "event"
              ? data.suggested.map((item) => (
                  <Button
                    key={item.eventName}
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={
                      create.isPending ||
                      data.definitions.some(
                        (row) =>
                          row.kind === "event" &&
                          row.eventName === item.eventName
                      )
                    }
                    onClick={() => {
                      setEventName(item.eventName)
                      setLabel(item.label)
                    }}
                  >
                    Use {item.eventName}
                  </Button>
                ))
              : null}
          </div>
        </form>
      ) : null}
    </section>
  )
}
