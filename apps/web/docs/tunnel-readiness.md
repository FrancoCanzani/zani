# Public tunnel readiness

Checklist for temporarily exposing a local Zani instance through a public tunnel for hands-on testing.

## Critical: development auth bypass

Wrangler defaults `ENVIRONMENT` to `"development"`. In that mode:

- `POST /api/v1/auth/dev-sign-in` creates a session **without OTP**.
- The sign-in UI can call that path automatically for the configured test email.
- OTPs for other emails are logged to the server console instead of emailed.
- Agent Playground APIs (including runner token endpoints) are enabled.

**Do not share a tunnel URL publicly while `ENVIRONMENT=development`.** Treat the URL as private (your machine / trusted testers only), or temporarily disable `dev-sign-in` before sharing.

Playground itself is intentionally development-only on the server (`playgroundEnabled`). Production `ENVIRONMENT` returns 404 for playground routes.

## Required environment

| Name | Where | Notes |
| --- | --- | --- |
| `BETTER_AUTH_SECRET` | `.dev.vars` / secrets | Required. Use a long random value. |
| `BETTER_AUTH_URL` | Wrangler `vars` | Must match the public tunnel origin (scheme + host). |
| `ENVIRONMENT` | Wrangler `vars` | `"development"` enables OTP console logging, Playground, and **dev sign-in**. |
| `EMAIL_FROM` | Wrangler `vars` | Used when mail is sent; ignored when OTPs are logged in development. |
| `STRIPE_SECRET_KEY` | secrets | Can be a placeholder if Stripe is unused for the test. |
| `STRIPE_CLIENT_ID` | vars | Optional for Connect. |
| D1 `DB` | binding | Local Miniflare state is fine for a short test. |
| R2 `RECORDINGS` | binding | Needed for session replay. |
| `EMAIL` | binding | Present even if development skips sending. |

Copy `apps/web/.dev.vars.example` → `apps/web/.dev.vars` and fill secrets.

## Startup (local + tunnel)

```bash
bun install
cp apps/web/.dev.vars.example apps/web/.dev.vars   # then edit secrets
bun run db:migrate:dev
cd apps/web && bun run build
bunx wrangler dev --port 5173 --local
```

Point the tunnel at `http://127.0.0.1:5173`.

Update `BETTER_AUTH_URL` (and rebuild/restart) so auth cookies and redirects use the tunnel host. Vite/Wrangler already allow `*.trycloudflare.com` hosts in development.

Optional demo traffic (keep local unless you intend to expose it):

```bash
bun run --cwd apps/demo setup
bun run demo   # http://localhost:5180
```

## Exposure checks

- [ ] Tunnel URL is private, **or** `dev-sign-in` is disabled and you accept no Playground.
- [ ] Dashboard routes require a signed-in session.
- [ ] Recording list/detail/events require workspace membership.
- [ ] Heatmaps require workspace membership.
- [ ] Collect / script / health / stripe webhooks remain the only public write/read surfaces for tracking.
- [ ] Playground runner endpoints require a one-time `x-runner-token` (hashed, single-claim, ~2h). Do not paste tokens into shared chat.
- [ ] API errors return stable codes (`unauthorized`, `not_found`, …), not stack traces or secrets.
- [ ] Collect origin checks still reject write keys used from the wrong site domain.
- [ ] Do not publish `.dev.vars`, D1 sqlite files, or wrangler state.
- [ ] Do not weaken CORS or auth to make the tunnel work.

## Smoke after tunnel is up

1. Open the tunnel URL → sign in (OTP in console when `ENVIRONMENT=development`).
2. Workspace → site → Traffic, Actors, Attribution, Activity, Revenue.
3. Replay list + player; Heatmaps page selection.
4. Playground start (worker modes) and inspect simulation detail.
5. Confirm another workspace/site cannot read recordings or heatmaps.
6. Confirm browser console has no critical errors on normal navigation.

## Known testing caveats

- Browser playground modes default to Cloudflare Browser Run + Live View against the embedded demo at `/__playground__/demo` on the tunnel origin. Site `domain` must match the tunnel hostname (not only `localhost`).
- Optional local Playwright CLI still works when “Use local Playwright CLI” is checked.
- Self-reported providers only persist when they match the known-provider registry or `simulated:*`.
- “Simulate data” remains a Vite-dev helper and is hidden in production builds.
- Site `domain` must match the browser Origin host for collect/replay ingest (e.g. `localhost` locally, or the `*.trycloudflare.com` host on a quick tunnel).
