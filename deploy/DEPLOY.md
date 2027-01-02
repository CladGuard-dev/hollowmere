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

- **Server:** `.github/workflows/deploy-server.yml` runs the CI job, takes a backup, then `flyctl deploy`, only when `apps/server/`, `packages/` or that workflow changed. It can also be run by hand from the Actions tab. It needs the `FLY_API_TOKEN` repository secret.
- **Client:** Netlify builds, runs the client's tests, then **waits for the server** (`apps/client/scripts/wait-for-server.mjs`): `/healthz` must report a `version` that holds the last server change. If the server's tests or deploy fail, the Netlify build fails after 15 minutes and the old website stays. Set `SKIP_SERVER_WAIT=1` in the Netlify environment to publish anyway. If a server deploy succeeds only after Netlify has given up, retry the Netlify deploy.

A server deploy restarts the game: players are disconnected and reconnect. Things on the ground and the brokers' stock are saved and put back; fires, depleted trees and rocks, and boss fights reset. A crash (not a restart) still loses what was on the ground. Goods offered in an unfinished trade are not lost either way: they are recorded, and come back at the owner's next sign-in.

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

Fly's own routing check is `/livez`: the process answers and a game tick has completed in the last 5 seconds. It does not look at Postgres or Redis, so a brief blip in either leaves the machine in rotation; watch `/healthz` for those. If Redis is down, rate limits are counted in the server's memory until it returns. A server whose game loop stops for a minute saves what it can and exits, and Fly starts a new one.

On a deploy the server tells players it is restarting, saves everyone and exits, within Fly's 30 second `kill_timeout`.

## Knowing when something is wrong

- **Error email.** Ten errors in five minutes send one email to `ALERT_EMAIL` (in `fly.toml`), at most one an hour.
- **Daily report.** From 05:00 UTC the server emails `ALERT_EMAIL` the last day's server errors, crashes in players' browsers, slow ticks, restarts and new player reports (no names or addresses). No email by 06:00 UTC means something is wrong.
- **Is the game up** (`.github/workflows/uptime.yml`) checks the server, the website and the age of the last backup every half hour; a failure makes GitHub email whoever last edited the schedule. GitHub can run schedules late or drop them.
- **Outside monitor (recommended, not set up).** Neither of the above can be relied on if the server or GitHub is the thing that is broken. A free Better Stack account covers both: add a monitor on `https://api.wyrdmere.co.uk/healthz`, and a heartbeat expected once a day whose address goes into the GitHub secret `BACKUP_HEARTBEAT_URL`.

## A player asks for their data, or to be removed

Kick them if they are online, then:

```
fly ssh console -a hollowmere-server -C "node dist/tools/account.js export player@example.com" > player.json
fly ssh console -a hollowmere-server -C "node dist/tools/account.js delete player@example.com --yes"
```

The copy holds personal data: send it only to the account's own address, then delete the file. Deleting removes the character, sessions, posts and email address; a nameless account row stays so that reports, ban and audit records and other people's replies still make sense. It leaves the nightly backups within 30 days.

## Settings

Netlify site environment: `VITE_SERVER_URL` = the server origin (`https://api.wyrdmere.co.uk`, which is the Fly app's own certificate and DNS name). It is read at build time, so redeploy after changing it.

Fly secrets (`fly secrets list -a hollowmere-server` shows names only; never commit values):

| Secret | What |
|---|---|
| `DATABASE_URL`, `REDIS_URL` | the two stores |
| `JWT_SECRET` | 32+ random characters; changing it signs everyone's access tokens out |
| `SMTP_URL`, `MAIL_FROM` | confirmation and password-reset email, and the help form |
| `SUPPORT_EMAIL` | where the help form is sent; `support@wyrdmere.co.uk` if unset |
| `ANTHROPIC_API_KEY` | optional: turns on AI writing (Your Tale) and report sorting. Unset, pages are pre-written and reports are not ranked. See docs/AI_SETUP.md; `AI_MODEL` and `AI_DAILY_CALLS` (500) are optional |
| `PUBLIC_ORIGIN` | set by the deploy workflow, with `MAIL_FROM`: exactly the client's origin; CORS and email links use it |
| `EXTRA_ORIGINS` (in fly.toml, not a secret) | other addresses the client is served from, comma separated |
| `COOKIE_SAMESITE` | leave unset (`strict`) when the client is only played on wyrdmere.co.uk, which shares a site with api.wyrdmere.co.uk. Set `none` only if it is also played from another site, such as the netlify.app address, or those sessions end after 15 minutes |

Inside a portal's frame (netlify/embed-origins.js) the game gets its own sign-in cookie, `hm_frame` (Partitioned), whatever `COOKIE_SAMESITE` says; see apps/server/src/auth/cookie.ts.

Setting a secret restarts the server.

## Rolling back

A server rolled back to an older image makes later website builds wait for a version it will not report: set `SKIP_SERVER_WAIT=1` while it is rolled back.

**Client:** in Netlify, open Deploys, pick the last good one and publish it. Stop auto-publishing until `main` is fixed, or the next push replaces it.

**Server:** redeploy the last good image.

```
fly releases -a hollowmere-server --image
fly deploy -c apps/server/fly.toml -a hollowmere-server --image <image from that list> --ha=false
```

Or revert the bad commit on `main`, which redeploys through the normal gate. Database migrations only go forwards: an image rollback does **not** undo one. If the bad release changed the schema, check the old code still works with it, or restore a backup.

Client and server share the world generator, so if a change touched `packages/`, roll both back together.

## Database backup and restore

`.github/workflows/backup-db.yml` runs every night at 03:17 UTC, again at 09:47 if that did not happen, before every server deploy, and by hand from the Actions tab. It dumps `hollowmere-db`, encrypts the dump, puts it in the Cloudflare R2 bucket `wyrdmere-db-backups` under `db/`, downloads it again and restores it into a throwaway database. Copies older than 30 days are removed, only after a good run. It does not restart or change the game. A failed run shows red in Actions and GitHub emails whoever last edited the schedule.

GitHub repository secrets it needs:

| Secret | What |
|---|---|
| `BACKUP_PASSPHRASE` | encrypts the dumps. **Keep a copy in a password manager: without it the backups cannot be opened, and GitHub will not show it again** |
| `R2_ACCOUNT_ID` | the Cloudflare account ID |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | an R2 API token with Object Read & Write on that bucket only |
| `FLY_BACKUP_TOKEN` | optional: a Fly token that can reach both apps, if `FLY_API_TOKEN` cannot reach `hollowmere-db` |

The job assumes `hollowmere-db` is a Postgres app that `fly proxy` can reach. Fly Managed Postgres would need a different connection step.

To restore, download the newest file from the bucket (Cloudflare dashboard), then:

```
gpg -o wyrdmere.dump -d wyrdmere-YYYYMMDDTHHMMSSZ.dump.gpg   # asks for the passphrase
fly proxy 15432:5432 -a hollowmere-db                        # leave running; use a second terminal
pg_restore --no-owner -d "postgres://USER:PASSWORD@localhost:15432/NEW_EMPTY_DB" wyrdmere.dump
```

Restore into a new, empty database and check it before touching the live one. Use the same database user the game connects as (the user in `DATABASE_URL`), or the game will not be allowed to read what was restored. Then point the `DATABASE_URL` secret at it (this restarts the server). Anything done since the backup is lost, so back up the current database first. Use a `pg_restore` at least as new as version 18, and delete `wyrdmere.dump` afterwards: it holds email addresses and password hashes.

Fly may also keep its own daily volume snapshots (`fly volumes list -a hollowmere-db`, then `fly volumes snapshots list <volume-id>`). Treat those as a second line only.

## First staff account

Register in the game, confirm the email, then run against the database:

```sql
update accounts set role = 'admin' where email = '<your email>';
```

Log in again (the role is carried in the access token). Staff powers: the `/admin` HTTP API and the in-game commands. Moderators have `/kick` and `/announce` and can review reports; `/give`, `/setlevel` and item grants are admin only. Staff actions are written to the audit log.

## Still worth doing

- Have the Terms and Privacy pages checked by a solicitor.
- Load test the hosted server with `apps/server/loadtest/loadtest.mjs` (the script documents the rate-limit settings it needs). Do it when players are not on: it creates throwaway accounts.
