import { and, desc, eq, inArray } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { characterTaleFacts, characterTales } from '../db/schema.js';

/** Something that happened to a character and has not been written up yet. */
export interface Fact { kind: string; subject: string }
export interface Page { id: number; body: string; ai: boolean; at: number }

export interface TaleStore {
  /** Noted once until a page uses it. */
  note(characterId: number, fact: Fact): Promise<void>;
  /** Oldest first. */
  pending(characterId: number): Promise<Fact[]>;
  /** Newest first. */
  pages(characterId: number, limit: number): Promise<Page[]>;
  /** Saves the page and forgets the facts it was made from, together. */
  add(characterId: number, body: string, ai: boolean, used: Fact[]): Promise<void>;
}

export function createTaleStore(db: Db): TaleStore {
  const f = characterTaleFacts, t = characterTales;
  return {
    async note(characterId, fact) {
      await db.insert(f).values({ characterId, ...fact }).onConflictDoNothing();
    },
    async pending(characterId) {
      return db.select({ kind: f.kind, subject: f.subject }).from(f).where(eq(f.characterId, characterId)).orderBy(f.at);
    },
    async pages(characterId, limit) {
      const rows = await db.select().from(t).where(eq(t.characterId, characterId)).orderBy(desc(t.id)).limit(limit);
      return rows.map((r) => ({ id: r.id, body: r.body, ai: r.ai, at: r.createdAt.getTime() }));
    },
    async add(characterId, body, ai, used) {
      await db.transaction(async (tx) => {
        await tx.insert(t).values({ characterId, body, ai });
        for (const kind of new Set(used.map((u) => u.kind))) {
          await tx.delete(f).where(and(eq(f.characterId, characterId), eq(f.kind, kind), inArray(f.subject, used.filter((u) => u.kind === kind).map((u) => u.subject))));
        }
      });
    },
  };
}

/** In-memory stand-in with the same contract, used by tests and offline tooling. */
export function createMemoryTales(): TaleStore {
  const facts = new Map<number, Fact[]>(), written = new Map<number, Page[]>();
  let id = 0;
  return {
    async note(c, fact) {
      const list = facts.get(c) ?? [];
      if (!list.some((x) => x.kind === fact.kind && x.subject === fact.subject)) facts.set(c, [...list, { ...fact }]);
    },
    async pending(c) { return [...(facts.get(c) ?? [])]; },
    async pages(c, limit) { return [...(written.get(c) ?? [])].reverse().slice(0, limit); },
    async add(c, body, ai, used) {
      written.set(c, [...(written.get(c) ?? []), { id: ++id, body, ai, at: Date.now() }]);
      facts.set(c, (facts.get(c) ?? []).filter((x) => !used.some((u) => u.kind === x.kind && u.subject === x.subject)));
    },
  };
}
