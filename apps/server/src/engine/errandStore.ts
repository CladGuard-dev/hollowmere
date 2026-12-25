import { asc, eq, and } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { dailyErrands } from '../db/schema.js';

export interface ErrandRow { day: string; slot: number; item: string; home: string; story: string; ai: boolean }

export function createErrandStore(db: Db) {
  const t = dailyErrands;
  return {
    async day(day: string): Promise<ErrandRow[]> {
      return db.select().from(t).where(eq(t.day, day)).orderBy(asc(t.slot));
    },
    /** The first story written for a slot stands. */
    async add(row: ErrandRow) {
      await db.insert(t).values(row).onConflictDoNothing();
    },
    async rewrite(day: string, slot: number, story: string) {
      await db.update(t).set({ story, ai: true }).where(and(eq(t.day, day), eq(t.slot, slot)));
    },
  };
}
export type ErrandStore = ReturnType<typeof createErrandStore>;
