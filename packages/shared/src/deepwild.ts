/**
 * The rules of who may fight whom in the Deepwild, shared so that what the client shows is what the
 * server enforces. A "level" here is the Deepwild level of the tile a player stands on (0 outside it);
 * levels are grouped into five depth tiers, and it is the tier that decides the rules.
 */
export const MIN_COMBAT_LEVEL = 3;
/** Attack, strength, defence and hitpoints all at 99. */
export const MAX_COMBAT_LEVEL = 113;

export type DepthTier = 1 | 2 | 3 | 4 | 5;
export type DeepwildZoneMode = 'SINGLE_WAY' | 'MULTI_WAY';
export type SkullState = 'NONE' | 'SKULLED' | 'RED_SKULLED';

export interface DeepwildBracketConfig {
  depthTier: DepthTier;
  combatLevelDelta: number; // 999 is open
  /** The ground's usual mode; named ruins and altar rings in tiers 3 and 4 are multi-way all the same. */
  mode: DeepwildZoneMode;
  teleportInterruptsOnDamage: boolean;
  teleportFullyBlocked: boolean;
  pjTimerSeconds: number;
  lootKeysEnabled: boolean;
}

export interface DeepwildPlayerPvpState {
  playerId: string;
  depthTier: DepthTier;
  zoneMode: DeepwildZoneMode;
  skullState: SkullState;
  skullExpiresAtMs: number;
  pjLockExpiresAtMs: number;
  protectItemActive: boolean;
  inPvpCombat: boolean;
}

export interface PvpEncounterResult {
  victimId: string;
  attackerIds: string[];
  depthTier: DepthTier;
  lootKeyId?: string;
  droppedTradeableValueGp: number;
  preservedAccountBoundCount: number;
  repeatKillPenaltyApplied: boolean;
}

export interface LootKeyDef {
  lootKeyId: string;
  ownerId: string;
  sourceVictimId: string;
  estimatedValueGp: number;
  itemIds: string[];
  createdAtMs: number;
  expiresAtMs?: number;
}

export const DUEL_WARD_SECONDS = 10;
export const OPEN_BRACKET = 999;
/** The first Deepwild level of each tier. */
export const TIER_FROM = [1, 7, 15, 25, 37] as const;
export const TIER_NAMES = ['', 'The Border', 'Scrubland', 'The Ruins', 'Gloomwood', 'The Deep Core'] as const;

const bracket = (depthTier: DepthTier, combatLevelDelta: number, mode: DeepwildZoneMode, interrupts: boolean, blocked: boolean, keys: boolean): DeepwildBracketConfig =>
  ({ depthTier, combatLevelDelta, mode, teleportInterruptsOnDamage: interrupts, teleportFullyBlocked: blocked, pjTimerSeconds: DUEL_WARD_SECONDS, lootKeysEnabled: keys });

export const DEEPWILD_BRACKETS: readonly DeepwildBracketConfig[] = [
  bracket(1, 5, 'SINGLE_WAY', false, false, false),
  bracket(2, 10, 'SINGLE_WAY', false, false, false),
  bracket(3, 18, 'SINGLE_WAY', true, false, false),
  bracket(4, 30, 'SINGLE_WAY', true, false, true),
  bracket(5, OPEN_BRACKET, 'MULTI_WAY', true, true, true),
];

export function depthTier(level: number): DepthTier | 0 {
  let t = 0;
  while (t < TIER_FROM.length && level >= TIER_FROM[t]!) t++;
  return t as DepthTier | 0;
}
export const bracketOf = (level: number): DeepwildBracketConfig | null => DEEPWILD_BRACKETS[depthTier(level) - 1] ?? null;

/** Two players may fight if their combat levels are within the bracket of the shallower of the two. */
export function deepwildCanFight(combatA: number, levelA: number, combatB: number, levelB: number) {
  const b = bracketOf(Math.min(levelA, levelB));
  return !!b && Math.abs(combatA - combatB) <= b.combatLevelDelta;
}

/** The combat levels that could attack someone of this combat level standing at this depth. Null outside. */
export function deepwildRange(combat: number, level: number): { min: number; max: number } | null {
  const b = bracketOf(level);
  if (!b) return null;
  return { min: Math.max(MIN_COMBAT_LEVEL, combat - b.combatLevelDelta), max: Math.min(MAX_COMBAT_LEVEL, combat + b.combatLevelDelta) };
}
