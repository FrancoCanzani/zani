import { useForm } from "@tanstack/react-form"
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query"
import { Link, getRouteApi, useRouter } from "@tanstack/react-router"
import { toast } from "sonner"
import { z } from "zod"

import { Button } from "@components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@components/ui/field"
import { Input } from "@components/ui/input"

import { fieldErrors } from "@lib/utils"

import {
  updateWorkspace,
  workspaceQueryOptions,
  workspacesQueryOptions,
  type Workspace,
} from "../api"
import { writeLastWorkspaceSlug } from "../lib/last-workspace"
import { PeoplePanel } from "./people-panel"
import { canManageBusiness, parseWorkspaceRole } from "../lib/role"

const routeApi = getRouteApi("/_authed/$slug/settings")
const sessionApi = getRouteApi("/_authed")

const settingsSchema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Enter a URL.")
    .max(48)
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Use letters, numbers, and hyphens."
    ),
})

export function WorkspaceSettingsPage() {
  const { slug } = routeApi.useParams()
  const { session } = sessionApi.useRouteContext()
  const router = useRouter()
  const queryClient = useQueryClient()
  const { data } = useSuspenseQuery(workspaceQueryOptions(slug))
  const role = parseWorkspaceRole(data.workspace.role)
  const canManage = role ? canManageBusiness(role) : false

  const save = useMutation({
    mutationFn: (body: { name: string; slug: string }) =>
      updateWorkspace(slug, body),
    onSuccess: async (result) => {
      const next = result.workspace.slug
      writeLastWorkspaceSlug(next)
      queryClient.setQueryData(["workspace", next], {
        workspace: result.workspace,
      })
      if (next !== slug) {
        queryClient.removeQueries({ queryKey: ["workspace", slug] })
      }
      queryClient.setQueryData(
        workspacesQueryOptions().queryKey,
        (previous: { workspaces: Workspace[] } | undefined) => {
          if (!previous) return { workspaces: [result.workspace] }
          return {
            workspaces: previous.workspaces.map((row) =>
              row.id === result.workspace.id ? result.workspace : row
            ),
          }
        }
      )
      if (next !== slug) {
        await router.navigate({
          to: "/$slug/settings",
          params: { slug: next },
          replace: true,
        })
      }
      toast.success("Workspace saved.")
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const form = useForm({
    defaultValues: { name: data.workspace.name, slug: data.workspace.slug },
    validators: { onSubmit: settingsSchema },
    onSubmit: async ({ value }) => {
      await save.mutateAsync({
        name: value.name.trim(),
        slug: value.slug.trim().toLowerCase(),
      })
    },
  })

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-10">
      <div className="space-y-4">
        <Link
          to="/$slug"
          params={{ slug }}
          className="text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          Back
        </Link>
        <div className="space-y-1">
          <h1 className="text-4xl font-light tracking-tight">Workspace</h1>
          <p className="truncate text-sm text-muted-foreground">
            {data.workspace.name}
          </p>
        </div>
      </div>

      <section className="space-y-3">
        {canManage ? (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault()
              event.stopPropagation()
              save.reset()
              void form.handleSubmit()
            }}
          >
            <FieldGroup>
              <form.Field name="name">
                {(field) => (
                  <Field data-invalid={field.state.meta.errors.length > 0}>
                    <FieldLabel htmlFor={field.name}>Name</FieldLabel>
                    <Input
                      id={field.name}
                      name={field.name}
                      autoComplete="organization"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                      maxLength={80}
                    />
                    <FieldError errors={fieldErrors(field.state.meta.errors)} />
                  </Field>
                )}
              </form.Field>
              <form.Field name="slug">
                {(field) => (
                  <Field data-invalid={field.state.meta.errors.length > 0}>
                    <FieldLabel htmlFor={field.name}>URL</FieldLabel>
                    <Input
                      id={field.name}
                      name={field.name}
                      autoComplete="off"
                      spellCheck={false}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                      maxLength={48}
                    />
                    <FieldError errors={fieldErrors(field.state.meta.errors)} />
                  </Field>
                )}
              </form.Field>
            </FieldGroup>
            <form.Subscribe
              selector={(state) => ({
                isSubmitting: state.isSubmitting,
                name: state.values.name,
                slug: state.values.slug,
              })}
            >
              {({ isSubmitting, name, slug: nextSlug }) => {
                const unchanged =
                  name.trim() === data.workspace.name &&
                  nextSlug.trim().toLowerCase() === data.workspace.slug
                return (
                  <Button
                    type="submit"
                    disabled={Boolean(isSubmitting) || unchanged}
                  >
                    {isSubmitting ? "Saving…" : "Save"}
                  </Button>
                )
              }}
            </form.Subscribe>
          </form>
        ) : (
          <p>{data.workspace.name}</p>
        )}
      </section>

      <PeoplePanel slug={slug} email={session.user.email} />
    </div>
  )
}
