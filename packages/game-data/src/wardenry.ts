/**
 * Wardenry: contracts from the Warden Masters. Kept apart from data.ts, which spreads the creatures and items in.
 * A contract names one kind of creature; every kill of it pays Wardenry XP equal to its hitpoints, and finishing
 * one pays Bounty Marks. The server (engine/wardenry.ts) is the only judge of all of it.
 */
import type { z } from 'zod';
import type { Item, Recipe } from './schema.js';
import { RARE_PARTS } from './expansion.js';

type In<T extends z.ZodTypeAny> = z.input<T>;
type Weakness = 'fire' | 'water' | 'air' | 'earth';

/** The creatures contracts brought with them: key, name, level, weakness, whether it attacks on sight. */
export const WARDEN_CREATURES = [
  { key: 'field_rat', name: 'Field rat', level: 2, weakness: 'fire', aggressive: false },
  { key: 'moss_sprite', name: 'Moss sprite', level: 4, weakness: 'fire', aggressive: false },
  { key: 'crypt_shambler', name: 'Crypt shambler', level: 14, weakness: 'fire', aggressive: true },
  { key: 'quarry_golem', name: 'Quarry golem', level: 24, weakness: 'air', aggressive: true },
  { key: 'crag_falcon', name: 'Crag falcon', level: 30, weakness: 'earth', aggressive: true },
  { key: 'deepwild_poacher', name: 'Deepwild poacher', level: 44, weakness: 'water', aggressive: true },
  { key: 'sporeling', name: 'Sporeling', level: 31, weakness: 'fire', aggressive: true },
  { key: 'bog_leech', name: 'Bog leech', level: 34, weakness: 'fire', aggressive: true },
  { key: 'bog_horror', name: 'Bog horror', level: 46, weakness: 'fire', aggressive: true },
  { key: 'bog_wyrm', name: 'Bog wyrm', level: 58, weakness: 'fire', aggressive: true },
  { key: 'gloomdrake_hatchling', name: 'Gloomdrake hatchling', level: 62, weakness: 'air', aggressive: true },
  { key: 'pebblecross_wraith', name: 'The Grey Cantor', level: 78, weakness: 'fire', aggressive: true },
  { key: 'deepwild_gloomdrake', name: 'Eldest Daughter of the Drakes', level: 88, weakness: 'air', aggressive: true },
  { key: 'void_ravager', name: 'Void Ravager', level: 96, weakness: 'earth', aggressive: true },
] as const satisfies readonly { key: string; name: string; level: number; weakness: Weakness; aggressive: boolean }[];

/** The High Warden's quarry: one of each in the world, slow to return. */
export const WARDEN_BOSSES: readonly string[] = ['pebblecross_wraith', 'deepwild_gloomdrake', 'void_ravager'];

export type MasterId = 'garrick' | 'maren' | 'orin' | 'vex' | 'high_warden';
export interface Target {
  /** The creature, or creatures, that count. The first one names the contract and gives its level and weakness. */
  kinds: string[];
  title: string;
  /** Wardenry level needed to be given it. */
  level: number;
  count: [number, number];
  tip: string;
}
export interface Master {
  id: MasterId;
  name: string;
  /** The settlement they stand in. */
  home: string;
  combat: number;
  renown: number;
  /** Bounty Marks for one finished contract, before streak bonuses. */
  marks: number;
  greet: string;
  targets: Target[];
}

const t = (title: string, kinds: string | string[], level: number, count: [number, number], tip: string): Target => ({ title, kinds: typeof kinds === 'string' ? [kinds] : kinds, level, count, tip });

export const MASTERS: Master[] = [
  {
    id: 'garrick', name: 'Warden Garrick', home: 'Thistlecombe', combat: 0, renown: 0, marks: 3,
    greet: 'Something is always breeding where it should not. Take a contract, thin them out, come back breathing.',
    targets: [
      t('Grain rats', ['field_rat', 'courtyard_rat'], 1, [15, 30], 'Quick and weak. Anything with an edge will do.'),
      t('Moss sprites', 'moss_sprite', 1, [15, 30], 'Dry moss burns. A fire staff makes short work of them.'),
      t('Woodland boars', 'boar', 1, [12, 25], 'Boars only fight back. Pick them off one at a time.'),
      t('Crypt shamblers', 'crypt_shambler', 8, [15, 25], 'Slow and dry as tinder. Burn them.'),
    ],
  },
  {
    id: 'maren', name: 'Warden Maren', home: 'Kestrelgate', combat: 35, renown: 0, marks: 8,
    greet: 'The crags and the pits need clearing, and the last three I sent are late. Choose your step.',
    targets: [
      t('Thornwolf packs', 'thornwolf', 1, [25, 45], 'They hunt in numbers. Draw one out before the rest notice.'),
      t('Cave grubs', 'cave_grub', 1, [25, 40], 'Soft under the plates, and they hate flame.'),
      t('Quarry golems', 'quarry_golem', 15, [25, 40], 'Stone shrugs off blades. Wind staves crack it.'),
      t('Crag falcons', 'crag_falcon', 22, [20, 35], 'They strike from range. Bring a shield or a bow of your own.'),
      t('Duskbears', 'duskbear', 28, [20, 35], 'Eat before you start, and drench them if you can.'),
      t('Deepwild poachers', 'deepwild_poacher', 45, [25, 45], 'Armed men in the Deepwild. Other players can reach you there.'),
    ],
  },
  {
    id: 'orin', name: 'Warden Orin', home: 'Mossbank', combat: 55, renown: 10, marks: 18,
    greet: 'The bog keeps what it takes. Burn what crawls out of it before it learns the road.',
    targets: [
      t('Mossbank sporelings', 'sporeling', 30, [30, 50], 'Fungus hates flame. Keep your distance from the spores.'),
      t('Bog leeches', 'bog_leech', 30, [30, 50], 'Burn them off. Their guts often hold bloodroot.'),
      t('Mossbank bog horrors', 'bog_horror', 40, [25, 45], 'Bring fire and food in equal measure.'),
      t('Bog wyrms', 'bog_wyrm', 48, [20, 40], 'Long reach and a long memory. Fire, and do not stand still.'),
      t('Bonespine wraiths', 'wraith', 55, [20, 40], 'Some carry a bonespine coil. Burn the silk away.'),
    ],
  },
  {
    id: 'vex', name: 'Warden Vex', home: 'Pebblecross', combat: 70, renown: 10, marks: 25,
    greet: 'Out here the pay is better because fewer come back to collect it. Still interested?',
    targets: [
      t('Shadow stalkers', 'shadow_stalker', 45, [30, 55], 'Fast and quiet. Light them up.'),
      t('Blightthorn gloomdrakes', 'gloomdrake', 62, [30, 50], 'Some carry blightthorn vine. Wind grounds them.'),
      t('Gloomdrake hatchlings', 'gloomdrake_hatchling', 70, [25, 45], 'Small only next to the mother. Wind staves bite hardest.'),
      t('Void touched beasts', 'void_beast', 75, [25, 45], 'Riftfang and astral aether ride on these. Stone breaks them.'),
    ],
  },
  {
    id: 'high_warden', name: 'The High Warden', home: 'Stonereach', combat: 80, renown: 30, marks: 40,
    greet: 'I name only things with names of their own. Kill them, and kill them again when they rise.',
    targets: [
      t('Stone Warden', 'stone_warden', 85, [2, 4], 'Stone and ember. Drench it.'),
      t('The Grey Cantor', 'pebblecross_wraith', 85, [1, 3], 'It strikes from afar with cold sorcery. Burn it.'),
      t('Eldest Daughter of the Drakes', 'deepwild_gloomdrake', 90, [1, 2], 'You will not be alone out there. Wind staves, and watch your back.'),
      t('Void Ravager', 'void_ravager', 95, [1, 2], 'Bring everything you have. Stone staves wound it.'),
    ],
  },
];
export const masterOf = (id: string) => MASTERS.find((m) => m.id === id);
export const targetOf = (master: string, key: string) => masterOf(master)?.targets.find((x) => x.kinds[0] === key);

/** A rare void shard, the ore every Relicblade is forged from: only the High Warden's three carry one. */
const RARE_SHARD = { item: 'void_shard', chance: 1 / 20, min: 1, max: 1 };
/** Extra spoils, rolled only for the creature named in your contract. Nothing here is on the creature's own table. */
export const CONTRACT_DROPS: Record<string, { item: string; chance: number; min: number; max: number }[]> = {
  quarry_golem: [{ item: 'raw_aether', chance: 1 / 8, min: 1, max: 2 }],
  deepwild_poacher: [{ item: 'tallow', chance: 1 / 3, min: 1, max: 2 }, { item: 'sigil_blank', chance: 1 / 20, min: 1, max: 1 }],
  sporeling: [{ item: 'herb_nettle', chance: 1 / 5, min: 1, max: 2 }, { item: 'herb_nightcap', chance: 1 / 15, min: 1, max: 1 }],
  bog_leech: [{ item: 'herb_bloodroot', chance: 1 / 5, min: 1, max: 2 }],
  bog_horror: [{ item: 'herb_nightcap', chance: 1 / 8, min: 1, max: 1 }],
  bog_wyrm: [{ item: 'herb_wightsbane', chance: 1 / 10, min: 1, max: 1 }],
  gloomdrake_hatchling: [{ item: 'raw_aether', chance: 1 / 6, min: 1, max: 3 }],
  void_beast: [{ item: 'raw_aether', chance: 1 / 4, min: 2, max: 4 }],
  pebblecross_wraith: [{ item: 'raw_aether', chance: 1, min: 8, max: 15 }, RARE_SHARD],
  deepwild_gloomdrake: [{ item: 'raw_aether', chance: 1, min: 10, max: 20 }, RARE_SHARD],
  void_ravager: [{ item: 'raw_aether', chance: 1, min: 15, max: 30 }, RARE_SHARD],
};
for (const p of RARE_PARTS) for (const [kind, chance] of Object.entries(p.from)) (CONTRACT_DROPS[kind] ??= []).push({ item: p.key, chance, min: 1, max: 1 });
/** Vex's contracts turn up blank sigils on anything they name. */
export const MASTER_DROPS: Partial<Record<MasterId, { item: string; chance: number; min: number; max: number }[]>> = {
  vex: [{ item: 'sigil_blank', chance: 1 / 40, min: 1, max: 1 }],
};

export type PerkId = 'visor' | 'hook' | 'satchel' | 'bell';
/** The signature items: how each is come by, and what it does. A cost in marks means a master sells it. */
export const SIGNATURE: { id: PerkId | 'ledger' | 'mantle'; name: string; cost?: number; how: string; what: string }[] = [
  { id: 'visor', name: "Warden's Visor", cost: 200, how: 'Buy the pattern, then fit a Monster Trophy to a Basic Visor', what: '+15% accuracy and damage against your contract creature' },
  { id: 'ledger', name: 'Bounty Ledger', how: 'Free from Warden Garrick', what: 'Your count, its weakness, and a pin on the map' },
  { id: 'hook', name: 'Shard-Cutter Hook', cost: 150, how: 'Bought with Bounty Marks', what: 'Cuts the raw aether of a contract kill straight into shards' },
  { id: 'satchel', name: 'Vial Satchel', cost: 120, how: 'Bought with Bounty Marks', what: 'Holds 50 leyline vials outside your pack' },
  { id: 'bell', name: "Warden's Bell", cost: 250, how: 'Bought with Bounty Marks', what: 'Elders come more often, and leave sigils more often' },
  { id: 'mantle', name: 'Trophy Mantle', how: 'Claimed from a master at Wardenry 99', what: 'Once a day, carries you to any Warden Master' },
];
export const SATCHEL_SIZE = 50;
export const MANTLE_LEVEL = 99;

export const wardenItems: In<typeof Item>[] = [
  { key: 'monster_trophy', name: 'Monster trophy', value: 250, look: { family: 'misc', material: 'trophy', tier: 1, piece: 'trophy' } },
  { key: 'basic_visor', name: 'Basic visor', value: 110, look: { family: 'metal', material: 'iron', tier: 3, piece: 'head', heavy: false }, equip: { slot: 'head', requires: [{ skill: 'defence', level: 25 }], defence: 3.8 } },
  { key: 'wardens_visor', name: "Warden's visor", value: 600, look: { family: 'metal', material: 'blacksteel', tier: 4, piece: 'head', heavy: true }, equip: { slot: 'head', requires: [{ skill: 'defence', level: 30 }], defence: 4.2, magicDefence: 1.5 } },
  { key: 'trophy_mantle', name: 'Trophy mantle', value: 0, tradeable: false, look: { family: 'metal', material: 'blacksteel', tier: 4, piece: 'back', heavy: true }, equip: { slot: 'back', requires: [{ skill: 'wardenry', level: 99 }], defence: 3, magicDefence: 3 } },
];
export const wardenRecipes: In<typeof Recipe>[] = [
  { key: 'forge_basic_visor', skill: 'smithing', station: 'anvil', level: 25, xp: 40, inputs: [{ item: 'iron_bar', qty: 2 }], output: { item: 'basic_visor', qty: 1 }, tool: 'hammer' },
  { key: 'fit_wardens_visor', skill: 'crafting', station: 'pack', level: 1, xp: 60, inputs: [{ item: 'basic_visor', qty: 1 }, { item: 'monster_trophy', qty: 1 }], output: { item: 'wardens_visor', qty: 1 }, tool: 'needle' },
];

/** Milestone multipliers on the marks for the contract that reaches them. */
export function streakMultiplier(streak: number) {
  return streak % 100 === 0 ? 25 : streak % 50 === 0 ? 15 : streak % 25 === 0 ? 10 : streak % 10 === 0 ? 5 : 1;
}
/** Marks to throw a contract back without breaking your streak, and to strike a creature from your list. */
export const SKIP_COST = 20;
export const BLOCK_COST = 30;
/** One kill in this many of your contract brings out an Elder of its kind. */
export const ELDER_ODDS = 40;
export const BELL_ODDS = 25;
