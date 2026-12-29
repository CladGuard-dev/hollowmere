/**
 * Draughtcraft: wild herbs picked by hand, and draughts brewed from one herb and one glass vial. Kept apart from
 * data.ts, which spreads these in. A draught either heals at once, or lifts one thing for ten minutes.
 */
import type { z } from 'zod';
import type { Item, Recipe, ResourceNode } from './schema.js';

type In<T extends z.ZodTypeAny> = z.input<T>;

/** Key, name, Draughtcraft level to pick, XP a picking, coin value. Also the world's herb kinds (generate.js). */
export const HERBS = [
  ['marshwort', 'Marshwort', 1, 10, 4],
  ['yarrow', 'Yarrow', 10, 22, 9],
  ['nettle', 'Gallows nettle', 20, 38, 16],
  ['bloodroot', 'Bloodroot', 30, 55, 26],
  ['nightcap', 'Nightcap', 45, 82, 42],
  ['wightsbane', "Wight's bane", 60, 115, 70],
] as const;
export type HerbKind = (typeof HERBS)[number][0];

export const herbItems: In<typeof Item>[] = [
  ...HERBS.map(([k, name, , , value]): In<typeof Item> => ({ key: `herb_${k}`, name, value, look: { family: 'misc', material: k, tier: 1, piece: 'herb' } })),
  { key: 'glass_vial', name: 'Glass vial', value: 2, stackable: true, look: { family: 'misc', material: 'glass', tier: 1, piece: 'vial' } },
];

export const herbNodes: In<typeof ResourceNode>[] = HERBS.map(([k, name, level, xp]) => ({ key: `${k}_herb`, name, skill: 'draughtcraft', level, xp, product: `herb_${k}`, tool: 'hands', depleteChance: 0.45, respawnTicks: 30 + level }));

export type PotionEffect = 'strength' | 'defence' | 'accuracy' | 'arcane' | 'gathering' | 'tireless' | 'braced' | 'bloodlust' | 'breath' | 'mending' | 'luck' | 'focus';
export const BOOST_MINUTES = 10;

interface Brew { key: string; name: string; herb: HerbKind; level: number; xp: number; value: number; extra?: [string, number]; heal?: number; effect?: PotionEffect; amount?: number }
export const BREWS: Brew[] = [
  { key: 'marshwort_draught', name: 'Marshwort draught', herb: 'marshwort', level: 1, xp: 25, value: 8, heal: 5 },
  { key: 'yarrow_brew', name: 'Yarrow brew', herb: 'yarrow', level: 10, xp: 45, value: 16, effect: 'strength', amount: 3 },
  { key: 'gallows_ward', name: 'Gallows ward', herb: 'nettle', level: 20, xp: 65, value: 28, effect: 'defence', amount: 4 },
  { key: 'delvers_tonic', name: "Delver's tonic", herb: 'yarrow', extra: ['rough_gem', 1], level: 26, xp: 80, value: 110, effect: 'gathering', amount: 10 },
  { key: 'bloodroot_draught', name: 'Bloodroot draught', herb: 'bloodroot', level: 34, xp: 100, value: 45, effect: 'accuracy', amount: 5 },
  { key: 'nightcap_tincture', name: 'Nightcap tincture', herb: 'nightcap', level: 48, xp: 140, value: 70, effect: 'arcane', amount: 6 },
  { key: 'bloodroot_salve', name: 'Bloodroot salve', herb: 'bloodroot', extra: ['herb_marshwort', 1], level: 54, xp: 155, value: 60, heal: 18 },
  { key: 'wightsbane_elixir', name: "Wight's bane elixir", herb: 'wightsbane', level: 66, xp: 200, value: 120, effect: 'strength', amount: 9 },
];

/** What a draught does, in words, for the pack and the skill guide. */
export function potionText(p: { effect: PotionEffect; amount: number }) {
  const lasting = {
    strength: `+${p.amount} Strength`, defence: `+${p.amount} Defence`, accuracy: `+${p.amount} to hit in melee and with bows`, arcane: `+${p.amount} Ranged and Magic`, gathering: `${p.amount}% faster gathering`,
    tireless: `running tires you ${p.amount}% less`, braced: `a boss's great blows do ${p.amount}% less`, bloodlust: `each beast you fell heals ${p.amount}`, mending: 'health returns twice as fast, out of player fights', luck: 'by-products turn up twice as often',
  };
  if (p.effect === 'breath') return `gives back ${p.amount}% of your run energy`;
  if (p.effect === 'focus') return 'fills your Focus';
  return `${lasting[p.effect]} for ${BOOST_MINUTES} minutes`;
}

export const brewItems: In<typeof Item>[] = BREWS.map((b) => ({
  key: b.key, name: b.name, value: b.value, look: { family: 'misc', material: b.herb, tier: 1, piece: 'potion' },
  ...(b.heal ? { heal: b.heal } : {}), ...(b.effect ? { potion: { effect: b.effect, amount: b.amount! } } : {}),
}));

export const brewRecipes: In<typeof Recipe>[] = BREWS.map((b) => ({
  key: `brew_${b.key}`, skill: 'draughtcraft', station: 'pack', level: b.level, xp: b.xp,
  inputs: [{ item: `herb_${b.herb}`, qty: 1 }, { item: 'glass_vial', qty: 1 }, ...(b.extra ? [{ item: b.extra[0], qty: b.extra[1] }] : [])],
  output: { item: b.key, qty: 1 },
}));

/**
 * With the pestle and mortar (quest E35) three herbs stretch to four draughts. The XP is that of the three
 * herbs, so grinding saves herbs and gives no more Draughtcraft for them.
 */
export const pestleRecipes: In<typeof Recipe>[] = BREWS.filter((b) => !b.extra).map((b) => ({
  key: `grind_${b.key}`, skill: 'draughtcraft', station: 'pestle', level: b.level, xp: b.xp * 3,
  inputs: [{ item: `herb_${b.herb}`, qty: 3 }, { item: 'glass_vial', qty: 4 }],
  output: { item: b.key, qty: 4 },
}));
