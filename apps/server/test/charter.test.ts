/** The Wyrdmere Charter: who holds it, what it covers and what everyone keeps. */
import { afterAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { deedOpen, itemOpen, levelsOpen, loadGameData } from '@hollowmere/game-data';
import { xpForLevel, type CharterKept } from '@hollowmere/shared';
import { createDb } from '../src/db/client.js';
import { accountCharter, accounts, characterDeeds, characters, characterSkills, charterLaunch, itemSlots } from '../src/db/schema.js';
import { createCharterService, openCharter } from '../src/engine/charter.js';

const data = loadGameData();
const { db, close } = createDb(process.env.DATABASE_URL!);
const charter = createCharterService(db);
afterAll(() => close());

let n = 0;
async function account(levels: Record<string, number> = {}, held: string[] = [], deeds: string[] = []) {
  const tag = `c${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: 1, y: 1, hitpoints: 10 }).returning();
  for (const [skill, level] of Object.entries(levels)) await db.insert(characterSkills).values({ characterId: c!.id, skill, xp: xpForLevel(level) });
  for (const [slot, itemKey] of held.entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'bank', slot, itemKey, qty: 1 });
  for (const deed of deeds) await db.insert(characterDeeds).values({ characterId: c!.id, deed, done: true });
  return a!.id;
}
const item = (key: string) => data.itemMap.get(key)!;

describe('the Charter', () => {
  it('adds days once for each payment, on top of time already paid', async () => {
    const id = await account();
    const tag = `t${id}`;
    expect((await charter.of(id)).until).toBe(0);
    expect(await charter.grant(id, 30, 'payment', tag)).toBe(true);
    expect(await charter.grant(id, 30, 'payment', tag)).toBe(false);
    const once = (await charter.of(id)).until;
    await charter.grant(id, 14, 'writ', `${tag}b`);
    expect((await charter.of(id)).until - once).toBe(14 * 86_400_000);
    await expect(charter.grant(id, 0, 'staff', `${tag}c`)).rejects.toThrow();
  });

  it('two grants at the same moment both count', async () => {
    const id = await account();
    const start = Date.now();
    await Promise.all([charter.grant(id, 30, 'payment', `p${id}a`), charter.grant(id, 30, 'payment', `p${id}b`)]);
    expect((await charter.of(id)).until).toBeGreaterThanOrEqual(start + 60 * 86_400_000);
  });

  it('gives a Wayfarer everything to level 75 and the errands to E40', () => {
    const free = { until: 0, kept: null }, paid = { until: Date.now() + 60_000, kept: null };
    expect(levelsOpen(free, [{ skill: 'mining', level: 75 }])).toBe(true);
    expect(levelsOpen(free, [{ skill: 'mining', level: 76 }])).toBe(false);
    expect(itemOpen(free, item('voidalloy_platebody'))).toBe(true);
    for (const key of ['riftfang_whip', 'sun_relicblade', 'sun_forged_helm', 'chronicle_cape']) {
      expect(itemOpen(free, item(key)), key).toBe(false);
      expect(itemOpen(paid, item(key)), key).toBe(true);
    }
    expect([deedOpen(free, 'E40'), deedOpen(free, 'E41'), deedOpen(free, 'T01'), deedOpen(free, 'S20')]).toEqual([true, false, false, false]);
    // Renown a Wayfarer can reach still clears the 10-Renown trade gate
    expect(data.deeds.filter((q) => deedOpen(free, q.id)).length).toBeGreaterThanOrEqual(10);
    expect(deedOpen(paid, 'S20')).toBe(true);
    expect(deedOpen({ until: Date.now() - 1, kept: null }, 'T01')).toBe(false);
  });

  it('notes once, at launch, what each account had, and it stays theirs', async () => {
    const old = await account({ mining: 90, fishing: 40 }, ['riftfang_whip', 'bronze_sword'], ['E01', 'T01']);
    await db.delete(charterLaunch);
    expect(await openCharter(db, data)).toBe(true);
    const kept = (await charter.of(old)).kept as CharterKept;
    expect(kept).toEqual({ skills: { mining: 90 }, items: ['riftfang_whip'], deeds: ['T01'], kennel: 0 });
    const e = await charter.of(old);
    expect(levelsOpen(e, [{ skill: 'mining', level: 90 }])).toBe(true);
    expect(levelsOpen(e, [{ skill: 'mining', level: 91 }])).toBe(false);
    expect(itemOpen(e, item('riftfang_whip'))).toBe(true);
    expect(deedOpen(e, 'T01')).toBe(true);
    // a second start notes nothing new, and someone who joins later has nothing kept
    const late = await account({ mining: 90 });
    expect(await openCharter(db, data)).toBe(false);
    expect((await charter.of(late)).kept).toBe(null);
    // paying afterwards does not disturb what was noted
    await charter.grant(old, 30, 'payment', `old${old}`);
    expect((await charter.of(old)).kept).toEqual(kept);
    await db.delete(accountCharter).where(eq(accountCharter.accountId, old));
  });
});
