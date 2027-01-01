/**
 * The warband: a small squad of beasts that follows a player and takes orders. The server decides everything
 * they do (apps/server/src/warband/); these are the names and numbers both sides must agree on.
 * One tile is one metre. Times are in game ticks of 0.6 s.
 */
import { TICK_MS } from './constants.js';

export type WarbandArchetype = 'VANGUARD' | 'STRIKER' | 'SUPPORT';
export const WARBAND_STANCES = ['AGGRESSIVE', 'DEFENSIVE', 'PASSIVE'] as const;
export type WarbandStance = (typeof WARBAND_STANCES)[number];
export type WarbandState = 'IDLE' | 'FOLLOW' | 'ATTACK_TARGET' | 'HOLD_POSITION' | 'FLANK_SCATTER' | 'RETREAT';

export interface WarbandUnitDef {
  name: string;
  archetype: WarbandArchetype;
  /** The creature model it is drawn with. */
  look: string;
  hp: number;
  /** Taken off every blow that lands on it. */
  armour: number;
  min: number;
  max: number;
  /** Ticks between its blows. */
  speed: number;
  /** Tiles a tick when it is in a hurry. */
  pace: number;
  /** How far it strikes from. */
  range: number;
}

export const WARBAND_UNITS = {
  dire_boar: { name: 'Dire Boar', archetype: 'VANGUARD', look: 'boar', hp: 90, armour: 2, min: 3, max: 7, speed: 4, pace: 2, range: 1 },
  ash_wolf: { name: 'Ash Wolf', archetype: 'STRIKER', look: 'thornwolf', hp: 55, armour: 0, min: 5, max: 11, speed: 3, pace: 3, range: 1 },
  cinder_wisp: { name: 'Cinder Wisp', archetype: 'SUPPORT', look: 'aether_wisp', hp: 40, armour: 0, min: 3, max: 8, speed: 4, pace: 2, range: 5 },
} as const satisfies Record<string, WarbandUnitDef>;
export type WarbandKind = keyof typeof WARBAND_UNITS;

export const WARBAND = {
  /** Farther than this from its master, a beast breaks off and comes back. */
  leash: 35,
  /** How far a holding beast may step from its post. */
  tether: 3,
  /** This long without getting any nearer and it is set down beside where it was going (2.5 s, in whole ticks). */
  stuckTicks: Math.round(2500 / TICK_MS),
  /** How near its master (or post) a foe must come before a beast picks a fight unasked. */
  engage: { AGGRESSIVE: 10, DEFENSIVE: 3, PASSIVE: 0 },
  /** A beast this near its master has caught up. */
  heel: 2,
  /** A support beast's aura: the master and beasts this near it take this share less. */
  aura: { reach: 3, less: 0.2 },
  /** A beast that is beaten down gets up again after this long. */
  downTicks: Math.round(12_000 / TICK_MS),
} as const;

/** How many beasts a warband may hold at a warband level. The fourth also takes a quest. */
export function warbandCap(level: number, questDone = false) {
  if (level >= 99) return 5;
  if (level >= 75) return questDone ? 4 : 3;
  if (level >= 50) return 3;
  return level >= 25 ? 2 : 1;
}
