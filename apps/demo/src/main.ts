import "./styles.css"

type ZaniApi = {
  track: (name: string, props?: Record<string, string | number | boolean>) => void
  identify: (userId: string, traits?: Record<string, string>) => void
  agent?: {
    identify: (input: {
      provider?: string
      agent?: string
      runtime?: string
      taskId?: string
    }) => void
  }
}

declare global {
  interface Window {
    zani?: ZaniApi
  }
}

const queryKey =
  typeof location !== "undefined"
    ? new URLSearchParams(location.search).get("zani_key")?.trim() || ""
    : ""
const writeKey =
  queryKey || import.meta.env.VITE_ZANI_WRITE_KEY?.trim() || ""
const scriptUrl =
  import.meta.env.VITE_ZANI_SCRIPT_URL?.trim() ||
  (typeof location !== "undefined"
    ? `${location.origin}/script.js`
    : "http://localhost:5173/script.js")

function track(
  name: string,
  props?: Record<string, string | number | boolean>
) {
  window.zani?.track(name, props)
}

function currentPath() {
  return location.pathname.replace(/\/index\.html$/, "/") || "/"
}

function markCurrentNav() {
  const path = currentPath()
  for (const link of document.querySelectorAll<HTMLAnchorElement>("[data-nav]")) {
    const href = link.getAttribute("href") || ""
    const active =
      href === path ||
      (href !== "/" && path.startsWith(href.replace(/\.html$/, "")))
    if (active) link.setAttribute("aria-current", "page")
    else link.removeAttribute("aria-current")
  }
}

let sdkReady: Promise<void> | undefined

function installSdk(): Promise<void> {
  if (sdkReady) return sdkReady
  if (!writeKey) {
    console.warn(
      "[lumenboard] VITE_ZANI_WRITE_KEY is missing. Run `bun run --cwd apps/demo setup`."
    )
    sdkReady = Promise.resolve()
    return sdkReady
  }
  const existing = document.querySelector(`script[data-zani-sdk="1"]`)
  if (existing instanceof HTMLScriptElement) {
    sdkReady = new Promise((resolve) => {
      if (window.zani) {
        resolve()
        return
      }
      existing.addEventListener("load", () => resolve(), { once: true })
      existing.addEventListener("error", () => resolve(), { once: true })
    })
    return sdkReady
  }
  sdkReady = new Promise((resolve) => {
    const script = document.createElement("script")
    script.defer = true
    script.src = scriptUrl
    script.dataset.key = writeKey
    script.dataset.zaniSdk = "1"
    // Demo enables full automatic interaction tracking for Playground validation.
    script.dataset.interactions = "all"
    script.dataset.replay = "true"
    script.addEventListener("load", () => resolve(), { once: true })
    script.addEventListener("error", () => resolve(), { once: true })
    document.head.appendChild(script)
  })
  return sdkReady
}

function wireCtas() {
  for (const el of document.querySelectorAll<HTMLElement>("[data-track]")) {
    el.addEventListener("click", () => {
      const name = el.dataset.track
      if (!name) return
      const props: Record<string, string> = {}
      if (el.dataset.trackPlan) props.plan = el.dataset.trackPlan
      if (el.dataset.trackSource) props.source = el.dataset.trackSource
      track(name, props)
    })
  }
}

function wireDropdowns() {
  for (const root of document.querySelectorAll<HTMLElement>("[data-dropdown]")) {
    const trigger = root.querySelector<HTMLElement>("[data-dropdown-trigger]")
    if (!trigger) continue
    trigger.addEventListener("click", (event) => {
      event.preventDefault()
      root.classList.toggle("open")
      const open = root.classList.contains("open")
      trigger.setAttribute("aria-expanded", open ? "true" : "false")
    })
  }
  document.addEventListener("click", (event) => {
    const target = event.target
    if (!(target instanceof Node)) return
    for (const root of document.querySelectorAll<HTMLElement>("[data-dropdown]")) {
      if (!root.contains(target)) {
        root.classList.remove("open")
        root
          .querySelector("[data-dropdown-trigger]")
          ?.setAttribute("aria-expanded", "false")
      }
    }
  })
}

function wireTabs() {
  for (const group of document.querySelectorAll<HTMLElement>("[data-tabs]")) {
    const tabs = [...group.querySelectorAll<HTMLButtonElement>("[data-tab]")]
    const panels = [...group.querySelectorAll<HTMLElement>("[data-tab-panel]")]
    for (const tab of tabs) {
      tab.addEventListener("click", () => {
        const id = tab.dataset.tab || ""
        for (const item of tabs) {
          item.setAttribute("aria-selected", item === tab ? "true" : "false")
        }
        for (const panel of panels) {
          panel.hidden = panel.dataset.tabPanel !== id
        }
        track("cta_clicked", { source: `tab:${id}` })
      })
    }
  }
}

function wireDocsSearch() {
  const form = document.querySelector<HTMLFormElement>("[data-docs-search]")
  if (!form) return
  form.addEventListener("submit", (event) => {
    event.preventDefault()
    const input = form.querySelector<HTMLInputElement>("input[name=q]")
    const query = input?.value.trim() || ""
    track("documentation_search", { query: query.slice(0, 64) || "empty" })
    const status = document.querySelector<HTMLElement>("[data-docs-search-status]")
    if (status) {
      status.textContent = query
        ? `Showing results for “${query}”.`
        : "Enter a term to search the docs."
    }
  })
}

function wireSignup() {
  const form = document.querySelector<HTMLFormElement>("[data-signup-form]")
  if (!form) return
  const status = document.querySelector<HTMLElement>("[data-signup-status]")
  const emailError = document.querySelector<HTMLElement>("[data-error=email]")
  const nameError = document.querySelector<HTMLElement>("[data-error=name]")
  const planSelect = form.querySelector<HTMLSelectElement>("[data-testid=signup-plan]")
  const planFromQuery = new URLSearchParams(location.search).get("plan")
  if (planSelect && planFromQuery) {
    planSelect.value = planFromQuery
  }

  form.addEventListener("focusin", () => {
    if (form.dataset.started === "1") return
    form.dataset.started = "1"
    track("signup_started", { source: "signup_form" })
  })

  form.addEventListener("submit", (event) => {
    event.preventDefault()
    const data = new FormData(form)
    const name = String(data.get("name") || "").trim()
    const email = String(data.get("email") || "").trim()
    const plan = String(data.get("plan") || "starter")
    const forceFail = String(data.get("force_fail") || "") === "1"

    let invalid = false
    if (nameError) nameError.textContent = ""
    if (emailError) emailError.textContent = ""

    if (name.length < 2) {
      if (nameError) nameError.textContent = "Enter your full name."
      invalid = true
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      if (emailError) emailError.textContent = "Enter a valid work email."
      invalid = true
    }

    if (invalid || forceFail) {
      track("signup_failed", {
        reason: forceFail ? "forced" : "validation",
        plan,
      })
      if (status) {
        status.className = "banner banner-error"
        status.hidden = false
        status.textContent = forceFail
          ? "Signup failed: simulated API error."
          : "Please fix the highlighted fields."
      }
      return
    }

    window.zani?.identify(`user_${email}`, { email })
    track("signup_completed", { plan })
    // Explicit app-level success — auto form tracking never infers this alone.
    track("form_success", { form: "signup-form", confirmed: true, plan })
    if (status) {
      status.className = "banner banner-ok"
      status.hidden = false
      status.textContent = `Welcome aboard — ${plan} workspace ready.`
    }
    form.reset()
    form.dataset.started = "0"
  })
}

function wireLabFailures() {
  if (document.body.dataset.page === "js-error") {
    // Throw after the SDK script installs error listeners.
    void installSdk().then(() => {
      setTimeout(() => {
        throw new Error("Deterministic Lumenboard demo JS error")
      }, 50)
    })
  }

  const failButton = document.querySelector("[data-trigger-api-fail]")
  failButton?.addEventListener("click", async () => {
    try {
      const response = await fetch("/lab/api-fail")
      track("cta_clicked", {
        source: "api_fail",
        status: response.status,
      })
    } catch {
      track("cta_clicked", { source: "api_fail", status: "network_error" })
    }
  })

  const external = document.querySelector("[data-external-unavailable]")
  external?.addEventListener("click", (event) => {
    event.preventDefault()
    track("cta_clicked", { source: "external_unavailable" })
    void fetch("https://127.0.0.1:9/unavailable").catch(() => {})
  })
}

function wireDownload() {
  const link = document.querySelector<HTMLAnchorElement>("[data-download]")
  link?.addEventListener("click", () => {
    track("file_downloaded", { file: "lumenboard-onepager.txt" })
  })
}

void installSdk()
markCurrentNav()
wireCtas()
wireDropdowns()
wireTabs()
wireDocsSearch()
wireSignup()
wireLabFailures()
wireDownload()
