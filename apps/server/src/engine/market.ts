import type { GameData } from '@hollowmere/game-data';
import { BALANCE } from '@hollowmere/shared';

/*
 * Pricing for the Grand Trade Exchange broker.
 *
 * Every item has a drift (a price multiplier) that walks a fixed curve: each unit bought
 * multiplies it by STEP, each unit sold divides it by STEP again. Both directions price
 * unit by unit on the same points of that curve, so a round trip retraces its own path and
 * always pays the spread:
 *
 *   buying:  cost of a unit = ceil(value × d × 1.1), then d := min(MAX, d × STEP)
 *   selling: d := max(MIN, d / STEP), then pay for the unit = min(cap, floor(value × d × BID_RATE))
 *
 * MIN is above BID_RATE / 1.1 on purpose. Drift eases back to par with time, so anything lower
 * would let a player buy in a slump, wait, and sell the same goods back at a profit.
 * With MIN × 1.1 ≥ BID_RATE the cheapest the broker ever sells is at least what it pays at par.
 * Only other players' buying can lift its bid above that.
 *
 * `cap` keeps the broker's bid under the price any fixed-price shop sells the item for,
 * so nothing can be bought over a shop counter and walked across to the Exchange.
 */
export const DRIFT_STEP = 1.004;
export const DRIFT_MIN = 0.82;
export const DRIFT_MAX = 2;
export const ASK_RATE = 1.1;
export const BID_RATE = BALANCE.brokerBidRate;
/** Share of the gap to par closed per minute, and the most closed in one go. */
const DECAY_PER_MIN = 0.03;
const DECAY_CAP = 0.6;
/** Absorbs floating point noise, so 10 × 1.1 rounds to 11 and not 12. */
const EPS = 1e-9;

export interface MarketEntry { stock: number; drift: number }

/** What the brokers start with after a restart. No raw ore, coal, logs or fish: the floor gets those from players (docs/DROPS.md). */
export const SEED_STOCK: [string, number][] = [['tin_bar', 40], ['bronze_bar', 30], ['iron_bar', 25], ['minnow', 50], ['pike', 30], ['tin_shortsword', 5], ['tin_chainbody', 3]];

export class Market {
  readonly entries = new Map<string, MarketEntry>();
  private readonly caps = new Map<string, number>();
  private seen: number;

  constructor(private readonly game: GameData, private readonly now: () => number = () => Date.now()) {
    this.seen = now();
    for (const shop of game.shops) for (const e of shop.stock) this.caps.set(e.item, Math.min(this.caps.get(e.item) ?? Infinity, e.price - 1));
    for (const [item, stock] of SEED_STOCK) if (game.itemMap.has(item)) this.entries.set(item, { stock, drift: 1 });
  }

  /** Whether the brokers deal in this item at all: real, tradeable, worth something, and not coin. */
  deals(item: string) {
    const d = this.game.itemMap.get(item);
    return !!d && item !== 'coins' && d.tradeable !== false && d.value > 0;
  }

  /** The entry for an item the brokers deal in, made on first sale. Junk keys never get one. */
  entry(item: string): MarketEntry | null {
    if (!this.deals(item)) return null;
    let e = this.entries.get(item);
    if (!e) this.entries.set(item, (e = { stock: 0, drift: 1 }));
    return e;
  }

  /** What one unit costs to buy at this drift. */
  ask(item: string, drift: number) {
    return Math.max(1, Math.ceil((this.game.itemMap.get(item)?.value ?? 0) * drift * ASK_RATE - EPS));
  }
  /** What the broker pays for one unit at this drift. May be nothing for the cheapest goods. */
  bid(item: string, drift: number) {
    const raw = Math.floor((this.game.itemMap.get(item)?.value ?? 0) * drift * BID_RATE + EPS);
    return Math.max(0, Math.min(raw, this.caps.get(item) ?? Infinity));
  }

  quoteBuy(item: string, drift: number, qty: number) {
    let cost = 0;
    for (let i = 0; i < qty; i++) {
      cost += this.ask(item, drift);
      drift = Math.min(DRIFT_MAX, drift * DRIFT_STEP);
    }
    return { cost, drift };
  }
  quoteSell(item: string, drift: number, qty: number) {
    let gain = 0;
    for (let i = 0; i < qty; i++) {
      drift = Math.max(DRIFT_MIN, drift / DRIFT_STEP);
      gain += this.bid(item, drift);
    }
    return { gain, drift };
  }

  /** Where an entry's drift stands right now, without moving the market: for looking only. */
  peek(item: string) {
    const e = this.entries.get(item);
    if (!e) return { stock: 0, drift: 1 };
    const mins = (this.now() - this.seen) / 60_000;
    return { stock: e.stock, drift: mins < 1 ? e.drift : e.drift + (1 - e.drift) * Math.min(DECAY_CAP, mins * DECAY_PER_MIN) };
  }

  /** Eases every drift back toward par. It never overshoots. */
  decay() {
    const t = this.now(), mins = (t - this.seen) / 60_000;
    if (mins < 1) return;
    this.seen = t;
    const f = Math.min(DECAY_CAP, mins * DECAY_PER_MIN);
    for (const e of this.entries.values()) e.drift += (1 - e.drift) * f;
  }
}
