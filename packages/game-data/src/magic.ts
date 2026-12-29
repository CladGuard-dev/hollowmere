/** What the new magic adds to the registries: raw aether, shards, the vein it is mined from, and the splitting of one into the other. */
import type { z } from 'zod';
import { SHARD_OF, SHARDS_PER_AETHER, SIGILS, VIAL_STRENGTHS, type MagicElement } from '@hollowmere/shared';
import type { Item, Recipe, ResourceNode } from './schema.js';

type In<T extends z.ZodTypeAny> = z.input<T>;

const SHARDS = [['tide_shard', 'Tide shard', 'tide'], ['stone_shard', 'Stone shard', 'stone'], ['ember_shard', 'Ember shard', 'ember'], ['gale_shard', 'Gale shard', 'gale'], ['astral_shard', 'Astral shard', 'astral']] as const;
const thing = (key: string, name: string, value: number, material: string, piece: string, stackable = false): In<typeof Item> => ({ key, name, value, stackable, look: { family: 'magic', material, tier: 1, piece } });

export const magicItems: In<typeof Item>[] = [
  thing('raw_aether', 'Raw aether', 20, 'astral', 'aether', true),
  ...SHARDS.map(([key, name, k]) => thing(key, name, 3, k, 'shard', true)),
  thing('sigil_blank', 'Blank sigil', 20, 'blank', 'blank'),
  ...Object.entries(SIGILS).map(([key, s]) => thing(key, `${s.name} sigil`, 60, s.shard.replace('_shard', ''), 'sigil')),
  thing('tallow', 'Rendered tallow', 6, 'tallow', 'tallow', true),
  thing('tallow_wick', 'Tallow wick', 25, 'tallow', 'wick'),
  thing('silk_wick', 'Silk wick', 70, 'gale', 'wick'),
  thing('wraith_wick', 'Wraith wick', 150, 'astral', 'wick'),
  // Leyline vials: an element held in glass, to coat a staff's orb.
  ...VIAL_STRENGTHS.flatMap((v, i) => (Object.keys(SHARD_OF) as MagicElement[]).map((el) => thing(`${v.k}_${el}_vial`, `${v.name} ${el} vial`, [40, 90, 200][i]!, el, 'vial'))),
];

export const magicNodes: In<typeof ResourceNode>[] = [
  { key: 'aether_rock', name: 'Aether vein', skill: 'mining', level: 1, xp: 14, product: 'raw_aether', tool: 'pickaxe', depleteChance: 0.3, respawnTicks: 10 },
];

/** Splitting aether at the four shrines (their own element) and at an arcane altar (astral), one mote or ten. */
export const magicRecipes: In<typeof Recipe>[] = [...[1, 10].flatMap((n): In<typeof Recipe>[] => [
  ...(Object.keys(SHARD_OF) as MagicElement[]).map((el): In<typeof Recipe> => ({ key: `attune_${el}_${n}`, skill: 'magic', station: 'shrine', shrine: el, level: 1, xp: 6 * n, inputs: [{ item: 'raw_aether', qty: n }], output: { item: SHARD_OF[el], qty: SHARDS_PER_AETHER * n } })),
  { key: `attune_astral_${n}`, skill: 'magic', station: 'altar', level: 1, xp: 6 * n, inputs: [{ item: 'raw_aether', qty: n }], output: { item: 'astral_shard', qty: SHARDS_PER_AETHER * n } },
]),
  // Sigils: a wooden blank, inscribed at an arcane altar with five shards of its kind.
  { key: 'cut_sigil_blank', skill: 'fletching', tool: 'knife', station: 'pack', level: 20, xp: 30, inputs: [{ item: 'oak_logs', qty: 1 }], output: { item: 'sigil_blank', qty: 1 } },
  ...Object.entries(SIGILS).map(([key, s]): In<typeof Recipe> => ({ key: `inscribe_${key}`, skill: 'magic', station: 'altar', level: 20, xp: 80, inputs: [{ item: 'sigil_blank', qty: 1 }, { item: s.shard, qty: 5 }], output: { item: key, qty: 1 } })),
  // Leyline vials: a glass vial, one herb and five shards of the element.
  ...VIAL_STRENGTHS.flatMap((v) => (Object.keys(SHARD_OF) as MagicElement[]).map((el): In<typeof Recipe> => ({ key: `brew_${v.k}_${el}_vial`, skill: 'draughtcraft', station: 'pack', level: v.level, xp: v.xp, inputs: [{ item: v.herb, qty: 1 }, { item: 'glass_vial', qty: 1 }, { item: SHARD_OF[el], qty: 5 }], output: { item: `${v.k}_${el}_vial`, qty: 1 } }))),
  // Soul wicks: a braid of flax or spider silk dipped in tallow.
  { key: 'dip_tallow_wick', skill: 'crafting', tool: 'needle', station: 'pack', level: 10, xp: 20, inputs: [{ item: 'linen_thread', qty: 2 }, { item: 'tallow', qty: 1 }], output: { item: 'tallow_wick', qty: 1 } },
  { key: 'dip_silk_wick', skill: 'crafting', tool: 'needle', station: 'pack', level: 35, xp: 55, inputs: [{ item: 'arcanesilk_thread', qty: 2 }, { item: 'tallow', qty: 1 }], output: { item: 'silk_wick', qty: 1 } },
  { key: 'dip_wraith_wick', skill: 'crafting', tool: 'needle', station: 'pack', level: 55, xp: 100, inputs: [{ item: 'wraithsilk_thread', qty: 2 }, { item: 'tallow', qty: 2 }], output: { item: 'wraith_wick', qty: 1 } },
];
