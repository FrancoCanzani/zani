import { useForm } from "@tanstack/react-form"
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query"
import { Link, useRouter } from "@tanstack/react-router"
import { useState } from "react"
import { toast } from "sonner"
import { z } from "zod"

import { Button } from "@components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@components/ui/field"
import { Input } from "@components/ui/input"
import { Switch } from "@components/ui/switch"

import { OnboardingFrame } from "@features/auth/components/onboarding-frame"
import { authClient } from "@lib/auth/client"
import { sessionQueryOptions } from "@lib/auth/session"
import { fieldErrors } from "@lib/utils"

import {
  createWorkspace,
  workspaceQueryOptions,
  workspacesQueryOptions,
  type Workspace,
} from "../api"
import {
  readLastWorkspaceSlug,
  writeLastWorkspaceSlug,
} from "../lib/last-workspace"

const nameSchema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(80),
})

export function CreateWorkspacePage() {
  const { data } = useSuspenseQuery(workspacesQueryOptions())
  const last = readLastWorkspaceSlug()
  const cancelSlug =
    data.workspaces.find((workspace) => workspace.slug === last)?.slug ??
    data.workspaces[0]?.slug

  return (
    <NewWorkspacePage
      title="New workspace"
      description="Sites and the people who can see them live here."
      cancelSlug={cancelSlug}
    />
  )
}

export function NewWorkspacePage({
  title,
  description,
  cancelSlug,
  onboarding = false,
  onCreated,
}: {
  title: string
  description: string
  cancelSlug?: string
  onboarding?: boolean
  onCreated?: (workspace: Workspace) => void
}) {
  const [inviteNext, setInviteNext] = useState(false)
  const router = useRouter()
  const queryClient = useQueryClient()

  const form = useForm({
    defaultValues: { name: "" },
    validators: { onSubmit: nameSchema },
    onSubmit: async ({ value }) => {
      try {
        const { workspace } = await createWorkspace(value.name.trim())
        writeLastWorkspaceSlug(workspace.slug)
        queryClient.setQueryData(
          workspacesQueryOptions().queryKey,
          (current) => {
            const workspaces = current?.workspaces ?? []
            if (workspaces.some((item) => item.id === workspace.id)) {
              return { workspaces }
            }
            return { workspaces: [workspace, ...workspaces] }
          }
        )
        queryClient.setQueryData(
          workspaceQueryOptions(workspace.slug).queryKey,
          { workspace }
        )
        if (inviteNext && onCreated) {
          onCreated(workspace)
          return
        }
        await router.navigate({
          to: "/$slug",
          params: { slug: workspace.slug },
          replace: onboarding,
        })
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Could not create the workspace."
        )
      }
    },
  })

  const body = (
    <>
      {onboarding ? (
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground">Your workspace</p>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              void authClient.signOut({
                fetchOptions: {
                  onSuccess: async () => {
                    queryClient.clear()
                    queryClient.removeQueries({
                      queryKey: sessionQueryOptions.queryKey,
                    })
                    await router.invalidate()
                    await router.navigate({ to: "/sign-in" })
                  },
                },
              })
            }}
          >
            Sign out
          </Button>
        </div>
      ) : null}
      <h1
        className={
          onboarding
            ? "mt-4 text-4xl font-medium tracking-tight"
            : "text-4xl font-medium tracking-tight"
        }
      >
        {title}
      </h1>
      <p className="mt-2 text-base leading-relaxed text-muted-foreground">
        {description}
      </p>
      <form
        className="mt-8"
        onSubmit={(event) => {
          event.preventDefault()
          event.stopPropagation()
          void form.handleSubmit()
        }}
      >
        <FieldGroup>
          <form.Field name="name">
            {(field) => (
              <Field data-invalid={field.state.meta.errors.length > 0}>
                <FieldLabel htmlFor={field.name}>Name</FieldLabel>
                <Input
                  className="h-10 text-[16px] sm:text-base"
                  id={field.name}
                  name={field.name}
                  autoComplete="organization"
                  autoFocus
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  placeholder="Acme"
                  maxLength={80}
                />
                <FieldError errors={fieldErrors(field.state.meta.errors)} />
              </Field>
            )}
          </form.Field>
          {onboarding && onCreated ? (
            <label className="flex items-center justify-between gap-3 text-base">
              Invite teammates next
              <Switch checked={inviteNext} onCheckedChange={setInviteNext} />
            </label>
          ) : null}
          <div className={cancelSlug ? "flex w-full gap-2" : undefined}>
            {cancelSlug ? (
              <Button
                asChild
                variant="outline"
                size="lg"
                className="min-w-0 flex-1 shrink"
              >
                <Link to="/$slug" params={{ slug: cancelSlug }}>
                  Cancel
                </Link>
              </Button>
            ) : null}
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(isSubmitting) => (
                <Button
                  type="submit"
                  size="lg"
                  disabled={isSubmitting}
                  className={cancelSlug ? "min-w-0 flex-1 shrink" : "w-full"}
                >
                  {isSubmitting ? "Creating…" : "Create workspace"}
                </Button>
              )}
            </form.Subscribe>
          </div>
        </FieldGroup>
      </form>
    </>
  )

  if (onboarding) {
    return (
      <OnboardingFrame step={inviteNext ? 1 : undefined}>
        {body}
      </OnboardingFrame>
    )
  }

  return <main className="mx-auto my-auto w-full min-w-0 max-w-sm">{body}</main>
}
