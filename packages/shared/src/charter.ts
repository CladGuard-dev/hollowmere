/**
 * The Wyrdmere Charter (patronage, by the account) and the Royal Writs that grant it. The numbers and the pure rules
 * live here; which content they cover is game-data/src/charter.ts. The server decides everything.
 */
export type MembershipTier = 'WAYFARER_FREE' | 'CHARTER_PATRON';

export interface RoyalWritDef {
  itemId: 'royal_writ_14d' | 'royal_writ_30d' | 'writ_shard';
  name: string;
  durationDays: 14 | 30 | 0;
  isTradeable: boolean;
  gteWaxSealFeePercent: number; // 0.10 (10% GP sink on resale)
  requiresRenownToTrade: number; // 10 (matches anti-bot gate)
  shardsRequiredForCraft?: number; // 10 untradeable shards -> 1x 30d Writ
  grantsRenown: false; // Hard anti-P2W guardrail
}

export const CHARTER = {
  /** A Wayfarer trains and uses everything up to and including this level. */
  freeLevel: 75,
  /** A Wayfarer's deeds are the errands E00 to E<this>. */
  freeErrandMax: 40,
  /** Exchange board places. */
  listingSlots: { free: 3, patron: 8 },
  /** What a trusted account had before the Charter: kept by those who had it. */
  oldListingSlots: 10,
  /** Bank places: everyone keeps today's; the Charter adds half again. */
  bankSlots: { free: 800, patron: 1200 },
  /** Kennel: a Wayfarer has one; a member has what their Renown gives and this many more. */
  extraKennel: 2,
  extraBlocks: 1,
  /** The Warden Master whose contracts are the Charter's. */
  highWarden: 'high_warden',
} as const;

/**
 * What an account had on the day the Charter opened, which stays its own whether or not it ever pays.
 * Only what a Wayfarer would otherwise lose is listed.
 */
export interface CharterKept {
  /** Levels above the free one. */
  skills: Record<string, number>;
  /** Charter items owned. */
  items: string[];
  /** Charter deeds started or finished. */
  deeds: string[];
  /** Companions that were in the kennel. */
  kennel: number;
  /** Exchange board places, for those who already had more than the Charter's numbers give a Wayfarer. */
  places?: number;
}

export interface Entitlement {
  /** Paid up to this moment (ms), or 0 for never. */
  until: number;
  kept: CharterKept | null;
  /** Held because membership is free, not because anyone paid: nothing to buy, manage or deal in. */
  free?: true;
}

export const isPatron = (e: Entitlement, now = Date.now()) => e.until > now;
export const tierOf = (e: Entitlement, now = Date.now()): MembershipTier => (isPatron(e, now) ? 'CHARTER_PATRON' : 'WAYFARER_FREE');

/** The highest level of this skill whose content the account may use. */
export const levelOpenTo = (e: Entitlement, skill: string, now = Date.now()) =>
  isPatron(e, now) ? 99 : Math.max(CHARTER.freeLevel, e.kept?.skills[skill] ?? 0);

/** The new end of a Charter given `days` more: time already paid for is never lost. */
export const extendedUntil = (until: number, days: number, now = Date.now()) => Math.max(until, now) + days * 86_400_000;

/* ----- Royal Writs ----- */

export const WRIT_TRADE_RENOWN = 10;
export const WRIT_SHARDS = 10;
/** Taken from what a Writ sells for on the Exchange, in place of the ordinary tax, and destroyed. */
export const WAX_SEAL = 0.1;

export const WRITS: readonly RoyalWritDef[] = [
  { itemId: 'royal_writ_14d', name: 'Royal Writ (14 days)', durationDays: 14, isTradeable: true, gteWaxSealFeePercent: WAX_SEAL, requiresRenownToTrade: WRIT_TRADE_RENOWN, grantsRenown: false },
  { itemId: 'royal_writ_30d', name: 'Royal Writ (30 days)', durationDays: 30, isTradeable: true, gteWaxSealFeePercent: WAX_SEAL, requiresRenownToTrade: WRIT_TRADE_RENOWN, shardsRequiredForCraft: WRIT_SHARDS, grantsRenown: false },
  { itemId: 'writ_shard', name: 'Writ Shard', durationDays: 0, isTradeable: false, gteWaxSealFeePercent: 0, requiresRenownToTrade: WRIT_TRADE_RENOWN, grantsRenown: false },
];
export const writOf = (item: string) => WRITS.find((w) => w.itemId === item);
export const isWrit = (item: string) => (writOf(item)?.durationDays ?? 0) > 0;
export const waxSealFee = (price: number) => Math.ceil(price * WAX_SEAL);

/** How Writ Shards are earned: never bought, never traded. */
export const SHARD_RULES = {
  /** A shard for every this many Warden contracts in a row, from the Masters named. */
  streak: 10,
  masters: ['vex', 'high_warden'] as readonly string[],
  /** One shard, once, on reaching each of these Renown. */
  renown: [200, 240, 280, 320] as readonly number[],
} as const;

/** What is sold, in pence. */
export const PRICES = { charter: 399, writ30: 499, writ14: 279 } as const;
export type Product = keyof typeof PRICES;
