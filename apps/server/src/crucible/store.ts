/*
 * The Phantom Vault and what else the arena keeps. A player's items are never moved or copied for a match:
 * the arena holds its own loadout in memory and item_slots is not touched. The vault row only says where to
 * bring someone back to, so that bringing them back can be done twice without harm.
 */
import { eq, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { characters, crucibleSettings, itemSlots, phantomVault } from '../db/schema.js';

export interface VaultReturn { x: number; y: number; hp: number; energy: number }
export interface Vaulted extends Record<string, unknown> { returnTo: VaultReturn }

/** Puts a vaulted character back and strikes the row, in one transaction. False if there was none. */
export async function bringHome(db: Db, characterId: number): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [row] = await tx.delete(phantomVault).where(eq(phantomVault.characterId, characterId)).returning();
    if (!row) return false;
    const r = (row.snapshot as Vaulted).returnTo;
    await tx.update(characters).set({ x: r.x, y: r.y, hitpoints: r.hp, runEnergy: r.energy, version: sql`${characters.version} + 1`, updatedAt: new Date() }).where(eq(characters.id, characterId));
    return true;
  });
}

export function createCrucibleStore(db: Db) {
  return {
    /** Writes the snapshot, with every item the character has on them. Throws if it cannot be written. */
    async vault(characterId: number, snapshot: Vaulted) {
      const held = await db.select({ container: itemSlots.container, slot: itemSlots.slot, item: itemSlots.itemKey, qty: itemSlots.qty }).from(itemSlots).where(eq(itemSlots.characterId, characterId));
      const full = { ...snapshot, items: held.filter((r) => r.container !== 'bank') };
      await db.insert(phantomVault).values({ characterId, snapshot: full }).onConflictDoUpdate({ target: phantomVault.characterId, set: { snapshot: full, createdAt: new Date() } });
    },
    /** They are back and saved by the ordinary means. */
    async release(characterId: number) {
      await db.delete(phantomVault).where(eq(phantomVault.characterId, characterId));
    },
    async setting(key: string): Promise<number | null> {
      return (await db.query.crucibleSettings.findFirst({ where: eq(crucibleSettings.key, key) }))?.value ?? null;
    },
    async set(key: string, value: number) {
      await db.insert(crucibleSettings).values({ key, value }).onConflictDoUpdate({ target: crucibleSettings.key, set: { value } });
    },
  };
}
export type CrucibleStore = ReturnType<typeof createCrucibleStore>;
