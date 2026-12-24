import { and, asc, eq, gte, sql } from 'drizzle-orm';
import type { Db, Tx } from '../db/client.js';
import { exchangeAccounts, exchangeListings } from '../db/schema.js';

export interface ListingRow { id: number; sellerId: number; sellerName: string; item: string; qty: number; price: number }

/**
 * Player-to-player trade at the Grand Trade Exchange: listings hold the seller's items in
 * escrow until they sell or are taken down, and sale proceeds wait here as pending coins
 * until the seller collects them at the board.
 */
export interface ListingsService {
  /** Every open listing, newest first. */
  open(limit: number): Promise<ListingRow[]>;
  mine(characterId: number): Promise<ListingRow[]>;
  get(id: number): Promise<ListingRow | null>;
  /** Every write takes an optional transaction, so that goods leaving a pack and arriving on the board land together. */
  create(sellerId: number, sellerName: string, item: string, qty: number, price: number, tx?: Tx): Promise<ListingRow>;
  /**
   * Atomically take up to `qty` from a listing: decrements it, deleting the row when it
   * empties. Returns how many were actually taken (0 when the listing is gone), so two
   * buyers racing for the same listing can never both be sold the same items.
   */
  take(id: number, qty: number, tx?: Tx): Promise<number>;
  /** Put items back onto a listing after a failed sale; recreates the row if it emptied. */
  restore(row: ListingRow, qty: number): Promise<void>;
  /** Remove a listing outright (seller cancelling). Returns the row, or null if not theirs/gone. */
  remove(id: number, sellerId: number, tx?: Tx): Promise<ListingRow | null>;
  addProceeds(characterId: number, coins: number, tx?: Tx): Promise<void>;
  pendingOf(characterId: number): Promise<number>;
  /** Atomically take up to `max` of a seller's pending coins (collecting at the board). Returns how many. */
  takeProceeds(characterId: number, max?: number, tx?: Tx): Promise<number>;
  /** Runs several of the writes above as one. */
  atomically<T>(work: (tx?: Tx) => Promise<T>): Promise<T>;
}

export function createListingsService(db: Db): ListingsService {
  const toRow = (r: typeof exchangeListings.$inferSelect): ListingRow => ({ id: r.id, sellerId: r.sellerId, sellerName: r.sellerName, item: r.item, qty: r.qty, price: r.price });
  return {
    async open(limit) {
      const rows = await db.select().from(exchangeListings).orderBy(sql`${exchangeListings.id} desc`).limit(limit);
      return rows.map(toRow);
    },
    async mine(characterId) {
      const rows = await db.select().from(exchangeListings).where(eq(exchangeListings.sellerId, characterId)).orderBy(asc(exchangeListings.id));
      return rows.map(toRow);
    },
    async get(id) {
      const [r] = await db.select().from(exchangeListings).where(eq(exchangeListings.id, id));
      return r ? toRow(r) : null;
    },
    atomically: (work) => db.transaction((tx) => work(tx)),
    async create(sellerId, sellerName, item, qty, price, tx) {
      const [r] = await (tx ?? db).insert(exchangeListings).values({ sellerId, sellerName, item, qty, price }).returning();
      return toRow(r!);
    },
    async take(id, qty, tx) {
      const q = tx ?? db;
      const [r] = await q.select().from(exchangeListings).where(eq(exchangeListings.id, id));
      if (!r) return 0;
      const n = Math.min(qty, r.qty);
      if (n >= r.qty) {
        // Delete only if nobody else changed it first.
        const gone = await q.delete(exchangeListings).where(and(eq(exchangeListings.id, id), eq(exchangeListings.qty, r.qty))).returning();
        if (!gone.length) return this.take(id, qty, tx);
      } else {
        const upd = await q.update(exchangeListings).set({ qty: sql`${exchangeListings.qty} - ${n}` }).where(and(eq(exchangeListings.id, id), gte(exchangeListings.qty, n))).returning();
        if (!upd.length) return this.take(id, qty, tx);
      }
      return n;
    },
    async restore(row, qty) {
      const upd = await db.update(exchangeListings).set({ qty: sql`${exchangeListings.qty} + ${qty}` }).where(eq(exchangeListings.id, row.id)).returning();
      if (!upd.length) await db.insert(exchangeListings).values({ sellerId: row.sellerId, sellerName: row.sellerName, item: row.item, qty, price: row.price });
    },
    async remove(id, sellerId, tx) {
      const gone = await (tx ?? db).delete(exchangeListings).where(and(eq(exchangeListings.id, id), eq(exchangeListings.sellerId, sellerId))).returning();
      return gone.length ? toRow(gone[0]!) : null;
    },
    async addProceeds(characterId, coins, tx) {
      await (tx ?? db).insert(exchangeAccounts).values({ characterId, pending: coins })
        .onConflictDoUpdate({ target: exchangeAccounts.characterId, set: { pending: sql`${exchangeAccounts.pending} + ${coins}` } });
    },
    async pendingOf(characterId) {
      const [r] = await db.select().from(exchangeAccounts).where(eq(exchangeAccounts.characterId, characterId));
      return r?.pending ?? 0;
    },
    async takeProceeds(characterId, max = Infinity, tx) {
      const q = tx ?? db;
      const [r] = await q.select().from(exchangeAccounts).where(eq(exchangeAccounts.characterId, characterId));
      if (!r || r.pending <= 0) return 0;
      const n = Math.min(r.pending, max);
      if (n <= 0) return 0;
      // Write only if it still holds exactly what we read; a sale landing in between retries.
      const upd = await q.update(exchangeAccounts).set({ pending: r.pending - n }).where(and(eq(exchangeAccounts.characterId, characterId), eq(exchangeAccounts.pending, r.pending))).returning();
      if (!upd.length) return this.takeProceeds(characterId, max, tx);
      return n;
    },
  };
}

/** In-memory stand-in with the same contract, used by tests and offline tooling. */
export function createMemoryListings(): ListingsService {
  let nextId = 1;
  const rows = new Map<number, ListingRow>();
  const pending = new Map<number, number>();
  const svc: ListingsService = {
    atomically: (work) => work(),
    async open(limit) { return [...rows.values()].sort((a, b) => b.id - a.id).slice(0, limit); },
    async mine(characterId) { return [...rows.values()].filter((r) => r.sellerId === characterId).sort((a, b) => a.id - b.id); },
    async get(id) { return rows.get(id) ?? null; },
    async create(sellerId, sellerName, item, qty, price) {
      const row = { id: nextId++, sellerId, sellerName, item, qty, price };
      rows.set(row.id, row);
      return { ...row };
    },
    async take(id, qty) {
      const r = rows.get(id);
      if (!r) return 0;
      const n = Math.min(qty, r.qty);
      if (n >= r.qty) rows.delete(id); else r.qty -= n;
      return n;
    },
    async restore(row, qty) {
      const r = rows.get(row.id);
      if (r) r.qty += qty; else rows.set(row.id, { ...row, qty });
    },
    async remove(id, sellerId) {
      const r = rows.get(id);
      if (!r || r.sellerId !== sellerId) return null;
      rows.delete(id);
      return { ...r };
    },
    async addProceeds(characterId, coins) { pending.set(characterId, (pending.get(characterId) ?? 0) + coins); },
    async pendingOf(characterId) { return pending.get(characterId) ?? 0; },
    async takeProceeds(characterId, max = Infinity) {
      const have = pending.get(characterId) ?? 0;
      const n = Math.max(0, Math.min(have, max));
      pending.set(characterId, have - n);
      return n;
    },
  };
  return svc;
}
