import { and, eq, sql, type Placeholder } from 'drizzle-orm';
import type { GameData } from '@hollowmere/game-data';
import type { Db } from '../db/client.js';
import { characters, characterSkills, itemHistory, itemSlots, tradeHeld } from '../db/schema.js';
import { audit } from '../lib/audit.js';
import { addToInventory, clone, emptyContainers, EQUIP_SLOTS, ItemError, type Containers, type Stack } from './logic.js';

type Name = 'inventory' | 'bank' | 'equipment' | 'mount';
const NAMES: Name[] = ['inventory', 'bank', 'equipment', 'mount'];
/** Item value above which a single change is written to the audit log. */
const AUDIT_VALUE = 10_000;

function toRows(c: Containers) {
  const m = new Map<string, Stack>();
  for (const n of NAMES) c[n].forEach((s, i) => s && m.set(`${n}:${i}`, s));
  return m;
}

/**
 * The only way items change. Each call locks the character row (SELECT … FOR UPDATE),
 * reads the current slots, applies a pure change to a copy, and writes back only the
 * slots that differ, all in one transaction. Two changes for the same character can
 * never interleave, so items cannot be duplicated or lost by racing requests.
 */
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Who was on the other side of a change, when someone was: by account or by character. */
export type With = { account?: number; character?: number };
export const HISTORY_DAYS = 90;
/** The ways goods pass out of a character's hands: what a frozen one may not do. */
const LEAVES = new Set(['drop', 'fallen', 'exchange_list', 'exchange_buy', 'broker']);

function totals(c: Containers) {
  const m = new Map<string, number>();
  for (const s of toRows(c).values()) m.set(s.item, (m.get(s.item) ?? 0) + s.qty);
  return m;
}

export function createItemService(db: Db, data: GameData) {
  async function read(tx: Pick<Db, 'select'>, characterId: number): Promise<Containers> {
    const c = emptyContainers();
    const rows = await tx.select().from(itemSlots).where(eq(itemSlots.characterId, characterId));
    for (const r of rows) {
      const arr = c[r.container];
      while (r.container === 'bank' && arr.length <= r.slot) arr.push(null);
      arr[r.slot] = { item: r.itemKey, qty: r.qty };
    }
    const room = service.bankRoom?.(characterId);
    if (room) c.bankCap = room;
    return c;
  }
  async function readXp(tx: Pick<Db, 'select'>, characterId: number) {
    const rows = await tx.select().from(characterSkills).where(eq(characterSkills.characterId, characterId));
    return Object.fromEntries(rows.map((r) => [r.skill, r.xp])) as Record<string, number>;
  }

  async function lockCharacter(tx: Tx, characterId: number) {
    const locked = await tx.select({ id: characters.id, frozen: characters.frozen }).from(characters).where(eq(characters.id, characterId)).for('update');
    if (!locked.length) throw new Error(`character ${characterId} not found`);
    return locked[0]!;
  }
  const refuse = () => new ItemError('frozen', 'Your account is frozen while staff look into it. You cannot trade or drop things for now.');
  /** Notes what this change added to or took from what the character has, in the same transaction. */
  async function note(tx: Tx, characterId: number, before: Containers, after: Containers, reason: string, other?: With) {
    const had = totals(before), has = totals(after), now = new Date();
    const changed = [...new Set([...had.keys(), ...has.keys()])].map((item) => [item, (has.get(item) ?? 0) - (had.get(item) ?? 0)] as const).filter(([, n]) => n !== 0);
    if (!changed.length) return;
    let otherAccountId = other?.account ?? 0;
    if (other?.character) otherAccountId = (await tx.select({ a: characters.accountId }).from(characters).where(eq(characters.id, other.character)))[0]?.a ?? 0;
    const hour = new Date(now.getTime() - (now.getTime() % 3600_000));
    await tx.insert(itemHistory).values(changed.map(([itemKey, delta]) => ({ characterId, itemKey, delta, gain: delta > 0, reason, otherAccountId, hour, at: now })))
      .onConflictDoUpdate({
        target: [itemHistory.characterId, itemHistory.hour, itemHistory.itemKey, itemHistory.reason, itemHistory.otherAccountId, itemHistory.gain],
        set: { delta: sql`${itemHistory.delta} + excluded.delta`, at: now },
      });
  }
  /** Applies a change to one locked character and writes the difference. */
  async function apply<T>(tx: Tx, characterId: number, change: (c: Containers, xp: Record<string, number>) => T, reason: string, other?: With): Promise<{ result: T; state: Containers }> {
    const before = await read(tx, characterId);
    const after = clone(before);
    const result = change(after, await readXp(tx, characterId));
    const a = toRows(before);
    const b = toRows(after);
    let moved = 0;
    for (const [k] of a) if (!b.has(k)) {
      const [container, slot] = k.split(':') as [Name, string];
      await tx.delete(itemSlots).where(and(eq(itemSlots.characterId, characterId), eq(itemSlots.container, container), eq(itemSlots.slot, Number(slot))));
    }
    for (const [k, s] of b) {
      const old = a.get(k);
      if (old && old.item === s.item && old.qty === s.qty) continue;
      const [container, slot] = k.split(':') as [Name, string];
      await tx.insert(itemSlots).values({ characterId, container, slot: Number(slot), itemKey: s.item, qty: s.qty })
        .onConflictDoUpdate({ target: [itemSlots.characterId, itemSlots.container, itemSlots.slot], set: { itemKey: s.item, qty: s.qty } });
      moved += Math.abs(s.qty - (old?.item === s.item ? old.qty : 0)) * (data.itemMap.get(s.item)?.value ?? 0);
    }
    await note(tx, characterId, before, after, reason, other);
    if (moved >= AUDIT_VALUE) await audit(tx, 'items.large_change', { target: String(characterId), data: { reason, value: moved } });
    await tx.update(characters).set({ version: sql`${characters.version} + 1`, updatedAt: new Date() }).where(eq(characters.id, characterId));
    return { result, state: after };
  }

  async function held(tx: Tx, characterId: number) {
    const rows = await tx.select().from(tradeHeld).where(eq(tradeHeld.characterId, characterId));
    return new Map(rows.map((r) => [r.itemKey, r.qty]));
  }
  /** Takes these off the held record and returns what was actually on it. */
  async function claim(tx: Tx, characterId: number, stacks: Stack[]) {
    const on = await held(tx, characterId);
    const got: Stack[] = [];
    for (const s of stacks) {
      const have = on.get(s.item) ?? 0;
      const qty = Math.min(have, s.qty);
      if (!qty) continue;
      on.set(s.item, have - qty);
      got.push({ item: s.item, qty });
      const row = and(eq(tradeHeld.characterId, characterId), eq(tradeHeld.itemKey, s.item));
      if (have === qty) await tx.delete(tradeHeld).where(row);
      else await tx.update(tradeHeld).set({ qty: have - qty }).where(row);
    }
    return got;
  }
  /** Puts what fits into the pack; the rest comes back to the caller. */
  function fill(c: Containers, stacks: Stack[]) {
    const full: Stack[] = [];
    for (const s of stacks) {
      try {
        addToInventory(data, c, s.item, s.qty);
      } catch (err) {
        if (!(err instanceof ItemError)) throw err;
        full.push(s);
      }
    }
    return full;
  }

  const upsertXp = (on: Pick<Db, 'insert'>, characterId: number | Placeholder, skill: string | Placeholder, xp: number | Placeholder, add: number | Placeholder) =>
    on.insert(characterSkills).values({ characterId, skill, xp })
      .onConflictDoUpdate({ target: [characterSkills.characterId, characterSkills.skill], set: { xp: sql`least(${characterSkills.xp} + ${add}, 50000000)` } })
      .returning({ xp: characterSkills.xp });
  let xpQuery: { execute(values: Record<string, unknown>): Promise<{ xp: number }[]> } | undefined;

  const service = {
    /** Set by the game where some accounts have more bank places than the rest. */
    bankRoom: undefined as ((characterId: number) => number | undefined) | undefined,
    /** Takes goods out of the pack for a trade offer, recording them in the same transaction. */
    async hold(characterId: number, change: (c: Containers) => Stack): Promise<{ result: Stack; state: Containers }> {
      return db.transaction(async (tx) => {
        if ((await lockCharacter(tx, characterId)).frozen) throw refuse();
        const out = await apply(tx, characterId, change, 'trade_offer');
        await tx.insert(tradeHeld).values({ characterId, itemKey: out.result.item, qty: out.result.qty })
          .onConflictDoUpdate({ target: [tradeHeld.characterId, tradeHeld.itemKey], set: { qty: sql`${tradeHeld.qty} + ${out.result.qty}` } });
        return out;
      });
    },

    /**
     * Brings held goods home: the ones named, or all of them. Only what is still on record comes back, so asking
     * twice cannot pay twice. `full` did not fit; with `keepFull` it stays on record, otherwise the caller has it.
     */
    async unhold(characterId: number, stacks: Stack[] | 'all', keepFull = false): Promise<{ state: Containers; full: Stack[] }> {
      return db.transaction(async (tx) => {
        await lockCharacter(tx, characterId);
        const wanted = stacks === 'all' ? [...(await held(tx, characterId))].map(([item, qty]) => ({ item, qty })) : stacks;
        if (!wanted.length) return { state: await read(tx, characterId), full: [] };
        const got = await claim(tx, characterId, wanted);
        const out = await apply(tx, characterId, (c) => fill(c, got), 'trade_return');
        if (keepFull) for (const s of out.result) await tx.insert(tradeHeld).values({ characterId, itemKey: s.item, qty: s.qty })
          .onConflictDoUpdate({ target: [tradeHeld.characterId, tradeHeld.itemKey], set: { qty: sql`${tradeHeld.qty} + ${s.qty}` } });
        return { state: out.state, full: out.result };
      });
    },

    /** Finishes a trade: each side gets the other's offer, all in one transaction or not at all. */
    async swapHeld(a: number, b: number, offerA: Stack[], offerB: Stack[]) {
      return db.transaction(async (tx) => {
        for (const id of [a, b].sort((x, y) => x - y)) if ((await lockCharacter(tx, id)).frozen) throw new ItemError('frozen', 'That trade cannot go ahead.');
        for (const [id, offer] of [[a, offerA], [b, offerB]] as const) {
          const got = await claim(tx, id, offer);
          if (offer.some((s) => got.find((g) => g.item === s.item)?.qty !== s.qty)) throw new ItemError('moved', 'That offer is no longer there.');
        }
        const toA = await apply(tx, a, (c) => fill(c, offerB), 'trade', { character: b });
        const toB = await apply(tx, b, (c) => fill(c, offerA), 'trade', { character: a });
        return { a: { state: toA.state, full: toA.result }, b: { state: toB.state, full: toB.result } };
      });
    },

    /** A further change inside a transaction that already holds this character's lock. */
    async changeIn(tx: Tx, characterId: number, change: (c: Containers) => void, reason = 'item') {
      await apply(tx, characterId, change, reason);
    },

    async isFrozen(characterId: number, tx?: Tx) {
      return (await (tx ?? db).select({ f: characters.frozen }).from(characters).where(eq(characters.id, characterId)))[0]?.f ?? false;
    },

    async load(characterId: number) {
      return read(db, characterId);
    },

    /** `within` runs in the same transaction, for goods leaving the pack for somewhere else in the database. */
    async mutate<T>(characterId: number, change: (c: Containers, xp: Record<string, number>) => T, reason = 'item', within?: (tx: Tx) => Promise<unknown>, other?: With): Promise<{ result: T; state: Containers }> {
      return db.transaction(async (tx) => {
        const { frozen } = await lockCharacter(tx, characterId);
        if (frozen && LEAVES.has(reason)) throw refuse();
        const out = await apply(tx, characterId, change, reason, other);
        await within?.(tx);
        return out;
      });
    },

    /**
     * One change across two characters' goods, all or nothing. The rows are locked in id order, so two such
     * changes can never wait on each other.
     */
    async mutatePair<T>(a: number, b: number, change: (ca: Containers, cb: Containers) => T, reason = 'item', within?: (tx: Tx) => Promise<unknown>): Promise<{ result: T; a: Containers; b: Containers }> {
      if (a === b) throw new Error('mutatePair needs two characters');
      return db.transaction(async (tx) => {
        for (const id of [a, b].sort((x, y) => x - y)) if ((await lockCharacter(tx, id)).frozen) throw refuse();
        const theirs = clone(await read(tx, b));
        const mine = await apply(tx, a, (c) => change(c, theirs), reason, { character: b });
        const other = await apply(tx, b, (c) => void Object.assign(c, theirs), reason, { character: a });
        await within?.(tx);
        return { result: mine.result, a: mine.state, b: other.state };
      });
    },

    async addXp(characterId: number, skill: string, gained: number, tx?: Tx) {
      // Upsert, so characters made before a skill existed pick it up the first time they train it.
      const g = Math.min(Math.floor(gained), 50_000_000);
      // Every hit and every gather lands here, so outside a transaction the query text is built once and reused.
      const [row] = tx
        ? await upsertXp(tx, characterId, skill, g, g)
        : await (xpQuery ??= upsertXp(db, sql.placeholder('characterId'), sql.placeholder('skill'), sql.placeholder('xp'), sql.placeholder('add')).prepare('add_xp'))
          .execute({ characterId, skill, xp: g, add: g });
      return row?.xp ?? 0;
    },

    /** Staff only: puts a skill at exactly this much, up or down. */
    async setXp(characterId: number, skill: string, xp: number) {
      const to = Math.max(0, Math.min(Math.floor(xp), 50_000_000));
      await db.insert(characterSkills).values({ characterId, skill, xp: to })
        .onConflictDoUpdate({ target: [characterSkills.characterId, characterSkills.skill], set: { xp: to } });
      return to;
    },

    async xp(characterId: number) {
      return readXp(db, characterId);
    },
  };
  return service;
}
export type ItemService = ReturnType<typeof createItemService>;
export { EQUIP_SLOTS };
