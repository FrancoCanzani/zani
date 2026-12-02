import { isIgnoredElement, safeLabel, sanitizeUrl } from "./privacy"

const interactiveSelector =
  "a[href],button,input,select,textarea,summary,label,[role=button],[role=link],[role=menuitem],[role=tab],[data-track],[data-testid]"

export type ElementSnapshot = {
  tag: string
  id: string
  cls: string
  label: string
  href: string
  role: string
}

export function actionableTarget(start: EventTarget | null): Element | null {
  if (!(start instanceof Element)) return null
  const hit = start.closest(interactiveSelector)
  if (hit && !isIgnoredElement(hit)) return hit
  if (isIgnoredElement(start)) return null
  // Non-interactive surfaces still matter for heatmaps later — capture the element itself.
  return start instanceof HTMLElement ? start : null
}

export function snapshotElement(el: Element): ElementSnapshot {
  const href =
    el instanceof HTMLAnchorElement
      ? sanitizeUrl(el.href)
      : el.getAttribute("href")
        ? sanitizeUrl(String(el.getAttribute("href")))
        : ""
  const className =
    typeof el.className === "string"
      ? el.className
      : "baseVal" in el.className
        ? String((el.className as SVGAnimatedString).baseVal || "")
        : ""
  return {
    tag: el.tagName.toLowerCase().slice(0, 32),
    id: (el.id || "").slice(0, 64),
    cls: className.trim().split(/\s+/).filter(Boolean).slice(0, 6).join(" ").slice(0, 120),
    label: safeLabel(el),
    href,
    role: (el.getAttribute("role") || "").slice(0, 32),
  }
}

export function viewportSize(): string {
  return `${Math.round(window.innerWidth || 0)}x${Math.round(window.innerHeight || 0)}`
}

export function documentSize(): string {
  const root = document.documentElement
  const body = document.body
  const width = Math.max(
    root?.scrollWidth || 0,
    body?.scrollWidth || 0,
    root?.clientWidth || 0
  )
  const height = Math.max(
    root?.scrollHeight || 0,
    body?.scrollHeight || 0,
    root?.clientHeight || 0
  )
  return `${Math.round(width)}x${Math.round(height)}`
}

export type InteractionSource = "pointer" | "keyboard" | "programmatic" | "unknown"

export function interactionSource(event: Event): InteractionSource {
  if (!event.isTrusted) return "programmatic"
  if (event instanceof KeyboardEvent) return "keyboard"
  if (event instanceof PointerEvent || event instanceof MouseEvent) {
    if ("detail" in event && event.detail === 0) return "keyboard"
    return "pointer"
  }
  return "unknown"
}
