/**
 * Fishing past the first few levels: eight tiers of rod on the gear curve, and the two fish between tunny and
 * void eel. Every tier of rod above the first hooks 10% more often than the one below (see gatherChance); the
 * basic rod on the toolbelt fishes like the first. Kept apart from data.ts and gear.ts, which spread these in.
 */
import type { z } from 'zod';
import type { Item, Recipe, ResourceNode } from './schema.js';
import { makeLevel, TIER_LEVELS, WOODS, xpFor } from './gear.js';

type In<T extends z.ZodTypeAny> = z.input<T>;

export const rodItems: In<typeof Item>[] = WOODS.map((w, i) => ({ key: `${w.k}_rod`, name: `${w.name} Fishing Rod`, value: Math.round(20 * 1.1 ** i) * (i + 1), tool: { kind: 'rod', tier: i + 1, level: TIER_LEVELS[i]! }, look: { family: 'wood', material: w.k, tier: i + 1, piece: 'rod' } }));
const rodRecipes: In<typeof Recipe>[] = WOODS.map((w, i) => ({ key: `fletch_${w.k}_rod`, skill: 'fletching', station: 'pack', level: makeLevel(TIER_LEVELS[i]!, 2), xp: xpFor(2, TIER_LEVELS[i]!), inputs: [{ item: `${w.k}_logs`, qty: 2 }], output: { item: `${w.k}_rod`, qty: 1 }, tool: 'knife' }));

/** Between tunny (level 30, heals 12) and void eel (level 60, heals 20), in price, healing and XP. */
export const fishItems: In<typeof Item>[] = [
  { key: 'raw_gravecarp', name: 'Raw gravecarp', value: 45 },
  { key: 'gravecarp', name: 'Gravecarp', value: 85, heal: 14 },
  { key: 'raw_sturgeon', name: 'Raw barrow sturgeon', value: 65 },
  { key: 'sturgeon', name: 'Barrow sturgeon', value: 115, heal: 17 },
];
export const fishNodes: In<typeof ResourceNode>[] = [
  { key: 'gravecarp_pool', name: 'Gravecarp pool', skill: 'fishing', level: 40, xp: 85, product: 'raw_gravecarp', tool: 'rod', depleteChance: 0, respawnTicks: 0 },
  { key: 'sturgeon_run', name: 'Sturgeon run', skill: 'fishing', level: 50, xp: 105, product: 'raw_sturgeon', tool: 'rod', depleteChance: 0, respawnTicks: 0 },
];
export const fishingRecipes: In<typeof Recipe>[] = [
  ...rodRecipes,
  { key: 'cook_gravecarp', skill: 'cooking', station: 'range_or_fire', level: 40, xp: 92, inputs: [{ item: 'raw_gravecarp', qty: 1 }], output: { item: 'gravecarp', qty: 1 }, failItem: 'burnt_fish', stopFailLevel: 56 },
  { key: 'cook_sturgeon', skill: 'cooking', station: 'range_or_fire', level: 50, xp: 115, inputs: [{ item: 'raw_sturgeon', qty: 1 }], output: { item: 'sturgeon', qty: 1 }, failItem: 'burnt_fish', stopFailLevel: 68 },
];
