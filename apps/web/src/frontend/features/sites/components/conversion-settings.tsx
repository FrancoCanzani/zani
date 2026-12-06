import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query"
import { toast } from "sonner"

import { Button } from "@components/ui/button"

import {
  conversionDefinitionsQueryOptions,
  deleteConversionDefinition,
} from "../api"
import { AddGoalDialog } from "./add-goal-dialog"
import { SettingsSection } from "./settings-section"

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
      await queryClient.invalidateQueries({
        queryKey: ["site-funnels", slug, siteId],
      })
      await queryClient.invalidateQueries({
        queryKey: ["funnel-stats", slug, siteId],
      })
      toast.success("Goal removed.")
    },
    onError: (error) => toast.error(error.message),
  })

  return (
    <SettingsSection
      id="goals"
      title="Goals"
      description="A signup, a purchase, or a thank-you page. They show on Traffic and Actors."
      action={
        canManage ? <AddGoalDialog slug={slug} siteId={siteId} /> : null
      }
    >
      {data.definitions.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">No goals yet.</p>
      ) : (
        <ul className="divide-y divide-border/60">
          {data.definitions.map((row) => (
            <li
              key={row.id}
              className="flex items-center justify-between gap-3 py-2.5 text-[13px] first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <div className="truncate font-medium">{row.label}</div>
                <div className="truncate font-mono text-[12px] text-muted-foreground">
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
    </SettingsSection>
  )
}
