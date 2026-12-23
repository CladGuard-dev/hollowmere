import { lt, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { exchangePriceHistory } from '../db/schema.js';
import type { Market } from '../engine/market.js';

export const KEEP_DAYS = 90;
const SAMPLE_MS = 5 * 60_000;
const HOUR = 3_600_000;

/**
 * Writes the brokers' prices down for the website. It runs on its own timer, never inside a tick:
 * reading the floor is a short loop over what the brokers hold, and the single write that follows
 * is left to the database. A database that is down costs a gap in the record and nothing else.
 */
export function createPriceHistory(db: Db, market: Market, log: { error(obj: object, msg: string): void }, now: () => number = Date.now) {
  let timer: ReturnType<typeof setInterval> | null = null;
  let busy = false, prunedAt = 0, loggedAt = 0;

  async function sample() {
    if (busy) return 0;
    busy = true;
    try {
      const at = now(), hour = new Date(Math.floor(at / HOUR) * HOUR);
      const rows = [...market.entries.keys()].map((item) => {
        const { stock, drift } = market.peek(item);
        const ask = market.ask(item, drift);
        return { item, hour, ask, bid: market.bid(item, drift), askHigh: ask, askLow: ask, stock: Math.min(stock, 2_147_483_647) };
      });
      const t = exchangePriceHistory;
      if (rows.length) await db.insert(t).values(rows).onConflictDoUpdate({
        target: [t.item, t.hour],
        set: { ask: sql`excluded.ask`, bid: sql`excluded.bid`, stock: sql`excluded.stock`, askHigh: sql`greatest(${t.askHigh}, excluded.ask_high)`, askLow: sql`least(${t.askLow}, excluded.ask_low)` },
      });
      if (at - prunedAt >= HOUR) {
        await db.delete(t).where(lt(t.hour, new Date(at - KEEP_DAYS * 24 * HOUR)));
        prunedAt = at;
      }
      return rows.length;
    } catch (err) {
      if (now() - loggedAt >= HOUR) { loggedAt = now(); log.error({ err }, 'price history not written'); }
      return 0;
    } finally {
      busy = false;
    }
  }

  return {
    sample,
    start() {
      if (timer) return;
      void sample();
      timer = setInterval(() => void sample(), SAMPLE_MS);
      timer.unref();
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
  };
}
export type PriceHistory = ReturnType<typeof createPriceHistory>;
