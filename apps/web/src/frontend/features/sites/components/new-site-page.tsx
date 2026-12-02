import { useForm } from "@tanstack/react-form"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Link, getRouteApi } from "@tanstack/react-router"
import { useState } from "react"
import { toast } from "sonner"
import { z } from "zod"

import { CopyButton } from "@components/install-snippet"
import { Button } from "@components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@components/ui/field"
import { Input } from "@components/ui/input"

import { createSite, sitesQueryOptions, type Site } from "@features/sites/api"
import { rememberWriteKey } from "@features/sites/lib/write-key"
import { writeLastWorkspaceSlug } from "@features/workspaces/lib/last-workspace"
import { fieldErrors } from "@lib/utils"

const siteSchema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(80),
  domain: z.string().trim().min(1, "Enter a domain.").max(253),
})

type CreatedSite = {
  slug: string
  siteId: string
  name: string
  domain: string
  writeKey: string
}

function agentPrompt(site: CreatedSite) {
  const origin = window.location.origin
  return [
    `Install zani on ${site.name} (${site.domain}).`,
    "",
    `<script defer data-key="${site.writeKey}" src="${origin}/script.js"></script>`,
    "",
    `Add that once before </body>. On Next.js, put it in the root layout. Otherwise put it in the main HTML file. It records pageviews for ${site.domain} only.`,
    "",
    "After signup, call zani.identify(userId, { email }). Use the same userId as Stripe client_reference_id, or as customer metadata zani_user_id.",
  ].join("\n")
}

const routeApi = getRouteApi("/_authed/$slug/new")

export function NewSitePage() {
  const { slug } = routeApi.useParams()
  const queryClient = useQueryClient()
  const [created, setCreated] = useState<CreatedSite | null>(null)

  const addSite = useMutation({
    mutationFn: async (value: { name: string; domain: string }) => {
      const result = await createSite(slug, value)
      writeLastWorkspaceSlug(slug)
      rememberWriteKey(result.site.id, result.writeKey)
      return {
        slug,
        site: result.site,
        siteId: result.site.domain,
        name: result.site.name,
        domain: result.site.domain,
        writeKey: result.writeKey,
      }
    },
    onSuccess: async (result) => {
      setCreated({
        slug: result.slug,
        siteId: result.siteId,
        name: result.name,
        domain: result.domain,
        writeKey: result.writeKey,
      })
      // staleTime: "static" ignores invalidateQueries — seed so Open site works.
      queryClient.setQueryData(
        sitesQueryOptions(result.slug).queryKey,
        (previous: { sites: Site[] } | undefined) => ({
          sites: [...(previous?.sites ?? []), result.site],
        })
      )
      queryClient.removeQueries({ queryKey: ["sites-summary", result.slug] })
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const host =
    typeof window === "undefined" ? "" : window.location.hostname || "localhost"

  const form = useForm({
    defaultValues: {
      name: "",
      domain: host,
    },
    validators: {
      onSubmit: siteSchema,
    },
    onSubmit: async ({ value }) => {
      await addSite.mutateAsync({
        name: value.name.trim(),
        domain: value.domain.trim(),
      })
    },
  })

  return (
    <div className="mx-auto my-auto w-full min-w-0 max-w-sm">
      <h1 className="text-2xl font-light tracking-tight sm:text-4xl">
        {created ? created.name : "Add a site"}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        {created
          ? "Paste this into your agent."
          : "Must match the browser hostname that loads the script (this origin’s host for local or tunnel testing)."}
      </p>

      {created ? (
        <CreatedSitePrompt site={created} />
      ) : (
        <form
          className="mt-8"
          onSubmit={(event) => {
            event.preventDefault()
            event.stopPropagation()
            addSite.reset()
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
                    autoComplete="off"
                    autoFocus
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  <FieldError errors={fieldErrors(field.state.meta.errors)} />
                </Field>
              )}
            </form.Field>
            <form.Field name="domain">
              {(field) => (
                <Field data-invalid={field.state.meta.errors.length > 0}>
                  <FieldLabel htmlFor={field.name}>Domain</FieldLabel>
                  <Input
                    id={field.name}
                    name={field.name}
                    autoComplete="off"
                    spellCheck={false}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    placeholder={host || "example.com"}
                  />
                  <FieldError errors={fieldErrors(field.state.meta.errors)} />
                </Field>
              )}
            </form.Field>
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(isSubmitting) => (
                <div className="flex w-full gap-2">
                  <Button
                    asChild
                    variant="destructive"
                    className="min-w-0 flex-1 shrink"
                  >
                    <Link to="/$slug" params={{ slug }}>
                      Cancel
                    </Link>
                  </Button>
                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    className="min-w-0 flex-1 shrink"
                  >
                    {isSubmitting ? "Adding…" : "Add site"}
                  </Button>
                </div>
              )}
            </form.Subscribe>
          </FieldGroup>
        </form>
      )}
    </div>
  )
}

function CreatedSitePrompt({ site }: { site: CreatedSite }) {
  const prompt = agentPrompt(site)

  return (
    <div className="mt-8 space-y-4">
      <div className="min-w-0 bg-secondary">
        <div className="flex items-center gap-3 px-3 py-2">
          <span className="text-xs text-muted-foreground">Prompt</span>
          <CopyButton value={prompt} label="Copy prompt" className="ml-auto" />
        </div>
        <pre className="overflow-x-auto px-3 pb-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words">
          {prompt}
        </pre>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">
        Shown once. Paste it into your agent and read the diff before you ship.
        Or check our docs to set it up.
      </p>
      <Button asChild className="w-full">
        <Link
          to="/$slug/$siteId"
          params={{ slug: site.slug, siteId: site.siteId }}
        >
          Open site
        </Link>
      </Button>
    </div>
  )
}
