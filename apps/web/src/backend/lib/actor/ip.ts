export function parseIpv4(ip: string): number | null {
  const parts = ip.trim().split(".")
  if (parts.length !== 4) return null
  let value = 0
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null
    const octet = Number(part)
    if (octet > 255) return null
    value = (value << 8) | octet
  }
  return value >>> 0
}

export function ipv4InCidr(ip: string, cidr: string): boolean {
  const [base, bitsRaw] = cidr.split("/")
  if (!base || bitsRaw == null) return false
  const bits = Number(bitsRaw)
  if (!Number.isInteger(bits) || bits < 0 || bits > 32) return false
  const ipNum = parseIpv4(ip)
  const baseNum = parseIpv4(base)
  if (ipNum == null || baseNum == null) return false
  if (bits === 0) return true
  const mask = bits === 32 ? 0xffffffff : (~((1 << (32 - bits)) - 1)) >>> 0
  return (ipNum & mask) === (baseNum & mask)
}

export function parseIpv6(ip: string): bigint | null {
  const trimmed = ip.trim().toLowerCase()
  if (!trimmed.includes(":")) return null
  const halves = trimmed.split("::")
  if (halves.length > 2) return null

  const parseGroup = (group: string): number | null => {
    if (!/^[0-9a-f]{1,4}$/.test(group)) return null
    return Number.parseInt(group, 16)
  }

  const left = halves[0] ? halves[0].split(":").filter(Boolean) : []
  const right = halves.length === 2 && halves[1] ? halves[1].split(":").filter(Boolean) : []
  if (halves.length === 1 && left.length !== 8) return null
  const missing = 8 - left.length - right.length
  if (halves.length === 2 && missing < 0) return null
  const groups = [
    ...left,
    ...(halves.length === 2 ? Array.from({ length: missing }, () => "0") : []),
    ...right,
  ]
  if (groups.length !== 8) return null

  let value = 0n
  for (const group of groups) {
    const n = parseGroup(group)
    if (n == null) return null
    value = (value << 16n) | BigInt(n)
  }
  return value
}

export function ipv6InCidr(ip: string, cidr: string): boolean {
  const [base, bitsRaw] = cidr.split("/")
  if (!base || bitsRaw == null) return false
  const bits = Number(bitsRaw)
  if (!Number.isInteger(bits) || bits < 0 || bits > 128) return false
  const ipNum = parseIpv6(ip)
  const baseNum = parseIpv6(base)
  if (ipNum == null || baseNum == null) return false
  if (bits === 0) return true
  const mask = bits === 128 ? (1n << 128n) - 1n : ((1n << BigInt(bits)) - 1n) << BigInt(128 - bits)
  return (ipNum & mask) === (baseNum & mask)
}

export function ipInCidr(ip: string, cidr: string): boolean {
  if (cidr.includes(":")) return ipv6InCidr(ip, cidr)
  return ipv4InCidr(ip, cidr)
}

export function ipInAnyCidr(ip: string, cidrs: string[]): boolean {
  return cidrs.some((cidr) => ipInCidr(ip, cidr))
}
