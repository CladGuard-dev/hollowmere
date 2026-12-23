/**
 * Wardenry: contracts from the Warden Masters. Kept apart from data.ts, which spreads the creatures and items in.
 * A contract names one kind of creature; every kill of it pays Wardenry XP equal to its hitpoints, and finishing
 * one pays Bounty Marks. The server (engine/wardenry.ts) is the only judge of all of it.
 */
import type { z } from 'zod';
import type { Item } from './schema.js';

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
] as const satisfies readonly { key: string; name: string; level: number; weakness: Weakness; aggressive: boolean }[];

export const wardenItems: In<typeof Item>[] = [
  { key: 'raw_aether', name: 'Raw Aether', value: 12, stackable: true, look: { family: 'misc', material: 'aether', tier: 1, piece: 'aether' } },
  { key: 'tallow', name: 'Tallow', value: 9, stackable: true, look: { family: 'misc', material: 'tallow', tier: 1, piece: 'tallow' } },
];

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
];
export const masterOf = (id: string) => MASTERS.find((m) => m.id === id);
export const targetOf = (master: string, key: string) => masterOf(master)?.targets.find((x) => x.kinds[0] === key);

/** Extra spoils, rolled only for the creature named in your contract. Nothing here is on the creature's own table. */
export const CONTRACT_DROPS: Record<string, { item: string; chance: number; min: number; max: number }[]> = {
  quarry_golem: [{ item: 'raw_aether', chance: 1 / 8, min: 1, max: 2 }],
  deepwild_poacher: [{ item: 'tallow', chance: 1 / 3, min: 1, max: 2 }, { item: 'sigil_blank', chance: 1 / 20, min: 1, max: 1 }],
};

/** Milestone multipliers on the marks for the contract that reaches them. */
export function streakMultiplier(streak: number) {
  return streak % 100 === 0 ? 25 : streak % 50 === 0 ? 15 : streak % 25 === 0 ? 10 : streak % 10 === 0 ? 5 : 1;
}
/** Creature families you may refuse: one slot from 15 Renown, three from 150. */
export const blockSlots = (renown: number) => (renown >= 150 ? 3 : renown >= 15 ? 1 : 0);
export const BLOCK_SLOT_RENOWN = [15, 150, 150] as const;
/** Marks to throw a contract back without breaking your streak, and to strike a creature from your list. */
export const SKIP_COST = 20;
export const BLOCK_COST = 30;
/** One kill in this many of your contract brings out an Elder of its kind. */
export const ELDER_ODDS = 40;
