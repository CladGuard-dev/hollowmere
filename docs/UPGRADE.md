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
