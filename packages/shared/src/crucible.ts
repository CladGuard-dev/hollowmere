// The Ashen Crucible: the closing-ring arena. What the server and the client must agree on.
// Who wins, what is taken and what is kept is decided on the server (apps/server/src/crucible/).

export const CRUCIBLE_MAP_ID = 'map_ashen_crucible';
export const CRUCIBLE_NPC = { key: 'cael', name: 'Marshal Cael', title: 'The Ferryman of Ash', hub: 'Mossbank' } as const;
/** Players needed before the skiff leaves on its own, and the most it carries. Staff can lower the first. */
export const CRUCIBLE_MIN_PLAYERS = 24;
export const CRUCIBLE_MAX_PLAYERS = 48;
/** On a quiet day: once this many have each waited this long, the skiffs leave with whoever is there. */
export const CRUCIBLE_EARLY_PLAYERS = 8;
export const CRUCIBLE_EARLY_WAIT_S = 3 * 60;
export const CRUCIBLE_HP = 100;
export const CRUCIBLE_COUNTDOWN_S = 30;
export const CRUCIBLE_TIMEOUT_S = 15 * 60;

export type CrucibleMatchState = 'STAGING' | 'DROPPING' | 'ACTIVE' | 'SHRINKING' | 'FINISHED';
export type GloomPhase = 1 | 2 | 3 | 4 | 5;

export interface CrucibleQueueNpcDef {
  npcId: string; name: string; hubRegionId: string;
  stagingCoords: { x: number; y: number; z: number };
  returnSpawnCoords: { x: number; y: number; z: number };
  minPlayersToStart: number; maxPlayers: number;
}
/** What the Phantom Vault writes down before the crossing. The items themselves are never moved. */
export interface MainWorldStateSnapshot {
  snapshotId: string; playerId: string; savedAtMs: number;
  inventoryItemIds: string[];
  equippedSlots: Record<string, string | null>;
  hp: number; focus: number;
  activeMountId?: string | null;
  activeCompanionId?: string | null;
  skullState: 'NONE' | 'SKULLED' | 'RED_SKULLED';
  returnCoords: { x: number; y: number; z: number };
}
export interface CrucibleGloomConfig {
  phase: GloomPhase; radiusTiles: number; shrinkDurationSeconds: number; holdDurationSeconds: number;
  /** HP lost outside the ring, once every GLOOM_BITE_TICKS. */
  damagePerTickOutside: number;
  /** What the harm is multiplied by while a light is burning. */
  lanternMitigationMultiplier: number;
}
export interface CrucibleMatchInstance {
  matchId: string; mapId: string; state: CrucibleMatchState; gloomPhase: GloomPhase;
  safeZoneCenter: { x: number; y: number }; safeZoneRadiusTiles: number;
  alivePlayerIds: string[]; eliminatedPlayerIds: string[];
  startedAtMs: number; endedAtMs?: number;
}
export interface CrucibleMatchResult {
  playerId: string; snapshotId: string; placementRank: number; kills: number; damageDealt: number;
  survivalSeconds: number; topWeaponName: string; crucibleMarksAwarded: number; restoredToHub: boolean;
}

export const GLOOM: readonly CrucibleGloomConfig[] = [
  { phase: 1, radiusTiles: 66, shrinkDurationSeconds: 0, holdDurationSeconds: 90, damagePerTickOutside: 1, lanternMitigationMultiplier: 0.6 },
  { phase: 2, radiusTiles: 44, shrinkDurationSeconds: 45, holdDurationSeconds: 60, damagePerTickOutside: 3, lanternMitigationMultiplier: 0.6 },
  { phase: 3, radiusTiles: 28, shrinkDurationSeconds: 40, holdDurationSeconds: 50, damagePerTickOutside: 5, lanternMitigationMultiplier: 0.65 },
  { phase: 4, radiusTiles: 14, shrinkDurationSeconds: 35, holdDurationSeconds: 40, damagePerTickOutside: 9, lanternMitigationMultiplier: 0.7 },
  { phase: 5, radiusTiles: 6, shrinkDurationSeconds: 30, holdDurationSeconds: 60, damagePerTickOutside: 16, lanternMitigationMultiplier: 0.75 },
];
export const GLOOM_BITE_TICKS = 3;

export type CrucibleConsumable = 'vial' | 'bread' | 'wick' | 'dip';
export const CRUCIBLE_CONSUMABLES: Record<CrucibleConsumable, { name: string; max: number; line: string }> = {
  vial: { name: 'Leyline Vial', max: 3, line: 'Heals 35' },
  bread: { name: 'Hearth bread', max: 3, line: 'Heals 18' },
  wick: { name: 'Soul Wick', max: 3, line: 'Holds back the Gloom for 12 seconds' },
  dip: { name: 'Leyline dip', max: 3, line: 'Coats knives or darts for 8 throws' },
};

export interface CrucibleShopEntry { id: string; name: string; marks: number; kind: 'cloak' | 'lantern' | 'emote' | 'repair'; line: string }
export const CRUCIBLE_SHOP: readonly CrucibleShopEntry[] = [
  { id: 'ashen_cloak', name: 'Ashen Cloak', marks: 120, kind: 'cloak', line: 'A cloak for looks. No defence.' },
  { id: 'gloom_cloak', name: 'Gloomwalker Cloak', marks: 200, kind: 'cloak', line: 'A cloak for looks. No defence.' },
  { id: 'ember_cloak', name: 'Emberfall Cloak', marks: 300, kind: 'cloak', line: 'A cloak for looks. No defence.' },
  { id: 'ashflame_lantern', name: 'Ashflame Lantern', marks: 90, kind: 'lantern', line: 'A lantern burning pale ash-green.' },
  { id: 'gloomfire_lantern', name: 'Gloomfire Lantern', marks: 140, kind: 'lantern', line: 'A lantern burning violet.' },
  { id: 'ferry_salute', name: "Ferryman's Salute", marks: 60, kind: 'emote', line: 'An emote: /ferry' },
  { id: 'ash_scatter', name: 'Scatter the Ash', marks: 90, kind: 'emote', line: 'An emote: /ash' },
  { id: 'repair_token', name: 'Repair token', marks: 25, kind: 'repair', line: 'Puts one worn weapon or tool right.' },
];

/**
 * Marks for a finished match: the ring phase reached, eliminations (already thinned for repeats) and placing.
 * Leaving early earns nothing for placing.
 */
export function crucibleMarks(phase: GloomPhase, kills: number, rank: number, forfeit = false): number {
  const placing = forfeit ? 0 : rank === 1 ? 12 : rank <= 3 ? 6 : rank <= 10 ? 3 : 0;
  return Math.max(0, Math.round(phase * 3 + kills * 3 + placing));
}
