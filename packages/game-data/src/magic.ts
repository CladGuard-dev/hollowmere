/** What the new magic adds to the registries: raw aether, shards, the vein it is mined from, and the splitting of one into the other. */
import type { z } from 'zod';
import { SHARD_OF, SHARDS_PER_AETHER, type MagicElement } from '@hollowmere/shared';
import type { Item, Recipe, ResourceNode } from './schema.js';

type In<T extends z.ZodTypeAny> = z.input<T>;

const SHARDS = [['tide_shard', 'Tide shard', 'tide'], ['stone_shard', 'Stone shard', 'stone'], ['ember_shard', 'Ember shard', 'ember'], ['gale_shard', 'Gale shard', 'gale'], ['astral_shard', 'Astral shard', 'astral']] as const;
const thing = (key: string, name: string, value: number, material: string, piece: string, stackable = false): In<typeof Item> => ({ key, name, value, stackable, look: { family: 'magic', material, tier: 1, piece } });

export const magicItems: In<typeof Item>[] = [
  thing('raw_aether', 'Raw aether', 20, 'astral', 'aether', true),
  ...SHARDS.map(([key, name, k]) => thing(key, name, 3, k, 'shard', true)),
];

export const magicNodes: In<typeof ResourceNode>[] = [
  { key: 'aether_rock', name: 'Aether vein', skill: 'mining', level: 1, xp: 14, product: 'raw_aether', tool: 'pickaxe', depleteChance: 0.3, respawnTicks: 10 },
];

/** Splitting aether at the four shrines (their own element) and at an arcane altar (astral), one mote or ten. */
export const magicRecipes: In<typeof Recipe>[] = [1, 10].flatMap((n) => [
  ...(Object.keys(SHARD_OF) as MagicElement[]).map((el): In<typeof Recipe> => ({ key: `attune_${el}_${n}`, skill: 'magic', station: 'shrine', shrine: el, level: 1, xp: 6 * n, inputs: [{ item: 'raw_aether', qty: n }], output: { item: SHARD_OF[el], qty: SHARDS_PER_AETHER * n } })),
  { key: `attune_astral_${n}`, skill: 'magic', station: 'altar', level: 1, xp: 6 * n, inputs: [{ item: 'raw_aether', qty: n }], output: { item: 'astral_shard', qty: SHARDS_PER_AETHER * n } },
]);
