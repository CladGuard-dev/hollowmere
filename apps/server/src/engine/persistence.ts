import { and, eq, sql } from 'drizzle-orm';
import type { AccountMode, Look } from '@hollowmere/shared';
import { WORLD_VERSION } from '@hollowmere/world';
import type { Db } from '../db/client.js';
import { characterPatches, characters, itemSlots, phantomVault } from '../db/schema.js';
import { bringHome } from '../crucible/store.js';
import type { Persistence } from './engine.js';

/** What moving a character from an old map needs: where to put them, and which seed grows each crop. */
export interface LandShift { spawn: { x: number; y: number }; crops: ReadonlyMap<string, { seed: string }>; stuck?: (x: number, y: number) => boolean }

/** The oldest map whose saved positions and farm patches still hold on this one. */
const KEPT_SINCE = 2;

export function createPersistence(db: Db, shift?: LandShift): Persistence & { load(accountId: number): Promise<{ id: number; characterId: number; name: string; x: number; y: number; energy: number; hp: number; mode: AccountMode; appearance: Look | null } | null>; emberOut(characterId: number): Promise<void>; saveAppearance(characterId: number, look: Look): Promise<void>; takeLandShift(characterId: number): boolean } {
  const shifted = new Set<number>();
  /**
   * A character saved on an earlier map: their position and farm patches mean nothing on this one. In one
   * transaction, with the row locked so it can happen only once, put them at the spawn, clear their
   * patches and bank one seed for every crop that was growing.
   */
  async function relocate(characterId: number, to: LandShift) {
    return db.transaction(async (tx) => {
      const [c] = await tx.select({ v: characters.worldVersion, x: characters.x, y: characters.y }).from(characters).where(eq(characters.id, characterId)).for('update');
      if (!c || c.v === WORLD_VERSION) return false;
      // From version 2 on, only buildings have been added: a saved spot still means what it did, unless it is now inside one.
      if (c.v >= KEPT_SINCE) {
        const stuck = to.stuck?.(c.x, c.y) ?? false;
        await tx.update(characters).set({ ...(stuck ? { x: to.spawn.x, y: to.spawn.y } : {}), worldVersion: WORLD_VERSION, version: sql`${characters.version} + 1`, updatedAt: new Date() }).where(eq(characters.id, characterId));
        return false;
      }
      const crops = await tx.delete(characterPatches).where(eq(characterPatches.characterId, characterId)).returning();
      const seeds = new Map<string, number>();
      for (const row of crops) {
        const seed = to.crops.get(row.crop)?.seed;
        if (seed) seeds.set(seed, (seeds.get(seed) ?? 0) + 1);
      }
      if (seeds.size) {
        const bank = await tx.select().from(itemSlots).where(and(eq(itemSlots.characterId, characterId), eq(itemSlots.container, 'bank')));
        const used = new Set(bank.map((r) => r.slot));
        for (const [seed, qty] of seeds) {
          const stack = bank.find((r) => r.itemKey === seed);
          if (stack) {
            await tx.update(itemSlots).set({ qty: stack.qty + qty }).where(and(eq(itemSlots.characterId, characterId), eq(itemSlots.container, 'bank'), eq(itemSlots.slot, stack.slot)));
            continue;
          }
          let slot = 0;
          while (used.has(slot)) slot++;
          used.add(slot);
          await tx.insert(itemSlots).values({ characterId, container: 'bank', slot, itemKey: seed, qty });
        }
      }
      await tx.update(characters).set({ x: to.spawn.x, y: to.spawn.y, worldVersion: WORLD_VERSION, version: sql`${characters.version} + 1`, updatedAt: new Date() }).where(eq(characters.id, characterId));
      return true;
    });
  }
  return {
    /** True once, for a character that has just been moved off an old map, so they can be told. */
    takeLandShift(characterId) {
      return shifted.delete(characterId);
    },
    async load(accountId) {
      let c = await db.query.characters.findFirst({ where: eq(characters.accountId, accountId) });
      // Still written down in the Phantom Vault: the server stopped, or lost them, while they were in the Crucible.
      if (c && (await db.query.phantomVault.findFirst({ where: eq(phantomVault.characterId, c.id) }))) {
        await bringHome(db, c.id);
        c = await db.query.characters.findFirst({ where: eq(characters.accountId, accountId) });
      }
      if (c && shift && c.worldVersion !== WORLD_VERSION) {
        if (await relocate(c.id, shift)) shifted.add(c.id);
        c = await db.query.characters.findFirst({ where: eq(characters.accountId, accountId) });
      }
      return c ? { id: c.accountId, characterId: c.id, name: c.name, x: c.x, y: c.y, energy: c.runEnergy, hp: c.hitpoints, mode: c.mode, appearance: c.appearance ?? null } : null;
    },
    /** Saves a character's chosen appearance from the creation screen. */
    async saveAppearance(characterId, look) {
      await db.update(characters).set({ appearance: look, updatedAt: new Date() }).where(eq(characters.id, characterId));
    },
    /** An emberbound character died: they carry on as a wayfarer, and we remember when. */
    async emberOut(characterId) {
      await db.update(characters).set({ mode: 'wayfarer', emberOutAt: new Date() }).where(eq(characters.id, characterId));
    },
    async save(p) {
      await db.update(characters).set({ x: p.x, y: p.y, runEnergy: p.energy, ...(p.hp !== undefined ? { hitpoints: p.hp } : {}), version: sql`${characters.version} + 1`, updatedAt: new Date() }).where(eq(characters.accountId, p.id));
    },
  };
}
