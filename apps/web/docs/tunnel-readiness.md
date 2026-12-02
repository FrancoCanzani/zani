# Public tunnel readiness

Checklist for temporarily exposing a local Zani instance through a public tunnel for hands-on testing.

## Required environment

| Name | Where | Notes |
| --- | --- | --- |
| `BETTER_AUTH_SECRET` | `.dev.vars` / secrets | Required. Use a long random value. |
| `BETTER_AUTH_URL` | Wrangler `vars` | Must match the public tunnel origin (scheme + host). |
| `ENVIRONMENT` | Wrangler `vars` | Prefer `development` for OTP console logging; never ship production secrets in a throwaway tunnel. |
| `EMAIL_FROM` | Wrangler `vars` | Used when mail is sent; ignored when OTPs are logged in development. |
| `STRIPE_SECRET_KEY` | secrets | Can be a placeholder if Stripe is unused for the test. |
| `STRIPE_CLIENT_ID` | vars | Optional for Connect. |
| D1 `DB` | binding | Local Miniflare state is fine for a short test. |
| R2 `RECORDINGS` | binding | Needed for session replay. |
| `EMAIL` | binding | Present even if development skips sending. |

## Startup (local + tunnel)

```bash
bun install
# apps/web/.dev.vars must define BETTER_AUTH_SECRET (and STRIPE_SECRET_KEY)
bun run db:migrate:dev
cd apps/web && bun run build
bunx wrangler dev --port 5173 --local
```

Point the tunnel at `http://127.0.0.1:5173`.

Update `BETTER_AUTH_URL` (and rebuild/restart) so auth cookies and redirects use the tunnel host.

Optional demo traffic:

```bash
bun run --cwd apps/demo setup
bun run demo   # http://localhost:5180 — keep local; do not tunnel unless intended
```

## Exposure checks

- [ ] Dashboard routes require a signed-in session.
- [ ] Recording list/detail/events require workspace membership.
- [ ] Heatmaps require workspace membership.
- [ ] Collect / script / health / stripe webhooks remain the only public write/read surfaces for tracking.
- [ ] Playground runner endpoints require a one-time runner token (not the session cookie alone).
- [ ] `dev-sign-in` is only available when `ENVIRONMENT=development`.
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

- Browser Playwright playground modes still need a local runner process with network access to the tunnel API and the demo base URL.
- Self-reported agent providers only persist when they match the known-provider registry or `simulated:*`.
- “Simulate data” remains a local Vite-dev helper and is hidden in production builds.
