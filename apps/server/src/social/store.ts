import { and, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { KIN_MAX, type SocialPrivacyMode } from '@hollowmere/shared';
import type { Db } from '../db/client.js';
import { accounts, characters, socialLinks, socialSettings } from '../db/schema.js';
import type { Role } from '../auth/tokens.js';

export interface SocialSettings { privacy: SocialPrivacyMode; splitChat: boolean; shareLocation: boolean }
export const DEFAULT_SETTINGS: SocialSettings = { privacy: 'ON', splitChat: true, shareLocation: false };
export type LinkKind = 'kin' | 'ward';
export interface Link { targetId: number; kind: LinkKind; addedAt: number }
export interface Person { id: number; name: string; role: Role }
/** What the ledger needs to know about somebody on it, whether or not they are here. */
export interface Other { name: string; settings: SocialSettings; lastSeenAt: number | null; link: LinkKind | null }

export interface SocialStore {
  settings(id: number): Promise<SocialSettings>;
  saveSettings(id: number, settings: SocialSettings, lastSeenAt?: Date): Promise<void>;
  seen(id: number, at: Date): Promise<void>;
  links(id: number): Promise<Link[]>;
  setLink(id: number, targetId: number, kind: LinkKind): Promise<void>;
  removeLink(id: number, targetId: number, kind: LinkKind): Promise<void>;
  /** A character who has confirmed their account, by name or by account id. */
  find(who: { name: string } | { id: number }): Promise<Person | null>;
  /** Everyone who has `me` on their ledger, newest first. */
  addedBy(me: number): Promise<[number, string][]>;
  /** Each of `ids`, with their settings and how they have listed `me`. */
  others(me: number, ids: number[]): Promise<Map<number, Other>>;
}

export function createSocialStore(db: Db): SocialStore {
  return {
    async settings(id) {
      const [r] = await db.select().from(socialSettings).where(eq(socialSettings.accountId, id));
      return r ? { privacy: r.privacy, splitChat: r.splitChat, shareLocation: r.shareLocation } : { ...DEFAULT_SETTINGS };
    },
    async saveSettings(id, settings, lastSeenAt) {
      const set = { ...settings, ...(lastSeenAt ? { lastSeenAt } : {}) };
      await db.insert(socialSettings).values({ accountId: id, ...set }).onConflictDoUpdate({ target: socialSettings.accountId, set });
    },
    async seen(id, at) {
      await db.insert(socialSettings).values({ accountId: id, lastSeenAt: at }).onConflictDoUpdate({ target: socialSettings.accountId, set: { lastSeenAt: at } });
    },
    async links(id) {
      const rows = await db.select().from(socialLinks).where(eq(socialLinks.accountId, id)).orderBy(socialLinks.addedAt);
      return rows.map((r) => ({ targetId: r.targetId, kind: r.kind, addedAt: r.addedAt.getTime() }));
    },
    async setLink(id, targetId, kind) {
      await db.insert(socialLinks).values({ accountId: id, targetId, kind }).onConflictDoUpdate({ target: [socialLinks.accountId, socialLinks.targetId], set: { kind, addedAt: new Date() } });
    },
    async removeLink(id, targetId, kind) {
      await db.delete(socialLinks).where(and(eq(socialLinks.accountId, id), eq(socialLinks.targetId, targetId), eq(socialLinks.kind, kind)));
    },
    async find(who) {
      const match = 'id' in who ? eq(characters.accountId, who.id) : sql`lower(${characters.name}) = lower(${who.name})`;
      const [c] = await db.select({ id: characters.accountId, name: characters.name, role: accounts.role }).from(characters)
        .innerJoin(accounts, eq(accounts.id, characters.accountId)).where(and(match, isNotNull(accounts.emailVerifiedAt))).limit(1);
      return c ?? null;
    },
    async addedBy(me) {
      const rows = await db.select({ id: characters.accountId, name: characters.name }).from(socialLinks)
        .innerJoin(characters, eq(characters.accountId, socialLinks.accountId))
        .where(and(eq(socialLinks.targetId, me), eq(socialLinks.kind, 'kin'))).orderBy(desc(socialLinks.addedAt)).limit(KIN_MAX);
      return rows.map((r) => [r.id, r.name]);
    },
    async others(me, ids) {
      if (!ids.length) return new Map();
      const rows = await db.select({ id: characters.accountId, name: characters.name, privacy: socialSettings.privacy, splitChat: socialSettings.splitChat, shareLocation: socialSettings.shareLocation, lastSeenAt: socialSettings.lastSeenAt, link: socialLinks.kind })
        .from(characters)
        .leftJoin(socialSettings, eq(socialSettings.accountId, characters.accountId))
        .leftJoin(socialLinks, and(eq(socialLinks.accountId, characters.accountId), eq(socialLinks.targetId, me)))
        .where(inArray(characters.accountId, ids));
      return new Map(rows.map((r) => [r.id, { name: r.name, settings: { privacy: r.privacy ?? 'ON', splitChat: r.splitChat ?? true, shareLocation: r.shareLocation ?? false }, lastSeenAt: r.lastSeenAt?.getTime() ?? null, link: r.link }]));
    },
  };
}
