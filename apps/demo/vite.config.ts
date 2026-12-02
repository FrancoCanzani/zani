import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { defineConfig, type Plugin } from "vite"

const root = resolve(import.meta.dirname)

const cleanPages: Record<string, string> = {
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

function demoFailures(): Plugin {
  return {
    name: "lumenboard-demo-failures",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url || "/"
        const path = url.split("?")[0] || "/"
        const query = url.includes("?") ? url.slice(url.indexOf("?")) : ""

        if (path === "/lab/slow" || path.startsWith("/lab/slow/")) {
          setTimeout(() => {
            req.url = `/lab/slow.html${query}`
            next()
          }, 2200)
          return
        }
        if (
          path === "/does-not-exist" ||
          path === "/missing" ||
          path === "/missing-page" ||
          path === "/lab/missing-page"
        ) {
          const file = resolve(root, "404.html")
          res.statusCode = 404
          res.setHeader("content-type", "text/html; charset=utf-8")
          res.end(existsSync(file) ? readFileSync(file) : "Not found")
          return
        }
        if (path === "/lab/api-fail") {
          res.statusCode = 503
          res.setHeader("content-type", "application/json")
          res.end(JSON.stringify({ error: "service_unavailable" }))
          return
        }
        const mapped = cleanPages[path]
        if (mapped) {
          req.url = `${mapped}${query}`
        }
        next()
      })
    },
  }
}

export default defineConfig({
  plugins: [demoFailures()],
  server: {
    port: 5180,
    strictPort: true,
    host: "127.0.0.1",
  },
  preview: {
    port: 5180,
    strictPort: true,
    host: "127.0.0.1",
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(root, "index.html"),
        pricing: resolve(root, "pricing.html"),
        docs: resolve(root, "docs/index.html"),
        docsGettingStarted: resolve(root, "docs/getting-started.html"),
        docsApi: resolve(root, "docs/api.html"),
        docsSdk: resolve(root, "docs/sdk.html"),
        signup: resolve(root, "signup.html"),
        about: resolve(root, "about.html"),
        contact: resolve(root, "contact.html"),
        lab: resolve(root, "lab/index.html"),
        labBroken: resolve(root, "lab/broken-link.html"),
        labJsError: resolve(root, "lab/js-error.html"),
        labSlow: resolve(root, "lab/slow.html"),
        notFound: resolve(root, "404.html"),
      },
    },
  },
})
