/**
 * The Kinship Ledger (friends), the Ward List (ignore) and Missives (private messages).
 * The server decides all of it; this is what both sides must agree on.
 */
export const SOCIAL_PRIVACY_MODES = ['ON', 'KIN_ONLY', 'VEILED'] as const;
export type SocialPrivacyMode = (typeof SOCIAL_PRIVACY_MODES)[number];
export type PresenceStatus = 'ONLINE' | 'AWAY' | 'OFFLINE';

export const KIN_MAX = 200;
export const WARD_MAX = 100;
export const MISSIVE_MAX = 120;
/** Missives kept with each person you have written with, in memory only. */
export const MISSIVE_HISTORY = 50;
/** A dropped signal or a reload keeps the history this long. */
export const MISSIVE_KEEP_MS = 5 * 60_000;
export const MISSIVE_BURST = 5;
export const MISSIVE_BURST_MS = 5_000;
export const MISSIVE_REPEAT_MS = 30_000;
/** How long before the same player is told again that the same person added them. */
export const ADDED_NOTICE_MS = 24 * 60 * 60_000;
export const AWAY_MS = 5 * 60_000;
export const REALM_LABEL = 'Realm 1';

export interface KinshipEntry {
  targetAccountId: string;
  displayName: string;
  status: PresenceStatus;
  realmLabel?: string;
  /** Masked: the Deepwild gives no depth unless they share it with their kin. */
  activityLabel?: string;
  /** Set when the label is one of the places the ledger marks out. */
  zone?: 'deepwild' | 'crucible';
  lastSeenAtMs?: number;
  isMutual: boolean;
  addedAtMs: number;
}

export interface MissiveMessage {
  messageId: string;
  senderAccountId: string;
  senderDisplayName: string;
  recipientAccountId: string;
  recipientDisplayName: string;
  body: string;
  sentAtMs: number;
  read: boolean;
}

export interface SocialStateConfig {
  privacyMode: SocialPrivacyMode;
  splitChatEnabled: boolean;
  shareExactLocationWithKin: boolean;
  friends: KinshipEntry[];
  wardListIds: string[];
  recentMissives: MissiveMessage[];
}
