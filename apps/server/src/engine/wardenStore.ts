import { eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { characterWardenry, renownGatePasses } from '../db/schema.js';
import type { Tx } from './revelStore.js';

export interface ContractRow { master: string; key: string; total: number; left: number }
export interface WardenRow { contract: ContractRow | null; marks: number; streak: number; done: number; blocked: string[]; perks: string[]; satchel: Record<string, number> }

export function createWardenStore(db: Db) {
  return {
    async load(characterId: number): Promise<WardenRow> {
      await db.insert(characterWardenry).values({ characterId }).onConflictDoNothing();
      const [row] = await db.select().from(characterWardenry).where(eq(characterWardenry.characterId, characterId));
      const { contract, marks, streak, done, blocked, perks, satchel } = row!;
      return { contract, marks, streak, done, blocked, perks, satchel };
    },
    /** With `tx`, in the same transaction as the goods that move: both happen or neither. */
    async save(characterId: number, row: WardenRow, tx?: Tx) {
      await (tx ?? db).update(characterWardenry).set(row).where(eq(characterWardenry.characterId, characterId));
    },
    /** Whether the account played before the 10-Renown gate, and so is never held back by it. */
    async passed(accountId: number) {
      return (await db.select().from(renownGatePasses).where(eq(renownGatePasses.accountId, accountId))).length > 0;
    },
  };
}
export type WardenStore = ReturnType<typeof createWardenStore>;
