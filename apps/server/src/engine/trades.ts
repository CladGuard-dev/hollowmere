/*
 * The last price each thing changed hands at on the Exchange, for the hint on its buy and sell screens.
 * Kept in memory so a screen can be drawn without waiting, and written through to the database so a
 * restart remembers. Only ever one server machine, so the memory copy is the true one.
 */
import { sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { exchangeLastTrade } from '../db/schema.js';

/** Bought from the brokers, sold to them, or bought from another player off the board. */
export type TradeVia = 'bought' | 'sold' | 'board';
/** What a screen is told: coins for one, how it traded, and how many seconds ago. */
export type LastTrade = [price: number, via: TradeVia, ago: number];

export function createTradeLog(db: Db | null = null, now: () => number = Date.now) {
  const last = new Map<string, { price: number; via: TradeVia; at: number }>();
  return {
    async load() {
      if (!db) return;
      for (const r of await db.select().from(exchangeLastTrade)) last.set(r.item, { price: r.price, via: r.via as TradeVia, at: r.at.getTime() });
    },
    /** A finished trade of `item` at `price` coins each. */
    async record(item: string, price: number, via: TradeVia) {
      const at = now();
      last.set(item, { price, via, at });
      if (!db) return;
      await db.insert(exchangeLastTrade).values({ item, price, via, at: new Date(at) })
        .onConflictDoUpdate({ target: exchangeLastTrade.item, set: { price: sql`excluded.price`, via: sql`excluded.via`, at: sql`excluded.at` }, setWhere: sql`${exchangeLastTrade.at} <= excluded.at` });
    },
    /** The last trade of each of these items that has ever traded. */
    of(items: Iterable<string>): Record<string, LastTrade> {
      const out: Record<string, LastTrade> = {}, t = now();
      for (const item of items) {
        const l = last.get(item);
        if (l) out[item] = [l.price, l.via, Math.max(0, Math.round((t - l.at) / 1000))];
      }
      return out;
    },
  };
}
export type TradeLog = ReturnType<typeof createTradeLog>;
