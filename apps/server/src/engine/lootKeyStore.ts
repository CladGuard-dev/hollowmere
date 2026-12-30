import { eq, lt } from 'drizzle-orm';
import type { Db, Tx } from '../db/client.js';
import { lootKeys } from '../db/schema.js';
import type { Stack } from '../items/logic.js';

export interface LootKeyRow { id: number; ownerId: number; victimId: number; items: Stack[]; value: number; createdAt: Date; expiresAt: Date }

/**
 * What a Spoil Key holds. A row is written once and never changed, and goes in the same transaction that
 * hands its goods over, so the goods can only ever be in one place: a pack, or here.
 */
export interface LootKeys {
  /** Written inside the transaction that takes the goods from the fallen. */
  add(row: LootKeyRow, tx?: Tx): Promise<void>;
  peek(id: number): Promise<LootKeyRow | null>;
  /** Removes the row; false if it was already gone, which must undo whatever else that transaction did. */
  take(id: number, tx?: Tx): Promise<boolean>;
  sweep(now: Date): Promise<void>;
}

export function createLootKeys(db: Db): LootKeys {
  return {
    async add(row, tx) {
      await (tx ?? db).insert(lootKeys).values(row);
    },
    async peek(id) {
      const [row] = await db.select().from(lootKeys).where(eq(lootKeys.id, id));
      return row ? { ...row, items: row.items as Stack[] } : null;
    },
    async take(id, tx) {
      return (await (tx ?? db).delete(lootKeys).where(eq(lootKeys.id, id)).returning({ id: lootKeys.id })).length > 0;
    },
    async sweep(now) {
      await db.delete(lootKeys).where(lt(lootKeys.expiresAt, now));
    },
  };
}

export function createMemoryLootKeys(): LootKeys {
  const rows = new Map<number, LootKeyRow>();
  return {
    async add(row) { rows.set(row.id, row); },
    async peek(id) { return rows.get(id) ?? null; },
    async take(id) { return rows.delete(id); },
    async sweep(now) { for (const [id, r] of rows) if (r.expiresAt < now) rows.delete(id); },
  };
}
