import { eq } from 'drizzle-orm';
import type { Db, Tx } from '../db/client.js';
import { characterQuests, characterTasks } from '../db/schema.js';

export interface StoryState { quest: string; step: number; base: number; done: boolean }
export interface TaskRow { slot: number; stat: string; n: number; base: number; text: string; coins: number; xp: number; skill: string; renown: number }

/** Server-side story progress and task-board slots for one character. */
export interface QuestService {
  loadStory(characterId: number): Promise<StoryState | null>;
  saveStory(characterId: number, s: StoryState, tx?: Tx): Promise<void>;
  loadTasks(characterId: number): Promise<TaskRow[]>;
  saveTask(characterId: number, t: TaskRow, tx?: Tx): Promise<void>;
}

export function createQuestService(db: Db): QuestService {
  return {
    async loadStory(characterId) {
      const [row] = await db.select().from(characterQuests).where(eq(characterQuests.characterId, characterId));
      return row ? { quest: row.quest, step: row.step, base: row.base, done: row.done } : null;
    },
    async saveStory(characterId, s, tx) {
      await (tx ?? db).insert(characterQuests).values({ characterId, ...s })
        .onConflictDoUpdate({ target: characterQuests.characterId, set: { quest: s.quest, step: s.step, base: s.base, done: s.done } });
    },
    async loadTasks(characterId) {
      const rows = await db.select().from(characterTasks).where(eq(characterTasks.characterId, characterId));
      return rows.map((r) => ({ slot: r.slot, stat: r.stat, n: r.n, base: r.base, text: r.text, coins: r.coins, xp: r.xp, skill: r.skill, renown: r.renown })).sort((a, b) => a.slot - b.slot);
    },
    async saveTask(characterId, t, tx) {
      await (tx ?? db).insert(characterTasks).values({ characterId, ...t })
        .onConflictDoUpdate({ target: [characterTasks.characterId, characterTasks.slot], set: { stat: t.stat, n: t.n, base: t.base, text: t.text, coins: t.coins, xp: t.xp, skill: t.skill, renown: t.renown } });
    },
  };
}

/** In-memory stand-in with the same contract, used by tests and offline tooling. */
export function createMemoryQuests(): QuestService {
  const story = new Map<number, StoryState>();
  const tasks = new Map<string, TaskRow>();
  return {
    async loadStory(characterId) {
      const s = story.get(characterId);
      return s ? { ...s } : null;
    },
    async saveStory(characterId, s) {
      story.set(characterId, { ...s });
    },
    async loadTasks(characterId) {
      return [...tasks.values()].filter((t) => tasks.get(`${characterId}:${t.slot}`) === t).sort((a, b) => a.slot - b.slot).map((t) => ({ ...t }));
    },
    async saveTask(characterId, t) {
      tasks.set(`${characterId}:${t.slot}`, { ...t });
    },
  };
}
