import { and, eq, ne } from "drizzle-orm"

import { workspace } from "../../../../db/schema"
import type { Database } from "../../../../lib/db"
import { nowMs } from "../../../../lib/utils"

const reserved = new Set([
  "welcome",
  "account",
  "invites",
  "new-workspace",
  "sign-in",
  "api",
])

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function slugifyName(name: string) {
  const base = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
  return base || "workspace"
}

export function isReservedSlug(slug: string) {
  return reserved.has(slug)
}

export function isOpaqueSlug(slug: string, id: string) {
  return slug === id || uuidPattern.test(slug)
}

export async function uniqueWorkspaceSlug(
  db: Database,
  name: string,
  exceptId?: string
) {
  const root = slugifyName(name)
  for (let index = 0; index < 50; index += 1) {
    const suffix = index === 0 ? "" : `-${index + 1}`
    const candidate = `${root.slice(0, 48 - suffix.length)}${suffix}`
    if (reserved.has(candidate)) continue
    const [taken] = await db
      .select({ id: workspace.id })
      .from(workspace)
      .where(
        exceptId
          ? and(eq(workspace.slug, candidate), ne(workspace.id, exceptId))
          : eq(workspace.slug, candidate)
      )
      .limit(1)
    if (!taken) return candidate
  }
  return `${root.slice(0, 39)}-${crypto.randomUUID().slice(0, 8)}`
}

export async function ensureReadableSlug(
  db: Database,
  row: { id: string; name: string; slug: string }
) {
  if (!isOpaqueSlug(row.slug, row.id)) return row.slug

  const next = await uniqueWorkspaceSlug(db, row.name, row.id)
  await db
    .update(workspace)
    .set({ slug: next, updatedAt: nowMs() })
    .where(and(eq(workspace.id, row.id), eq(workspace.slug, row.slug)))

  const [fresh] = await db
    .select({ slug: workspace.slug })
    .from(workspace)
    .where(eq(workspace.id, row.id))
    .limit(1)

  return fresh?.slug ?? next
}
