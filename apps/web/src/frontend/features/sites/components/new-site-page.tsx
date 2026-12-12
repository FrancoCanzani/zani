import { useForm } from "@tanstack/react-form"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Link, getRouteApi } from "@tanstack/react-router"
import { useState } from "react"
import { toast } from "sonner"
import { z } from "zod"

import { BrowserSetup } from "@components/install-snippet"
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
  domain: string
  writeKey: string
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
        domain: result.site.domain,
        writeKey: result.writeKey,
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
    <div
      className={`mx-auto my-auto w-full min-w-0 ${created ? "max-w-lg" : "max-w-sm"}`}
    >
      <h1 className="text-4xl font-medium tracking-tight">
        {created ? "Install the tracking script" : "Add a site"}
      </h1>
      <p className="mt-2 text-base leading-relaxed text-muted-foreground">
        {created
          ? "Paste this script before the closing </body> tag on every page."
          : "Enter the name and domain of the site you want to track."}
      </p>

      {created ? (
        <div className="mt-6 space-y-6">
          <BrowserSetup writeKey={created.writeKey} domain={created.domain} />
          <Button asChild size="lg" className="w-full">
            <Link
              to="/$slug/$siteId"
              params={{ slug: created.slug, siteId: created.domain }}
            >
              Open dashboard
            </Link>
          </Button>
        </div>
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
                    className="h-10 text-[16px] sm:text-base"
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
                    className="h-10 text-[16px] sm:text-base"
                    id={field.name}
                    name={field.name}
                    autoComplete="off"
                    spellCheck={false}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    placeholder="example.com"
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
                    size="lg"
                    className="min-w-0 flex-1 shrink"
                  >
                    <Link to="/$slug" params={{ slug }}>
                      Cancel
                    </Link>
                  </Button>
                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    size="lg"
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
