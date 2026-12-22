# Hollowmere handoff (current state, 22 December 2026)

Hollowmere is an original browser MMORPG: a three.js client and an authoritative Node server.
Repo: `github.com/CladGuard-dev/hollowmere`.

## Live since 21 December 2026

| Piece | Where |
|---|---|
| Client (landing page and game) | Netlify, https://hollowmere-game-ohuz.netlify.app |
| Game server | Fly app `hollowmere-server` (London), one machine |
| Database | Postgres, `hollowmere-db` |
| Rate limiting | Redis, `hollowmere-redis` |

A push to `main` publishes the client, and deploys the server if server or package code changed (after CI passes). Operations are in `deploy/DEPLOY.md`.

## Rules from the owner (John)

- A branch per task. **Nothing is merged to `main` until John says so.**
- Original names only: no RuneScape/OSRS names, art, UI or content, in code and commit messages too.
- The server is authoritative. No game state in localStorage when online.
- PvP gives no combat XP.
- Adult, gritty look: dark and muted, no pastels.

## Layout

pnpm + Turborepo. TypeScript strict (the game itself is plain JavaScript), Zod, Fastify 5, Drizzle/Postgres 16, Redis 7, Vitest, Vite.

- `packages/shared`: constants, XP curve, the packet and auth schemas (`packets.ts`), teleports.
- `packages/game-data`: item, monster, node, recipe, shop, quest and achievement registries; `gear.ts` generates the 8 gear tiers.
- `packages/world`: the world generator both sides run (`generate.js`), plus `World` and monster placement (`index.ts`).
- `apps/server`: the 600 ms tick engine (`engine/`), WebSocket gateway, auth, items, forum and highscores, staff tools. SQL migrations are in `drizzle/` and run when the container starts.
- `apps/client`: `index.html` + `src/landing.ts` (landing page, highscores, forum); `play.html` + `src/game.js` (the game, dense one-line style), `src/net.ts` (network layer), `src/gear-art.js` (gear icons). three.js r128 comes from a CDN as a global. `assets-src/` holds the icons and landing art as base64; the build decodes them into `public/`.

`docs/ARCHITECTURE.md` explains how each system works.

## Playing offline

`game.js` still runs a local single-player game when you are not signed in, with its own older item keys and browser save. It is in use; don't delete it as dead code.

## Work in progress

The big-map upgrade (`docs/UPGRADE.md`): integration branch `upgrade/big-map`, one branch per task, and its quality bar applies.

## Checks

With local Postgres and Redis running (`docker compose up -d postgres redis`):

```
export DATABASE_URL=postgres://hollowmere:hollowmere@localhost:5432/hollowmere REDIS_URL=redis://localhost:6379
pnpm install && pnpm build && pnpm typecheck && pnpm test
cd apps/client
node e2e/online.e2e.mjs        # two browsers against a real server, about 3 minutes; needs Chrome and a prior build
node e2e/shots.mjs /tmp/shots  # screenshots of set scenes, for visual changes
```

CI (`.github/workflows/ci.yml`) runs build, typecheck and tests, not the browser scripts.
