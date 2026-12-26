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
}

export interface Entitlement {
  /** Paid up to this moment (ms), or 0 for never. */
  until: number;
  kept: CharterKept | null;
}

export const isPatron = (e: Entitlement, now = Date.now()) => e.until > now;
export const tierOf = (e: Entitlement, now = Date.now()): MembershipTier => (isPatron(e, now) ? 'CHARTER_PATRON' : 'WAYFARER_FREE');

/** The highest level of this skill whose content the account may use. */
export const levelOpenTo = (e: Entitlement, skill: string, now = Date.now()) =>
  isPatron(e, now) ? 99 : Math.max(CHARTER.freeLevel, e.kept?.skills[skill] ?? 0);

/** The new end of a Charter given `days` more: time already paid for is never lost. */
export const extendedUntil = (until: number, days: number, now = Date.now()) => Math.max(until, now) + days * 86_400_000;
