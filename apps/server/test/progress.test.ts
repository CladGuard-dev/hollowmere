import { afterAll, describe, expect, it } from 'vitest';
import { createDb } from '../src/db/client.js';
import { accounts, characters } from '../src/db/schema.js';
import { createProgressService } from '../src/engine/progress.js';

const { db, close } = createDb(process.env.DATABASE_URL!);
const progress = createProgressService(db);
afterAll(() => close());

let n = 0;
async function newCharacter() {
  const tag = `p${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: 1, y: 1 }).returning();
  return c!.id;
}

describe('progress service', () => {
  it('accumulates counters and reads them back', async () => {
    const id = await newCharacter();
    expect(await progress.addCounter(id, 'kills', 3)).toBe(3);
    expect(await progress.addCounter(id, 'kills', 2)).toBe(5);
    expect(await progress.addCounter(id, 'renown', 2)).toBe(2);
    const counters = await progress.loadCounters(id);
    expect(counters.get('kills')).toBe(5);
    expect(counters.get('renown')).toBe(2);
    expect(counters.get('never')).toBeUndefined();
  });
  it('unlocks an achievement once only, so rewards cannot be paid twice', async () => {
    const id = await newCharacter();
    expect(await progress.unlock(id, 'first_kill')).toBe(true);
    expect(await progress.unlock(id, 'first_kill')).toBe(false);
    expect(await progress.unlock(id, 'first_log')).toBe(true);
    const unlocked = await progress.loadAchievements(id);
    expect([...unlocked].sort()).toEqual(['first_kill', 'first_log']);
  });
  it('keeps characters apart', async () => {
    const a = await newCharacter();
    const b = await newCharacter();
    await progress.addCounter(a, 'kills', 7);
    expect((await progress.loadCounters(b)).get('kills')).toBeUndefined();
    expect(await progress.unlock(b, 'first_kill')).toBe(true);
  });
});
