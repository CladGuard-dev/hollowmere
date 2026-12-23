import { eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { characterWardenry, renownGatePasses } from '../db/schema.js';

export interface ContractRow { master: string; key: string; total: number; left: number }
export interface WardenRow { contract: ContractRow | null; marks: number; streak: number; done: number; blocked: string[]; perks: string[] }

export function createWardenStore(db: Db) {
  return {
    async load(characterId: number): Promise<WardenRow> {
      await db.insert(characterWardenry).values({ characterId }).onConflictDoNothing();
      const [row] = await db.select().from(characterWardenry).where(eq(characterWardenry.characterId, characterId));
      const { contract, marks, streak, done, blocked, perks } = row!;
      return { contract, marks, streak, done, blocked, perks };
    },
    async save(characterId: number, row: WardenRow) {
      await db.update(characterWardenry).set(row).where(eq(characterWardenry.characterId, characterId));
    },
    /** Whether the account played before the 10-Renown gate, and so is never held back by it. */
    async passed(accountId: number) {
      return (await db.select().from(renownGatePasses).where(eq(renownGatePasses.accountId, accountId))).length > 0;
    },
  };
}
export type WardenStore = ReturnType<typeof createWardenStore>;
