import "./styles.css"

type ZaniApi = {
  track: (name: string, props?: Record<string, string | number | boolean>) => void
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

const demoAgentKey = "kite_demo_agent"
const zaniStorageKeys = [
  "zani_aid",
  "zani_sid",
  "zani_sid_at",
  "zani_ft",
  "zani_lt",
  "zani_agent",
]

const params =
  typeof location !== "undefined"
    ? new URLSearchParams(location.search)
    : new URLSearchParams()

const writeKey =
  params.get("zani_key")?.trim() ||
  import.meta.env.VITE_ZANI_WRITE_KEY?.trim() ||
  ""
const scriptUrl =
  import.meta.env.VITE_ZANI_SCRIPT_URL?.trim() ||
  (typeof location !== "undefined"
    ? `${location.origin}/script.js`
    : "http://localhost:5173/script.js")
const zaniHost = (
  import.meta.env.VITE_ZANI_HOST?.trim() || "http://localhost:5173"
).replace(/\/$/, "")
const zaniWorkspaceSlug = import.meta.env.VITE_ZANI_WORKSPACE_SLUG?.trim() || ""

function track(
  name: string,
  props?: Record<string, string | number | boolean>
) {
  window.zani?.track(name, props)
}

function clearStorageKey(key: string) {
  try {
    localStorage.removeItem(key)
  } catch {
    // ignore storage errors
  }
  try {
    sessionStorage.removeItem(key)
  } catch {
    // ignore storage errors
  }
}

function readAgentMode(): string {
  const fromQuery = params.get("agent")?.trim().toLowerCase()
  if (fromQuery === "human" || fromQuery === "none") {
    clearStorageKey(demoAgentKey)
    clearStorageKey("zani_agent")
    return ""
  }
  if (fromQuery) {
    try {
      localStorage.setItem(demoAgentKey, fromQuery)
    } catch {
      // ignore storage errors
    }
    return fromQuery
  }
  try {
    return localStorage.getItem(demoAgentKey) || ""
  } catch {
    return ""
  }
}

function applyAgentIdentity(provider: string) {
  if (!provider || !window.zani?.agent) return
  window.zani.agent.identify({
    provider,
    agent: `${provider}-browser`,
    runtime: "kite-demo",
  })
}

let sdkReady: Promise<void> | undefined

function installSdk(): Promise<void> {
  if (sdkReady) return sdkReady
  if (!writeKey) {
    console.warn(
      "[kite] VITE_ZANI_WRITE_KEY is missing. Run `bun run --cwd apps/demo setup`."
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
    script.dataset.interactions = "all"
    script.dataset.replay = "true"
    script.dataset.replayBlock = "[data-zani-ignore]"
    script.addEventListener("load", () => resolve(), { once: true })
    script.addEventListener("error", () => resolve(), { once: true })
    document.head.appendChild(script)
  })
  return sdkReady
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

function wireCtas() {
  for (const el of document.querySelectorAll<HTMLElement>("[data-track]")) {
    el.addEventListener("click", () => {
      const name = el.dataset.track
      if (!name) return
      const props: Record<string, string> = {}
      if (el.dataset.trackPlan) props.plan = el.dataset.trackPlan
      if (el.dataset.trackBilling) props.billing = el.dataset.trackBilling
      if (el.dataset.trackSource) props.source = el.dataset.trackSource
      track(name, props)
    })
  }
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
        track("feature_tab_viewed", { tab: id })
      })
    }
  }
}

function wirePricing() {
  const toggle = document.querySelector<HTMLElement>("[data-billing-toggle]")
  if (!toggle) return
  const buttons = [
    ...toggle.querySelectorAll<HTMLButtonElement>("[data-billing]"),
  ]
  const prices = [...document.querySelectorAll<HTMLElement>("[data-price-monthly]")]
  const planLinks = [...document.querySelectorAll<HTMLAnchorElement>("[data-plan-link]")]

  function applyBilling(billing: "monthly" | "yearly") {
    for (const btn of buttons) {
      btn.setAttribute(
        "aria-selected",
        btn.dataset.billing === billing ? "true" : "false"
      )
    }
    for (const node of prices) {
      const value =
        billing === "yearly" ? node.dataset.priceYearly : node.dataset.priceMonthly
      if (value) node.textContent = value
    }
    for (const link of planLinks) {
      const plan = link.dataset.trackPlan
      if (!plan) continue
      link.dataset.trackBilling = billing
      link.href = `/signup?plan=${encodeURIComponent(plan)}&billing=${billing}`
    }
  }

  for (const btn of buttons) {
    btn.addEventListener("click", () => {
      const billing = btn.dataset.billing === "yearly" ? "yearly" : "monthly"
      applyBilling(billing)
      track("billing_toggled", { billing })
    })
  }
}

function wireDocsSearch() {
  const form = document.querySelector<HTMLFormElement>("[data-docs-search]")
  if (!form) return
  const status = document.querySelector<HTMLElement>("[data-docs-search-status]")
  const sections = [...document.querySelectorAll<HTMLElement>("[data-doc-section]")]

  form.addEventListener("submit", (event) => {
    event.preventDefault()
    const input = form.querySelector<HTMLInputElement>("input[name=q]")
    const query = input?.value.trim() || ""
    track("documentation_search", { query: query.slice(0, 64) || "empty" })

    const needle = query.toLowerCase()
    let matches = 0
    for (const section of sections) {
      const hit = !needle || (section.textContent || "").toLowerCase().includes(needle)
      section.classList.toggle("is-muted", !hit)
      if (hit) matches += 1
    }

    if (status) {
      status.textContent = !query
        ? ""
        : matches > 0
          ? `${matches} matching ${matches === 1 ? "section" : "sections"} for “${query}”.`
          : `No sections matched “${query}”.`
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
  const planFromQuery = params.get("plan")
  const billingFromQuery = params.get("billing") || "monthly"
  if (planSelect && planFromQuery) {
    planSelect.value = planFromQuery
  }

  form.addEventListener("focusin", () => {
    if (form.dataset.started === "1") return
    form.dataset.started = "1"
    track("signup_started", { source: "signup_form", billing: billingFromQuery })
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

    track("signup_completed", { plan, billing: billingFromQuery })
    // Explicit app-level success — auto form tracking never infers this alone.
    track("form_success", {
      form: "signup-form",
      confirmed: true,
      plan,
      billing: billingFromQuery,
    })

    setTimeout(() => {
      location.href = `/welcome?plan=${encodeURIComponent(plan)}&billing=${encodeURIComponent(billingFromQuery)}`
    }, 120)
  })
}

function wireWelcome() {
  const summary = document.querySelector<HTMLElement>("[data-welcome-summary]")
  if (!summary) return
  const plan = params.get("plan") || "growth"
  const billing = params.get("billing") || "monthly"
  summary.textContent = `Your ${plan} workspace (${billing} billing) is active.`
}

function wireLab() {
  const rageBtn = document.querySelector<HTMLButtonElement>("[data-rage-trigger]")
  const rageStatus = document.querySelector<HTMLElement>("[data-rage-status]")
  if (rageBtn) {
    let clicks = 0
    rageBtn.addEventListener("click", () => {
      clicks += 1
      if (clicks < 5) return
      if (rageStatus) {
        rageStatus.textContent = `Responded after ${clicks} clicks (rage-click threshold crossed).`
      }
    })
  }

  const errorBtn = document.querySelector<HTMLButtonElement>("[data-error-trigger]")
  errorBtn?.addEventListener("click", () => {
    setTimeout(() => {
      throw new Error("Kite demo click error")
    }, 0)
  })

  const failBtn = document.querySelector<HTMLButtonElement>("[data-trigger-api-fail]")
  const failStatus = document.querySelector<HTMLElement>("[data-api-fail-status]")
  failBtn?.addEventListener("click", async () => {
    try {
      const response = await fetch("/lab/api-fail")
      track("cta_clicked", { source: "api_fail", status: response.status })
      if (failStatus) failStatus.textContent = `Received HTTP ${response.status}.`
    } catch {
      track("cta_clicked", { source: "api_fail", status: "network_error" })
      if (failStatus) failStatus.textContent = "Network error."
    }
  })

  const externalBtn = document.querySelector<HTMLButtonElement>(
    "[data-external-unavailable]"
  )
  externalBtn?.addEventListener("click", () => {
    track("cta_clicked", { source: "external_unavailable" })
    void fetch("https://127.0.0.1:9/unavailable").catch(() => {})
  })
}

function wireDownload() {
  for (const link of document.querySelectorAll<HTMLAnchorElement>("[data-download]")) {
    link.addEventListener("click", () => {
      track("file_downloaded", { file: "kite-overview.txt" })
    })
  }
}

function resetVisitorAndNavigate(utm?: {
  source: string
  medium: string
  campaign: string
}) {
  for (const key of zaniStorageKeys) clearStorageKey(key)
  const next = new URL("/", location.origin)
  if (utm) {
    next.searchParams.set("utm_source", utm.source)
    next.searchParams.set("utm_medium", utm.medium)
    next.searchParams.set("utm_campaign", utm.campaign)
  }
  location.href = next.toString()
}

function renderDemoControls(activeAgent: string) {
  const dock = document.createElement("aside")
  dock.className = "demo-dock"
  dock.dataset.zaniIgnore = "1"
  dock.setAttribute("aria-label", "Zani demo controls")

  const dashboardHref = zaniWorkspaceSlug
    ? `${zaniHost}/${encodeURIComponent(zaniWorkspaceSlug)}/localhost`
    : zaniHost

  const actorLabel = activeAgent ? `Agent · ${activeAgent}` : "Human"

  dock.innerHTML = `
    <div class="demo-panel" hidden>
      <div class="demo-group">
        <span class="demo-label">New visitor session</span>
        <div class="demo-chips">
          <button type="button" class="demo-chip" data-reset-utm="direct">Direct</button>
          <button type="button" class="demo-chip" data-reset-utm="twitter">Twitter</button>
          <button type="button" class="demo-chip" data-reset-utm="google">Google</button>
          <button type="button" class="demo-chip" data-reset-utm="newsletter">Newsletter</button>
        </div>
      </div>
      <div class="demo-group">
        <span class="demo-label">Actor identity</span>
        <div class="demo-chips">
          <button type="button" class="demo-chip" data-actor-mode="" aria-pressed="${activeAgent === "" ? "true" : "false"}">Human</button>
          <button type="button" class="demo-chip" data-actor-mode="openai" aria-pressed="${activeAgent === "openai" ? "true" : "false"}">OpenAI</button>
          <button type="button" class="demo-chip" data-actor-mode="anthropic" aria-pressed="${activeAgent === "anthropic" ? "true" : "false"}">Anthropic</button>
        </div>
      </div>
      <a class="demo-link" href="${dashboardHref}" target="_blank" rel="noreferrer">
        <span>Open in Zani</span>
        <span class="mono">↗</span>
      </a>
    </div>
    <button type="button" class="demo-trigger" aria-expanded="false">
      <span class="demo-dot" data-mode="${activeAgent ? "agent" : "human"}"></span>
      <span>Demo · ${actorLabel}</span>
    </button>
  `

  const panel = dock.querySelector<HTMLElement>(".demo-panel")!
  const trigger = dock.querySelector<HTMLButtonElement>(".demo-trigger")!

  trigger.addEventListener("click", () => {
    const open = panel.hidden
    panel.hidden = !open
    trigger.setAttribute("aria-expanded", open ? "true" : "false")
  })

  document.addEventListener("click", (event) => {
    if (event.target instanceof Node && !dock.contains(event.target)) {
      panel.hidden = true
      trigger.setAttribute("aria-expanded", "false")
    }
  })

  const utmPresets: Record<
    string,
    { source: string; medium: string; campaign: string } | undefined
  > = {
    direct: undefined,
    twitter: { source: "twitter", medium: "social", campaign: "launch" },
    google: { source: "google", medium: "cpc", campaign: "roadmaps" },
    newsletter: { source: "newsletter", medium: "email", campaign: "weekly" },
  }

  for (const btn of dock.querySelectorAll<HTMLButtonElement>("[data-reset-utm]")) {
    btn.addEventListener("click", () => {
      const key = btn.dataset.resetUtm || "direct"
      resetVisitorAndNavigate(utmPresets[key])
    })
  }

  for (const btn of dock.querySelectorAll<HTMLButtonElement>("[data-actor-mode]")) {
    btn.addEventListener("click", () => {
      const next = btn.dataset.actorMode || ""
      // Start a clean session when switching between human and agent actors.
      for (const key of zaniStorageKeys) clearStorageKey(key)
      if (next) {
        try {
          localStorage.setItem(demoAgentKey, next)
        } catch {
          // ignore storage errors
        }
      } else {
        clearStorageKey(demoAgentKey)
      }
      const nextUrl = new URL(location.href)
      if (next) nextUrl.searchParams.set("agent", next)
      else nextUrl.searchParams.delete("agent")
      location.href = nextUrl.toString()
    })
  }

  document.body.appendChild(dock)
}

const agentMode = readAgentMode()
void installSdk().then(() => {
  if (agentMode) applyAgentIdentity(agentMode)
})

markCurrentNav()
wireCtas()
wireTabs()
wirePricing()
wireDocsSearch()
wireSignup()
wireWelcome()
wireLab()
wireDownload()
renderDemoControls(agentMode)
