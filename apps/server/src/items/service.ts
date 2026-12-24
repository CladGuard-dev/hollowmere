import { and, eq, sql } from 'drizzle-orm';
import type { GameData } from '@hollowmere/game-data';
import type { Db } from '../db/client.js';
import { characters, characterSkills, itemSlots } from '../db/schema.js';
import { audit } from '../lib/audit.js';
import { clone, emptyContainers, EQUIP_SLOTS, type Containers, type Stack } from './logic.js';

type Name = 'inventory' | 'bank' | 'equipment';
const NAMES: Name[] = ['inventory', 'bank', 'equipment'];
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

export function createItemService(db: Db, data: GameData) {
  async function read(tx: Pick<Db, 'select'>, characterId: number): Promise<Containers> {
    const c = emptyContainers();
    const rows = await tx.select().from(itemSlots).where(eq(itemSlots.characterId, characterId));
    for (const r of rows) {
      const arr = c[r.container];
      while (r.container === 'bank' && arr.length <= r.slot) arr.push(null);
      arr[r.slot] = { item: r.itemKey, qty: r.qty };
    }
    return c;
  }
  async function readXp(tx: Pick<Db, 'select'>, characterId: number) {
    const rows = await tx.select().from(characterSkills).where(eq(characterSkills.characterId, characterId));
    return Object.fromEntries(rows.map((r) => [r.skill, r.xp])) as Record<string, number>;
  }

  async function lockCharacter(tx: Tx, characterId: number) {
    const locked = await tx.select({ id: characters.id }).from(characters).where(eq(characters.id, characterId)).for('update');
    if (!locked.length) throw new Error(`character ${characterId} not found`);
  }
  /** Applies a change to one locked character and writes the difference. */
  async function apply<T>(tx: Tx, characterId: number, change: (c: Containers, xp: Record<string, number>) => T, reason: string): Promise<{ result: T; state: Containers }> {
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
    if (moved >= AUDIT_VALUE) await audit(tx, 'items.large_change', { target: String(characterId), data: { reason, value: moved } });
    await tx.update(characters).set({ version: sql`${characters.version} + 1`, updatedAt: new Date() }).where(eq(characters.id, characterId));
    return { result, state: after };
  }

  return {
    async load(characterId: number) {
      return read(db, characterId);
    },

    /** `within` runs in the same transaction, for goods leaving the pack for somewhere else in the database. */
    async mutate<T>(characterId: number, change: (c: Containers, xp: Record<string, number>) => T, reason = 'item', within?: (tx: Tx) => Promise<unknown>): Promise<{ result: T; state: Containers }> {
      return db.transaction(async (tx) => {
        await lockCharacter(tx, characterId);
        const out = await apply(tx, characterId, change, reason);
        await within?.(tx);
        return out;
      });
    },

    /**
     * One change across two characters' goods, all or nothing. The rows are locked in id order, so two such
     * changes can never wait on each other.
     */
    async mutatePair<T>(a: number, b: number, change: (ca: Containers, cb: Containers) => T, reason = 'item'): Promise<{ result: T; a: Containers; b: Containers }> {
      if (a === b) throw new Error('mutatePair needs two characters');
      return db.transaction(async (tx) => {
        for (const id of [a, b].sort((x, y) => x - y)) await lockCharacter(tx, id);
        const theirs = clone(await read(tx, b));
        const mine = await apply(tx, a, (c) => change(c, theirs), reason);
        const other = await apply(tx, b, (c) => void Object.assign(c, theirs), reason);
        return { result: mine.result, a: mine.state, b: other.state };
      });
    },

    async addXp(characterId: number, skill: string, gained: number, tx?: Tx) {
      // Upsert, so characters made before a skill existed pick it up the first time they train it.
      const g = Math.min(Math.floor(gained), 50_000_000);
      const [row] = await (tx ?? db).insert(characterSkills).values({ characterId, skill, xp: g })
        .onConflictDoUpdate({ target: [characterSkills.characterId, characterSkills.skill], set: { xp: sql`least(${characterSkills.xp} + ${g}, 50000000)` } })
        .returning({ xp: characterSkills.xp });
      return row?.xp ?? 0;
    },

    async xp(characterId: number) {
      return readXp(db, characterId);
    },
  };
}
export type ItemService = ReturnType<typeof createItemService>;
export { EQUIP_SLOTS };
