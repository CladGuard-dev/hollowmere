// The Forge War: two yards race to mine, smelt and smith a stone-thrower and break the other's gate with it.
// What the server and the client must agree on. Everything is decided on the server (apps/server/src/forgewar/).
// Nothing carried here is a real item: a player's own things stay ashore, untouched.

export const FORGEWAR_NPC = { key: 'ulla', name: 'Forgemaster Ulla', title: 'Keeper of the Muster', hub: 'Hollowmere' } as const;

/** 0 is the Cinder Yard (west, ember red), 1 is the Crow Yard (east, cold iron). */
export type ForgeSide = 0 | 1;
export const FORGE_SIDES = ['Cinder Yard', 'Crow Yard'] as const;
/** What the computer's yard is called, so nobody takes it for people. */
export const FORGE_RIVAL_NAME = 'Iron Rival (computer)';

/** A war needs this many waiting before it starts on its own; staff can change it. */
export const FORGEWAR_MIN = 4;
export const FORGEWAR_MAX = 16;
/** The most who may race the computer's yard together. */
export const FORGEWAR_RIVAL_MAX = 3;
export const FORGEWAR_COUNTDOWN_S = 20;
export const FORGEWAR_TIMEOUT_S = 12 * 60;

export const FORGE_HP = 60;
/** Shots that must strike home to bring a gate down. */
export const FORGE_GATE_HITS = 5;

export type ForgeGood = 'ore' | 'bar' | 'timber' | 'fitting' | 'shot';
export const FORGE_CARRY: Record<ForgeGood, number> = { ore: 8, bar: 8, timber: 6, fitting: 4, shot: 1 };
export const FORGE_GOOD_NAMES: Record<ForgeGood, string> = { ore: 'Ore', bar: 'Iron', timber: 'Timber', fitting: 'Fittings', shot: 'Shot' };

/** What a yard's engine asks, by the number of people working it, so that small and large yards race alike. */
export function forgeNeeds(players: number) {
  const m = 1 + 0.6 * (Math.max(1, Math.min(FORGEWAR_MAX / 2, players)) - 1);
  return { timber: Math.round(10 * m), fittings: Math.round(8 * m), shotBars: Math.max(2, Math.round(2 * m)) };
}

export type ForgeWeapon = 'blade' | 'crossbow';
export const FORGE_WEAPONS: Record<ForgeWeapon, { name: string; range: number; min: number; max: number; ticks: number }> = {
  blade: { name: 'Yard blade', range: 1, min: 8, max: 13, ticks: 3 },
  crossbow: { name: 'Crossbow', range: 6, min: 5, max: 8, ticks: 4 },
};

export type ForgeStation = 'ore' | 'star' | 'timber' | 'furnace' | 'anvil' | 'engine' | 'gate' | 'hearth';
export const FORGE_STATION_LABEL: Record<ForgeStation, string> = {
  ore: 'Mine the ore seam', star: 'Mine the star-iron', timber: 'Cut the timber stack', furnace: 'Smelt ore into iron',
  anvil: 'Smith at the anvil', engine: 'Work the engine', gate: 'Look at the gate', hearth: 'The yard hearth',
};

/** Forge Marks for a finished race. `did` is how much work or fighting they put in: idlers earn nothing. */
export function forgeMarks(won: boolean, rival: boolean, did: number): number {
  if (did < 6) return 0;
  return rival ? (won ? 3 : 1) : won ? 10 : 4;
}

/** What Forge Marks buy: the two yards' mantles, for looks only. */
export const FORGE_SHOP = [
  { id: 'cinder_mantle', name: 'Cinder Yard Mantle', marks: 40, line: 'A cloak for looks. No defence.' },
  { id: 'crow_mantle', name: 'Crow Yard Mantle', marks: 40, line: 'A cloak for looks. No defence.' },
] as const;
