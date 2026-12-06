import { useForm } from "@tanstack/react-form"
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
  type QueryClient,
} from "@tanstack/react-query"
import { getRouteApi, notFound } from "@tanstack/react-router"
import { Suspense, useEffect, useState } from "react"
import { toast } from "sonner"
import { z } from "zod"

import {
  InstallSnippet,
  ServerInstallSnippet,
} from "@components/install-snippet"
import { Separator } from "@components/ui/separator"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@components/ui/alert-dialog"
import { Button } from "@components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@components/ui/field"
import { Input } from "@components/ui/input"

import { workspaceQueryOptions } from "@features/workspaces/api"
import {
  canManageBusiness,
  parseWorkspaceRole,
} from "@features/workspaces/lib/role"
import { fieldErrors } from "@lib/utils"

import {
  deleteSite,
  matchSite,
  replaceServerKey,
  replaceWriteKey,
  revokeServerKey,
  revokeSite,
  sitesQueryOptions,
  updateSite,
} from "../api"
import { ConversionSettings } from "./conversion-settings"
import { FunnelSettings } from "./funnel-settings"
import { InstallStatus } from "./install-status"
import { PropertySettings } from "./property-settings"
import { SettingsSection } from "./settings-section"
import { SiteNav } from "./site-nav"
import { SettingsSectionSkeleton } from "./skeletons"
import {
  useRememberedServerKey,
  useRememberedWriteKey,
} from "../lib/write-key"

const routeApi = getRouteApi("/_authed/$slug/$siteId/settings")

const hostnamePattern =
  /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/

function normalizeDomain(value: string) {
  return value.trim().toLowerCase().replace(/\.$/, "")
}

const detailsSchema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(80),
  domain: z
    .string()
    .trim()
    .min(1, "Enter a domain.")
    .refine(
      (value) => hostnamePattern.test(normalizeDomain(value)),
      "Enter a domain like example.com."
    ),
})

async function refreshSite(
  queryClient: QueryClient,
  slug: string,
  siteId: string
) {
  await queryClient.invalidateQueries({ queryKey: ["sites", slug] })
  await queryClient.invalidateQueries({ queryKey: ["sites-summary", slug] })
  await queryClient.invalidateQueries({
    queryKey: ["site-stats", slug, siteId],
  })
}

export function SiteSettingsPage() {
  const { slug, siteId } = routeApi.useParams()
  const navigate = routeApi.useNavigate()
  const queryClient = useQueryClient()
  const { data } = useSuspenseQuery(sitesQueryOptions(slug))
  const { data: workspaceData } = useSuspenseQuery(workspaceQueryOptions(slug))
  const site = matchSite(data.sites, siteId)
  if (!site) throw notFound()

  const role = parseWorkspaceRole(workspaceData.workspace.role)
  const canManage = role ? canManageBusiness(role) : false
  const { writeKey, setWriteKey } = useRememberedWriteKey(site.id)
  const { serverKey, setServerKey } = useRememberedServerKey(site.id)
  const [writeKeyNote, setWriteKeyNote] = useState("Shown once.")
  const [serverKeyNote, setServerKeyNote] = useState("Shown once.")
  const [rotateOpen, setRotateOpen] = useState(false)
  const [rotateServerOpen, setRotateServerOpen] = useState(false)
  const [revokeServerOpen, setRevokeServerOpen] = useState(false)
  const [revokeOpen, setRevokeOpen] = useState(false)
  const [revokeConfirm, setRevokeConfirm] = useState("")
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState("")

  const save = useMutation({
    mutationFn: (body: { name?: string; domain?: string }) =>
      updateSite(slug, siteId, body),
    onSuccess: async () => {
      await refreshSite(queryClient, slug, siteId)
      toast.success("Site saved.")
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const rotate = useMutation({
    mutationFn: () => replaceWriteKey(slug, siteId),
    onSuccess: (result) => {
      setWriteKey(result.writeKey)
      setWriteKeyNote("Shown once. The previous key no longer works.")
      setRotateOpen(false)
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const rotateServer = useMutation({
    mutationFn: () => replaceServerKey(slug, siteId),
    onSuccess: async (result) => {
      setServerKey(result.serverKey)
      setServerKeyNote("Shown once. The previous server key no longer works.")
      setRotateServerOpen(false)
      await refreshSite(queryClient, slug, siteId)
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const removeServer = useMutation({
    mutationFn: () => revokeServerKey(slug, siteId),
    onSuccess: async () => {
      setServerKey(null)
      setRevokeServerOpen(false)
      await refreshSite(queryClient, slug, siteId)
      toast.success("Server key removed.")
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const revoke = useMutation({
    mutationFn: () => revokeSite(slug, siteId),
    onSuccess: async () => {
      setRevokeOpen(false)
      await refreshSite(queryClient, slug, siteId)
      toast.success("Site revoked.")
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const remove = useMutation({
    mutationFn: () => deleteSite(slug, siteId),
    onSuccess: async () => {
      setDeleteOpen(false)
      await queryClient.invalidateQueries({ queryKey: ["sites", slug] })
      await queryClient.invalidateQueries({ queryKey: ["sites-summary", slug] })
      toast.success("Site deleted.")
      await navigate({ to: "/$slug", params: { slug }, replace: true })
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const form = useForm({
    defaultValues: {
      name: site.name,
      domain: site.domain,
    },
    validators: {
      onSubmit: detailsSchema,
    },
    onSubmit: async ({ value, formApi }) => {
      const name = value.name.trim()
      const domain = normalizeDomain(value.domain)
      const body: { name?: string; domain?: string } = {}
      if (name !== site.name) body.name = name
      if (domain !== site.domain) body.domain = domain
      if (!body.name && !body.domain) return
      await save.mutateAsync(body)
      formApi.setFieldValue("name", name)
      formApi.setFieldValue("domain", domain)
      if (body.domain && body.domain !== siteId) {
        await navigate({
          to: "/$slug/$siteId/settings",
          params: { slug, siteId: body.domain },
          replace: true,
          resetScroll: false,
        })
      }
    },
  })

  useEffect(() => {
    form.reset({ name: site.name, domain: site.domain })
  }, [form, site.domain, site.id, site.name])

  const links = [
    { id: "general", label: "General" },
    { id: "goals", label: "Goals" },
    { id: "funnels", label: "Funnels" },
    { id: "properties", label: "Properties" },
    ...(canManage
      ? [
          { id: "install", label: "Install" },
          { id: "danger", label: "Danger" },
        ]
      : []),
  ]

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 pb-24">
      <div className="space-y-1">
        <h1 className="text-2xl font-medium tracking-tight">Settings</h1>
        <p className="truncate text-sm text-muted-foreground">{site.name}</p>
      </div>

      <div className="grid items-start gap-6 md:grid-cols-[10.5rem_minmax(0,1fr)]">
        <nav className="flex gap-1 overflow-x-auto md:sticky md:top-24 md:flex-col">
          {links.map((link) => (
            <a
              key={link.id}
              href={`#${link.id}`}
              className="rounded-md px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex min-w-0 flex-col gap-4">
      <SettingsSection
        id="general"
        title="General"
        description="The name and domain for this site."
      >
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
                      autoComplete="off"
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
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                      placeholder="example.com…"
                      maxLength={253}
                    />
                    <FieldError errors={fieldErrors(field.state.meta.errors)} />
                  </Field>
                )}
              </form.Field>
            </FieldGroup>
            <form.Subscribe
              selector={(state) => [state.isSubmitting, state.values]}
            >
              {([isSubmitting, values]) => {
                const current = values as { name: string; domain: string }
                const unchanged =
                  current.name.trim() === site.name &&
                  normalizeDomain(current.domain) === site.domain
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
          <dl className="space-y-3">
            <div className="space-y-1">
              <dt className="text-sm text-muted-foreground">Name</dt>
              <dd className="truncate">{site.name}</dd>
            </div>
            <div className="space-y-1">
              <dt className="text-sm text-muted-foreground">Domain</dt>
              <dd className="truncate">{site.domain}</dd>
            </div>
          </dl>
        )}
      </SettingsSection>

      <Suspense fallback={<SettingsSectionSkeleton title="Goals" rows={3} />}>
        <ConversionSettings
          slug={slug}
          siteId={siteId}
          canManage={canManage}
        />
      </Suspense>

      <Suspense fallback={<SettingsSectionSkeleton title="Funnels" rows={2} />}>
        <FunnelSettings slug={slug} siteId={siteId} canManage={canManage} />
      </Suspense>

      <Suspense fallback={<SettingsSectionSkeleton title="Properties" rows={3} />}>
        <PropertySettings slug={slug} siteId={siteId} />
      </Suspense>

      {canManage ? (
        <SettingsSection
          id="install"
          title="Install"
          description="Browser script for humans and browser agents, plus a server key for crawlers and non-JS agents."
        >
          {site.revokedAt !== null ? (
            <p className="text-sm leading-relaxed text-muted-foreground">
              Collection is stopped, so the script and server key no longer
              record events.
            </p>
          ) : (
            <div className="space-y-5">
              <div className="space-y-3">
                <InstallStatus slug={slug} siteId={siteId} domain={site.domain} />
                {writeKey ? (
                  <InstallSnippet
                    label="Write key"
                    writeKey={writeKey}
                    note={writeKeyNote}
                  />
                ) : (
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    The write key is shown once, when you add the site or rotate
                    it.
                  </p>
                )}
                <Button
                  type="button"
                  variant="outline"
                  disabled={rotate.isPending}
                  onClick={() => {
                    rotate.reset()
                    setRotateOpen(true)
                  }}
                >
                  Rotate write key
                </Button>
              </div>

              <Separator />

              <div className="space-y-3">
                <div className="space-y-1">
                  <h3 className="text-sm font-medium">Server ingestion</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Capture AI crawlers and agents that don&apos;t run
                    JavaScript (GPTBot, ClaudeBot, ChatGPT-User, PerplexityBot).
                  </p>
                </div>
                {serverKey ? (
                  <ServerInstallSnippet
                    serverKey={serverKey}
                    note={serverKeyNote}
                  />
                ) : (
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {site.hasServerKey
                      ? "A server key is active. Shown once when created or rotated."
                      : "No server key configured."}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={rotateServer.isPending}
                    onClick={() => {
                      rotateServer.reset()
                      if (site.hasServerKey) {
                        setRotateServerOpen(true)
                      } else {
                        rotateServer.mutate()
                      }
                    }}
                  >
                    {rotateServer.isPending
                      ? "Generating…"
                      : site.hasServerKey
                        ? "Rotate server key"
                        : "Generate server key"}
                  </Button>
                  {site.hasServerKey ? (
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={removeServer.isPending}
                      onClick={() => {
                        removeServer.reset()
                        setRevokeServerOpen(true)
                      }}
                    >
                      Remove server key
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>
          )}
        </SettingsSection>
      ) : null}

      {canManage ? (
        <SettingsSection
          id="danger"
          title="Danger"
          description="Revoke collection while keeping historical stats, or permanently delete this site and all of its data."
        >
          <div className="flex flex-wrap items-center gap-2">
            {site.revokedAt !== null ? (
              <p className="w-full text-sm leading-relaxed text-muted-foreground">
                Collection is stopped. New pageviews are not recorded.
              </p>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  revoke.reset()
                  setRevokeConfirm("")
                  setRevokeOpen(true)
                }}
              >
                Revoke site
              </Button>
            )}
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                remove.reset()
                setDeleteConfirm("")
                setDeleteOpen(true)
              }}
            >
              Delete site
            </Button>
          </div>
        </SettingsSection>
      ) : null}
        </div>
      </div>

      <AlertDialog open={rotateOpen} onOpenChange={setRotateOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Rotate the write key?</AlertDialogTitle>
            <AlertDialogDescription>
              The current key stops working. Paste the new script on the site.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={rotate.isPending}>
              Cancel
            </AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={rotate.isPending}
              onClick={() => {
                void rotate.mutate()
              }}
            >
              {rotate.isPending ? "Rotating…" : "Rotate key"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={rotateServerOpen} onOpenChange={setRotateServerOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Rotate the server key?</AlertDialogTitle>
            <AlertDialogDescription>
              The current server key stops working immediately. Update your
              Worker or server middleware with the new key.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={rotateServer.isPending}>
              Cancel
            </AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={rotateServer.isPending}
              onClick={() => {
                void rotateServer.mutate()
              }}
            >
              {rotateServer.isPending ? "Rotating…" : "Rotate server key"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={revokeServerOpen} onOpenChange={setRevokeServerOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove the server key?</AlertDialogTitle>
            <AlertDialogDescription>
              Requests sent to /api/v1/collect/server with the current key will
              be rejected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removeServer.isPending}>
              Cancel
            </AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={removeServer.isPending}
              onClick={() => {
                void removeServer.mutate()
              }}
            >
              {removeServer.isPending ? "Removing…" : "Remove server key"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={revokeOpen}
        onOpenChange={(open) => {
          setRevokeOpen(open)
          if (!open) setRevokeConfirm("")
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke this site?</AlertDialogTitle>
            <AlertDialogDescription>
              New pageviews stop. Stats already collected stay available. Type{" "}
              {site.domain} to confirm.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Input
            value={revokeConfirm}
            autoFocus
            autoComplete="off"
            spellCheck={false}
            disabled={revoke.isPending}
            aria-label={`Type ${site.domain} to revoke`}
            placeholder={site.domain}
            onChange={(event) => setRevokeConfirm(event.target.value)}
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={revoke.isPending}>
              Cancel
            </AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={
                revoke.isPending ||
                revokeConfirm.trim().toLowerCase() !==
                  site.domain.trim().toLowerCase()
              }
              onClick={() => {
                void revoke.mutate()
              }}
            >
              {revoke.isPending ? "Revoking…" : "Revoke site"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={deleteOpen}
        onOpenChange={(open) => {
          setDeleteOpen(open)
          if (!open) setDeleteConfirm("")
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this site?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the site, all recorded events, goals,
              funnels, and sessions. Type {site.domain} to confirm.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Input
            value={deleteConfirm}
            autoFocus
            autoComplete="off"
            spellCheck={false}
            disabled={remove.isPending}
            aria-label={`Type ${site.domain} to delete`}
            placeholder={site.domain}
            onChange={(event) => setDeleteConfirm(event.target.value)}
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>
              Cancel
            </AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={
                remove.isPending ||
                deleteConfirm.trim().toLowerCase() !==
                  site.domain.trim().toLowerCase()
              }
              onClick={() => {
                void remove.mutate()
              }}
            >
              {remove.isPending ? "Deleting…" : "Delete site"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <SiteNav slug={slug} siteId={siteId} />
    </div>
  )
}
