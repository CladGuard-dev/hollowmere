import type { GameData } from '@hollowmere/game-data';
import { ECONOMY_LIMITS, EXCHANGE_TAX_BP, SINK } from '@hollowmere/shared';
import type { ListingsService } from './listings.js';
import type { Market } from './market.js';

/**
 * The Exchange's tax. What is owed below a whole coin is carried to the seller's next sale, so selling one at a time
 * dodges nothing. The carry is kept in memory: a restart forgives less than a coin.
 */
export function createTax(rate = EXCHANGE_TAX_BP) {
  const carry = new Map<number, number>();
  return {
    /** Takes the tax on a sale of `gross` coins. It never takes the last coin of a sale. */
    take(seller: number, gross: number, at = rate) {
      const owed = (carry.get(seller) ?? 0) + gross * at;
      const tax = Math.max(0, Math.min(Math.floor(owed / 10_000), gross - 1));
      carry.set(seller, owed - tax * 10_000);
      return tax;
    },
  };
}

/** High-tier gear and tools: what the sink keeps from piling up. */
export function sinkItem(game: GameData, key: string, minTier: number = SINK.minTier) {
  const d = game.itemMap.get(key);
  return !!d && d.tradeable !== false && !d.stackable && d.value > 0 && !!(d.equip || d.tool) && (d.look?.tier ?? 0) >= minTier;
}

export interface SinkResult { fund: number; destroyed: Record<string, number>; spent: number }

/**
 * One round of the item sink. Where more than `keep` of a high-tier item is on offer, it destroys the brokers' excess
 * first (they have already paid for it), then buys board listings asking no more than a broker would pay, out of the
 * tax it holds. It never spends coin it was not given, so it cannot add money to the world.
 */
export async function runSink(game: GameData, market: Market, listings: ListingsService, fund: number, config: { keep: number; perRound: number; payRate: number; minTier: number } = SINK): Promise<SinkResult> {
  const destroyed: Record<string, number> = {};
  let spent = 0;
  const rows = (await listings.open(1000)).filter((r) => sinkItem(game, r.item, config.minTier)).sort((a, b) => a.price - b.price);
  const items = new Set([...rows.map((r) => r.item), ...[...market.entries.keys()].filter((k) => sinkItem(game, k, config.minTier))]);
  for (const item of items) {
    const entry = market.entries.get(item);
    const mine = rows.filter((r) => r.item === item);
    let excess = Math.min(config.perRound, (entry?.stock ?? 0) + mine.reduce((n, r) => n + r.qty, 0) - config.keep);
    if (excess <= 0) continue;
    const shelf = Math.min(excess, Math.max(0, entry?.stock ?? 0));
    if (entry && shelf > 0) {
      entry.stock -= shelf;
      excess -= shelf;
      destroyed[item] = shelf;
    }
    const ceiling = Math.floor(game.itemMap.get(item)!.value * config.payRate);
    for (const row of mine) {
      if (excess <= 0 || row.price > ceiling) break;
      const want = Math.min(excess, row.qty, Math.floor(fund / row.price));
      if (want <= 0) break;
      const taken = await listings.atomically(async (tx) => {
        const n = await listings.take(row.id, want, tx);
        if (n) await listings.addProceeds(row.sellerId, n * row.price, tx);
        return n;
      });
      if (!taken) continue;
      const cost = taken * row.price;
      fund -= cost;
      spent += cost;
      excess -= taken;
      destroyed[item] = (destroyed[item] ?? 0) + taken;
    }
  }
  return { fund, destroyed, spent };
}

/** The price a listing may not go above: a guard against slips of the finger and coin passed under cover of junk. */
export const priceCeiling = (value: number) => Math.max(ECONOMY_LIMITS.priceFloor, value * ECONOMY_LIMITS.priceMultiple);

/** At most `max` of something in any minute, per character, so logging off and on again does not reset it. */
export function createPace(now: () => number = Date.now) {
  const hits = new Map<string, number[]>();
  return (key: string, max: number) => {
    const t = now();
    const recent = (hits.get(key) ?? []).filter((x) => t - x < 60_000);
    if (recent.length >= max) return false;
    recent.push(t);
    hits.set(key, recent);
    return true;
  };
}
