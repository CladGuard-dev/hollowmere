import { describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import * as L from '../src/items/logic.js';
import { DRIFT_MAX, DRIFT_MIN, Market } from '../src/engine/market.js';

import { categoryOf } from '../src/site/market-routes.js';

const data = loadGameData();
const general = data.shops.find((s) => s.key === 'general_store')!;

/** A small seeded generator, so a failure can be replayed. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const dealt = data.items.filter((i) => new Market(data).deals(i.key)).map((i) => i.key);

/** Buys and sells against one market exactly as the server does. */
function exchange(market: Market) {
  return {
    buy(c: L.Containers, item: string, qty: number) {
      const e = market.entries.get(item);
      if (!e || e.stock < qty) return;
      const q = market.quoteBuy(item, e.drift, qty);
      L.buyFor(data, c, item, qty, q.cost);
      e.drift = q.drift;
      e.stock -= qty;
    },
    sell(c: L.Containers, slot: number, qty: number) {
      const s = c.inventory[slot];
      if (!s) return;
      const e = market.entry(s.item);
      if (!e) return;
      const n = Math.min(qty, s.qty);
      const q = market.quoteSell(s.item, e.drift, n);
      if (q.gain <= 0) return;
      L.sellFor(data, c, slot, n, q.gain);
      e.drift = q.drift;
      e.stock += n;
    },
  };
}
const tryIt = (f: () => unknown) => {
  try {
    f();
  } catch (err) {
    if (!(err instanceof L.ItemError)) throw err;
  }
};
const START = 1_000_000_000;
const purse = () => {
  const c = L.emptyContainers();
  c.inventory[0] = { item: 'coins', qty: START };
  return c;
};

describe('exchange pricing', () => {
  it('keeps every bid at or under the lowest ask a holder could have paid', () => {
    const m = new Market(data);
    for (const item of dealt) expect(m.bid(item, 1), item).toBeLessThanOrEqual(m.ask(item, DRIFT_MIN));
  });

  it('never pays more than a fixed shop charges, and no fixed shop pays more than the Exchange charges', () => {
    const m = new Market(data);
    for (const shop of data.shops) {
      for (const e of shop.stock) expect(m.bid(e.item, DRIFT_MAX), e.item).toBeLessThan(e.price);
      // No counter-to-counter loop between the fixed shops either.
      for (const other of data.shops) for (const e of other.stock) expect(L.sellPrice(data, shop, e.item), e.item).toBeLessThanOrEqual(e.price);
    }
    for (const item of dealt) for (const shop of data.shops) expect(L.sellPrice(data, shop, item), item).toBeLessThanOrEqual(m.ask(item, DRIFT_MIN));
  });

  it('has no recipe made only of shop goods whose product the Exchange overpays for at par', () => {
    const m = new Market(data);
    const price = new Map(data.shops.flatMap((s) => s.stock.map((e) => [e.item, e.price] as const)));
    for (const r of data.recipes) {
      if (!r.output || !r.inputs.every((i) => price.has(i.item))) continue;
      const cost = r.inputs.reduce((a, i) => a + price.get(i.item)! * i.qty, 0);
      expect(m.bid(r.output.item, 1) * r.output.qty, r.key).toBeLessThanOrEqual(cost);
    }
  });

  it('loses money on a round trip from any drift, for any quantity and any split', () => {
    const rand = rng(1);
    for (let run = 0; run < 3000; run++) {
      const market = new Market(data);
      const item = dealt[Math.floor(rand() * dealt.length)]!;
      const qty = 1 + Math.floor(rand() ** 3 * (data.itemMap.get(item)!.stackable ? 2000 : 27));
      const e = market.entry(item)!;
      e.stock = qty;
      e.drift = [DRIFT_MIN, 1, DRIFT_MAX, DRIFT_MIN + rand() * (DRIFT_MAX - DRIFT_MIN)][run % 4]!;
      const c = purse();
      const x = exchange(market);
      for (let left = qty; left > 0; ) {
        const n = 1 + Math.floor(rand() * left);
        x.buy(c, item, n);
        left -= n;
      }
      for (let held = qty; held > 0; ) {
        const n = 1 + Math.floor(rand() * held);
        const slot = c.inventory.findIndex((s) => s?.item === item);
        const moved = Math.min(n, c.inventory[slot]!.qty);
        x.sell(c, slot, moved);
        held = L.countOf(c, item);
      }
      expect(L.countOf(c, 'coins'), `${item} x${qty}`).toBeLessThan(START);
    }
  });

  it('never lets total wealth rise, hammering both shops with traders and the clock', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const rand = rng(seed);
      let now = 0;
      const market = new Market(data, () => now);
      const x = exchange(market);
      // A few items per run, so trades pile up on the same curve. Start anywhere on it.
      const items = Array.from({ length: 4 }, () => dealt[Math.floor(rand() * dealt.length)]!);
      items.push(['tin_bolts', 'tin_arrows', 'minnow'][seed % 3]!);
      for (const item of items) Object.assign(market.entry(item)!, { stock: 500, drift: DRIFT_MIN + rand() * (DRIFT_MAX - DRIFT_MIN) });
      const traders = [purse(), purse(), purse()];
      const coins = () => traders.reduce((a, c) => a + L.countOf(c, 'coins'), 0);
      for (let step = 0; step < 600; step++) {
        const c = traders[Math.floor(rand() * 3)]!;
        const item = items[Math.floor(rand() * items.length)]!;
        const qty = 1 + Math.floor(rand() ** 2 * 60);
        const slot = Math.floor(rand() * 28);
        const r = rand();
        if (r < 0.35) tryIt(() => x.buy(c, item, qty));
        else if (r < 0.65) tryIt(() => x.sell(c, slot, qty));
        else if (r < 0.75) tryIt(() => L.buyFromShop(data, c, general, general.stock[Math.floor(rand() * general.stock.length)]!.item, qty));
        else if (r < 0.9) tryIt(() => L.sellToShop(data, c, data.shops[Math.floor(rand() * data.shops.length)]!, slot, qty));
        else {
          now += Math.floor(rand() * 120) * 60_000;
          market.decay();
        }
      }
      // Cash everything in wherever it goes best, then compare.
      now += 24 * 3600_000;
      market.decay();
      for (const c of traders) for (let slot = 0; slot < 28; slot++) {
        const s = c.inventory[slot];
        if (!s || s.item === 'coins') continue;
        const m = market.entry(s.item);
        const atExchange = m ? market.quoteSell(s.item, m.drift, s.qty).gain : 0;
        if (atExchange > L.sellPrice(data, general, s.item) * s.qty) tryIt(() => x.sell(c, slot, s.qty));
        else tryIt(() => L.sellToShop(data, c, general, slot, s.qty));
      }
      expect(coins(), `seed ${seed}`).toBeLessThanOrEqual(3 * START);
      for (const [, e] of market.entries) {
        expect(e.drift).toBeGreaterThanOrEqual(DRIFT_MIN - 1e-9);
        expect(e.drift).toBeLessThanOrEqual(DRIFT_MAX + 1e-9);
      }
    }
  });

  it('cannot turn a slump into profit by waiting it out', () => {
    for (const item of dealt) {
      let now = 0;
      const market = new Market(data, () => now);
      const e = market.entry(item)!;
      Object.assign(e, { stock: 20, drift: DRIFT_MIN });
      const c = purse();
      const x = exchange(market);
      tryIt(() => x.buy(c, item, 20));
      now += 30 * 24 * 3600_000;
      for (let i = 0; i < 50; i++) { now += 3600_000; market.decay(); }
      for (let slot = 0; slot < 28; slot++) if (c.inventory[slot]?.item === item) tryIt(() => x.sell(c, slot, 20));
      expect(L.countOf(c, 'coins'), item).toBeLessThanOrEqual(START);
    }
  });

  it('makes no entry for junk, coins or worthless goods', () => {
    const m = new Market(data);
    const size = m.entries.size;
    for (const key of ['nonsense', 'coins', 'burnt_fish']) expect(m.entry(key)).toBeNull();
    expect(m.entries.size).toBe(size);
  });
});

describe('gathering tools that can be wielded', () => {
  it('are still listed as tools on the Exchange, not as weapons', () => {
    const wielded = data.items.filter((i) => i.tool && i.equip);
    expect(wielded).toHaveLength(16);
    for (const i of wielded) expect(categoryOf(i)).toBe('Tools');
  });
});
