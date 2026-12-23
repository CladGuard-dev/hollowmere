# Wyrdmere operations runbook

Live since 21 December 2026. Commands run from the repo root with `flyctl` signed in to John's account.

| Piece | Name |
|---|---|
| Client | Netlify site, https://wyrdmere.co.uk (also https://hollowmere-game-ohuz.netlify.app) (built from `apps/client` by `netlify.toml`) |
| Server | Fly app `hollowmere-server`, region `lhr` |
| Database | `hollowmere-db` (Postgres) |
| Redis | `hollowmere-redis` (only rate limiting uses it; it holds nothing that needs backing up) |

## Normal deploys

A push to `main` does both:

- **Client:** Netlify rebuilds and publishes. It does not wait for CI.
- **Server:** `.github/workflows/deploy-server.yml` runs the CI job, then `flyctl deploy`, only when `apps/server/`, `packages/` or that workflow changed. It can also be run by hand from the Actions tab. It needs the `FLY_API_TOKEN` repository secret.

A server deploy restarts the game: players are disconnected and reconnect, and anything held only in memory (ground items, fires, depleted trees and rocks) resets.

By hand, if Actions is down (run the checks first, since nothing gates this):

```
fly deploy -c apps/server/fly.toml --dockerfile apps/server/Dockerfile --ha=false
```

**Never run more than one server machine.** The world lives in memory, so two machines would be two different worlds. Check with `fly scale show -a hollowmere-server`; fix with `fly scale count 1 -a hollowmere-server`.

## Health

```
curl https://hollowmere-server.fly.dev/healthz   # ok, db, redis, players online, tick times
fly status -a hollowmere-server
fly logs -a hollowmere-server
```

Fly's own routing check is `/livez`: the process answers and a game tick has completed in the last 5 seconds. It does not look at Postgres or Redis, so a brief blip in either leaves the machine in rotation; watch `/healthz` for those. If Redis is down, rate limiting is off until it returns.

On a deploy the server tells players it is restarting, saves everyone and exits, within Fly's 30 second `kill_timeout`.

## Settings

Netlify site environment: `VITE_SERVER_URL` = the server origin (`https://api.wyrdmere.co.uk`, which is the Fly app's own certificate and DNS name). It is read at build time, so redeploy after changing it.

Fly secrets (`fly secrets list -a hollowmere-server` shows names only; never commit values):

| Secret | What |
|---|---|
| `DATABASE_URL`, `REDIS_URL` | the two stores |
| `JWT_SECRET` | 32+ random characters; changing it signs everyone's access tokens out |
| `SMTP_URL`, `MAIL_FROM` | confirmation and password-reset email |
| `PUBLIC_ORIGIN` | set by the deploy workflow, with `MAIL_FROM`: exactly the client's origin; CORS and email links use it |
| `EXTRA_ORIGINS` (in fly.toml, not a secret) | other addresses the client is served from, comma separated |
| `COOKIE_SAMESITE` | must be `none` while the client is on netlify.app and the server on fly.dev, or sessions end after 15 minutes |

Setting a secret restarts the server.

## Rolling back

**Client:** in Netlify, open Deploys, pick the last good one and publish it. Stop auto-publishing until `main` is fixed, or the next push replaces it.

**Server:** redeploy the last good image.

```
fly releases -a hollowmere-server --image
fly deploy -c apps/server/fly.toml -a hollowmere-server --image <image from that list> --ha=false
```

Or revert the bad commit on `main`, which redeploys through the normal gate. Database migrations only go forwards: an image rollback does **not** undo one. If the bad release changed the schema, check the old code still works with it, or restore a backup.

Client and server share the world generator, so if a change touched `packages/`, roll both back together.

## Database backup and restore

> **John needs to confirm/enable.** Nothing in this repo sets up or checks backups, and it does not record what kind of Postgres `hollowmere-db` is. Until the points below are ticked, assume there is no usable backup.

- [ ] Which product is it (Fly Managed Postgres, a self-run Fly Postgres app, or something else)? Check the Fly dashboard.
- [ ] Are automatic backups or snapshots on, and how long are they kept?
- [ ] Has a restore been tried once?

A manual backup, assuming `hollowmere-db` is a self-run Fly Postgres app (managed products have their own connect and backup tools):

```
fly proxy 15432:5432 -a hollowmere-db          # leave running; use a second terminal
# Take user, password and database name from DATABASE_URL; host becomes localhost:15432.
pg_dump -Fc "postgres://USER:PASSWORD@localhost:15432/DBNAME" -f hollowmere-YYYY-MM-DD.dump
```

The dump holds email addresses and password hashes: keep it private and out of the repo. Use a `pg_dump` at least as new as the server.

Restore into a new, empty database first and check it before touching the live one:

```
pg_restore --no-owner -d "postgres://USER:PASSWORD@localhost:15432/NEW_EMPTY_DB" hollowmere-YYYY-MM-DD.dump
```

Then point the `DATABASE_URL` secret at the restored database (this restarts the server). Anything done since the backup is lost, so back up the current database before switching.

## First staff account

Register in the game, confirm the email, then run against the database:

```sql
update accounts set role = 'admin' where email = '<your email>';
```

Log in again (the role is carried in the access token). Staff powers: the `/admin` HTTP API and the in-game commands. Moderators have `/kick` and `/announce` and can review reports; `/give`, `/setlevel` and item grants are admin only. Staff actions are written to the audit log.

## Still worth doing

- Have the Terms and Privacy pages checked by a solicitor.
- Load test the hosted server with `apps/server/loadtest/loadtest.mjs` (the script documents the rate-limit settings it needs). Do it when players are not on: it creates throwaway accounts.
