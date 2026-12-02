const ignoreSelector =
  "[data-zani-ignore],[data-zani-no-track],input[type=password],input[type=hidden]"

const sensitiveNamePattern =
  /pass(word)?|passwd|pwd|secret|token|ssn|social|credit|card|cvv|cvc|iban|account|routing|pin/i

const personalNamePattern =
  /email|e-mail|phone|mobile|tel|address|street|zip|postal|dob|birth/i

export function isIgnoredElement(node: Element | null): boolean {
  if (!node) return true
  if (node.closest(ignoreSelector)) return true
  if (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement) {
    const name = `${node.name} ${node.id} ${node.autocomplete}`
    if (sensitiveNamePattern.test(name)) return true
  }
  return false
}

export function isSensitiveField(field: Element): boolean {
  if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) {
    return false
  }
  if (field.type === "password" || field.type === "hidden") return true
  const name = `${field.name} ${field.id} ${field.autocomplete} ${field.type}`
  return sensitiveNamePattern.test(name) || personalNamePattern.test(name)
}

export function sanitizeUrl(raw: string, options?: { stripQuery?: boolean }): string {
  try {
    const url = new URL(raw, location.href)
    if (options?.stripQuery !== false) {
      url.search = ""
      url.hash = ""
    }
    return url.toString().slice(0, 255)
  } catch {
    return raw.trim().slice(0, 255)
  }
}

export function sanitizeHostname(raw: string): string {
  try {
    return new URL(raw, location.href).hostname.toLowerCase().slice(0, 80)
  } catch {
    return ""
  }
}

export function safeLabel(el: Element): string {
  if (isIgnoredElement(el)) return ""
  const labelled =
    el.getAttribute("aria-label") ||
    el.getAttribute("title") ||
    el.getAttribute("data-testid") ||
    el.getAttribute("name") ||
    ""
  if (labelled.trim()) return labelled.trim().slice(0, 80)

  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    return (el.placeholder || el.name || el.id || el.type || "").slice(0, 80)
  }

  const text = (el.textContent || "").replace(/\s+/g, " ").trim()
  if (!text) return ""
  // Short accessible labels only — never dump large copy blocks.
  if (text.length > 80) return text.slice(0, 80)
  return text
}
