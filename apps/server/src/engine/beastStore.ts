import { eq } from 'drizzle-orm';
import type { Db, Tx } from '../db/client.js';
import { characterBeasts } from '../db/schema.js';

export interface OwnedBeast { id: number; s: string }
export interface BeastRow {
  nextId: number;
  list: OwnedBeast[];
  /** The id of the beast chosen to ride, and of the one following. */
  mount: number | null;
  companion: number | null;
  stamina: number;
  /** Whether a Pack Retriever fetches. */
  fetch: boolean;
  /** The warband: the kinds chosen, and whether the trial for a fourth place is passed (warband/). */
  warband?: string[];
  trial?: boolean;
}
export const freshBeasts = (): BeastRow => ({ nextId: 1, list: [], mount: null, companion: null, stamina: 100, fetch: true });

/** `tx` is the item change a roster change rides in, so that a beast and its crate can never both exist. */
export interface BeastStore {
  load(characterId: number, tx?: Tx): Promise<BeastRow>;
  save(characterId: number, row: BeastRow, tx?: Tx): Promise<void>;
}
export function createMemoryBeasts(): BeastStore {
  const rows = new Map<number, BeastRow>();
  return {
    async load(id) { return structuredClone(rows.get(id) ?? freshBeasts()); },
    async save(id, row) { rows.set(id, structuredClone(row)); },
  };
}
export function createBeastStore(db: Db): BeastStore {
  return {
    async load(characterId, tx) {
      const [r] = await (tx ?? db).select().from(characterBeasts).where(eq(characterBeasts.characterId, characterId));
      return { ...freshBeasts(), ...(r?.data as Partial<BeastRow> | undefined) };
    },
    async save(characterId, row, tx) {
      const data = { ...row };
      await (tx ?? db).insert(characterBeasts).values({ characterId, data }).onConflictDoUpdate({ target: characterBeasts.characterId, set: { data } });
    },
  };
}
