# The big-map upgrade (started 22 Dec 2026)

> Historical: this records the big-map work of 22 December 2026. It has since been released, and the "not live" and "waiting" notes below no longer apply.

Integration branch: `upgrade/big-map`. Every task below is its own branch off it. **Nothing goes to `main` until John says "merge"** (`main` auto-deploys the live game).

## What John asked for
- Improve the whole game's graphics.
- Map 10x larger, with the SAME 18 settlements spread much further apart (no new ones).
- The danger zone moves to the north, across the top of the map. On-screen notice when you enter. Warning signs every so often along the line you cross. Level 1 at the line, rising the deeper you go.
- Fix what is wrong, remove what is not needed, add what is missing.

## Fixed decisions
- "10x larger" = 10x in each direction: 2560 x 1920 tiles (was 256 x 192), about 15 minutes to run from one side to the other.
- The zone keeps Hollowmere's own name, **the Deepwild**. No RuneScape/OSRS names, art or UI anywhere, including comments and commit messages.
- Deepwild rule: a straight east-west border at one tile row (`world.data.deepwildY`). Everything north of it is Deepwild. `deepwildLevel(world, x, y)` is 0 south of the line, 1 in the first band north of it, +1 per fixed band of rows. Two players may fight only if their combat levels differ by no more than the LOWER of the two Deepwild levels they stand in. PvP still pays no combat XP. No settlement lies in it.
- The server is authoritative. Client and server generate the identical world from `packages/world`.

## Quality bar (work is rejected if it misses any of these)
1. `pnpm build && pnpm typecheck && pnpm test` all green, with new tests for new behaviour. No test weakened or deleted to get there.
2. The client boots: `cd apps/client && node e2e/shots.mjs /tmp/<you>/after` exits 0 with no PAGE ERROR.
3. Visual work is LOOKED AT (Read the PNGs), compared with the "before" shots, and iterated until it is clearly better, not merely different.
4. Look: traditional low-poly, flat-shaded, adult, gritty, dark and muted. **No pastels, no white haze, no toy brightness.** But readable: at night a player must still see the ground, paths and people. Shapes should read at phone size.
5. Phone first. Baseline at medium quality is about 3,000-4,900 draw calls and 3.6-5.0 MILLION triangles a frame, which is far too heavy. Never make those worse; report before/after numbers from the rig.
6. three.js r128 global build only. No new downloads, textures from the web, or runtime dependencies.
7. Match the surrounding code style. Small focused diffs; no drive-by rewrites. Comments explain why.
8. Never push, never merge, never touch another task's files beyond what the task needs. Commit on your own branch with a plain-English message.

## Next: weapons and armour, a dedicated pass (asked for by John, 22 Dec)
Starts when the Deepwild, buildings and landscape tasks are merged. The first pass (branch `upgrade/creatures`) gave each family its own shapes; this one gives every tier its own design. One agent per phase, each reviewed before it is accepted:
1. **Melee**: dagger, shortsword, longsword, mace, battleaxe, two-hander, shields; light and heavy metal armour; all 8 metals.
2. **Ranged**: shortbow, longbow, crossbow, arrows, bolts, quivers; light and heavy hide armour; all 8 hides and woods.
3. **Mage**: staves, the four elemental orbs, spellbooks and sigils; caster (light) and battlemage (heavy) robes; all 8 fabrics.
4. **Finish**: pack icons that match the new models, attack poses, projectiles and hit effects, gear seen on other players, phone-size check.

## Name
On 22 December John renamed the game from Hollowmere to **Wyrdmere**. Players see Wyrdmere everywhere the game itself is meant. The starting village keeps the name Hollowmere (John's decision). Technical names stay as they are on purpose, because changing them would break something for no gain: the `@hollowmere/*` packages, the Fly app and Netlify address, the database, the token issuer (would log everyone out), the offline save key (would lose offline saves) and the `hollowmere_story` quest id.

## Status, 22 Dec 2026, evening
Live on `main`: exploit, ban, crash and moderation fixes (`ecc669f`), one server only (`646abdd`).

Merged here in `upgrade/big-map`, reviewed, NOT live: cleanup, 2560 x 1920 world, lighting and roofs, server fixes, people/gear/creatures, world streaming, the Deepwild on screen with other players' gear, buildings and interiors. Build, types, all tests and the two-player browser test pass.

Landscape (ground, woods, ores, Deepwild scenery, horizon) is merged too, after three rounds.

Weapons and armour phases 1 to 3 (melee, ranged, mage; light and heavy; two-handed fighting) are merged too. All tests and the two-player test pass.

Everything else is merged too: item icons, hit timing and impacts, capes, footwork and night light, dropped items, and a full play-test with about 25 fixes. A character from live `646abdd` was upgraded for real and kept everything.

Report buttons and the staff list (migration 0013) are merged. Nothing is in progress.

Waiting for John's "merge". At release: check `MAIL_FROM` on the server says Wyrdmere; migrations 0011 to 0013 run on deploy; client and server must go out together because the world changed.

How John wants it run: tasks split between Sonnet agents, work checked and sent back until it is good enough, and done by the reviewer directly if an agent can't get it there.

On release: migrations 0011 (already live) and 0012 run by themselves; every character wakes in Hollowmere, and growing crops return to the bank as seed. The site publishes a few minutes before the server; the version guard covers the gap but has not been tried in a real browser. No part of this has been tried on a real phone yet.

## The Revel Hall (branch `upgrade/hall`, not live)
The drop party hall south east of Hollowmere: a chest anyone may give to, a lever, balloons, Revel Crackers and six Revel crowns.
- **World version 3.** Only the hall and its path are new ground, so characters saved on version 2 keep their positions; the few standing where its walls now are wake at the spawn. Version 1 saves behave as before. Client and server must go out together.
- **Migration `0016_revel_hall`** (journal idx 16) adds `revel_chest`, `revel_balloons` and `revel_state`. It is additive. `0015` belongs to other work: whoever merges second keeps both journal entries in idx order, and must check that the one with the later `when` is applied last, since drizzle skips a migration older than the newest one already run.
- Tuning numbers: `apps/server/src/engine/revelRules.ts`. Staff logs: audit reasons `revel.give`, `revel.drop`, `revel.burst`, `revel.recovered`.
- Checks: `apps/server/test/revel.test.ts`, `packages/world/test/hall.test.ts`, and `node e2e/revel.e2e.mjs` in `apps/client` (two browsers; needs `psql`).
