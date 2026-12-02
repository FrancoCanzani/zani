# Agent notes

## Scope

This repository is revenue attribution for small SaaS teams.

One-line product: see which sources bring paying customers.

Do not implement product features unless the current task asks for them.

Do not add URL shortening, link redirects, click maps, session replay, heatmaps, escrow, marketplaces, or dispute resolution unless explicitly requested.

Do not add web vitals / RUM / Speed unless explicitly requested.

v1 is sites, pageviews with a first-party anonymous visitor id, custom event properties, signups with first/last-touch attribution, and Stripe revenue (read-only, restricted key) stored in D1. Do not take a cut of payments. Do not build invoicing. Do not write to the connected Stripe account.

Authentication is Better Auth email OTP on `/api/v1/auth`. Do not add passwords, OAuth, or extra auth providers unless asked.

## Credits

Do not add tool or author credits.

No `Co-authored-by` trailers, generated-by lines, or tool credits in commits, source, comments, UI, or docs. Do not author commits as Cursor Agent. If a hook appends a trailer, delete it before pushing.

## Comments

Never add JSDoc. Never add comments that narrate what the next lines do. Names, types, and signatures are the docs.

The only legal comment is a short `//` that explains a non-obvious **why**: a platform limit, a security constraint, a workaround, or a surprising default. If a competent reader would not ask "why is this here?", delete the comment. Prefer renaming over documenting.

## Tooling

- Package manager: Bun workspaces + Turborepo. Prefer `bun` commands. Do not introduce npm/pnpm/yarn unless a tool requires it.
- Monorepo layout:
  - `apps/web` — TanStack Router SPA + Hono Cloudflare Worker (single deployable; Vite Cloudflare plugin)
  - `packages/sdk` — `@zani-analytics/sdk` browser SDK (IIFE + ESM)
  - `packages/shared` — `@zani-analytics/shared` domain types only (no classification logic)
  - `packages/config` — shared TypeScript config
- UI: shadcn/ui in `apps/web/src/frontend`.
- Database: Drizzle + Cloudflare D1 in `apps/web/src/backend/db`.
- Email: Cloudflare Email binding `EMAIL`. In `ENVIRONMENT=development`, OTPs are logged to the console and mail is not sent.

`bun run check-types` is the typecheck to run (turbo across packages).

HTTP API routes live under `/api/v1`. `run_worker_first` is true so the Worker handles API and auth before static assets. Create Better Auth with `createAuth(env)` per request — do not use a module-level singleton.

Do not import backend actor classification into the browser SDK. The Worker remains authoritative for classification.

## Backend

Hono on the Worker is native — no HTTP adapter. Keep these trees under `apps/web/src/backend`:

- `/api/v1/auth/*` — Better Auth `handler`, mounted on the Worker entry, not on the typed API
- `/api/v1/*` — chained Hono app exported as `AppType` / `V1Api` for `hc`
- SPA fallback — `ASSETS.fetch` from Worker `notFound` for non-API paths
- `/script.js` — serves the built `@zani-analytics/sdk` IIFE (`browserScript`)

Each resource lives in `backend/routes/v1/<resource>/{index,get,post,patch,delete}.ts` — verb files; don’t force-split tiny resources. Export `get` / `post` / `patch` / `remove` (`delete.ts` → `remove`). Mount with `.route("/", get)`. Helpers for that resource live in its `lib` folder. Auth, email, and other cross-cutting helpers stay in `backend/lib`. Do not mutate routers with `registerX(app)` helpers — that drops RPC inference.

Validate `json` / `query` / `param` with `@hono/zod-validator`. Session-gated routes use `requireSession` from `backend/middleware/session.ts`. Public routes (health, collect, identify, stripe-webhooks, `/script.js`) must not use it. Stripe webhooks verify the signature and re-fetch objects with the pinned API version instead of trusting the payload.

The SPA talks to the versioned API through `hc<V1Api>` in `frontend/lib/api.ts`. Auth cookies still go through the Better Auth client.

## Routing

Never hand-edit `apps/web/src/frontend/route-tree.gen.ts`. The TanStack Router Vite plugin regenerates it from `apps/web/src/frontend/routes/` during `bun run dev` / build. Add or change route files only.

Keep the split in `apps/web/src`:

- `frontend/` — TanStack Router app
- `backend/` — Hono Worker

Prefer `@zani-analytics/shared` for cross-cutting domain types. Do not move infrastructure or classification engines into shared packages.

Route files export the route definition only (`loader`, `beforeLoad`, `validateSearch`, `component: ThePage`). Do not define components in route files. Page components live in `frontend/features` and read params with `getRouteApi`.

## Database

Agents may edit `apps/web/src/backend/db/schema.ts` only. Do not generate, edit, apply, or run migrations (`bun run db`, `bun run db:generate`, `bun run db:migrate:dev`, `wrangler d1 migrations apply`, drizzle-kit migrate/push) unless the user explicitly asks.

Never run remote DB commands (`wrangler d1 … --remote`) unless the user explicitly asks.

Auth, workspace, site, event, visitor identity, Stripe connection/customer, MRR snapshot, and revenue movement tables are the v1 domain. MRR comes from paid subscription invoices; movements are derived per customer and can always be rebuilt from snapshots.

Do not implement billing for this product, PDF export, or invoicing unless the current task asks for them.

Workspace is the tenant. Onboarding asks for a display name, then a workspace name. The workspace URL is a slug from that name (`/example`, `/example-2` when taken), not the id. `/$slug` lists that workspace’s sites. A site is `/$slug/$domain`. Workspace settings are `/$slug/settings` and can change the slug. Auth flow: sign in → `/welcome` if the display name or a workspace is missing → `/$slug`. Load session, workspace lists, and membership through TanStack Router `beforeLoad` / `loader` plus `queryClient.query({ ...options, staleTime: "static" })` — do not fetch with `useEffect`.

Do not seed, insert, or copy data — real or fake — unless asked.

## Cloudflare

Resource identifiers live in Wrangler configuration (`apps/web/wrangler.jsonc`). Do not hardcode Cloudflare IDs throughout application code.

Use bindings (`env.DB`, `env.EMAIL`, `env.BROWSER`, `env.RECORDINGS`) rather than the Cloudflare REST API.

Do not provision KV, Analytics Engine, Queues, or Durable Objects unless the current task requires them. Browser Run (`BROWSER`) powers Agent Playground browser modes and Live View.

Do not set `send_email.remote` to `true` in local Wrangler config.

## Fetch

Call `fetch` where the result is used. Do not wrap a one-off request in a named helper.

## UI

Install shadcn/ui components with the CLI. Do not copy component source by hand.

Prefer shadcn primitives over custom markup. Keep `globals.css` to theme tokens + base only.

A site has Traffic (KPIs, chart, breakdowns, map), Revenue (MRR KPIs, MRR chart, movements, customers), Attribution (funnel KPIs + first/last-touch table), and Activity. Do not add session replay, heatmaps, or unrelated chrome unless asked.

In development, the site's "Simulate data" action fills pageviews, signups, Stripe-like customers, and MRR history. Keep it working when the data model changes.
