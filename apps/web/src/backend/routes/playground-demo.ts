const DEMO_PREFIX = "/__playground__/demo"

const cleanPages: Record<string, string> = {
  "/": "/index.html",
  "/pricing": "/pricing.html",
  "/signup": "/signup.html",
  "/about": "/about.html",
  "/contact": "/contact.html",
  "/docs": "/docs/index.html",
  "/docs/": "/docs/index.html",
  "/docs/getting-started": "/docs/getting-started.html",
  "/docs/api": "/docs/api.html",
  "/docs/sdk": "/docs/sdk.html",
  "/lab": "/lab/index.html",
  "/lab/": "/lab/index.html",
  "/lab/broken-link": "/lab/broken-link.html",
  "/lab/js-error": "/lab/js-error.html",
  "/lab/slow": "/lab/slow.html",
}

function rewriteDemoHtml(html: string) {
  return html.replace(
    /(href|src)=["']\/(?!\/)([^"']*)["']/g,
    (_match, attr: string, path: string) => {
      const normalized = path.replace(/^\//, "")
      return `${attr}="${DEMO_PREFIX}/${normalized}"`
    }
  )
}

function assetPathFromRequest(pathname: string) {
  const relative = pathname.slice(DEMO_PREFIX.length) || "/"
  const mapped = cleanPages[relative] ?? relative
  if (mapped.endsWith("/")) {
    return `${DEMO_PREFIX}${mapped}index.html`
  }
  if (!mapped.includes(".") && !mapped.endsWith(".html")) {
    const asHtml = cleanPages[mapped] ?? `${mapped}.html`
    return `${DEMO_PREFIX}${asHtml.startsWith("/") ? asHtml : `/${asHtml}`}`
  }
  return `${DEMO_PREFIX}${mapped.startsWith("/") ? mapped : `/${mapped}`}`
}

export function isPlaygroundDemoPath(pathname: string) {
  return pathname === DEMO_PREFIX || pathname.startsWith(`${DEMO_PREFIX}/`)
}

export async function servePlaygroundDemo(
  request: Request,
  assets: Fetcher
): Promise<Response> {
  const url = new URL(request.url)
  const pathname = url.pathname.replace(/\/$/, "") || DEMO_PREFIX

  if (
    pathname.endsWith("/does-not-exist") ||
    pathname.endsWith("/missing") ||
    pathname.endsWith("/missing-page") ||
    pathname.endsWith("/lab/missing-page")
  ) {
    const missing = await assets.fetch(
      new Request(new URL(`${DEMO_PREFIX}/404.html`, url.origin), request)
    )
    return new Response(missing.body, {
      status: 404,
      headers: missing.headers,
    })
  }

  if (pathname.endsWith("/lab/api-fail")) {
    return Response.json({ error: "service_unavailable" }, { status: 503 })
  }

  const assetPath = assetPathFromRequest(
    pathname === DEMO_PREFIX ? `${DEMO_PREFIX}/` : pathname
  )
  const assetUrl = new URL(assetPath, url.origin)
  assetUrl.search = url.search

  const response = await assets.fetch(new Request(assetUrl, request))
  if (!response.ok) {
    return response
  }

  const contentType = response.headers.get("content-type") || ""
  if (!contentType.includes("text/html")) {
    return response
  }

  const html = rewriteDemoHtml(await response.text())
  const headers = new Headers(response.headers)
  headers.set("cache-control", "no-store")
  return new Response(html, { status: response.status, headers })
}

export { DEMO_PREFIX }
