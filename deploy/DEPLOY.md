# Hollowmere — going live (runbook)

Everything is prepared; these are the steps that need John's accounts and say-so. Nothing here is switched on yet: the Netlify site still serves the legacy client from `apps/legacy`, and the game server is not hosted.

## 1. Host the game server (Fly.io)

The server image already exists (`apps/server/Dockerfile`, migrations run at container start) and `apps/server/fly.toml` is ready.

1. `fly apps create hollowmere-server` (or pick another name and update `app =` in fly.toml).
2. Database: `fly postgres create` + `fly postgres attach` (sets `DATABASE_URL`), or any Postgres 16 URL.
3. Redis: add Upstash Redis via Fly (`fly redis create`) and note its URL.
4. Secrets (never commit these):
   - `DATABASE_URL`, `REDIS_URL`
   - `JWT_SECRET` — at least 32 random characters
   - `SMTP_URL`, `MAIL_FROM` — for confirmation and password-reset email
   - `PUBLIC_ORIGIN` — the exact origin the client is served from (step 2), e.g. `https://hollowmere-game-ohuz.netlify.app`. CORS is locked to this origin, and account email links are built from it.
   - `COOKIE_SAMESITE` — leave unset (`strict`) if the client and server share a domain or subdomains of one domain. If they live on unrelated domains (e.g. netlify.app + fly.dev), set it to `none`, or the sign-in refresh cookie will not be sent and sessions will end when the 15-minute access token expires.
5. Deploy from the repo root: `fly deploy -c apps/server/fly.toml --dockerfile apps/server/Dockerfile`
6. Check: `https://hollowmere-server.fly.dev/healthz` should return `ok: true`.

## 2. Switch the Netlify site to the Vite client

1. In the Netlify site environment, set `VITE_SERVER_URL` to the server's origin (e.g. `https://hollowmere-server.fly.dev`). The client reads it at build time; unset means "same origin", which is the local/preview setup.
2. Replace the root `netlify.toml` with `deploy/netlify-vite.toml` (prepared, with the build command, publish dir, tidy /terms and /privacy URLs, and basic headers).
3. Redeploy. The new client, legal pages (/terms.html, /privacy.html) and online play all come from this build.

Notes:
- Pushes to `main` auto-deploy the Netlify site, so only do this switch once the Vite client code is on `main` (the `gear-art` / `phase-5` / `phase-6` branches merged).
- Turning off Netlify team SSO for the site is still an open question (see HANDOFF.md) — the game is public, the deploy previews were kept private deliberately.

## 3. First staff account

Register in the game, confirm the email, then promote the account in the database:

```sql
update accounts set role = 'admin' where email = '<your email>';
```

Log in again afterwards (the role rides in the access token). Staff powers: the `/admin` HTTP API and the in-game `/kick`, `/announce` and `/give` commands — see the Phase 6 section of `docs/ARCHITECTURE.md` and `apps/server/src/admin/`.

## 4. Before announcing it

- Have the Terms and Privacy pages checked by a solicitor (plain-English drafts, written to match what the server actually stores).
- Run the load test against the hosted server from a machine with a real network: `apps/server/loadtest/loadtest.mjs` (50 bots was effortless locally; the script documents the login-rate-limit settings it needs).
