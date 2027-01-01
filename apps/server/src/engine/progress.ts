import { eq, sql, type Placeholder } from 'drizzle-orm';
import type { Db, Tx } from '../db/client.js';
import { characterAchievements, characterCounters } from '../db/schema.js';

/**
 * Server-kept progress: lifetime counters (kills, logs, fires, renown, settlements seen)
 * and unlocked achievements, so quest and achievement rewards are granted by the server
 * and survive relogs instead of living in the client's local save.
 */
export function createProgressService(db: Db) {
  const upsertCounter = (on: Pick<Db, 'insert'>, characterId: number | Placeholder, key: string | Placeholder, value: number | Placeholder, n: number | Placeholder) =>
    on.insert(characterCounters).values({ characterId, key, value })
      .onConflictDoUpdate({ target: [characterCounters.characterId, characterCounters.key], set: { value: sql`least(${characterCounters.value} + ${n}, 2000000000)` } })
      .returning({ value: characterCounters.value });
  // Built once and reused: kills, logs and catches all count through here.
  let counterQuery: { execute(values: Record<string, unknown>): Promise<{ value: number }[]> } | undefined;
  return {
    async loadCounters(characterId: number): Promise<Map<string, number>> {
      const rows = await db.select().from(characterCounters).where(eq(characterCounters.characterId, characterId));
      return new Map(rows.map((r) => [r.key, r.value]));
    },
    /** Adds `n` to a counter and returns the new total. */
    async addCounter(characterId: number, key: string, n: number, tx?: Tx): Promise<number> {
      // Spending (n below 0) must not offer the database a negative row first: it refuses one before it ever adds up.
      const value = Math.max(0, n);
      const [row] = tx
        ? await upsertCounter(tx, characterId, key, value, n)
        : await (counterQuery ??= upsertCounter(db, sql.placeholder('characterId'), sql.placeholder('key'), sql.placeholder('value'), sql.placeholder('n')).prepare('add_counter'))
          .execute({ characterId, key, value, n });
      return row?.value ?? n;
    },
    async loadAchievements(characterId: number): Promise<Set<string>> {
      const rows = await db.select().from(characterAchievements).where(eq(characterAchievements.characterId, characterId));
      return new Set(rows.map((r) => r.key));
    },
    /** Records an unlock. Returns true only the first time, so rewards are paid once. */
    async unlock(characterId: number, key: string, tx?: Tx): Promise<boolean> {
      const rows = await (tx ?? db).insert(characterAchievements).values({ characterId, key }).onConflictDoNothing().returning({ key: characterAchievements.key });
      return rows.length > 0;
    },
  };
}
export type ProgressService = ReturnType<typeof createProgressService>;

/** In-memory stand-in (tests and any embedder without a database). State lasts for the process only. */
export function createMemoryProgress(): ProgressService {
  const counters = new Map<string, Map<string, number>>();
  const unlocked = new Map<string, Set<string>>();
  const forChar = <K, V>(m: Map<string, Map<string, V>>, id: number) => {
    let inner = m.get(String(id));
    if (!inner) m.set(String(id), (inner = new Map()));
    return inner;
  };
  return {
    async loadCounters(characterId) {
      return new Map(forChar(counters, characterId));
    },
    async addCounter(characterId, key, n) {
      const inner = forChar(counters, characterId);
      const v = Math.min((inner.get(key) ?? 0) + n, 2_000_000_000);
      inner.set(key, v);
      return v;
    },
    async loadAchievements(characterId) {
      let s = unlocked.get(String(characterId));
      if (!s) unlocked.set(String(characterId), (s = new Set()));
      return new Set(s);
    },
    async unlock(characterId, key) {
      let s = unlocked.get(String(characterId));
      if (!s) unlocked.set(String(characterId), (s = new Set()));
      if (s.has(key)) return false;
      s.add(key);
      return true;
    },
  };
}
