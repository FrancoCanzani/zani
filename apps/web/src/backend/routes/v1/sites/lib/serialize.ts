export type SiteRow = {
  id: string
  name: string
  domain: string | null
  createdAt: number
  revokedAt: number | null
  serverKeyHash?: string | null
  hasServerKey?: boolean
}

export function serializeSite(row: SiteRow) {
  return {
    id: row.id,
    name: row.name,
    domain: row.domain,
    createdAt: row.createdAt,
    revokedAt: row.revokedAt,
    hasServerKey:
      row.hasServerKey ??
      (row.serverKeyHash !== undefined ? row.serverKeyHash !== null : false),
  }
}
