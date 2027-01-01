import { and, eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { characterPatches } from '../db/schema.js';

export interface PatchRow { patch: number; crop: string; plantedAt: number; readyAt: number }

/** Per-character farming patches: what is growing where, and when it is ready. */
export interface FarmingService {
  all(characterId: number): Promise<PatchRow[]>;
  plant(characterId: number, patch: number, crop: string, plantedAt: number, readyAt: number): Promise<void>;
  /** Atomically remove a patch row and return it (null when it was already gone), so a harvest can only ever be claimed once. */
  claim(characterId: number, patch: number): Promise<PatchRow | null>;
  /** Carry a growing crop to another patch: for when the patch it was planted in has been moved. */
  move(characterId: number, from: number, to: number): Promise<void>;
}

export function createFarmingService(db: Db): FarmingService {
  return {
    async all(characterId) {
      const rows = await db.select().from(characterPatches).where(eq(characterPatches.characterId, characterId));
      return rows.map((r) => ({ patch: r.patch, crop: r.crop, plantedAt: r.plantedAt.getTime(), readyAt: r.readyAt.getTime() }));
    },
    async plant(characterId, patch, crop, plantedAt, readyAt) {
      await db.insert(characterPatches)
        .values({ characterId, patch, crop, plantedAt: new Date(plantedAt), readyAt: new Date(readyAt) })
        .onConflictDoUpdate({ target: [characterPatches.characterId, characterPatches.patch], set: { crop, plantedAt: new Date(plantedAt), readyAt: new Date(readyAt) } });
    },
    async claim(characterId, patch) {
      const gone = await db.delete(characterPatches).where(and(eq(characterPatches.characterId, characterId), eq(characterPatches.patch, patch))).returning();
      const r = gone[0];
      return r ? { patch: r.patch, crop: r.crop, plantedAt: r.plantedAt.getTime(), readyAt: r.readyAt.getTime() } : null;
    },
    async move(characterId, from, to) {
      await db.update(characterPatches).set({ patch: to }).where(and(eq(characterPatches.characterId, characterId), eq(characterPatches.patch, from)));
    },
  };
}

/** In-memory stand-in with the same contract, used by tests and offline tooling. */
export function createMemoryFarming(): FarmingService {
  const rows = new Map<string, PatchRow>();
  const key = (c: number, p: number) => `${c}:${p}`;
  return {
    async all(characterId) {
      return [...rows.values()].filter((r) => rows.get(key(characterId, r.patch)) === r);
    },
    async plant(characterId, patch, crop, plantedAt, readyAt) {
      rows.set(key(characterId, patch), { patch, crop, plantedAt, readyAt });
    },
    async claim(characterId, patch) {
      const r = rows.get(key(characterId, patch));
      if (!r) return null;
      rows.delete(key(characterId, patch));
      return r;
    },
    async move(characterId, from, to) {
      const r = rows.get(key(characterId, from));
      if (!r) return;
      rows.delete(key(characterId, from));
      rows.set(key(characterId, to), { ...r, patch: to });
    },
  };
}
