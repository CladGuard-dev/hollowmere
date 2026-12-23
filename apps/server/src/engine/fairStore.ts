import { and, eq, gte, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { fairPlayers } from '../db/schema.js';
import { ItemError } from '../items/logic.js';
import type { Tx } from './revelStore.js';

export interface FairRow { year: number; step: number; flags: number; hits: number; tokens: number; lampDue: boolean; doneYear: number | null; candy: boolean }

export function createFairStore(db: Db) {
  const where = (id: number) => eq(fairPlayers.characterId, id);
  return {
    async load(characterId: number, year: number): Promise<FairRow> {
      await db.insert(fairPlayers).values({ characterId, year }).onConflictDoNothing();
      const [row] = await db.select().from(fairPlayers).where(where(characterId));
      // An unfinished quest starts over with a new year's fair; tokens and keepsakes are kept.
      if (row!.year !== year) {
        const fresh = row!.doneYear === null ? { year, step: 0, flags: 0, hits: 0 } : { year };
        await db.update(fairPlayers).set(fresh).where(where(characterId));
        return { ...row!, ...fresh };
      }
      return row!;
    },
    async save(characterId: number, change: Partial<Omit<FairRow, 'tokens'>>, tx?: Tx) {
      await (tx ?? db).update(fairPlayers).set(change).where(where(characterId));
    },
    async earn(characterId: number, n: number): Promise<number> {
      const [row] = await db.update(fairPlayers).set({ tokens: sql`${fairPlayers.tokens} + ${n}` }).where(where(characterId)).returning({ tokens: fairPlayers.tokens });
      return row?.tokens ?? 0;
    },
    /** Takes tokens inside the transaction that hands the goods over: both happen or neither. */
    async spend(tx: Tx, characterId: number, n: number): Promise<number> {
      const [row] = await tx.update(fairPlayers).set({ tokens: sql`${fairPlayers.tokens} - ${n}` }).where(and(where(characterId), gte(fairPlayers.tokens, n))).returning({ tokens: fairPlayers.tokens });
      if (!row) throw new ItemError('not_enough', 'You have not the Hearth Tokens for that.');
      return row.tokens;
    },
  };
}
export type FairStore = ReturnType<typeof createFairStore>;
