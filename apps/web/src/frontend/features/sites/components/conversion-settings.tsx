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
  const [eventName, setEventName] = useState("")
  const [label, setLabel] = useState("")

  const create = useMutation({
    mutationFn: () =>
      createConversionDefinition(slug, siteId, {
        eventName: eventName.trim().toLowerCase(),
        label: label.trim() || eventName.trim(),
      }),
    onSuccess: async () => {
      setEventName("")
      setLabel("")
      await queryClient.invalidateQueries({
        queryKey: ["site-conversions", slug, siteId],
      })
      await queryClient.invalidateQueries({
        queryKey: ["site-actors", slug, siteId],
      })
      toast.success("Conversion added.")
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
      toast.success("Conversion removed.")
    },
    onError: (error) => toast.error(error.message),
  })

  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-sm text-muted-foreground">Conversions</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Named events that count as conversions. Custom events that are not
          listed here stay ordinary events.
        </p>
      </div>

      {data.definitions.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border/80 px-3 py-4 text-[13px] text-muted-foreground">
          Conversion tracking is not configured. A common starting point is{" "}
          <span className="font-mono">signup</span>.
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
                  {row.eventName}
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
            if (!eventName.trim()) return
            create.mutate()
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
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
            <Field>
              <FieldLabel htmlFor="conversion-label">Label</FieldLabel>
              <Input
                id="conversion-label"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                placeholder="Signup"
                autoComplete="off"
                maxLength={80}
              />
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" size="sm" disabled={create.isPending}>
              Add conversion
            </Button>
            {data.suggested.map((item) => (
              <Button
                key={item.eventName}
                type="button"
                size="sm"
                variant="outline"
                disabled={
                  create.isPending ||
                  data.definitions.some(
                    (row) => row.eventName === item.eventName
                  )
                }
                onClick={() => {
                  setEventName(item.eventName)
                  setLabel(item.label)
                }}
              >
                Use {item.eventName}
              </Button>
            ))}
          </div>
        </form>
      ) : null}
    </section>
  )
}
