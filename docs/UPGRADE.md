# The big-map upgrade (started 22 Dec 2026)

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

## Status, 22 Dec 2026, evening
Live on `main`: exploit, ban, crash and moderation fixes (`ecc669f`), one server only (`646abdd`).

Merged here in `upgrade/big-map`, reviewed, NOT live: cleanup, 2560 x 1920 world, lighting and roofs, server fixes, people/gear/creatures, world streaming, the Deepwild on screen with other players' gear, buildings and interiors. Build, types, all tests and the two-player browser test pass.

Landscape (ground, woods, ores, Deepwild scenery, horizon) is merged too, after three rounds.

In progress, one branch and one Sonnet agent each; review before merging, melee first because the other two branch from it:
- `upgrade/gear-melee`: metal armour and melee weapons. Designs approved; also two-handers held in both hands and shown in both slots.
- `upgrade/gear-ranged`: hide armour, bows, crossbows, draw and reload poses.
- `upgrade/gear-mage`: cloth armour, staves, casting, spell effects. Staves stay one-handed unless John says otherwise.

Small things to tidy in the finish phase: crates and barrels in the middle of the starting village road; a hard-edged ochre patch by the forest road.

Then: the finish phase (icons, phone check), a full play-test, and John's "merge".

How John wants it run: tasks split between Sonnet agents, work checked and sent back until it is good enough, and done by the reviewer directly if an agent can't get it there.

On release: migrations 0011 (already live) and 0012 run by themselves; every character wakes in Hollowmere, and growing crops return to the bank as seed. The site publishes a few minutes before the server; the version guard covers the gap but has not been tried in a real browser. No part of this has been tried on a real phone yet.
