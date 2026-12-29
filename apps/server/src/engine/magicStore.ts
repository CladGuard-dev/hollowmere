import { eq } from 'drizzle-orm';
import type { Db, Tx } from '../db/client.js';
import { characterMagic } from '../db/schema.js';

export interface MagicRow {
  spell: number;
  /** Null means full. */
  focus: number | null;
  sigils: string[];
  wick: string | null;
  wickTicks: number;
  vial: string | null;
  vialTicks: number;
  homeReadyAt: Date | null;
}
export const freshMagic = (): MagicRow => ({ spell: 0, focus: null, sigils: [], wick: null, wickTicks: 0, vial: null, vialTicks: 0, homeReadyAt: null });

export interface MagicStore {
  load(characterId: number): Promise<MagicRow>;
  save(characterId: number, row: MagicRow, tx?: Tx): Promise<void>;
}
export function createMemoryMagic(): MagicStore {
  const rows = new Map<number, MagicRow>();
  return {
    async load(id) { return structuredClone(rows.get(id) ?? freshMagic()); },
    async save(id, row) { rows.set(id, structuredClone(row)); },
  };
}
export function createMagicStore(db: Db): MagicStore {
  return {
    async load(characterId) {
      const [row] = await db.select().from(characterMagic).where(eq(characterMagic.characterId, characterId));
      if (!row) return freshMagic();
      const { characterId: _, ...rest } = row;
      return rest;
    },
    async save(characterId, row, tx) {
      await (tx ?? db).insert(characterMagic).values({ characterId, ...row }).onConflictDoUpdate({ target: characterMagic.characterId, set: row });
    },
  };
}
