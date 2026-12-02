import path from "node:path"

import { cloudflare } from "@cloudflare/vite-plugin"
import tailwindcss from "@tailwindcss/vite"
import { tanstackRouter } from "@tanstack/router-plugin/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [
    tanstackRouter({
      target: "react",
      autoCodeSplitting: true,
      routesDirectory: "./src/frontend/routes",
      generatedRouteTree: "./src/frontend/route-tree.gen.ts",
    }),
    react(),
    cloudflare(),
    tailwindcss(),
  ],
  server: {
    allowedHosts: [".trycloudflare.com"],
  },
  resolve: {
    alias: {
      playwright: "@cloudflare/playwright",
      "@": path.resolve(import.meta.dirname, "./src/frontend"),
      "@backend": path.resolve(import.meta.dirname, "./src/backend"),
      "@frontend": path.resolve(import.meta.dirname, "./src/frontend"),
      "@lib": path.resolve(import.meta.dirname, "./src/frontend/lib"),
      "@features": path.resolve(import.meta.dirname, "./src/frontend/features"),
      "@routes": path.resolve(import.meta.dirname, "./src/frontend/routes"),
      "@components": path.resolve(
        import.meta.dirname,
        "./src/frontend/components"
      ),
    },
  },
  optimizeDeps: {
    exclude: [
      "@zani-analytics/sdk",
      "@rrweb/record",
      "@rrweb/replay",
      "@rrweb/types",
      "rrweb",
    ],
  },
  ssr: {
    external: ["@rrweb/record", "@rrweb/replay", "@rrweb/types", "rrweb"],
  },
})
