/*
 * What staff have put on chat: who is muted, which words are blocked and how often anyone may speak.
 * Read on every line of chat, so it is held in memory and written through to the database. There is only
 * ever one game server, so memory cannot disagree with another.
 */
import { and, eq, gt, isNotNull, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { imitatesStaff } from '@hollowmere/shared';
import { accounts, staffSettings } from '../db/schema.js';
import { isOffensiveName } from '../lib/language.js';

export interface Heard { id: number; at: number; accountId: number; name: string; channel: 'local' | 'global'; text: string }
export interface ChatRules { words: string[]; slowSeconds: number }

/** How much chat staff can look back over. Memory only, and no longer than report evidence is. */
export const FEED_LINES = 200;
export const FEED_MS = 15 * 60_000;

/** Look-alike digits and marks read as the letters they stand for, so that s1lly is silly. */
const plain = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u200b-\u200f]/g, '').replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/\$/g, 's').replace(/@/g, 'a');

export function createModeration(db: Db, now: () => number = Date.now) {
  const muted = new Map<number, number>();
  const spoke = new Map<number, number>();
  let rules: ChatRules = { words: [], slowSeconds: 0 };
  let blocked: RegExp | null = null;
  let feed: Heard[] = [];
  let line = 0;

  function use(next: ChatRules) {
    rules = next;
    const words = next.words.map((w) => plain(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).filter(Boolean);
    // whole words only, so that blocking "ass" leaves "pass" alone
    blocked = words.length ? new RegExp(`(?<![a-z])(?:${words.join('|')})(?![a-z])`) : null;
  }

  function mutedUntil(accountId: number) {
    const until = muted.get(accountId);
    if (until === undefined) return null;
    if (until > now()) return new Date(until);
    muted.delete(accountId);
    return null;
  }

  /** Why this text may not be said or posted by anyone, or null. */
  function textRefusal(accountId: number, text: string) {
    const until = mutedUntil(accountId);
    if (until) return `Staff have muted you until ${until.toISOString().slice(0, 16).replace('T', ' ')} UTC.`;
    if (blocked?.test(plain(text))) return 'That was not sent: it uses a word that is not allowed.';
    return null;
  }

  return {
    async load() {
      for (const r of await db.select({ id: accounts.id, until: accounts.mutedUntil }).from(accounts).where(and(isNotNull(accounts.mutedUntil), gt(accounts.mutedUntil, new Date(now()))))) muted.set(r.id, r.until!.getTime());
      const [saved] = await db.select().from(staffSettings).where(eq(staffSettings.key, 'chat'));
      if (saved) use(saved.value as ChatRules);
    },
    mutedUntil,
    textRefusal,
    /** A character name nobody may take: a swear word or slur, or one of the words staff have blocked. */
    nameRefused(name: string) {
      const spaced = name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' ');
      return isOffensiveName(name) || !!blocked && (blocked.test(plain(name)) || blocked.test(plain(spaced)));
    },
    /** As textRefusal, plus slow mode, which holds players back and not staff. */
    chatRefusal(accountId: number, role: string, text: string) {
      const no = textRefusal(accountId, text) ?? (role === 'player' && imitatesStaff(text) ? 'That was not sent: it looks like a message from staff.' : null);
      if (no || role !== 'player' || !rules.slowSeconds) return no;
      const wait = (spoke.get(accountId) ?? 0) + rules.slowSeconds * 1000 - now();
      if (wait > 0) return `Slow mode is on. You can speak again in ${Math.ceil(wait / 1000)} seconds.`;
      spoke.set(accountId, now());
      return null;
    },
    heard(accountId: number, name: string, channel: Heard['channel'], text: string) {
      const t = now();
      feed = [...feed.filter((l) => t - l.at < FEED_MS), { id: ++line, at: t, accountId, name, channel, text }].slice(-FEED_LINES);
    },
    /** Newest last. */
    recent: () => (feed = feed.filter((l) => now() - l.at < FEED_MS)),
    async mute(accountId: number, until: Date | null) {
      await db.update(accounts).set({ mutedUntil: until, updatedAt: new Date() }).where(eq(accounts.id, accountId));
      if (until) muted.set(accountId, until.getTime());
      else muted.delete(accountId);
    },
    rules: () => rules,
    async setRules(next: ChatRules) {
      await db.insert(staffSettings).values({ key: 'chat', value: next }).onConflictDoUpdate({ target: staffSettings.key, set: { value: next } });
      use(next);
    },
    async leaveNotice(accountId: number, text: string) {
      await db.update(accounts).set({ staffNotice: text }).where(eq(accounts.id, accountId));
    },
    /** The waiting word from staff, once. */
    async takeNotice(accountId: number): Promise<string | null> {
      const rows = await db.execute(sql`update accounts a set staff_notice = null from (select id, staff_notice from accounts where id = ${accountId} and staff_notice is not null for update) old where a.id = old.id returning old.staff_notice as notice`);
      return (rows as unknown as { notice: string }[])[0]?.notice ?? null;
    },
  };
}
export type Moderation = ReturnType<typeof createModeration>;
