import { eq, sql } from 'drizzle-orm';
import type { AccountMode } from '@hollowmere/shared';
import type { Db } from '../db/client.js';
import { characters } from '../db/schema.js';
import type { Persistence } from './engine.js';

export function createPersistence(db: Db): Persistence & { load(accountId: number): Promise<{ id: number; characterId: number; name: string; x: number; y: number; energy: number; hp: number; mode: AccountMode } | null>; emberOut(characterId: number): Promise<void> } {
  return {
    async load(accountId) {
      const c = await db.query.characters.findFirst({ where: eq(characters.accountId, accountId) });
      return c ? { id: c.accountId, characterId: c.id, name: c.name, x: c.x, y: c.y, energy: c.runEnergy, hp: c.hitpoints, mode: c.mode } : null;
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
