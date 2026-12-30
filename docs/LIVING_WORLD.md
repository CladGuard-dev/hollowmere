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
- Hidden gathering nodes shown by a light: not built (it would add to the economy).
- Drawbridges and sluices are how the existing quest shortcuts now look; no new crossings were cut into the map.
