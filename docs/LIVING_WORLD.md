# The living world (Phase 3 of the differentiation plan)

All rules are the server's (`apps/server/src/engine/living.ts`); the figures the client shows are shared from
`packages/world/src/living.ts`.

## Town rushes and ward alerts
- A town's country is the ground within 150 tiles of its middle, nearest town first.
- Rush: 60 gathers of one trade (woodcutting, mining or fishing) in 20 minutes. Lasts 30 minutes, then 20 minutes'
  rest. The general store there sells a tenth cheaper (never below what it pays plus one), and one order of 20 of
  the most gathered item pays its full value, once a character.
- Ward alert: 30 kills outside town in 20 minutes. Lasts 20 minutes. Contracts finished there pay 25% more marks.
- Kept in memory: a restart quietens the towns. No migration.
- Raiders: an alert puts up to 3 armoured creatures (`patrol_<kind>`, 3 times the health) of the kind most killed
  where it was killed, for the length of the alert.
- Shared credit (bosses and raiders): 10% of its health in damage, or 25% of its stance, earns an own loot roll and
  contract credit. Against a raider it also earns the town's thanks: combat level x6 coins.
- "Support" from the plan (healing others) does not exist in the game, so it is not counted.

## Hidden patches
- 36 patches of nightcap and wight's bane in the Deepwild, at least 20 tiles apart, seen and picked only with a
  light (worn, or a scout-light companion). 2 herbs, then about 10 minutes to grow back. The level needed is the
  herb's own.

## Dark, cold and damp
- Only from combat level 30. Never any damage.
- Dark (the Deepwild): without a light, aim x0.9, creatures notice from 2 tiles further, sight drawn in.
- Cold (highlands, crags) and damp (marsh), away from towns: without warmth, aim x0.9, running costs x1.5.
- Light: a worn lantern (`LIGHTS`) or a scout-light companion. Warmth: any draught, a Leyline vial at work, a fire
  alongside, or `WARM_GEAR`.

## Wagons and ferries
- Stops are placed by the world generator after everything else, listed in `beforeCourt`, so nothing else moves.
- Departures are on the clock, every 60 seconds (ferries half a turn after wagons). The fare is taken on leaving.
  A rider more than 4 tiles from the stop is left behind and pays nothing. Sentry borders apply.

## Not from the plan, on purpose
- Drawbridges and sluices are how the existing quest shortcuts now look; no new crossings were cut into the map.

## Hearth company, wear and gilding (Phase 4)

Numbers: `HEARTH` in packages/shared/src/magic.ts and `WEAR` in packages/game-data/src/wear.ts.

- A hearth is a player-lit fire (reach 2, plus 1 for each further tender, at most 5) or a player within 2 whose Soul Wick is alight. Cooking or making there joins its company for 100 ticks; walking off ends it.
- Each of the company (at most 4) adds 5% to health and Focus recovery. Anyone in it has a 3% chance to keep a batch's ingredients (not at relic forges or quest workplaces, nor for ingredients worth 1,000 or more).
- `care tend` puts one log on a fire: 50 more ticks, 600 at most.
- Wear: non-stacking tools of level 60+ and weapons requiring 60+. 5,000 swings or 3,000 gathers, then 0.85 on accuracy, max hit or gathering chance. Repair at an anvil for 5% of value in coins (200 to 8,000) and bars, logs or voidalloy, scaled by how worn it is, less the Renown fee discount.
- Wear is part of the item's own key (`sword~w35`, steps of 5%), like jewellery uses, so it moves with that piece and needs no migration. The character's `wear:<item>` counter only holds uses towards the next step. Worn pieces are refused wherever part-used jewellery is (brokers, listings, gilding).
- Low Gilding pays 40% of base value and High Gilding 60%.

## The Sanctum's war and mutated contracts (Phase 5)

Numbers: `ARENA` in apps/server/src/engine/arena.ts.

- Zealots of different factions within 9 tiles fight. One chasing a player turns on a rival in reach 4 times in 10. A zealot that rivals mostly cut down counts for nobody unless players did a quarter of the harm.
- Tally: each zealot is 1, a champion 5; 25 drops a Sanctum Key for that player (counter `zealot_tally`). The old 1 in 40 drop from the crossfire stays.
- A champion walks in every 5 minutes while someone is near the chamber, one at a time.
- Kills on Orin's or Vex's contracts bring a mutant 1 time in 12: a ward that turns melee, ranged, then magic aside every 17 ticks, or a channelled blast broken by 10% of its health in 10 ticks.
- The Solstice Fair the plan lists was already in the game and is unchanged.
