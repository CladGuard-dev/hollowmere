# Where items come from

Gatherers and crafters are the centre of the economy. Gathered materials come from gathering; monsters give coins,
a little food, ammunition, orbs and rare components; the best weapons are made by players.

Tables live in `packages/game-data/src/data.ts` (monsters) and `gear.ts` (whips and recipes).

## Rules for a new monster

1. **No gathered raw material**: nothing a resource node or a farming patch yields (ore, coal, void shards, logs, raw
   fish, flax, crops) and no seeds.
2. **Creature materials are fine**: hides, pelts, wool and cloth threads only come from creatures, so hunting is how
   they are gathered. (Flax is the one thread with a node, so no monster drops it.)
3. **Rough gems at 1/200 at most.** Mining is where gems come from (1 in 60 ores).
4. **Make up value with** coins first, then ammunition, orbs, or cooked food.
5. **Food stays a snack**: at most 0.2 of an item per kill on average, so that Cooking is how a pack gets filled.
6. **Never a finished whip.** A new top weapon should drop as a component with a recipe that takes gathered and
   crafted goods from at least two skills.
7. Keep value per kill in line with creatures of the same level. Value is the sum over the table of
   `chance x average quantity x item value`.

`packages/game-data/test/game-data.test.ts` checks rules 1, 3 and 5, and holds each existing creature's value per
kill within 3% of its old figure. A new creature needs a line in that test.

## Raw meat

Boars, duskbears and gloomdrakes also leave raw meat (`packages/game-data/src/expansion.ts`). Meat is a creature
material like a hide: it must be cooked before it can be eaten. Its worth is taken off that creature's coins, so a
kill still pays what the table below says.

## Monsters, before and after

Level in brackets. "Value" is the average per kill in coins' worth; a chance of 100% is not written.

| Monster | Before | After | Value before | Value after |
|---|---|---|---|---|
| Mudling (3) | coins x3-9; raw_minnow 15%; rough_gem 1/70 | coins x4-9; minnow 10%; rough_gem 1/200 | 7.4 | 7.4 |
| Sheep (2) | woolweave_thread x1-2 | woolweave_thread x1-2 | 12 | 12 |
| Woodland boar (6) | coins x9-21; leather_hide 80%; rough_gem 1/60 | coins x10-22; leather_hide 80%; rough_gem 1/200 | 24.3 | 24.4 |
| Thornwolf (12) | coins x8-25; wolfpelt_hide 40%; leather_hide 30%; copper_ore 15%; bronze_dagger 1/80 | coins x9-25; wolfpelt_hide 40%; leather_hide 30%; bronze_dagger 1/80 | 35 | 34.9 |
| Cave grub (21) | coins x15-40; iron_ore 20%; coal 15%; iron_longsword 1/50 | coins x20-45; pike 10%; iron_longsword 1/50 | 37.7 | 37.6 |
| Weavespider (26) | coins x39-91; arcanesilk_thread 70% x1-2; rough_gem 1/40 | coins x41-93; arcanesilk_thread 70% x1-2; rough_gem 1/200 | 82.6 | 83.1 |
| Duskbear (32) | coins x40-95; coal 30% x1-2; leather_hide 50% x1-2; wolfpelt_hide 30%; blacksteel_battleaxe 1/60 | coins x48-103; pike 15%; leather_hide 50% x1-2; wolfpelt_hide 30%; blacksteel_battleaxe 1/60 | 102.5 | 102.5 |
| Basilisk (33) | coins x50-116; basilisk_hide 60%; iron_ore 20% x1-2; rough_gem 1/40 | coins x50-116; basilisk_hide 60%; iron_arrows 20% x3-7; rough_gem 1/200 | 121.5 | 121.6 |
| Stone Warden (38) | coins x150-300; wardenfire_shield 5%; fire_orb 25%; earth_orb 25%; blank_orb 50% x1-2 | coins x150-300; wardenfire_shield 5%; fire_orb 25%; earth_orb 25%; blank_orb 50% x1-2 | 415 | 415 |
| Rune moth (38) | coins x57-133; runedvelvet_thread 70% x1-2; rough_gem 1/30 | coins x59-135; runedvelvet_thread 70% x1-2; rough_gem 1/200 | 118.5 | 118.4 |
| Wyvern (45) | coins x68-158; wyvern_hide 60%; coal 30% x1-3 | coins x68-158; wyvern_hide 60%; cobalt_arrows 20% x5-11 | 173 | 172.4 |
| Aether wisp (48) | coins x72-168; aethercloth_thread 70% x1-2; rough_gem 5% | coins x75-171; aethercloth_thread 70% x1-2; rough_gem 1/200 | 155.3 | 154.9 |
| Shadow stalker (53) | coins x80-186; shadowpelt_hide 60%; gold_ore 15% | coins x89-195; shadowpelt_hide 60%; tunny 12% | 207.1 | 206.8 |
| Wraith (57) | coins x86-200; wraithsilk_thread 70% x1-2; bonespine_whip 1/400; rough_gem 5% | coins x93-207; wraithsilk_thread 70% x1-2; bonespine_coil 1/400; rough_gem 1/200 | 214.6 | 214.4 |
| Gloomdrake (65) | coins x98-228; gloomscale_hide 60%; gloomweave_thread 50% x1-2; gloomstone_ore 20%; blightthorn_whip 1/600 | coins x134-264; gloomscale_hide 60%; gloomweave_thread 50% x1-2; tunny 20%; blightthorn_vine 1/600 | 369.4 | 369.2 |
| Void beast (80) | coins x120-280; voidhide_hide 60%; voidweave_thread 50% x1-2; void_shard 25%; riftfang_whip 1/900; stormrune_whip 1/2500 | coins x186-346; voidhide_hide 60%; voidweave_thread 50% x1-2; void_eel 10%; voidalloy_arrows 25% x10-20; riftfang_shard 1/900; stormrune_core 1/2500 | 635 | 644 |

Item values are not the same as coins in hand: a trader pays 50% of an item's value and coins are coins. Swapping
materials for coins therefore puts a little more coin into the world than before, most of it from gloomdrakes and
void beasts.

## Every other source

| Source | What it gives | Raw materials before | Now |
|---|---|---|---|
| Resource nodes | logs, ore, coal, void shards, fish, flax; rough gems while mining | yes | unchanged |
| Farming | crops (seeds from the general store) | yes | unchanged |
| General store | tools, Tin and Ash starter gear, ammunition, cooked minnow and pike, seeds | none | unchanged |
| Arcane emporium | blank and elemental orbs (dear: a coin sink) | none | unchanged |
| Exchange starting stock (after each restart) | tin, bronze and iron bars, cooked minnow and pike, a little tin gear | 60 coal, 45 iron ore, 80 ash, 60 oak and 30 yew logs | **raw goods removed** (`SEED_STOCK` in `apps/server/src/engine/market.ts`) |
| Story quest | coins, XP, renown, a hammer | none | unchanged |
| Task board | coins, XP, renown | none | unchanged |
| Discovering a settlement | coins (120 / 300 / 700), renown | none | unchanged |
| Achievements | coins, renown | none | unchanged |
| Starter kit | coins and basic tools | none | unchanged |
| Staff grants | anything (admin only, logged) | n/a | unchanged |

The offline practice game in the browser (`apps/client/src/game.js`) has older tables of its own with their own items.
Nothing from it reaches an online character, and it was left alone.

## Whips

The wraith, gloomdrake and void beast drop a component at the chance the finished whip used to have. Components are
tradeable. Whips keep their stats and stay tradeable, and whips already owned are untouched.

| Whip (wield: Attack and Strength) | Component, from | Made with | Also needs |
|---|---|---|---|
| Bonespine (60) | Bonespine Coil, wraith 1/400 | Crafting 55, needle, from the pack, 1500 xp | 6 Gold-Plate bars, 6 Ghostwood logs, 4 Wraithsilk cloth |
| Blightthorn (75) | Blightthorn Vine, gloomdrake 1/600 | Crafting 65, needle, from the pack, 3000 xp | 8 Gloomstone bars, 8 Starwood logs, 5 Gloomweave cloth, 1 Earth orb |
| Riftfang (90) | Riftfang Shard, void beast 1/900 | Smithing 75, hammer, at an anvil (Whips tab), 6000 xp | 10 Voidalloy bars, 6 Celestial Bough logs, 4 Voidweave cloth, 2 Water orbs |
| Stormrune (99) | Stormrune Core, void beast 1/2500 | Smithing 85, hammer, at an anvil (Whips tab), 10000 xp | 12 Voidalloy bars, 8 Celestial Bough logs, 4 Voidweave cloth, 1 Air orb, 1 Fire orb |

A component is valued at roughly the whip less its materials, so that making a whip creates no coin.

## Left to the owner

High-tier unique gear does not wear out and needs no repair. Upkeep that takes materials would be a further sink for
gatherers' goods; it was not built, and whether to have it is your choice.
