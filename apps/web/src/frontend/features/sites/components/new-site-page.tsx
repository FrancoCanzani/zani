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

import { createSite, sitesQueryOptions } from "@features/sites/api"
import {
  rememberServerKey,
  rememberWriteKey,
} from "@features/sites/lib/write-key"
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
  serverKey: string
}

function agentPrompt(site: CreatedSite) {
  const origin = window.location.origin
  return [
    `Install zani on ${site.name} (${site.domain}).`,
    "",
    `<script defer data-key="${site.writeKey}" data-track-outbound="true" src="${origin}/script.js"></script>`,
    "",
    `Add that once before </body>. On Next.js, put it in the root layout. Otherwise put it in the main HTML file. It records pageviews and outbound links for ${site.domain} only. Add data-replay="true" to also enable session replay.`,
    "",
    'After signup, call zani.track("signup", { plan: "free" }) or define a conversion in site settings.',
    "",
    `To also capture non-JS AI crawlers and agents from your server or Cloudflare Worker, POST to ${origin}/api/v1/collect/server with header x-server-key: ${site.serverKey}.`,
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
      rememberServerKey(result.site.id, result.serverKey)
      queryClient.setQueryData(sitesQueryOptions(slug).queryKey, (current) => {
        const sites = current?.sites ?? []
        if (sites.some((item) => item.id === result.site.id)) {
          return { sites }
        }
        return { sites: [result.site, ...sites] }
      })
      return {
        slug,
        siteId: result.site.domain,
        name: result.site.name,
        domain: value.domain.trim(),
        writeKey: result.writeKey,
        serverKey: result.serverKey,
      }
    },
    onSuccess: async (result) => {
      setCreated(result)
      await queryClient.invalidateQueries({ queryKey: ["sites", result.slug] })
      await queryClient.invalidateQueries({
        queryKey: ["sites-summary", result.slug],
      })
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const form = useForm({
    defaultValues: {
      name: "",
      domain: "",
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
          : "The domain is the hostname visitors use."}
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
                    placeholder="example.com…"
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
                    variant="outline"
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
