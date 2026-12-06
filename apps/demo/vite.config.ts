import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { defineConfig, type Plugin } from "vite"

const root = resolve(import.meta.dirname)

const cleanPages: Record<string, string> = {
  "/pricing": "/pricing.html",
  "/signup": "/signup.html",
  "/welcome": "/welcome.html",
  "/docs": "/docs.html",
  "/docs/": "/docs.html",
  "/lab": "/lab.html",
  "/lab/": "/lab.html",
}

function demoMiddleware(): Plugin {
  return {
    name: "kite-demo-middleware",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url || "/"
        const path = url.split("?")[0] || "/"
        const query = url.includes("?") ? url.slice(url.indexOf("?")) : ""

        if (path === "/lab/slow") {
          setTimeout(() => {
            req.url = `/lab.html${query}`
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
  plugins: [demoMiddleware()],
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
        docs: resolve(root, "docs.html"),
        signup: resolve(root, "signup.html"),
        welcome: resolve(root, "welcome.html"),
        lab: resolve(root, "lab.html"),
        notFound: resolve(root, "404.html"),
      },
    },
  },
})
