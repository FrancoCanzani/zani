import { compactProps } from "../utils"
import { snapshotElement } from "./element"
import { isIgnoredElement, isSensitiveField, safeLabel } from "./privacy"
import type { TrackFn } from "./types"

function formId(form: HTMLFormElement): string {
  return (
    form.getAttribute("data-testid") ||
    form.id ||
    form.getAttribute("name") ||
    form.getAttribute("action") ||
    "form"
  ).slice(0, 80)
}

function fieldSummary(form: HTMLFormElement): {
  fields: number
  types: string
} {
  const controls = [
    ...form.querySelectorAll("input,select,textarea,button"),
  ].filter((node) => !isIgnoredElement(node) && !isSensitiveField(node))
  const types = [
    ...new Set(
      controls.map((node) => {
        if (node instanceof HTMLInputElement) return node.type || "input"
        return node.tagName.toLowerCase()
      })
    ),
  ]
    .slice(0, 8)
    .join(",")
  return { fields: controls.length, types }
}

export function installFormTracking(track: TrackFn) {
  const started = new WeakSet<HTMLFormElement>()

  const onFocusIn = (event: FocusEvent) => {
    const target = event.target
    if (!(target instanceof Element)) return
    const form = target.closest("form")
    if (!(form instanceof HTMLFormElement) || isIgnoredElement(form)) return
    if (started.has(form)) return
    started.add(form)
    const summary = fieldSummary(form)
    track(
      "form_started",
      compactProps({
        form: formId(form),
        action: (form.getAttribute("action") || "").slice(0, 120) || undefined,
        method: (form.method || "get").toLowerCase(),
        fields: summary.fields,
        types: summary.types || undefined,
        label: safeLabel(form) || undefined,
      })
    )
  }

  const onSubmit = (event: Event) => {
    const form = event.target
    if (!(form instanceof HTMLFormElement) || isIgnoredElement(form)) return
    const summary = fieldSummary(form)
    const invalid = !form.checkValidity()
    track(
      invalid ? "form_failed" : "form_submitted",
      compactProps({
        form: formId(form),
        action: (form.getAttribute("action") || "").slice(0, 120) || undefined,
        method: (form.method || "get").toLowerCase(),
        fields: summary.fields,
        types: summary.types || undefined,
        outcome: invalid ? "validation_failed" : "submitted",
        // Browser cannot prove server success from the submit event alone.
        confirmed: false,
      })
    )
  }

  const onInvalid = (event: Event) => {
    const target = event.target
    if (!(target instanceof Element)) return
    const form = target.closest("form")
    if (!(form instanceof HTMLFormElement) || isIgnoredElement(form)) return
    const snap = snapshotElement(target)
    track(
      "form_failed",
      compactProps({
        form: formId(form),
        field: snap.id || snap.label || snap.tag,
        outcome: "validation_failed",
        confirmed: false,
      })
    )
  }

  document.addEventListener("focusin", onFocusIn, true)
  document.addEventListener("submit", onSubmit, true)
  document.addEventListener("invalid", onInvalid, true)
  return () => {
    document.removeEventListener("focusin", onFocusIn, true)
    document.removeEventListener("submit", onSubmit, true)
    document.removeEventListener("invalid", onInvalid, true)
  }
}
