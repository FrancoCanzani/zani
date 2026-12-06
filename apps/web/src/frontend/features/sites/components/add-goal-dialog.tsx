import {
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@components/ui/dialog"
import { Field, FieldLabel } from "@components/ui/field"
import { Input } from "@components/ui/input"
import { workspaceQueryOptions } from "@features/workspaces/api"
import {
  canManageBusiness,
  parseWorkspaceRole,
} from "@features/workspaces/lib/role"

import {
  conversionDefinitionsQueryOptions,
  createConversionDefinition,
} from "../api"

type GoalKind = "event" | "page"

export function AddGoalDialog({
  slug,
  siteId,
}: {
  slug: string
  siteId: string
}) {
  const queryClient = useQueryClient()
  const { data: workspaceData } = useSuspenseQuery(workspaceQueryOptions(slug))
  const role = parseWorkspaceRole(workspaceData.workspace.role)
  const canManage = role !== null && canManageBusiness(role)
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<GoalKind>("event")
  const [eventName, setEventName] = useState("")
  const [pathPattern, setPathPattern] = useState("")
  const [label, setLabel] = useState("")

  const definitions = useQuery({
    ...conversionDefinitionsQueryOptions(slug, siteId),
    enabled: open,
  })

  function resetForm() {
    setKind("event")
    setEventName("")
    setPathPattern("")
    setLabel("")
  }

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
      resetForm()
      setOpen(false)
      toast.success("Goal added.")
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["site-conversions", slug, siteId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["site-actors", slug, siteId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["site-stats", slug, siteId],
        }),
      ])
    },
    onError: (error) => toast.error(error.message),
  })

  if (!canManage) return null

  const suggested = definitions.data?.suggested ?? []
  const defined = definitions.data?.definitions ?? []

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) resetForm()
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="xs">
          Add goal
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add goal</DialogTitle>
          <DialogDescription>
            Count a custom event, or a visit to a page.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (kind === "event" && !eventName.trim()) return
            if (kind === "page" && !pathPattern.trim()) return
            create.mutate()
          }}
        >
          <div className="flex flex-wrap gap-1" role="group" aria-label="Trigger">
            {(
              [
                ["event", "Custom event"],
                ["page", "Page"],
              ] as const
            ).map(([value, text]) => (
              <button
                key={value}
                type="button"
                aria-pressed={kind === value}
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
          {kind === "event" ? (
            <Field>
              <FieldLabel htmlFor="goal-event">Event name</FieldLabel>
              <Input
                id="goal-event"
                value={eventName}
                onChange={(event) => setEventName(event.target.value)}
                placeholder="signup"
                autoFocus
                autoComplete="off"
                spellCheck={false}
                maxLength={32}
              />
            </Field>
          ) : (
            <Field>
              <FieldLabel htmlFor="goal-path">Page path</FieldLabel>
              <Input
                id="goal-path"
                value={pathPattern}
                onChange={(event) => setPathPattern(event.target.value)}
                placeholder="/thanks or /checkout/*"
                autoFocus
                autoComplete="off"
                spellCheck={false}
                maxLength={2048}
              />
            </Field>
          )}
          <Field>
            <FieldLabel htmlFor="goal-label">Label</FieldLabel>
            <Input
              id="goal-label"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder={kind === "event" ? "Signup" : "Thank you"}
              autoComplete="off"
              maxLength={80}
            />
          </Field>
          {kind === "event" && suggested.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {suggested.map((item) => (
                <Button
                  key={item.eventName}
                  type="button"
                  size="xs"
                  variant="outline"
                  disabled={defined.some(
                    (row) =>
                      row.kind === "event" && row.eventName === item.eventName
                  )}
                  onClick={() => {
                    setEventName(item.eventName)
                    setLabel(item.label)
                  }}
                >
                  Use {item.eventName}
                </Button>
              ))}
            </div>
          ) : null}
          <div className="flex justify-end">
            <Button
              type="submit"
              size="sm"
              disabled={
                create.isPending ||
                (kind === "event" ? !eventName.trim() : !pathPattern.trim())
              }
            >
              {create.isPending ? "Adding…" : "Add goal"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
