export function changePercent(current: number, previous: number) {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous <= 0)
    return null
  const difference = current - previous
  return (
    (Math.sign(difference) *
      Math.round((Math.abs(difference) * 1000) / previous)) /
    10
  )
}

export function formatRate(rate: number | null) {
  if (rate == null) return "—"
  if (rate === 0) return "0%"
  const pct = rate * 100
  if (pct < 0.01) return "<0.01%"
  const scale = pct < 0.1 ? 100 : 10
  return `${Math.round(pct * scale) / scale}%`
}

export function formatShare(count: number, total: number) {
  if (total <= 0 || count <= 0) return "0%"
  return formatRate(Math.min(1, count / total))
}

export function viewsPerVisit({
  views,
  sessions,
}: {
  views: number
  sessions: number
}) {
  return sessions > 0 ? views / sessions : null
}

export function formatViewsPerVisit(value: number | null) {
  return value == null
    ? "—"
    : value.toLocaleString(undefined, { maximumFractionDigits: 2 })
}
