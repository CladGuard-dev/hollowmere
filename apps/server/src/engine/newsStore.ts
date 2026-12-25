import { and, desc, eq, gt, ne, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { characterCounters, characters, worldNews } from '../db/schema.js';

/** The counter that says a character would rather the crier left their name out. */
export const QUIET = 'crier_quiet';

export interface NewsItem { kind: string; key: string; subject: string; characterId: number | null; at: Date }
export interface Told { kind: string; key: string; subject: string; name: string | null; at: number }

export interface NewsStore {
  /** False when news with this key has been cried before: each thing is news once. */
  add(item: NewsItem): Promise<boolean>;
  /** Oldest first, the latest `limit` since `since`. The name is left out for those who asked. */
  recent(since: number, limit: number): Promise<Told[]>;
  /** Whether anybody else has ever had this counter: a kill from before there was a crier still counts. */
  anyoneElse(counter: string, characterId: number): Promise<boolean>;
}

export function createNewsStore(db: Db): NewsStore {
  const n = worldNews, c = characterCounters;
  return {
    async add(item) {
      const rows = await db.insert(n).values(item).onConflictDoNothing().returning({ id: n.id });
      return rows.length > 0;
    },
    async recent(since, limit) {
      const rows = await db.select({ kind: n.kind, key: n.key, subject: n.subject, at: n.at, name: characters.name, quiet: c.value })
        .from(n)
        .leftJoin(characters, eq(characters.id, n.characterId))
        .leftJoin(c, and(eq(c.characterId, n.characterId), eq(c.key, sql`${QUIET}`)))
        .where(gt(n.at, new Date(since))).orderBy(desc(n.id)).limit(limit);
      return rows.reverse().map((r) => ({ kind: r.kind, key: r.key, subject: r.subject, at: r.at.getTime(), name: r.quiet ? null : r.name }));
    },
    async anyoneElse(counter, characterId) {
      const [r] = await db.select({ id: c.characterId }).from(c).where(and(eq(c.key, counter), ne(c.characterId, characterId), gt(c.value, 0))).limit(1);
      return !!r;
    },
  };
}
