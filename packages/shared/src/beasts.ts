/**
 * The Beast Triad: Taming, Riding and Companion. The data foundation and the numbers both sides must agree on.
 * The server decides every throw, every tile ridden and every thing fetched; the client only shows them.
 */
export type BeastRole = 'MOUNT' | 'COMPANION' | 'BOTH';
export type MountTerrainPerk = 'ROAD_SPEED' | 'CARGO_SLOTS' | 'BOG_STRIDER' | 'DARK_RESIST' | 'HEAT_RESIST';
export type CompanionRole = 'PACK_RETRIEVER' | 'SCOUT_LIGHT' | 'COMBAT_SUPPORT' | 'PRESTIGE';
/** Where a species lives: a settlement's countryside, or the Deepwild and the Sanctum. */
export type RegionId =
  | 'Hollowmere' | 'Owlbrook' | 'Brackenford' | 'Pebblecross' | 'Fernwick' | 'Mossbank' | 'Reedholm' | 'Embervale' | 'Deepwild' | 'Sanctum';

export interface BeastSpeciesDef {
  speciesId: string;
  name: string;
  homeRegion: RegionId;
  tamingLevelReq: number;
  preferredBaitItemId: string;
  tameHpThreshold: number; // 0.35 default
  role: BeastRole;
  ridingLevelReq?: number;
  speedBonusPercent?: number; // 0.25 to 0.60
  terrainPerk?: MountTerrainPerk;
  cargoSlots?: number;
  companionLevelReq?: number;
  companionRole?: CompanionRole;
  isTradeableAsCrate: boolean;
}

export const TAME = {
  threshold: 0.35,
  /** How long the Tame Window stays open once a beast is brought low, in ticks (0.6 s each). */
  windowTicks: 20,
  /** A tether can be thrown from this many tiles. */
  range: 4,
  /** Ticks between one throw and the next. */
  cooldown: 4,
  baseChance: 0.45,
  perLevel: 0.01,
  baitBonus: 0.25,
  calmBonus: 0.15,
  maxChance: 0.95,
} as const;

/** The chance a throw holds. */
export const tameChance = (level: number, req: number, bait: boolean, calm: boolean) =>
  Math.min(TAME.maxChance, TAME.baseChance + TAME.perLevel * Math.max(0, level - req) + (bait ? TAME.baitBonus : 0) + (calm ? TAME.calmBonus : 0));

/** Mounts a character can stable. */
export const STABLE_SLOTS = 4;
/** One Kennel slot to begin with, and one more at each of these Renown. */
export const KENNEL_RENOWN = [15, 60, 150] as const;
export const kennelSlots = (renown: number) => 1 + KENNEL_RENOWN.filter((r) => renown >= r).length;

/** The extra pack a Pack Mule carries. The saddle sits in slot 0 of the same container, cargo after it. */
export const CARGO_SLOTS = 4;
export const MOUNT_SLOTS = 1 + CARGO_SLOTS;

export const STAMINA = {
  max: 100,
  perTile: 0.4,
  /** Each saddle tier above the first spares this share of the drain. */
  saddleSaving: 0.03,
  /** Ground that unnerves a beast without the matching resistance drains this much faster. */
  harshDrain: 2,
  /** Regained each tick beside a fire, a range or a well, and each tick dismounted elsewhere. */
  atHearth: 4,
  resting: 0.15,
  /** Regained when the rider eats. */
  meal: 25,
} as const;
