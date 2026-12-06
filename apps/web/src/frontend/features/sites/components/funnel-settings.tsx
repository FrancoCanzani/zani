import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query"
import { ChevronDown, ChevronUp, X } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@components/ui/dialog"
import { Field, FieldLabel } from "@components/ui/field"
import { Input } from "@components/ui/input"

import {
  conversionDefinitionsQueryOptions,
  createFunnel,
  deleteFunnel,
  siteFunnelsQueryOptions,
} from "../api"
import { SettingsSection } from "./settings-section"

const maxSteps = 8

export function FunnelSettings({
  slug,
  siteId,
  canManage,
}: {
  slug: string
  siteId: string
  canManage: boolean
}) {
  const queryClient = useQueryClient()
  const { data } = useSuspenseQuery(siteFunnelsQueryOptions(slug, siteId))
  const { data: goals } = useSuspenseQuery(
    conversionDefinitionsQueryOptions(slug, siteId)
  )

  const remove = useMutation({
    mutationFn: (funnelId: string) => deleteFunnel(slug, siteId, funnelId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["site-funnels", slug, siteId],
      })
      await queryClient.invalidateQueries({
        queryKey: ["funnel-stats", slug, siteId],
      })
      toast.success("Funnel removed.")
    },
    onError: (error) => toast.error(error.message),
  })

  return (
    <SettingsSection
      id="funnels"
      title="Funnels"
      description="Visitors who reach each goal, in order, within 24 hours. Other pageviews in between still count."
      action={
        canManage ? (
          <AddFunnelDialog
            slug={slug}
            siteId={siteId}
            goals={goals.definitions.map((row) => ({
              id: row.id,
              label: row.label,
            }))}
          />
        ) : null
      }
    >
      {data.funnels.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">
          {goals.definitions.length < 2
            ? "Add two goals, then build a funnel from them."
            : "No funnels yet."}
        </p>
      ) : (
        <ul className="divide-y divide-border/60">
          {data.funnels.map((funnel) => (
            <li
              key={funnel.id}
              className="flex items-center justify-between gap-3 py-2.5 text-[13px] first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <div className="truncate font-medium">{funnel.name}</div>
                <div className="truncate text-muted-foreground">
                  {funnel.steps.map((step) => step.label).join(" → ") ||
                    "This funnel needs two goals."}
                </div>
              </div>
              {canManage ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(funnel.id)}
                >
                  Remove
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </SettingsSection>
  )
}

function AddFunnelDialog({
  slug,
  siteId,
  goals,
}: {
  slug: string
  siteId: string
  goals: Array<{ id: string; label: string }>
}) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [stepIds, setStepIds] = useState<string[]>(["", ""])

  const create = useMutation({
    mutationFn: () =>
      createFunnel(slug, siteId, {
        name: name.trim(),
        steps: stepIds,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["site-funnels", slug, siteId],
      })
      setOpen(false)
      toast.success("Funnel added.")
    },
    onError: (error) => toast.error(error.message),
  })

  function reset() {
    setName("")
    setStepIds(["", ""])
    create.reset()
  }

  const ready =
    name.trim().length > 0 &&
    stepIds.length >= 2 &&
    stepIds.every((id) => id !== "") &&
    new Set(stepIds).size === stepIds.length

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) reset()
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" size="sm" disabled={goals.length < 2}>
          Add funnel
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add funnel</DialogTitle>
          <DialogDescription>
            Pick 2 to 8 goals. Visitors have 24 hours after the first step.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (!ready || create.isPending) return
            create.mutate()
          }}
        >
          <Field>
            <FieldLabel htmlFor="funnel-name">Name</FieldLabel>
            <Input
              id="funnel-name"
              value={name}
              autoComplete="off"
              maxLength={80}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <div className="space-y-2">
            <FieldLabel>Steps</FieldLabel>
            {stepIds.map((stepId, index) => (
              <div key={index} className="flex items-center gap-1.5">
                <span className="w-4 shrink-0 text-xs text-muted-foreground tabular-nums">
                  {index + 1}
                </span>
                <select
                  aria-label={`Step ${index + 1}`}
                  className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  value={stepId}
                  onChange={(event) => {
                    const next = [...stepIds]
                    next[index] = event.target.value
                    setStepIds(next)
                  }}
                >
                  <option value="">Choose a goal</option>
                  {goals.map((goal) => (
                    <option
                      key={goal.id}
                      value={goal.id}
                      disabled={
                        stepIds.includes(goal.id) && goal.id !== stepId
                      }
                    >
                      {goal.label}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Move step up"
                  disabled={index === 0}
                  onClick={() => setStepIds(moveStep(stepIds, index, -1))}
                >
                  <ChevronUp />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Move step down"
                  disabled={index === stepIds.length - 1}
                  onClick={() => setStepIds(moveStep(stepIds, index, 1))}
                >
                  <ChevronDown />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Remove step"
                  disabled={stepIds.length <= 2}
                  onClick={() =>
                    setStepIds(stepIds.filter((_, item) => item !== index))
                  }
                >
                  <X />
                </Button>
              </div>
            ))}
            {stepIds.length < maxSteps && stepIds.length < goals.length ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setStepIds([...stepIds, ""])}
              >
                Add step
              </Button>
            ) : null}
          </div>
          <DialogFooter>
            <Button type="submit" disabled={!ready || create.isPending}>
              {create.isPending ? "Adding…" : "Add funnel"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function moveStep(steps: string[], index: number, delta: number) {
  const target = index + delta
  if (target < 0 || target >= steps.length) return steps
  const next = [...steps]
  const [item] = next.splice(index, 1)
  next.splice(target, 0, item ?? "")
  return next
}
