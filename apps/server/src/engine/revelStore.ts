import { eq, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { characterCounters, revelBalloons, revelChest, revelState } from '../db/schema.js';
import { ItemError, MAX_STACK } from '../items/logic.js';
import { audit } from '../lib/audit.js';
import type { Loot, Share } from './revelRules.js';

export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
export interface Stored { id: number; loot: Loot }
const GIFT = 'revel.crackers';

/**
 * The chest and the balloons, in the database. Every change to them takes the one row of revel_state first,
 * so gifts, drops and recovery cannot interleave: whatever is in the chest is in exactly one place.
 */
export function createRevelStore(db: Db) {
  const lock = async (tx: Tx) => {
    await tx.insert(revelState).values({ id: 1 }).onConflictDoNothing();
    const [row] = await tx.select().from(revelState).where(eq(revelState.id, 1)).for('update');
    return row!;
  };
  const put = (tx: Tx, item: string, qty: number) =>
    tx.insert(revelChest).values({ item, qty }).onConflictDoUpdate({ target: revelChest.item, set: { qty: sql`${revelChest.qty} + ${qty}` } });
  const contents = async (tx: Pick<Db, 'select'>) => (await tx.select().from(revelChest).orderBy(revelChest.item)).map((r) => ({ item: r.item, qty: r.qty }));

  return {
    async list() {
      return contents(db);
    },
    async lastPartyAt(): Promise<number> {
      const [row] = await db.select().from(revelState).where(eq(revelState.id, 1));
      return row?.lastPartyAt?.getTime() ?? 0;
    },
    /**
     * Puts a gift in the chest. Runs inside the transaction that takes it out of the giver's pack, so
     * either both happen or neither.
     */
    async give(tx: Tx, gift: { item: string; qty: number; account: number; name: string }, limits: { kinds: number; loose: number; stackable: (item: string) => boolean }) {
      await lock(tx);
      const held = await contents(tx);
      const flying = (await tx.select().from(revelBalloons)).flatMap((b) => (b.contents as Loot).stacks);
      const of = (list: { item: string; qty: number }[], item: string) => list.reduce((a, s) => a + (s.item === item ? s.qty : 0), 0);
      if (!held.some((s) => s.item === gift.item) && held.length >= limits.kinds) throw new ItemError('chest_full', 'The chest holds as many kinds of thing as it can.');
      if (of(held, gift.item) + of(flying, gift.item) + gift.qty > MAX_STACK) throw new ItemError('chest_full', 'The chest cannot hold any more of that.');
      if (!limits.stackable(gift.item) && held.reduce((a, s) => a + (limits.stackable(s.item) ? 0 : s.qty), 0) + gift.qty > limits.loose) throw new ItemError('chest_full', 'The chest is too full for that. Barnaby suggests a party.');
      await put(tx, gift.item, gift.qty);
      await audit(tx, 'revel.give', { actor: gift.account, target: gift.item, data: { qty: gift.qty, name: gift.name } });
    },
    /** Empties the chest into balloons and marks the time, all at once. */
    async drop(share: (chest: { item: string; qty: number }[]) => Loot[], at: Date): Promise<Stored[]> {
      return db.transaction(async (tx) => {
        await lock(tx);
        const chest = await contents(tx);
        await tx.delete(revelChest);
        const loot = share(chest);
        await tx.update(revelState).set({ lastPartyAt: at }).where(eq(revelState.id, 1));
        if (!loot.length) return [];
        const rows = await tx.insert(revelBalloons).values(loot.map((l) => ({ contents: l }))).returning({ id: revelBalloons.id });
        await audit(tx, 'revel.drop', { data: { chest, balloons: loot.length } });
        return rows.map((r, i) => ({ id: r.id, loot: loot[i]! }));
      });
    },
    /** Gives out one balloon. Only the first call for it gets anything back. */
    async pop(id: number, by: number | null): Promise<Share[] | null> {
      return db.transaction(async (tx) => {
        const [row] = await tx.delete(revelBalloons).where(eq(revelBalloons.id, id)).returning();
        if (!row) return null;
        const stacks = (row.contents as Loot).stacks;
        if (stacks.length) await audit(tx, 'revel.burst', { actor: by, data: { stacks } });
        return stacks;
      });
    },
    /** After a restart: whatever was still in the air goes back in the chest. The Hall keeps its own crackers. */
    async recover(): Promise<number> {
      return db.transaction(async (tx) => {
        await lock(tx);
        const rows = await tx.delete(revelBalloons).returning();
        for (const r of rows) for (const s of (r.contents as Loot).stacks) if (!s.hall) await put(tx, s.item, s.qty);
        if (rows.length) await audit(tx, 'revel.recovered', { data: { balloons: rows.length } });
        return rows.length;
      });
    },
    /** Marks Barnaby's welcome as given, in the transaction that puts it in the pack. */
    async claimGift(tx: Tx, characterId: number, qty: number) {
      const rows = await tx.insert(characterCounters).values({ characterId, key: GIFT, value: qty }).onConflictDoNothing().returning({ key: characterCounters.key });
      if (!rows.length) throw new ItemError('gift_given', '"One welcome each, friend! You have had yours."');
    },
  };
}
export type RevelStore = ReturnType<typeof createRevelStore>;
