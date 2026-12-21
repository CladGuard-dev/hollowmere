# Handoff: continue Hollowmere from gear-progression Part 3

You are continuing work on **Hollowmere**, an original browser MMORPG (three.js client + Node server). Repo: `github.com/CladGuard-dev/hollowmere`. Work on branch **`gear-art`** (already pushed). `main` holds everything finished and tested up to Part 2.

## Rules from the owner (John), follow exactly
- All new work goes on a branch. **Merge to main only when John says so.**
- Keep Hollowmere **original**: no RuneScape/OSRS names, art, UI or content. Some of John's concept sheets are labelled "OSRS-ART"/"Green Dragonhide": use their shapes/colours only; tier 4 hide is **Basilisk Scale**, not dragonhide.
- Server is authoritative. No game state in localStorage when online.
- After each phase: run build, typecheck, all tests and the e2e; list files changed; commit; push; stop and report.

## Stack and layout
pnpm + Turborepo, TypeScript strict, Zod, Fastify 5, Drizzle/Postgres 16, Redis 7, Vitest, Vite client, playwright-core e2e.
- `packages/shared`: constants, XP curve, Zod packets (`packets.ts`).
- `packages/game-data`: item, npc, node and recipe registries. **`src/gear.ts`** generates all tiered gear from the design spec (8 tiers, levels 1/10/20/30/40/50/60/75, stats `S0 × 1.1^(n−1)`, `BASELINE` constants). Every item has a `look` `{family, material, tier, piece, heavy}` for drawing.
- `packages/world`: `src/generate.js` (shared world gen; places every tree/rock/spot tier by distance, flax, looms, altars, 4 elemental shrines), `src/index.ts` (`World`, `spawnMonsters` incl. 11 new creatures, `inDeepwild`).
- `apps/server`: `engine/engine.ts` (600ms tick), `engine/gameplay.ts` (skills, items, ground items, stations, `make`), `engine/combat.ts` (unified melee/ranged/magic, LOS, elements, `shots` packet, PvP in Deepwild, account modes), `items/` (transactional item service).
- `apps/client`: Vite; `src/game.js` is the big original game (dense one-line style), `src/net.ts` the typed network layer, **`src/gear-art.js` (new)** with `GD` (loaded game data), `itemDef(key)`, `matOf(look)`, `drawGearIcon(ctx, def)`.
- `apps/legacy`: the static single-player site on Netlify (landing `index.html` + `play.html`). Netlify deploys `main` from `apps/legacy`; the online server isn't hosted yet.
- Docs: `docs/ARCHITECTURE.md` (read it first; it explains every phase).

## Local test setup
```
pg_ctlcluster 16 main start; redis-server --daemonize yes; redis-cli FLUSHALL
export DATABASE_URL=postgres://hollowmere:hollowmere@localhost:5432/hollowmere_test REDIS_URL=redis://localhost:6379 JWT_SECRET=test-secret-test-secret-test-secret-123
pnpm build && pnpm typecheck && pnpm test        # 104 tests pass at handoff
cd apps/client && node e2e/online.e2e.mjs         # needs Chrome; run in background, it takes about 3 minutes
```
The e2e **currently fails** at "starter kit" because it waits for `worn_hatchetx1`; update it to `tin_axe`. Flush Redis between runs (the register rate limit).

## Where Part 3 stands (client art and screens for the gear system)
Done: `gear-art.js` (registry + icons for every tier and piece), `@hollowmere/game-data` added to the client, gear constants exported from game-data.

**To do in `apps/client/src/game.js`:**
1. Import `{ GD, itemDef, drawGearIcon, matOf, hex }` from `./gear-art.js`. In `icon(k)`, if `I[k].look`, call `drawGearIcon(g, I[k])`.
2. Set `MAXL=99` (it's 50; the server is 99). Add `ranged`, `magic`, `fletching`, `crafting` to `SK`.
3. **Online items use server keys directly.** Replace the `toC`/`toK`/`K2C` mapping with an `ensureItem(key)` that fills `I[key]` from `itemDef` (keep the legacy icon/colour for keys that have no `look`). Keep `S.eq8` (8 server equipment slots: weapon, head, body, legs, hands, feet, offhand, back) and mirror slots 0/1/2/6 into the legacy `S.eq.w/h/a/s`.
4. **Online item menu:**
   - Eat (`gd.heal`).
   - Wield/Wear (`gd.equip`).
   - Light (a recipe with station `ground` using the item).
   - Craft/Fletch… (recipes with station `pack` using the item as an input; show inputs, level and tool; send `NET.make(key)`).
   - Examine (show stats and all requirements).
   - Drop.
5. **Station dialogs online** (walk there via the local `P.act`, then open on arrival through the `H_` handlers):
   - `anvil` lists `forge_*` with tabs per metal.
   - `loom` lists `weave_*`.
   - `altar` lists `socket_*`.
   - `shrine` lists `charge_<k>_orb` for that shrine's `k`.
   - The furnace is automatic on the server.
   - Offline, these say "available when playing online".
6. **Gear tab online:** 8 slots; unequip sends `NET.unequip(index)`.
7. **The player's 3D gear by `look`:**
   - Weapons: dagger, shortsword, longsword, mace, battleaxe, twohander, shortbow, longbow, crossbow, staff (+ orb coloured by element). Materials come from `matOf`; use an emissive glow for void/ghost/star tiers.
   - Head: open/full helm, coif/heavy coif, wizard hat/battlemage helm.
   - Body: tint `pl.cloth` and pads for heavy; robe skirt for fabric light.
   - Legs and feet: tint the pants and boots (extend `figure()` to return those materials).
   - Hands: gauntlet meshes.
   - Offhand: buckler, kite shield, hide shield, spellbook, sigil.
   - Back: cape, heavy cloak, quiver.
8. **World objects:**
   - `GEO` for tree kinds `ash, oak, yew, ironwood, silverbark, ghostwood, starwood, celestial` (tint/shape variants of `pineGeo`/`ashGeo`) and rock kinds `tin, copper, iron, coal, cobalt, gold, gloomstone, void`. Update `isTreeK` and the `big` check in `rebuildChunkInst`.
   - Spot fish colours for `tunny`/`voideel`.
   - `makeObj` models for `flax`, `loom`, `altar`, `shrine` (glow in the element colour: fire `#ff6a20`, water `#3aa0e0`, air `#e8f2f8`, earth `#5a8a3a`).
   - Labels and `OEX` text for all of them.
   - Offline shims so the old local skills don't crash on new kinds: tree tiers 1–2 → legacy `pine`, others → legacy `ash`; `tin`/`copper` → `rust`, `iron`/`coal` → `grey`, rest → `dusk`; `tunny`/`voideel` → `pike`.
9. **Monsters:**
   - Add `MD` entries and models for `sheep, boar, weavespider, basilisk, rune_moth, wyvern, aether_wisp, shadow_stalker, wraith, gloomdrake, void_beast`.
   - The four-legged ones can reuse the thornwolf branch with colour/scale params and set `r.legs` (4) for animation. The spider gets 8 legs. Moth/wisp/wraith float (bob in the frame loop).
   - Server kinds arrive as-is (only `cave_grub` → `grub` and `stone_warden` → `warden` are remapped in `SRVK`).
10. **Projectiles:** handle the `shots` packet (`[fromKind, fromId, toKind, toId, look]`, kind 0 = monster, 1 = player). Animate an arrow/bolt mesh or a glowing orb in the element colour from shooter to target over ~450ms.
11. Update the e2e (`tin_axe`), add a check that a pack icon renders for a tier item, take screenshots, then commit, push and report. Do not merge.

## After Part 3 (ask John before starting)
- **Phase 5: DONE** (branch `phase-5`, built on `gear-art`; John said "start next" on 2026-12-21). Server-side shops (general store at traders, arcane emporium at altars), server-judged achievements + lifetime counters + server-paid discovery (migration `0004_progress`), escrow player trading (blocked for Lone Hearth), and synthesised sound effects. 118 tests pass. Still client-run: the story quest line and the task board (their online rewards are suppressed rather than server-paid — moving them is future work). See the Phase 5 section in `docs/ARCHITECTURE.md`.
- **MERGED 2026-12-21:** John said "merge", and the whole stack (`gear-art` → `phase-5` → `phase-6` → `leftovers`, 18 commits) was fast-forwarded into `main` and verified there: build, typecheck and all 124 tests pass. Still to publish: `git push origin main` from John's side (the sandbox's GitHub App is read-only). The live Netlify site still serves `apps/legacy`; switching it to the new client is the separate step in `deploy/DEPLOY.md`.
- **Leftovers: DONE** (branch `leftovers`, built on `phase-6`; John said "do leftovers" on 2026-12-21). Ammunition (arrows/bolts made by players and consumed per shot), Farming (15th skill, per-player patches, real-time crops), and the story quests + task board moved to the server (a new 18-step story written against the real game data — the client one referenced legacy items). 124 tests pass. The Phase 5 caveat about client-run story/tasks is closed.
- **Phase 6: DONE as far as code and preparation go** (branch `phase-6`, built on `phase-5`; John said "next" on 2026-12-21). Hardening tweaks, staff admin tools (HTTP API + in-game commands), a load test that found and fixed a websocket rate-limit cap, legal pages, and full deploy prep. 120 tests pass. **Not switched on:** hosting the server and the Netlify switch to the Vite client both wait on John's accounts/decisions — the step-by-step runbook is `deploy/DEPLOY.md` (includes the first-admin promotion and the `COOKIE_SAMESITE` trap for split-domain hosting).
- **Open question for John:** turning off Netlify team SSO for site `eb7ee989-c243-40cc-9551-19fe4437a0d4`.
- **Possible extras:** ammo (arrows/bolts as fletching products), farming (in the spec's toolbelt, not built).
