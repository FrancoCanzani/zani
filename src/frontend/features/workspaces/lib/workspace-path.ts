const reserved = new Set([
  "welcome",
  "account",
  "invites",
  "new-workspace",
  "sign-in",
])

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: string) {
  return uuidPattern.test(value)
}

export function pathWithSegment(
  location: { pathname: string; searchStr: string; hash: string },
  index: number,
  next: string
) {
  const parts = location.pathname.split("/")
  parts[index] = next
  return `${parts.join("/")}${location.searchStr}${location.hash}`
}

export function workspaceSlugFromPath(pathname: string) {
  const [slug] = pathname.split("/").filter(Boolean)
  if (!slug || reserved.has(slug)) return null
  return slug
}

export function isSitePath(pathname: string) {
  const parts = pathname.split("/").filter(Boolean)
  if (parts.length < 2 || !parts[0] || reserved.has(parts[0])) return false
  if (parts[1] === "new" || parts[1] === "settings") return false
  return !pathname.endsWith("/settings")
}
