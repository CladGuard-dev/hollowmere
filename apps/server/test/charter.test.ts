/** The Wyrdmere Charter: who holds it, what it covers and what everyone keeps. */
import { afterAll, describe, expect, it } from 'vitest';
import { eq, inArray } from 'drizzle-orm';
import { deedOpen, itemOpen, levelsOpen, loadGameData } from '@hollowmere/game-data';
import { CHARTER, RUN_ENERGY_MAX, xpForLevel, type CharterKept, type ServerPacket } from '@hollowmere/shared';
import { World } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accountCharter, accounts, characterDeeds, characters, characterSkills, charterLaunch, itemSlots } from '../src/db/schema.js';
import { createCharterService, openCharter } from '../src/engine/charter.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createStandingService } from '../src/engine/standing.js';
import { createItemService } from '../src/items/service.js';

const data = loadGameData();
const { db, close } = createDb(process.env.DATABASE_URL!);
const charter = createCharterService(db);
/* high levels made here must not be left on the highscores other tests read */
const made: number[] = [];
afterAll(async () => {
  if (made.length) await db.delete(accounts).where(inArray(accounts.id, made));
  await close();
});

let n = 0;
async function account(levels: Record<string, number> = {}, held: string[] = [], deeds: string[] = []) {
  const tag = `c${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: 1, y: 1, hitpoints: 10 }).returning();
  for (const [skill, level] of Object.entries(levels)) await db.insert(characterSkills).values({ characterId: c!.id, skill, xp: xpForLevel(level) });
  for (const [slot, itemKey] of held.entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'bank', slot, itemKey, qty: 1 });
  for (const deed of deeds) await db.insert(characterDeeds).values({ characterId: c!.id, deed, done: true });
  made.push(a!.id);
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
    for (const key of ['riftfang_whip', 'celestial_crossbow', 'sun_relicblade', 'sun_forged_helm', 'chronicle_cape']) {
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

describe('the Charter in the game', () => {
  const world = new World();
  const items = createItemService(db, data);
  const store = createPersistence(db);

  /** A player in the game, with the Charter switched on or off, holding it or not. */
  async function play(opts: { on?: boolean; patron?: boolean; levels?: number; pack?: [string, number][]; worn?: string } = {}) {
    const engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
    const gp = new Gameplay(engine, items, data, () => 0.99, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, createStandingService(db));
    engine.hooks = gp;
    if (opts.on !== false) gp.charter = charter;
    const id = await account(Object.fromEntries(data.skills.map((sk) => [sk.id, opts.levels ?? 1])));
    if (opts.patron) await charter.grant(id, 30, 'staff', `play${id}`);
    const [c] = await db.select().from(characters).where(eq(characters.accountId, id));
    for (const [slot, [itemKey, qty]] of (opts.pack ?? []).entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot, itemKey, qty });
    const got: ServerPacket[] = [];
    const p = engine.join(id, c!.name, 1600, 1100, RUN_ENERGY_MAX, (pk) => void got.push(pk));
    await gp.join(p, c!.id, 10, 'wayfarer');
    await gp.idle();
    const said = (re: RegExp) => got.some((x) => x.t === 'msg' && re.test(x.text));
    const h = async (pk: object) => { gp.handle(p, { seq: 1, ...pk } as never); await new Promise((r) => setTimeout(r, 80)); await gp.idle(); };
    return { gp, p, d: gp.data.get(id)!, said, h, id, characterId: c!.id };
  }

  it('stops a Wayfarer\'s XP at the top of level 75, and not a member\'s', async () => {
    const top = xpForLevel(CHARTER.freeLevel + 1) - 1;
    const free = await play({ levels: 75 });
    await free.gp.grantXp(free.p, free.d, 'mining', 10_000_000);
    expect(free.d.xp.mining).toBe(top);
    const paid = await play({ levels: 75, patron: true });
    await paid.gp.grantXp(paid.p, paid.d, 'mining', 10_000_000);
    expect(paid.d.xp.mining).toBe(xpForLevel(75) + 10_000_000);
    const off = await play({ levels: 75, on: false });
    await off.gp.grantXp(off.p, off.d, 'mining', 10_000_000);
    expect(off.d.xp.mining).toBe(xpForLevel(75) + 10_000_000);
  });

  it('keeps Charter gear off a Wayfarer, and gives nothing for it if already worn', async () => {
    const free = await play({ levels: 99, pack: [['riftfang_whip', 1]] });
    await free.h({ t: 'item', slot: 0, action: 'equip' });
    expect(free.d.inv.equipment[0]).toBeNull();
    expect(free.said(/Charter gear/)).toBe(true);
    free.d.inv.equipment[0] = { item: 'riftfang_whip', qty: 1 };
    const bare = free.gp.combat.profile(free.p);
    const paid = await play({ levels: 99, patron: true, pack: [['riftfang_whip', 1]] });
    await paid.h({ t: 'item', slot: 0, action: 'equip' });
    expect(paid.d.inv.equipment[0]?.item).toBe('riftfang_whip');
    // the same whip in the same levels hits for a member and counts for nothing on a Wayfarer
    expect(paid.gp.combat.profile(paid.p).maxHit).toBeGreaterThan(bare.maxHit);
  });

  it('gives a lapsed member back their levels but not Charter work', async () => {
    const lapsed = await play({ levels: 90 });
    expect(lapsed.gp.reach(lapsed.d, 'mining')).toBe(75);
    expect(lapsed.gp.needs(lapsed.d, 'mining', 88)).toMatch(/Charter/);
  });

  it('gives members 1,200 bank places and everyone else 800', async () => {
    const free = await play({}), paid = await play({ patron: true });
    const cap = async (who: { characterId: number }) => (await items.mutate(who.characterId, (c) => c.bankCap ?? 800, 'test')).result;
    expect(await cap(free)).toBe(800);
    // each game points the item service at itself, so ask while this one is the latest
    paid.gp.charter = charter;
    expect(await cap(paid)).toBe(CHARTER.bankSlots.patron);
    await db.insert(itemSlots).values({ characterId: paid.characterId, container: 'bank', slot: 1199, itemKey: 'coins', qty: 1 });
  });
});
