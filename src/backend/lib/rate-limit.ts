const defaultLimit = 120
const windowMs = 60_000

export async function allowRequest(input: {
  key: string
  limit?: number
}): Promise<boolean> {
  const limit = input.limit ?? defaultLimit
  const bucket = Math.floor(Date.now() / windowMs)
  const cacheKey = new Request(
    `https://zani.rate.invalid/${encodeURIComponent(input.key)}/${bucket}`
  )

  // Cache API gives a best-effort per-isolate counter without new bindings.
  const cache = await caches.open("zani-rate")
  const existing = await cache.match(cacheKey)
  const count = existing ? Number.parseInt(await existing.text(), 10) || 0 : 0
  if (count >= limit) return false

  await cache.put(
    cacheKey,
    new Response(String(count + 1), {
      headers: {
        "content-type": "text/plain",
        "cache-control": `max-age=${Math.ceil((windowMs * 2) / 1000)}`,
      },
    })
  )
  return true
}
