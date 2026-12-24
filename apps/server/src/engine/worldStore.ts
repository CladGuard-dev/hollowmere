/*
 * What would otherwise be lost with the process: things lying on the ground, and the brokers' shelves.
 * The ground is written only as the server stops and read back once as it starts, so nothing can be both
 * picked up and put back. The brokers are also written every few minutes, so a crash costs little.
 */
import { sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { brokerState, savedGround } from '../db/schema.js';

export interface SavedGround { item: string; qty: number; x: number; y: number; owner: number; kept: number | null; publicIn: number | null; goneIn: number }
export interface SavedBrokers { entries: [string, { stock: number; drift: number }][]; fund: number }

/** The row that holds the tax waiting to be spent. No item key can look like this. */
const FUND = '*fund';

export function createWorldStore(db: Db) {
  return {
    async saveGround(items: SavedGround[]) {
      if (items.length) await db.insert(savedGround).values(items);
    },
    /** Reads the ground back and empties the table in one statement, so it can be restored only once. */
    async takeGround(): Promise<SavedGround[]> {
      return (await db.delete(savedGround).returning()).map(({ id: _, ...g }) => g);
    },
    async saveBrokers(b: SavedBrokers) {
      const rows = [...b.entries.map(([item, e]) => ({ item, stock: e.stock, drift: e.drift })), { item: FUND, stock: b.fund, drift: 1 }];
      await db.insert(brokerState).values(rows).onConflictDoUpdate({ target: brokerState.item, set: { stock: sql`excluded.stock`, drift: sql`excluded.drift` } });
    },
    async loadBrokers(): Promise<SavedBrokers> {
      const rows = await db.select().from(brokerState);
      return { entries: rows.filter((r) => r.item !== FUND).map((r) => [r.item, { stock: r.stock, drift: r.drift }]), fund: rows.find((r) => r.item === FUND)?.stock ?? 0 };
    },
  };
}
export type WorldStore = ReturnType<typeof createWorldStore>;
