#!/usr/bin/env bun

import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"

const apiBase = (process.env.ZANI_API || "http://localhost:5173").replace(
  /\/$/,
  ""
)
const email = process.env.ZANI_DEV_EMAIL || "francocanzani@gmail.com"
const workspaceSlug = process.env.ZANI_WORKSPACE_SLUG || "phase2"
const domain = "localhost"
const siteName = "Lumenboard Demo"
const root = resolve(import.meta.dirname, "..")
const envPath = resolve(root, ".env")

async function main() {
  const jar = new Map<string, string>()

  const readSetCookie = (response: Response) => {
    const headers = response.headers as Headers & {
      getSetCookie?: () => string[]
    }
    const rows =
      typeof headers.getSetCookie === "function"
        ? headers.getSetCookie()
        : [headers.get("set-cookie")].filter(Boolean)
    for (const row of rows) {
      if (!row) continue
      const [pair] = row.split(";")
      const eq = pair.indexOf("=")
      if (eq <= 0) continue
      jar.set(pair.slice(0, eq), pair.slice(eq + 1))
    }
  }

  const cookieHeader = () =>
    [...jar.entries()].map(([key, value]) => `${key}=${value}`).join("; ")

  const api = async (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers)
    if (jar.size > 0) headers.set("cookie", cookieHeader())
    if (init.body && !headers.has("content-type")) {
      headers.set("content-type", "application/json")
    }
    const response = await fetch(`${apiBase}${path}`, { ...init, headers })
    readSetCookie(response)
    return response
  }

  const signIn = await api("/api/v1/auth/dev-sign-in", {
    method: "POST",
    body: JSON.stringify({ email }),
  })
  if (!signIn.ok) {
    throw new Error(
      `dev-sign-in failed (${signIn.status}). Is bun run dev running?`
    )
  }

  const workspacesResponse = await api("/api/v1/workspaces")
  if (!workspacesResponse.ok) {
    throw new Error(`list workspaces failed (${workspacesResponse.status})`)
  }
  const workspacesBody = (await workspacesResponse.json()) as {
    workspaces?: Array<{ slug: string }>
  }
  const hasWorkspace = (workspacesBody.workspaces || []).some(
    (row) => row.slug === workspaceSlug
  )
  if (!hasWorkspace) {
    const createdWorkspace = await api("/api/v1/workspaces", {
      method: "POST",
      body: JSON.stringify({ name: workspaceSlug }),
    })
    if (!createdWorkspace.ok) {
      throw new Error(
        `create workspace failed (${createdWorkspace.status}): ${await createdWorkspace.text()}`
      )
    }
  }

  const sitesResponse = await api(`/api/v1/workspaces/${workspaceSlug}/sites`)
  if (!sitesResponse.ok) {
    throw new Error(
      `list sites failed (${sitesResponse.status}). Check ZANI_WORKSPACE_SLUG.`
    )
  }
  const sitesBody = (await sitesResponse.json()) as {
    sites?: Array<{ id: string; domain: string; name: string }>
  }
  let site = (sitesBody.sites || []).find((row) => row.domain === domain)

  if (!site) {
    const created = await api(`/api/v1/workspaces/${workspaceSlug}/sites`, {
      method: "POST",
      body: JSON.stringify({ name: siteName, domain }),
    })
    const createdBody = (await created.json()) as {
      site?: { id: string; domain: string; name: string; writeKey?: string }
      writeKey?: string
      error?: unknown
    }
    if (!created.ok || !createdBody.site) {
      throw new Error(
        `create site failed (${created.status}): ${JSON.stringify(createdBody)}`
      )
    }
    site = createdBody.site
    const writeKey = createdBody.writeKey || createdBody.site.writeKey
    if (!writeKey) {
      throw new Error("create site succeeded without writeKey")
    }
    writeEnv(writeKey, site.id)
    console.log(`Created site ${site.id} (${site.domain})`)
    console.log(`Wrote ${envPath}`)
    return
  }

  const rotated = await api(
    `/api/v1/workspaces/${workspaceSlug}/sites/${site.id}/write-key`,
    { method: "POST", body: "{}" }
  )
  const rotatedBody = (await rotated.json()) as { writeKey?: string }
  if (!rotated.ok || !rotatedBody.writeKey) {
    throw new Error(
      `rotate write key failed (${rotated.status}): ${JSON.stringify(rotatedBody)}`
    )
  }
  writeEnv(rotatedBody.writeKey, site.id)
  console.log(`Updated write key for existing site ${site.id} (${site.domain})`)
  console.log(`Wrote ${envPath}`)
}

function writeEnv(writeKey: string, siteId: string) {
  const existing = existsSync(envPath) ? readFileSync(envPath, "utf8") : ""
  const lines = existing
    .split("\n")
    .filter(
      (line) =>
        line &&
        !line.startsWith("VITE_ZANI_WRITE_KEY=") &&
        !line.startsWith("VITE_ZANI_SCRIPT_URL=") &&
        !line.startsWith("VITE_ZANI_HOST=") &&
        !line.startsWith("VITE_ZANI_SITE_ID=")
    )
  lines.push(`VITE_ZANI_WRITE_KEY=${writeKey}`)
  lines.push("VITE_ZANI_SCRIPT_URL=http://localhost:5173/script.js")
  lines.push("VITE_ZANI_HOST=http://localhost:5173")
  lines.push(`VITE_ZANI_SITE_ID=${siteId}`)
  writeFileSync(envPath, `${lines.join("\n")}\n`)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
