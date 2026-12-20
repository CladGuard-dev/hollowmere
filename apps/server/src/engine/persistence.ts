import { eq, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { characters } from '../db/schema.js';
import type { Persistence } from './engine.js';

export function createPersistence(db: Db): Persistence & { load(accountId: number): Promise<{ id: number; name: string; x: number; y: number; energy: number } | null> } {
  return {
    async load(accountId) {
      const c = await db.query.characters.findFirst({ where: eq(characters.accountId, accountId) });
      return c ? { id: c.accountId, name: c.name, x: c.x, y: c.y, energy: c.runEnergy } : null;
    },
    async save(p) {
      await db.update(characters).set({ x: p.x, y: p.y, runEnergy: p.energy, version: sql`${characters.version} + 1`, updatedAt: new Date() }).where(eq(characters.accountId, p.id));
    },
  };
}
