# Zani

Traffic analytics for a site you own, self-hostable on Cloudflare.

Product line: **Pageviews, visitors, and custom events** — not vanity dashboards for money you do not track yet.

v1 records sites, pageviews (and SPA navigations) from `/script.js`, custom events with properties, and traffic breakdowns in D1. There is no Stripe, MRR, or identify join in this cut.

Flow: sign in → `/welcome` (your name, then a workspace name) → `/$slug` (sites) → add a site → install `/script.js`. A site page is `/$slug/$siteId` (Traffic + Activity). Workspace settings are `/$slug/settings`. Invite links are `/invites/$token`.

## Stack

- Bun
- TanStack Router (file-based) + React
- Tailwind CSS + shadcn/ui
- Hono on Cloudflare Workers (Zod validation + RPC client)
- Cloudflare D1 + Email
- Drizzle
- Better Auth (email OTP)

## App

The TanStack Router SPA lives in `src/frontend` and the Hono Worker lives in `src/backend`. The typed API is `src/backend/api.ts`; Better Auth is mounted on the Worker entry beside it. shadcn/ui lives in `src/frontend`. The Drizzle schema and D1 migrations live in `src/backend/db`.

## Tracking

Paste the install snippet before `</body>`. The script:

- Sends pageviews (and SPA navigations) to `/api/v1/collect`
- Persists a durable anonymous id in `localStorage`
- Exposes `zani.track(name, props?)` for custom events

A site accepts collect only when the browser origin matches its domain. The write key is returned once, on create or when it is replaced.

In development, **Simulate data** fills pageviews and custom events for the traffic dashboard.

## Local development

```bash
bun install
cp .dev.vars.example .dev.vars
# Set BETTER_AUTH_SECRET to a long random value, e.g. `openssl rand -base64 32`
bun run db:migrate:dev
bun run dev
```

The Vite + Cloudflare dev server listens on [http://localhost:5173](http://localhost:5173).

In development, OTP codes and invite accept URLs are printed to the Worker console. Cloudflare Email is not called unless `ENVIRONMENT` is `production`. The last opened workspace slug is stored in `localStorage` under `workspace-slug`.

Smoke checks:

- App: [http://localhost:5173](http://localhost:5173)
- Sign in: [http://localhost:5173/sign-in](http://localhost:5173/sign-in)
- Welcome (name): [http://localhost:5173/welcome](http://localhost:5173/welcome)
- Sites: [http://localhost:5173](http://localhost:5173) after sign-in
- Health: [http://localhost:5173/api/v1/health](http://localhost:5173/api/v1/health)

D1 (`DB`) and Email (`EMAIL`) are local Wrangler bindings. Generate migrations with `bun run db:generate`; apply locally with `bun run db:migrate:dev` when ready.

## Checks

```bash
bun run check-types
bun run lint
bun run build
```

## Environment

Worker secrets belong in `.dev.vars` (see `.dev.vars.example`). Do not commit secrets.

Wrangler vars in `wrangler.jsonc`:

- `ENVIRONMENT` — `development` locally. Set to `production` before deploying so OTP mail goes through Cloudflare Email instead of the console.
- `BETTER_AUTH_URL` — origin of the app (`http://localhost:5173` locally).
- `EMAIL_FROM` — verified sender address. `noreply@localhost` is fine locally; production needs a domain onboarded on Cloudflare Email.

## Cloudflare resources

Bindings are declared in `wrangler.jsonc`:

- `DB` — D1
- `EMAIL` — Cloudflare Email sending

`/script.js` is served by the Worker. Replace local placeholder IDs with real resource IDs before deploying. Do not enable `remote: true` on `EMAIL` for local development.
