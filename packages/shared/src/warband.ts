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
  /** The Companion level it will follow you from. */
  level: number;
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
  dire_boar: { name: 'Dire Boar', archetype: 'VANGUARD', look: 'boar', level: 1, hp: 90, armour: 2, min: 3, max: 7, speed: 4, pace: 2, range: 1 },
  bone_golem: { name: 'Bone Golem', archetype: 'VANGUARD', look: 'quarry_golem', level: 40, hp: 120, armour: 3, min: 3, max: 6, speed: 5, pace: 1, range: 1 },
  ash_wolf: { name: 'Ash Wolf', archetype: 'STRIKER', look: 'thornwolf', level: 1, hp: 55, armour: 0, min: 5, max: 11, speed: 3, pace: 3, range: 1 },
  shadow_hound: { name: 'Shadow Hound', archetype: 'STRIKER', look: 'thornwolf', level: 40, hp: 45, armour: 0, min: 4, max: 9, speed: 2, pace: 3, range: 1 },
  cinder_wisp: { name: 'Cinder Wisp', archetype: 'SUPPORT', look: 'aether_wisp', level: 1, hp: 40, armour: 0, min: 3, max: 8, speed: 4, pace: 2, range: 5 },
  cinder_imp: { name: 'Cinder Imp', archetype: 'SUPPORT', look: 'aether_wisp', level: 40, hp: 34, armour: 0, min: 5, max: 10, speed: 4, pace: 2, range: 5 },
} as const satisfies Record<string, WarbandUnitDef>;
export type WarbandKind = keyof typeof WARBAND_UNITS;
export const WARBAND_KINDS = Object.keys(WARBAND_UNITS) as [WarbandKind, ...WarbandKind[]];
/** The order a warband fills up in when its master has not chosen. */
export const WARBAND_DEFAULT: readonly WarbandKind[] = ['dire_boar', 'ash_wolf', 'cinder_wisp', 'dire_boar', 'ash_wolf'];
/** The chosen beasts this level allows, filled out from the usual ones to `size`. A kind may be taken more than once. */
export function warbandSquad(chosen: readonly string[] | undefined, level: number, size: number): WarbandKind[] {
  const own = (chosen ?? []).filter((k): k is WarbandKind => k in WARBAND_UNITS && WARBAND_UNITS[k as WarbandKind].level <= level);
  return Array.from({ length: size }, (_, i) => own[i] ?? WARBAND_DEFAULT[i % WARBAND_DEFAULT.length]!);
}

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
  /** Flank: how long they work round to the far side, and what a blow struck from there adds. */
  flank: { ticks: Math.round(9000 / TICK_MS), more: 0.25 },
  /** Scatter: how long they stay apart, to be out of a great blow's way. */
  scatterTicks: Math.round(3600 / TICK_MS),
  /** All in: every beast on the foe, hitting harder and faster, then a long rest. */
  allIn: { ticks: Math.round(6000 / TICK_MS), more: 0.5, rest: Math.round(60_000 / TICK_MS) },
  /** Out in the world a beast's blow does this share of its arena blow: they help, they do not fight for you. */
  worldShare: 0.5,
  /** The most other people's warbands one player is shown, the nearest first: a crowd must stay smooth. */
  seen: 6,
  /** A vanguard beside a creature takes this share of its blows in your place. */
  guard: 0.35,
  /** The Companion level at which holding the Bastion once opens the fourth place. */
  trialLevel: 75,
  /** A beast that is beaten down gets up again after this long. */
  downTicks: Math.round(12_000 / TICK_MS),
} as const;

/** How many beasts a warband may hold at a Companion level. The fourth also takes the trial: holding the Bastion. */
export function warbandCap(level: number, questDone = false) {
  if (level >= 99) return 5;
  if (level >= 75) return questDone ? 4 : 3;
  if (level >= 50) return 3;
  return level >= 25 ? 2 : 1;
}
