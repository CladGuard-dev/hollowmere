import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { readFileSync } from 'node:fs';
import { xpForLevel } from '@hollowmere/shared';
import { MAX_RENOWN, RENOWN_BY_TIER, SkillId, UNLOCKS, deedNeeds, loadGameData, rawGoods } from '@hollowmere/game-data';
import { World, courtyardOf, inCourtyard, spawnMonsters, raiseSovereign } from '@hollowmere/world';
import { RUN_ENERGY_MAX, type ServerPacket } from '@hollowmere/shared';
import { createDb } from '../src/db/client.js';
import { accounts, characterCounters, characterDeeds, characterSkills, characters, itemSlots, renownGatePasses } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createDeedService } from '../src/engine/deeds.js';
import { createProgressService } from '../src/engine/progress.js';
import { createItemService } from '../src/items/service.js';
import { BALANCE } from '@hollowmere/shared';

// making takes time in the game (balance.ts); these tests are about what is made, not how long it takes
BALANCE.makeTicks = 0;

const data = loadGameData();
const SKILLS = SkillId.options;
const world = new World();
if (data.finale) raiseSovereign(world);
const { db, sql, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const progress = createProgressService(db);
let engine: GameEngine;
let gp: Gameplay;
let n = 0;

function boot() {
  engine = new GameEngine(world, { save: async () => {} } as never, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => 0.5, undefined, progress, undefined, undefined, undefined, undefined, undefined, undefined, createDeedService(db));
}
beforeAll(boot);
afterAll(async () => { await gp.idle(); await close(); });

/** A walkable tile beside the named person, as the world file places them. */
function beside(npc: string, home: string) {
  for (let y = 0; y < world.H; y++) for (let x = 0; x < world.W; x++) {
    const o = world.object(x, y);
    if (o?.t !== 'npc' || o.k !== npc || o.home !== home) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (world.passable(x + dx!, y + dy!)) return { x: x + dx!, y: y + dy! };
  }
  throw new Error(`no ${npc} in ${home}`);
}

async function character(skills: Partial<Record<string, number>> = {}, inv: [string, number][] = []) {
  const tag = `d${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: world.spawn.x, y: world.spawn.y, hitpoints: 10 }).returning();
  await db.insert(characterSkills).values(SKILLS.map((skill) => ({ characterId: c!.id, skill, xp: xpForLevel(skills[skill] ?? (skill === 'hitpoints' ? 10 : 1)) })));
  for (const [i, [item, qty]] of inv.entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: i, itemKey: item, qty });
  return { account: a!.id, id: c!.id, tag };
}
async function play(who: Awaited<ReturnType<typeof character>>, at: { x: number; y: number }) {
  const got: ServerPacket[] = [];
  const p = engine.join(who.account, who.tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, who.id, 10, 'wayfarer');
  await gp.idle();
  const last = <T extends ServerPacket['t']>(t: T) => got.filter((x) => x.t === t).at(-1) as Extract<ServerPacket, { t: T }> | undefined;
  const talk = async (id?: string) => { gp.handle(p, { t: 'deed', seq: 1, ...(id ? { id } : {}) }); await gp.idle(); };
  const count = async (stat: string, k: number) => { gp.bump(p, (gp as unknown as { data: Map<number, never> }).data.get(p.id)!, stat, k); await gp.idle(); await gp.idle(); };
  const go = (to: { x: number; y: number }) => engine.teleport(p.id, to.x, to.y);
  const has = (item: string) => (last('items')?.inv ?? []).filter((s) => s[1] === item).reduce((a, s) => a + s[2], 0);
  return { p, got, last, talk, count, go, has, quit: async () => { await gp.leave(p.id); engine.leave(p.id); } };
}
const counter = async (id: number, key: string) => (await db.select().from(characterCounters).where(and(eq(characterCounters.characterId, id), eq(characterCounters.key, key))))[0]?.value ?? 0;

describe('deeds and renown', () => {
  it('every built deed has a real giver, real targets and adds up', () => {
    expect(data.deeds.length).toBeGreaterThanOrEqual(5);
    expect(data.deeds.reduce((a, q) => a + RENOWN_BY_TIER[q.tier], 0)).toBeLessThanOrEqual(MAX_RENOWN);
    for (const q of data.deeds) {
      expect(() => beside(q.giver.npc, q.giver.home), q.id).not.toThrow();
      for (const s of q.steps) {
        const c = s.check;
        if (c.kind === 'talk' || c.kind === 'deliver') expect(() => beside(c.npc, c.home!), q.id).not.toThrow();
        if (c.kind === 'stat') expect(['fires', 'deposits', 'journal_reads', 'ward_sun', 'ward_shadow', 'ward_storm'].includes(c.stat) || data.recipes.some((x) => c.stat === `make_${x.key}` || c.stat === `cook_${x.output?.item}` || c.stat === `smelt_${x.output?.item}`) || data.nodes.some((x) => c.stat === `gather_${x.key}`) || data.npcs.some((x) => c.stat === `kill_${x.key}`), `${q.id} ${c.stat}`).toBe(true);
      }
    }
  });

  it('refuses a deed whose skill requirement is not met, and one asked for from far away', async () => {
    const who = await character();
    const pl = await play(who, beside('inn', 'Cinderlea'));
    await pl.talk('E02');
    expect(pl.last('deeds')?.list ?? []).toEqual([]);
    pl.go(world.spawn);
    await pl.talk('E03');
    expect(await db.select().from(characterDeeds).where(eq(characterDeeds.characterId, who.id))).toEqual([]);
    await pl.quit();
  });

  it('runs a deed from start to hand-over, pays once, and keeps Renown apart from Favour', async () => {
    const who = await character({ mining: 5 }, [['tin_ore', 2]]);
    const inn = beside('inn', 'Cinderlea');
    const pl = await play(who, inn);
    await pl.talk('E02');
    expect(pl.last('deeds')?.list).toEqual([{ id: 'E02', step: 0, c: 0, done: false }]);
    // Work done before it was taken on does not count, and a hand-over cannot jump the queue.
    await pl.count('gather_tin_rock', 3);
    expect(pl.last('deeds')?.list[0]).toMatchObject({ step: 0, c: 3 });
    await pl.talk('E02');
    expect(pl.last('deeds')?.list[0]).toMatchObject({ step: 0 });
    await pl.count('gather_tin_rock', 3);
    expect(pl.last('deeds')?.list[0]).toMatchObject({ step: 1 });
    await pl.talk('E02'); // only 2 of the 6 ore in the pack
    expect(pl.last('deeds')?.list[0]).toMatchObject({ step: 1, done: false });
    expect(pl.has('tin_ore')).toBe(2);
    await pl.quit();

    // Progress survives a relog, and the reward arrives with the hand-over.
    await db.insert(itemSlots).values([1, 2, 3, 4].map((slot) => ({ characterId: who.id, container: 'inventory' as const, slot: slot + 10, itemKey: 'tin_ore', qty: 1 })));
    const again = await play(who, inn);
    expect(again.last('deeds')?.list[0]).toMatchObject({ id: 'E02', step: 1 });
    const favour = again.last('quests')!.favour, coins = again.has('coins');
    const xp = () => again.got.filter((x) => x.t === 'xp' && x.skill === 'mining').reduce((a, x) => a + (x as { gained: number }).gained, 0);
    await again.talk('E02');
    expect(again.last('deeds')).toMatchObject({ renown: 1, list: [{ id: 'E02', done: true }] });
    expect(again.has('tin_ore')).toBe(0);
    expect(again.has('coins')).toBeGreaterThanOrEqual(coins + 60);
    expect(xp()).toBe(150); // quest files say 300, paid at half (balance.ts)
    // 150 mining xp can unlock an achievement, which pays Favour; the deed itself pays none.
    expect(again.last('quests')!.favour).toBeGreaterThanOrEqual(favour);
    await again.talk('E02');
    await again.talk('E02');
    expect(again.last('deeds')?.renown).toBe(1);
    expect(xp()).toBe(150);
    await again.quit();
  });

  it('gives no Renown to a character with old points, and keeps those as Favour', async () => {
    const who = await character();
    await progress.addCounter(who.id, 'renown', 37);
    const pl = await play(who, world.spawn);
    expect(pl.last('deeds')?.renown).toBe(0);
    expect(pl.last('quests')!.favour).toBeGreaterThanOrEqual(37);
    expect(await counter(who.id, 'renown')).toBeGreaterThanOrEqual(37);
    await pl.quit();
  });

  it('reports what the bank holds for the journal ticks', async () => {
    const who = await character();
    await db.insert(itemSlots).values({ characterId: who.id, container: 'bank', slot: 0, itemKey: 'ash_logs', qty: 7 });
    const pl = await play(who, world.spawn);
    await pl.talk();
    expect(pl.last('deeds')?.bank).toEqual([['ash_logs', 7]]);
    await pl.quit();
  });

  it('judges combat level, deed and Renown requirements', () => {
    const def = { ...data.deeds[0]!, requires: { skills: [], combat: 8, deeds: ['E03'], renown: 10 } };
    const needs = deedNeeds(def, { level: () => 1, combat: 9, renown: 3, done: () => false });
    expect(needs.map((x) => [x.kind, x.met])).toEqual([['combat', true], ['deed', false], ['renown', false]]);
  });

  it('the migration passes every account that had already played through the gate, and no one else', async () => {
    const old = await character();
    const [fresh] = await db.insert(accounts).values({ email: `none${Date.now()}@example.com`, passwordHash: 'x', displayName: `none${Date.now() % 1e6}` }).returning();
    const script = readFileSync(new URL('../drizzle/0018_deeds_and_renown.sql', import.meta.url), 'utf8');
    for (const statement of script.split('--> statement-breakpoint')) await sql.unsafe(statement);
    const ids = (await db.select().from(renownGatePasses)).map((r) => r.accountId);
    expect(ids).toContain(old.account);
    expect(ids).not.toContain(fresh!.id);
  });
});

describe('the starter courtyard for an older character', () => {
  const court = courtyardOf(world.data);
  const tapGate = async (w: Awaited<ReturnType<typeof play>>) => {
    gp.handle(w.p, { t: 'interact', seq: 1, objectId: court.gate.y * world.W + court.gate.x, option: 0 });
    engine.step(); engine.step();
    await gp.idle();
  };

  it('is by choice: nothing is paid for free, it locks nobody in and leaves their story alone', async () => {
    const who = await character({}, [['ash_logs', 3]]);
    const w = await play(who, { x: court.outside.x, y: court.outside.y });
    await w.talk();
    expect(w.last('deeds')!.renown).toBe(0);
    expect(w.last('deeds')!.list).toEqual([]);
    const story = w.last('quests')!.story!;
    await tapGate(w);
    expect(inCourtyard(court, w.p.x, w.p.y)).toBe(true);
    w.go(beside('wren', court.name));
    await w.talk('E00');
    expect(w.last('deeds')!.list).toEqual([{ id: 'E00', step: 0, c: 0, done: false }]);
    expect(await counter(who.id, 'court_visit')).toBe(1);
    expect(w.has('ash_logs')).toBe(3);
    // Free to leave part way through, and to come back.
    w.go({ x: court.gate.x, y: court.gate.y + 1 });
    await tapGate(w);
    expect(inCourtyard(court, w.p.x, w.p.y)).toBe(false);
    await w.quit();
    const again = await play(who, { x: court.outside.x, y: court.outside.y });
    expect(inCourtyard(court, again.p.x, again.p.y)).toBe(false);
    await again.talk();
    expect(again.last('quests')?.story ?? story).not.toHaveProperty('court');
    await again.quit();
  });

  it('pays its Renown when done, without moving the story on', async () => {
    const who = await character();
    await db.insert(characterCounters).values({ characterId: who.id, key: 'court_visit', value: 1 });
    const last = data.deedMap.get('E00')!.steps.length - 1;
    await db.insert(characterDeeds).values({ characterId: who.id, deed: 'E00', step: last, base: 0, done: false });
    const w = await play(who, beside('wren', court.name));
    await w.talk();
    const story = w.last('quests')!.story!.text;
    await w.talk('E00');
    expect(w.last('deeds')!.renown).toBe(1);
    await w.talk();
    expect(w.last('quests')!.story!.text).toBe(story);
    // Once done, the gate does not let them back in.
    w.go({ x: court.outside.x, y: court.outside.y });
    await tapGate(w);
    expect(inCourtyard(court, w.p.x, w.p.y)).toBe(false);
    await w.quit();
  });
});

describe('the short quests and what they open', () => {
  const errands = ['E01', 'E10', 'E29', 'E04', 'E14', 'E27', 'E36', 'E12', 'E22', 'E11', 'E06', 'E08', 'E09', 'E13', 'E15', 'E16', 'E17', 'E18', 'E20', 'E21', 'E24', 'E25', 'E26', 'E28', 'E30', 'E31', 'E33', 'E34', 'E37', 'E38', 'E39', 'E40', 'E19', 'E35'];
  const all = { cooking: 30, woodcutting: 25, mining: 25, crafting: 25, fletching: 20, smithing: 25, fishing: 20, firemaking: 30, farming: 30, magic: 30, attack: 30, strength: 30, defence: 30, hitpoints: 30, draughtcraft: 30 };
  const workplace = (key: string) => {
    for (let y = 0; y < world.H; y++) for (let x = 0; x < world.W; x++) if (world.object(x, y)?.t === 'works' && world.object(x, y)!.k === key) return { tile: y * world.W + x, x, y };
    throw new Error(`no ${key} in the world`);
  };
  const by = (w: { x: number; y: number }) => ({ x: w.x + 1, y: w.y });
  const tap = async (pl: Awaited<ReturnType<typeof play>>, key: string) => {
    const w = workplace(key);
    pl.go(by(w));
    gp.handle(pl.p, { t: 'interact', seq: 1, objectId: w.tile, option: 0 });
    await gp.idle(); await gp.idle();
  };
  const said = (pl: Awaited<ReturnType<typeof play>>) => (pl.got.filter((x) => x.t === 'msg').at(-1) as { text: string } | undefined)?.text ?? '';
  const finish = async (id: number, deed: string) => db.insert(characterDeeds).values({ characterId: id, deed, step: data.deedMap.get(deed)!.steps.length, base: 0, done: true });

  /** Everything a quest opens that stands somewhere; a belt tool has no place. */
  const PLACED = UNLOCKS.filter((u) => u.kind !== 'belt');

  it('every workplace stands in the world, on ground you can walk up to', () => {
    for (const u of PLACED) {
      const w = workplace(u.key);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) expect(world.passable(w.x + dx, w.y + dy), `${u.key} ${dx},${dy}`).toBe(true);
    }
    expect(spawnMonsters(world).filter((m) => m.kind === 'cellar_rat')).toHaveLength(6);
    // nobody should be killed on the way to use what they earned
    const fierce = spawnMonsters(world).filter((m) => data.npcs.find((n) => n.key === m.kind)?.aggressive);
    for (const u of PLACED) {
      const w = workplace(u.key);
      expect(fierce.filter((m) => Math.max(Math.abs(m.x - w.x), Math.abs(m.y - w.y)) <= 6).map((m) => m.kind), u.key).toEqual([]);
    }
  });

  it('each errand can be taken, worked and handed in for 1 Renown', async () => {
    for (const id of errands) {
      const def = data.deedMap.get(id)!;
      const goods = def.steps.flatMap((s) => (s.check.kind === 'deliver' ? s.check.items : []));
      const who = await character(all, goods.flatMap((g) => Array.from({ length: g.item.endsWith('_shafts') || g.item.endsWith('_thread') ? 1 : g.qty }, () => [g.item, g.item.endsWith('_shafts') || g.item.endsWith('_thread') ? g.qty : 1] as [string, number])));
      const pl = await play(who, beside(def.giver.npc, def.giver.home));
      await pl.talk(id);
      expect(pl.last('deeds')?.list, id).toMatchObject([{ id, step: 0 }]);
      for (const s of def.steps) {
        const c = s.check;
        if (c.kind === 'stat') await pl.count(c.stat, c.gte);
        else if (c.kind === 'talk' || c.kind === 'deliver') { pl.go(beside(c.npc, c.home!)); await pl.talk(id); }
      }
      expect(pl.last('deeds'), id).toMatchObject({ renown: 1, list: [{ id, done: true }] });
      await pl.quit();
    }
  });

  it('keeps every workplace shut until its quest is done', async () => {
    const who = await character({}, [['potato', 1], ['potato', 1], ['coins', 5]]);
    const pl = await play(who, world.spawn);
    for (const u of PLACED) {
      await tap(pl, u.key);
      expect(said(pl), u.key).toContain('is not yours to use');
      expect({ x: pl.p.x, y: pl.p.y }, u.key).toEqual(by(workplace(u.key)));
    }
    expect(pl.has('sourdough')).toBe(0);
    pl.go(by(workplace('hopper')));
    gp.handle(pl.p, { t: 'make', seq: 1, recipe: 'mill_loaf' });
    await gp.idle();
    expect(said(pl)).toContain('is not yours to use');
    expect(pl.has('potato')).toBe(2);
    await pl.quit();
  });

  it('grinds with the pestle anywhere, but only once its quest is done', async () => {
    const pack: [string, number][] = [['herb_marshwort', 1], ['herb_marshwort', 1], ['herb_marshwort', 1], ['glass_vial', 4]];
    const who = await character(all, pack);
    const pl = await play(who, world.spawn);
    const grind = async () => { gp.handle(pl.p, { t: 'make', seq: 1, recipe: 'grind_marshwort_draught' }); await gp.idle(); await gp.idle(); };
    await grind();
    expect(said(pl)).toContain('is not yours to use');
    expect(pl.has('herb_marshwort')).toBe(3);
    await pl.quit();
    await finish(who.id, 'E35');
    const again = await play(who, world.spawn);
    gp.handle(again.p, { t: 'make', seq: 1, recipe: 'grind_marshwort_draught' });
    await gp.idle(); await gp.idle();
    expect([again.has('marshwort_draught'), again.has('herb_marshwort'), again.has('glass_vial')]).toEqual([4, 0, 0]);
    await again.quit();
  });

  it('opens the hopper, the crock once a day, the cellar and the gap', async () => {
    const who = await character({}, [['potato', 1], ['potato', 1]]);
    for (const id of ['E01', 'E10', 'E29', 'E04']) await finish(who.id, id);
    const pl = await play(who, world.spawn);
    gp.handle(pl.p, { t: 'make', seq: 1, recipe: 'mill_loaf' });
    await gp.idle();
    expect(said(pl)).toContain('You need to be at');
    pl.go(by(workplace('hopper')));
    gp.handle(pl.p, { t: 'make', seq: 1, recipe: 'mill_loaf' });
    await gp.idle(); await gp.idle();
    expect(pl.has('millers_loaf')).toBe(1);
    await tap(pl, 'crock');
    await tap(pl, 'crock');
    expect(pl.has('sourdough')).toBe(5);
    expect(said(pl)).toContain("today's share");
    await tap(pl, 'cellar');
    expect(pl.last('bank')).toBeDefined();
    await tap(pl, 'fernwick_gap');
    const far = workplace('thistle_gap');
    expect(Math.max(Math.abs(pl.p.x - far.x), Math.abs(pl.p.y - far.y))).toBe(1);
    await pl.quit();
  });

  it('lets the East Pit anvil and the soil bed do their work once earned', async () => {
    const who = await character({}, [['tin_bar', 1], ['hammer', 1], ...Array.from({ length: 6 }, () => ['potato', 1] as [string, number])]);
    const pl = await play(who, world.spawn);
    pl.go(by(workplace('east_anvil')));
    gp.handle(pl.p, { t: 'make', seq: 1, recipe: 'forge_tin_dagger' });
    await gp.idle();
    expect(said(pl)).toContain('next to an anvil');
    await pl.quit();
    for (const id of ['E13', 'E08']) await finish(who.id, id);
    const later = await play(who, world.spawn);
    later.go(by(workplace('east_anvil')));
    gp.handle(later.p, { t: 'make', seq: 1, recipe: 'forge_tin_dagger' });
    await gp.idle(); await gp.idle();
    expect(later.has('tin_dagger')).toBe(1);
    later.go(by(workplace('soil_bed')));
    gp.handle(later.p, { t: 'make', seq: 2, recipe: 'sow_potato_seed' });
    await gp.idle(); await gp.idle();
    expect(later.has('potato_seed')).toBe(1);
    await later.quit();
  });

  it('hands out free goods once a day to an account, and a new arrival cannot sell them on', async () => {
    const who = await character({}, []);
    for (const id of ['E17', 'E24', 'E30']) await finish(who.id, id);
    const first = await play(who, world.spawn);
    for (const key of ['traps', 'bog_cut', 'clay_pit']) await tap(first, key);
    await first.quit();
    // logging out and in again gives nothing more, and an account holds only one character
    const again = await play(who, world.spawn);
    for (const key of ['traps', 'bog_cut', 'clay_pit']) await tap(again, key);
    expect([again.has('raw_pike'), again.has('iron_ore'), again.has('rough_gem')]).toEqual([3, 3, 1]);
    const [row] = await db.select().from(characters).where(eq(characters.id, who.id));
    await expect(db.insert(characters).values({ accountId: row!.accountId, name: `second${who.id}`, x: 1, y: 1 })).rejects.toThrow();
    const raw = rawGoods(data);
    for (const item of ['raw_pike', 'iron_ore', 'rough_gem']) expect(raw.has(item), item).toBe(true);
    expect(data.items.find((x) => x.key === 'sourdough')!.tradeable).toBe(false);
    await again.quit();
  });
});
