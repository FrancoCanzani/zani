import { useForm } from "@tanstack/react-form"
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
  type QueryClient,
} from "@tanstack/react-query"
import {
  getRouteApi,
  Link,
  notFound,
  useLocation,
} from "@tanstack/react-router"
import { motion, useReducedMotion } from "motion/react"
import { Suspense, useEffect, useState } from "react"
import { toast } from "sonner"
import { z } from "zod"

import {
  InstallSnippet,
  ServerInstallSnippet,
} from "@components/install-snippet"
import { HeaderBlurMask } from "@components/layout/header-blur-mask"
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
import { cn, fieldErrors } from "@lib/utils"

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
import { SettingsEmpty, SettingsSection } from "./settings-section"
import { SiteNav } from "./site-nav"
import { SiteSwitcher } from "./site-switcher"
import { SettingsSectionSkeleton } from "./skeletons"
import { useRememberedServerKey, useRememberedWriteKey } from "../lib/write-key"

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

function SettingsNav({
  canManage,
  revoked,
}: {
  canManage: boolean
  revoked: boolean
}) {
  const reduceMotion = useReducedMotion()
  const [keyboard, setKeyboard] = useState(false)
  const instant = reduceMotion || keyboard
  const hash = useLocation({ select: (location) => location.hash })
  const links = [
    { id: "general", label: "General" },
    ...(canManage && !revoked
      ? [
          { id: "install", label: "Browser script" },
          { id: "server", label: "Server tracking" },
        ]
      : []),
    { id: "goals", label: "Goals" },
    { id: "funnels", label: "Funnels" },
    { id: "properties", label: "Properties" },
    ...(canManage ? [{ id: "danger", label: "Danger zone" }] : []),
  ]
  const selected = links.some((link) => link.id === hash) ? hash : "general"

  return (
    <motion.nav
      layoutScroll
      aria-label="Site settings"
      onKeyDownCapture={() => setKeyboard(true)}
      onPointerDownCapture={() => setKeyboard(false)}
      className="no-scrollbar sticky top-11 z-10 flex gap-1 overflow-x-auto bg-background py-2 md:top-16 md:flex-col md:py-0"
    >
      {links.map(({ id, label }) => (
        <Link
          key={id}
          to="."
          hash={id}
          hashScrollIntoView={{ behavior: instant ? "instant" : "smooth" }}
          activeOptions={{ includeHash: true }}
          aria-current={selected === id ? "location" : undefined}
          className={cn(
            "relative shrink-0 rounded-md px-2.5 py-1.5 text-sm whitespace-nowrap focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
            selected === id
              ? "text-foreground"
              : "text-muted-foreground can-hover:hover:bg-panel can-hover:hover:text-foreground",
            id === "danger" && "md:mt-3"
          )}
        >
          {selected === id && (
            <motion.span
              aria-hidden
              layoutId="settings-selection"
              initial={false}
              className="pointer-events-none absolute inset-0 rounded-md bg-muted"
              transition={{
                duration: instant ? 0 : 0.25,
                ease: [0.77, 0, 0.175, 1],
                opacity: { duration: 0 },
              }}
            />
          )}
          <span className="relative z-10">{label}</span>
        </Link>
      ))}
    </motion.nav>
  )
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

  const revoked = site.revokedAt !== null

  return (
    <div className="flex flex-col gap-4">
      <div className="sticky top-0 z-20 -mx-4 px-4 pt-4 sm:-mx-6 sm:px-6">
        <HeaderBlurMask />
        <div className="flex items-center gap-4">
          <div className="-mx-2 min-w-0">
            <SiteSwitcher slug={slug} domain={site.domain} />
          </div>
          <h1 className="text-sm font-normal tracking-normal text-muted-foreground">
            Settings
          </h1>
        </div>
      </div>
      <div className="grid min-w-0 grid-cols-1 items-start gap-2 md:grid-cols-[9rem_minmax(0,1fr)] md:gap-9">
        <SettingsNav canManage={canManage} revoked={revoked} />
        <div className="grid min-w-0 grid-cols-1 gap-5 [&>[id]]:scroll-mt-24 md:[&>[id]]:scroll-mt-16">
          <section
            id="general"
            aria-label="Site details"
            className="rounded-xl bg-panel p-4 dark:border dark:shadow-card"
          >
            {canManage ? (
              <form
                className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4"
                onSubmit={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  save.reset()
                  void form.handleSubmit()
                }}
              >
                <FieldGroup className="grid min-w-0 gap-3 sm:grid-cols-2 sm:gap-4">
                  <form.Field name="name">
                    {(field) => (
                      <Field
                        className="min-w-0 gap-1.5"
                        data-invalid={field.state.meta.errors.length > 0}
                      >
                        <FieldLabel htmlFor={field.name}>Site name</FieldLabel>
                        <Input
                          id={field.name}
                          aria-invalid={field.state.meta.errors.length > 0}
                          disabled={save.isPending}
                          name={field.name}
                          autoComplete="off"
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(event) =>
                            field.handleChange(event.target.value)
                          }
                          maxLength={80}
                        />
                        <FieldError
                          errors={fieldErrors(field.state.meta.errors)}
                        />
                      </Field>
                    )}
                  </form.Field>
                  <form.Field name="domain">
                    {(field) => (
                      <Field
                        className="min-w-0 gap-1.5"
                        data-invalid={field.state.meta.errors.length > 0}
                      >
                        <FieldLabel htmlFor={field.name}>Domain</FieldLabel>
                        <Input
                          id={field.name}
                          aria-invalid={field.state.meta.errors.length > 0}
                          disabled={save.isPending}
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
                        <FieldError
                          errors={fieldErrors(field.state.meta.errors)}
                        />
                      </Field>
                    )}
                  </form.Field>
                </FieldGroup>
                <form.Subscribe
                  selector={(state) => ({
                    isSubmitting: state.isSubmitting,
                    current: state.values,
                  })}
                >
                  {({ isSubmitting, current }) => {
                    const unchanged =
                      current.name.trim() === site.name &&
                      normalizeDomain(current.domain) === site.domain
                    return (
                      <Button
                        type="submit"
                        className="self-end sm:mt-[23px] sm:self-start"
                        variant={unchanged ? "outline" : "default"}
                        disabled={isSubmitting || unchanged}
                      >
                        {isSubmitting ? "Saving…" : "Save"}
                      </Button>
                    )
                  }}
                </form.Subscribe>
              </form>
            ) : (
              <dl className="grid gap-3 sm:grid-cols-2 sm:gap-4">
                <div className="space-y-1">
                  <dt className="text-sm text-muted-foreground">Site name</dt>
                  <dd className="text-base [overflow-wrap:anywhere]">
                    {site.name}
                  </dd>
                </div>
                <div className="space-y-1">
                  <dt className="text-sm text-muted-foreground">Domain</dt>
                  <dd className="text-base [overflow-wrap:anywhere]">
                    {site.domain}
                  </dd>
                </div>
              </dl>
            )}
          </section>

          {canManage && !revoked && (
            <>
              <SettingsSection
                id="install"
                title="Browser script"
                action={
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={rotate.isPending}
                    onClick={() => {
                      rotate.reset()
                      setRotateOpen(true)
                    }}
                  >
                    Rotate write key
                  </Button>
                }
              >
                <InstallStatus
                  slug={slug}
                  siteId={siteId}
                  domain={site.domain}
                />
                {writeKey && (
                  <div className="mt-3">
                    <InstallSnippet
                      label="Write key"
                      writeKey={writeKey}
                      note={writeKeyNote}
                    />
                  </div>
                )}
              </SettingsSection>
              <SettingsSection
                id="server"
                title="Server tracking"
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="xs"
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
                    {site.hasServerKey && (
                      <Button
                        type="button"
                        size="xs"
                        variant="destructive"
                        disabled={removeServer.isPending}
                        onClick={() => {
                          removeServer.reset()
                          setRevokeServerOpen(true)
                        }}
                      >
                        Remove server key
                      </Button>
                    )}
                  </div>
                }
              >
                {serverKey ? (
                  <div className="mt-3">
                    <ServerInstallSnippet
                      serverKey={serverKey}
                      note={serverKeyNote}
                    />
                  </div>
                ) : site.hasServerKey ? (
                  <p className="mt-3 text-sm text-muted-foreground">
                    Server key active.
                  </p>
                ) : (
                  <SettingsEmpty>
                    Track crawlers and agents that don’t run JavaScript.
                  </SettingsEmpty>
                )}
              </SettingsSection>
            </>
          )}
          {canManage && revoked && (
            <p
              id="install"
              className="col-span-full text-sm text-muted-foreground"
            >
              Collection is stopped. Your historical data is still available.
            </p>
          )}
          <Suspense fallback={<SettingsSectionSkeleton title="Goals" />}>
            <ConversionSettings
              slug={slug}
              siteId={siteId}
              canManage={canManage}
            />
          </Suspense>

          <Suspense fallback={<SettingsSectionSkeleton title="Funnels" />}>
            <FunnelSettings slug={slug} siteId={siteId} canManage={canManage} />
          </Suspense>

          <Suspense fallback={<SettingsSectionSkeleton title="Properties" />}>
            <PropertySettings slug={slug} siteId={siteId} />
          </Suspense>

          {canManage && (
            <SettingsSection id="danger" title="Danger zone">
              <div className="mt-3 space-y-3">
                <p className="text-sm text-muted-foreground">
                  {!revoked &&
                    "Revoking stops collection and keeps past data. "}
                  Deleting removes all site data permanently.
                </p>
                <div className="flex flex-wrap gap-2">
                  {!revoked && (
                    <Button
                      type="button"
                      size="xs"
                      variant="destructive"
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
                    size="xs"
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
              </div>
            </SettingsSection>
          )}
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
