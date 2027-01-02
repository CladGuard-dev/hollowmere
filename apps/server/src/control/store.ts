/*
 * What the Deepwild sites keep through a restart. The vault is counted here: it is taken from this row in the
 * same transaction that puts the goods in a pack, so it can never be paid out twice.
 */
import { and, eq, gte, sql } from 'drizzle-orm';
import type { Db, Tx } from '../db/client.js';
import { controlSiteRows } from '../db/schema.js';

export interface SavedSite { site: string; holderId: number | null; holderName: string | null; vault: number }

export function createControlStore(db: Db) {
  return {
    load: (): Promise<SavedSite[]> => db.select().from(controlSiteRows),
    async save(row: SavedSite) {
      await db.insert(controlSiteRows).values(row).onConflictDoUpdate({ target: controlSiteRows.site, set: { holderId: row.holderId, holderName: row.holderName, vault: row.vault } });
    },
    /** Takes `n` from the vault inside the caller's transaction. False if it does not hold that many. */
    async take(tx: Tx, site: string, n: number) {
      const got = await tx.update(controlSiteRows).set({ vault: sql`${controlSiteRows.vault} - ${n}` }).where(and(eq(controlSiteRows.site, site), gte(controlSiteRows.vault, n))).returning({ site: controlSiteRows.site });
      return got.length > 0;
    },
  };
}
export type ControlStore = ReturnType<typeof createControlStore>;
