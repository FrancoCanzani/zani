import { useQueryClient } from "@tanstack/react-query"
import { getRouteApi, useRouter } from "@tanstack/react-router"
import { ChevronDownIcon, MinusIcon, PlusIcon } from "lucide-react"
import { useRef, useState } from "react"
import { toast } from "sonner"
import { z } from "zod"

import { Button } from "@components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@components/ui/dropdown-menu"
import { FieldError } from "@components/ui/field"
import { Input } from "@components/ui/input"

import { OnboardingFrame } from "@features/auth/components/onboarding-frame"
import { authClient } from "@lib/auth/client"
import { sessionQueryOptions } from "@lib/auth/session"

import { sendInvite, type Workspace } from "../api"

const routeApi = getRouteApi("/_authed")

type InviteRole = "member" | "admin"

type Row = {
  id: string
  email: string
  role: InviteRole
}

const inviteRoles: Array<{
  value: InviteRole
  label: string
  description: string
}> = [
  {
    value: "admin",
    label: "Admin",
    description: "Manage sites, people, and settings",
  },
  {
    value: "member",
    label: "Member",
    description: "View sites in the workspace",
  },
]

const maxRows = 10

function roleLabel(role: InviteRole) {
  const match = inviteRoles.find((item) => item.value === role)
  return match ? match.label : "Member"
}

function parseInviteRole(value: string): InviteRole | null {
  switch (value) {
    case "admin":
    case "member":
      return value
    default:
      return null
  }
}

function createRow(id: string): Row {
  return { id, email: "", role: "member" }
}

export function InviteMembersPage({ workspace }: { workspace: Workspace }) {
  const { session } = routeApi.useRouteContext()
  const router = useRouter()
  const queryClient = useQueryClient()
  const nextId = useRef(1)
  const sent = useRef(new Set<string>())
  const [rows, setRows] = useState<Row[]>([createRow("1")])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [pending, setPending] = useState<"send" | "skip" | null>(null)

  const hasEmail = rows.some((row) => row.email.trim().length > 0)

  function addRow() {
    const id = String(++nextId.current)
    setRows((current) => [...current, createRow(id)])
    requestAnimationFrame(() => {
      document.getElementById(`invite-email-${id}`)?.focus()
    })
  }

  function updateRow(id: string, patch: Partial<Pick<Row, "email" | "role">>) {
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, ...patch } : row))
    )
    setErrors((current) => {
      if (!current[id]) return current
      const next = { ...current }
      delete next[id]
      return next
    })
  }

  function removeRow(id: string) {
    setRows((current) =>
      current.length < 2 ? current : current.filter((row) => row.id !== id)
    )
    setErrors((current) => {
      if (!current[id]) return current
      const next = { ...current }
      delete next[id]
      return next
    })
  }

  async function enterWorkspace() {
    await router.navigate({
      to: "/$slug",
      params: { slug: workspace.slug },
      replace: true,
    })
  }

  async function finish(send: boolean) {
    if (pending) return
    if (!send) {
      setPending("skip")
      await enterWorkspace()
      return
    }

    const { invites, rowErrors } = collectInvites(rows, session.user.email)
    if (Object.keys(rowErrors).length > 0) {
      setErrors(rowErrors)
      return
    }
    setErrors({})
    if (invites.length === 0) {
      setPending("skip")
      await enterWorkspace()
      return
    }

    setPending("send")
    for (const invite of invites) {
      if (sent.current.has(invite.email)) continue
      try {
        await sendInvite(workspace.slug, invite)
        sent.current.add(invite.email)
      } catch (error) {
        const row = rows.find(
          (item) => item.email.trim().toLowerCase() === invite.email
        )
        if (row) {
          setErrors({
            [row.id]:
              error instanceof Error
                ? error.message
                : "Could not send the invite.",
          })
        } else {
          toast.error(
            error instanceof Error
              ? error.message
              : "Could not send the invite."
          )
        }
        setPending(null)
        return
      }
    }

    toast.success(
      invites.length === 1
        ? `Invite sent to ${invites[0]?.email}.`
        : "Invites sent."
    )
    await enterWorkspace()
  }

  return (
    <OnboardingFrame step={2} width="max-w-lg">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">Almost there</p>
        <Button
          type="button"
          variant="destructive"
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
      <h1 className="mt-4 text-2xl font-light tracking-tight sm:text-4xl">
        Invite your team
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        Add people to {workspace.name} by email. They sign in with that address
        to join.
      </p>

      <form
        className="mt-8 flex flex-col gap-6"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void finish(true)
        }}
      >
        <div className="flex flex-col gap-3">
          <p className="text-sm">Team members</p>
          <ul className="flex flex-col gap-3">
            {rows.map((row, index) => (
              <li key={row.id} className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <Input
                    id={`invite-email-${row.id}`}
                    type="email"
                    autoComplete="off"
                    spellCheck={false}
                    autoFocus={index === 0}
                    aria-invalid={Boolean(errors[row.id])}
                    aria-label={`Email ${index + 1}`}
                    value={row.email}
                    placeholder="teammate@example.com…"
                    onChange={(event) => {
                      updateRow(row.id, { email: event.target.value })
                    }}
                  />
                  <FieldError
                    className="mt-1.5"
                    errors={
                      errors[row.id] ? [{ message: errors[row.id] }] : []
                    }
                  />
                </div>
                <InviteRoleMenu
                  role={row.role}
                  email={row.email}
                  disabled={pending !== null}
                  onChange={(role) => updateRow(row.id, { role })}
                />
                {rows.length > 1 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove email ${index + 1}`}
                    disabled={pending !== null}
                    onClick={() => removeRow(row.id)}
                  >
                    <MinusIcon />
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
          {rows.length < maxRows ? (
            <Button
              type="button"
              variant="link"
              className="h-auto self-start px-0"
              disabled={pending !== null}
              onClick={addRow}
            >
              <PlusIcon />
              Add another
            </Button>
          ) : null}
        </div>
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            disabled={pending !== null}
            onClick={() => {
              void finish(false)
            }}
          >
            Skip
          </Button>
          <Button type="submit" disabled={pending !== null}>
            {pending === "send"
              ? "Sending…"
              : pending === "skip"
                ? "Continuing…"
                : hasEmail
                  ? "Send invites"
                  : "Continue"}
          </Button>
        </div>
      </form>
    </OnboardingFrame>
  )
}

function collectInvites(rows: Row[], selfEmail: string) {
  const rowErrors: Record<string, string> = {}
  const invites: Array<{ email: string; role: InviteRole }> = []
  const seen = new Set<string>()
  const self = selfEmail.trim().toLowerCase()

  for (const row of rows) {
    const email = row.email.trim().toLowerCase()
    if (!email) continue
    if (!z.email().safeParse(email).success) {
      rowErrors[row.id] = "Enter an email."
      continue
    }
    if (email === self) {
      rowErrors[row.id] = "You’re already on this workspace."
      continue
    }
    if (seen.has(email)) {
      rowErrors[row.id] = "Already listed."
      continue
    }
    seen.add(email)
    invites.push({ email, role: row.role })
  }

  return { invites, rowErrors }
}

function InviteRoleMenu({
  role,
  email,
  disabled,
  onChange,
}: {
  role: InviteRole
  email: string
  disabled: boolean
  onChange: (role: InviteRole) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        aria-label={
          email.trim()
            ? `${roleLabel(role)} for ${email.trim()}`
            : roleLabel(role)
        }
        className="flex h-9 w-28 shrink-0 items-center justify-between gap-1.5 rounded-[min(var(--radius-md),12px)] border border-input bg-transparent px-2.5 text-sm whitespace-nowrap outline-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 dark:bg-input/30 dark:hover:bg-input/50"
      >
        {roleLabel(role)}
        <ChevronDownIcon className="size-4 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-max">
        <DropdownMenuRadioGroup
          value={role}
          onValueChange={(value) => {
            const parsed = parseInviteRole(value)
            if (parsed) onChange(parsed)
          }}
        >
          {inviteRoles.map((item) => (
            <DropdownMenuRadioItem
              key={item.value}
              value={item.value}
              className="items-start py-2"
            >
              <span className="flex flex-col gap-0.5 pr-2">
                <span>{item.label}</span>
                <span className="text-xs leading-snug whitespace-nowrap text-muted-foreground">
                  {item.description}
                </span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
