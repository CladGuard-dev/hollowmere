/* Gallows Run's best times: one row for each rider in each week, their best ride and the reins that made it. */
import { and, asc, eq, lt, sql } from 'drizzle-orm';
import type { Rein } from '@hollowmere/world';
import type { Db } from '../db/client.js';
import { gallowsRuns } from '../db/schema.js';

export interface Run { characterId: number; name: string; ms: number; mount: string; trail: string; reins: Rein[] }

export function createGallowsStore(db: Db) {
  const here = (week: string, version: number) => and(eq(gallowsRuns.week, week), eq(gallowsRuns.version, version));
  return {
    /** The fastest first. */
    async top(week: string, version: number, n: number): Promise<Run[]> {
      const rows = await db.select().from(gallowsRuns).where(here(week, version)).orderBy(asc(gallowsRuns.ms), asc(gallowsRuns.at)).limit(n);
      return rows as Run[];
    },
    async mine(week: string, version: number, characterId: number): Promise<{ run: Run; rank: number } | null> {
      const [run] = await db.select().from(gallowsRuns).where(and(here(week, version), eq(gallowsRuns.characterId, characterId)));
      if (!run) return null;
      const [ahead] = await db.select({ n: sql<number>`count(*)::int` }).from(gallowsRuns).where(and(here(week, version), lt(gallowsRuns.ms, run.ms)));
      return { run: run as Run, rank: (ahead?.n ?? 0) + 1 };
    },
    /** Keeps the ride only if it beats the rider's own this week. */
    async record(week: string, version: number, run: Run): Promise<void> {
      await db.insert(gallowsRuns).values({ week, version, ...run }).onConflictDoUpdate({
        target: [gallowsRuns.week, gallowsRuns.version, gallowsRuns.characterId],
        set: { ms: run.ms, name: run.name, mount: run.mount, trail: run.trail, reins: run.reins, at: new Date() },
        setWhere: sql`${gallowsRuns.ms} > ${run.ms}`,
      });
    },
  };
}
export type GallowsStore = ReturnType<typeof createGallowsStore>;
