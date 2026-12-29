# Renown rewards and the 10-Renown gate

Renown is the total of finished quests. Numbers live in `packages/shared/src/renown.ts`; the server enforces them.

| Renown | Reward | Where |
|---|---|---|
| 10 | Raw goods may be sold and traded, 10 board places, rich rocks and trees open | gate, below |
| 15 | Name a settlement as home and wake there on death; 1 Wardenry block slot | `engine/perks.ts`, `blockSlots()` |
| 30 | Weekly lamp at the Elderspire shrine: 125 XP per Renown to the lowest skill (resets Monday 00:00 UTC) | `engine/perks.ts` |
| 45 | Exchange tax 1% (was 1.5%), brokers and board | `exchangeTaxBp()` |
| 60 | Cinderlea, Kestrelgate, Varnholt teleports need no Magic level (no Magic XP when below it) | `teleportWaived()` |
| 100 | Mining, woodcutting and fishing 5% faster | `gatherBoost()` |
| 150 | 10 loadouts; 3 block slots | `presetSlots()`, `blockSlots()` |
| 200 | Relicblade assembly 25% off | `assemblyFee()`, for the Relicblade work to call |
| 280 | Chronicle Cape, earned by the final quest (S20); it is built with that quest, not here | the final quest's `engine/finale.ts` |

The spec's two teleport rewards (15 and 60) were changed because teleports are free to everyone.

## The gate
`standingRule()` (game-data `gate.ts`) keeps the first rule (3 Renown and total level 75) while the errands in the
game add up to less than 10 Renown, then switches to 10 Renown by itself. The first time the server starts with the
gate open, `openGate()` gives every account that has played a pass for good (table `renown_gate`, migration 0022).

## Border sentries
Without a pass, walking or teleporting into Mossbank, Stonereach or the Deepwild is refused (`engine/sentry.ts`,
`halts()` and `teleportTo()` in `gameplay.ts`). The way in is let through when something leads there: a quest under
way, a quest its giver there would offer now, the current story step, a task, or a Wardenry contract. What leads
where is read from the game data and the map, so a new quest needs no extra list. A kill or gather counts only when
there is nowhere outside the warded places to do it. Only entry is held: anyone already inside, logging in there,
respawning, or arriving by hearthstone, waystone or boat is never stopped or moved. Posts stand where the roads cross in (`sentry-posts.js`).

## Staff changes

The owner can tick quests and add or take Renown from the admin page (`engine/staff-marks.ts`). Every change is in the staff log.

- A staff tick pays no XP, coins or items. Unticking it puts the player back where they were.
- Unticking a quest the player finished themselves starts it over; its reward is never paid a second time.
- Renown follows ticks. Renown from staff ticks or adjustments never earns Writ Shards.
