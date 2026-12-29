import { and, eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { characterDeeds } from '../db/schema.js';

export interface DeedRow { deed: string; step: number; base: number; done: boolean }
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Where each character is in each deed. `tx` lets a hand-over and the step it finishes be saved together. */
export interface DeedService {
  load(characterId: number): Promise<DeedRow[]>;
  save(characterId: number, row: DeedRow, tx?: Tx): Promise<void>;
  /** Staff only: forgets a deed, so it can be taken up from the start. */
  remove(characterId: number, deed: string, tx?: Tx): Promise<void>;
}

export function createDeedService(db: Db): DeedService {
  return {
    async load(characterId) {
      const rows = await db.select().from(characterDeeds).where(eq(characterDeeds.characterId, characterId));
      return rows.map((r) => ({ deed: r.deed, step: r.step, base: r.base, done: r.done }));
    },
    async save(characterId, row, tx) {
      const set = { step: row.step, base: row.base, done: row.done, completedAt: row.done ? new Date() : null };
      await (tx ?? db).insert(characterDeeds).values({ characterId, deed: row.deed, ...set })
        .onConflictDoUpdate({ target: [characterDeeds.characterId, characterDeeds.deed], set });
    },
    async remove(characterId, deed, tx) {
      await (tx ?? db).delete(characterDeeds).where(and(eq(characterDeeds.characterId, characterId), eq(characterDeeds.deed, deed)));
    },
  };
}

/** In-memory stand-in with the same contract, used by tests and offline tooling. */
export function createMemoryDeeds(): DeedService {
  const all = new Map<number, Map<string, DeedRow>>();
  return {
    async load(characterId) {
      return [...(all.get(characterId)?.values() ?? [])].map((r) => ({ ...r }));
    },
    async save(characterId, row) {
      let mine = all.get(characterId);
      if (!mine) all.set(characterId, (mine = new Map()));
      mine.set(row.deed, { ...row });
    },
    async remove(characterId, deed) {
      all.get(characterId)?.delete(deed);
    },
  };
}
