/**
 * Bastion defence: hold the Wyrdstone Core against what comes up the lane. The server decides all of it
 * (apps/server/src/bastion/); these are the numbers both sides must agree on.
 */
import type { WarbandKind } from './warband.js';

export const BASTION_COMMAND = '/bastion';
/** Who lets defenders in, just outside Hollowmere. */
export const BASTION_NPC = { key: 'brannoc', name: 'Castellan Brannoc', title: 'Warden of the Core', hub: 'Hollowmere' } as const;
/** How many defences can be under way at once, each in a yard of its own. */
export const BASTION_YARDS = 8;
/** The longest a defence may last, so that nobody can sit on a yard. */
export const BASTION_MAX_S = 600;
/** How long a place is kept for a defender whose signal drops. */
export const BASTION_SEAT_S = 120;
export const BASTION_HP = 100;
export const BASTION_CORE_HP = 300;
/** Seconds to get ready, and between waves. The war horn cuts either short. */
export const BASTION_PREP_S = 40;
export const BASTION_LULL_S = 20;
/** The beasts lent to the first slice, one of each kind. */
export const BASTION_SQUAD: readonly WarbandKind[] = ['dire_boar', 'ash_wolf', 'cinder_wisp'];
export const BASTION_MAX_PLAYERS = 4;
export const BASTION_HEROIC_MAX_S = 1200;

/** What a defence builds with. One store for the whole company. */
export interface Materials { timber: number; iron: number; ash: number }
export const BASTION_TIMBER = 10;
export const BASTION_START: Materials = { timber: BASTION_TIMBER, iron: 4, ash: 3 };
/** More in the store for each defender after the first. */
export const BASTION_EACH: Materials = { timber: 4, iron: 2, ash: 1 };
/** Carried to the Castellan beforehand, to put more in the store. */
export const BASTION_GIFTS = {
  logs: { item: 'logs', qty: 5, gives: { timber: 3 }, name: 'Give 5 logs', note: '+3 timber' },
  bars: { item: 'iron_bar', qty: 2, gives: { iron: 3 }, name: 'Give 2 iron bars', note: '+3 iron' },
} as const;
export type BastionGift = keyof typeof BASTION_GIFTS;
export const BASTION_GIFT_MAX = 12;

export const BUILD_KINDS = ['barricade', 'ironwall', 'fire', 'frost', 'storm', 'brazier', 'post'] as const;
export type BuildableKind = (typeof BUILD_KINDS)[number];
export interface BuildableDef extends Partial<Materials> {
  name: string;
  /** A gate takes a wall; open ground takes the rest. */
  on: 'gate' | 'pad';
  /** What the wall can take. */
  hp?: number;
  /** Done to whatever strikes it. */
  spikes?: number;
  /** A tower or brazier: how far it reaches, what it does, and the ticks between. */
  reach?: number;
  power?: number;
  every?: number;
}
export const BUILDABLES: Record<BuildableKind, BuildableDef & { timber: number }> = {
  barricade: { name: 'Spike Barricade', on: 'gate', timber: 5, hp: 120, spikes: 4 },
  ironwall: { name: 'Iron Wall', on: 'gate', timber: 2, iron: 4, hp: 320, spikes: 5 },
  fire: { name: 'Fire Tower', on: 'pad', timber: 4, ash: 3, reach: 6, power: 6, every: 3 },
  frost: { name: 'Frost Tower', on: 'pad', timber: 4, iron: 3, reach: 6, power: 4, every: 3 },
  storm: { name: 'Storm Tower', on: 'pad', timber: 0, iron: 3, ash: 3, reach: 6, power: 5, every: 4 },
  brazier: { name: 'Healing Brazier', on: 'pad', timber: 3, ash: 2, reach: 4, power: 3, every: 2 },
  post: { name: 'Mercenary Post', on: 'pad', timber: 4, iron: 4, reach: 5, power: 7, every: 3 },
};
export const BASTION_GUARD_HP = 70;
/** How near a gate or a pad you must stand to build on it, and a wreck to search it. */
export const BASTION_REACH = 3;

/** For each wave cleared. Paid for the first few defences of a day, so it never beats ordinary play. */
export const BASTION_PAY = { coins: 40, xp: 60, heroic: 1.5, early: 0.1, perDay: 3, marks: 5 } as const;
export function bastionReward(waves: number, heroic: boolean, early: number) {
  const m = (heroic ? BASTION_PAY.heroic : 1) * (1 + BASTION_PAY.early * early);
  return { coins: Math.round(waves * BASTION_PAY.coins * m), xp: Math.round(waves * BASTION_PAY.xp * m) };
}

export type BastionHow = 'held' | 'core' | 'quit';
