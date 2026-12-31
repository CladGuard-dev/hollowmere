/** The Ember Hour: what it boosts and by how much, the newcomer's gift, the hub beats and the off switch. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, emberStatus, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { World } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characterSkills, characters } from '../src/db/schema.js';
import { createDeedService } from '../src/engine/deeds.js';
import { EMBER_HUB, KindledWatchScheduler } from '../src/engine/ember.js';
import { GameEngine } from '../src/engine/engine.js';
import { WorldEvents } from '../src/engine/events.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createProgressService } from '../src/engine/progress.js';
import { createStandingService, openGate } from '../src/engine/standing.js';
import { createItemService } from '../src/items/service.js';
import * as L from '../src/items/logic.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
let engine: GameEngine;
let gp: Gameplay;
let ember: KindledWatchScheduler;
const made = new Map<number, number>();
// a winter's day, so that UK time is UTC
const DAY = '2026-12-30T';
let clock = Date.parse(`${DAY}12:00:00Z`);
const at = (hhmm: string) => (clock = Date.parse(`${DAY}${hhmm}:00Z`));

beforeAll(async () => {
  await openGate(db);
  engine = new GameEngine(world, createPersistence(db), { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => 0.01, undefined, createProgressService(db), undefined, undefined, undefined, undefined, undefined, undefined, createDeedService(db), createStandingService(db));
  engine.hooks = gp;
  gp.living.now = () => clock;
  let saved = {};
  gp.events = new WorldEvents(engine, gp, data, { load: async () => saved, save: async (s) => void (saved = s) }, () => clock);
  ember = new KindledWatchScheduler(engine, gp, async (id) => made.get(id) ?? null, () => 0.01, () => clock);
  gp.ember = ember;
});
afterAll(async () => { await gp.idle(); await close(); });

const settle = async () => { await gp.idle(); await new Promise((r) => setTimeout(r, 120)); await gp.idle(); };
let n = 0;
async function someone(ageDays: number) {
  const tag = `e${Date.now().toString(36).slice(-6)}${n++}`;
  const at = { x: 1280, y: 1190 };
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 10 }).returning();
  await db.insert(characterSkills).values(data.skills.map((s) => ({ characterId: c!.id, skill: s.id, xp: xpForLevel(s.id === 'hitpoints' ? 10 : 1) })));
  made.set(a!.id, clock - ageDays * 86_400_000);
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, 10, 'wayfarer');
  await settle();
  const d = gp.data.get(a!.id)!;
  const earn = async (skill: string, amount: number) => {
    const before = d.xp[skill] ?? 0;
    await gp.queue(p, d, () => gp.earnXp(p, d, skill, amount));
    return (d.xp[skill] ?? 0) - before;
  };
  const packet = () => got.filter((x): x is Extract<ServerPacket, { t: 'ember' }> => x.t === 'ember').at(-1)!;
  const said = (re: RegExp) => got.some((x) => x.t === 'msg' && re.test(x.text));
  return { p, d, earn, packet, said, has: (item: string) => L.countOf(d.inv, item) };
}

describe('outside the window', () => {
  it('boosts nothing and gives nothing', async () => {
    at('12:00');
    const a = await someone(1);
    expect(await a.earn('mining', 100)).toBe(100);
    expect(a.has('festival_lantern')).toBe(0);
    expect(ember.dropChance('sigil_blank', 0.1)).toBe(0.1);
    expect(ember.crucibleTimes()).toBe(1);
    expect(a.packet()).toMatchObject({ on: true, active: false, startsIn: 4 * 3600 });
  });
});

describe('inside the window', () => {
  it('pays 1.3 times the XP, and a newcomer 1.15 on top of that', async () => {
    at('16:05');
    const old = await someone(30), fresh = await someone(1);
    expect(await old.earn('mining', 100)).toBe(130);
    expect(await fresh.earn('mining', 100)).toBe(149); // 149.5, the half carried to the next
    expect(await fresh.earn('mining', 100)).toBe(150);
  });
  it('does not stack with the owner\'s double XP', async () => {
    at('16:05');
    const a = await someone(1);
    await gp.events!.run({ do: 'boost', kind: 'xp', minutes: 10 });
    expect(await a.earn('mining', 100)).toBe(200);
    await gp.events!.run({ do: 'boost', kind: 'xp', minutes: 0 });
  });
  it('lifts the makings but no rare gear or key', () => {
    at('16:05');
    expect(ember.dropChance('sigil_blank', 0.1)).toBeCloseTo(0.12);
    for (const item of ['void_shard', 'sanctum_key', 'riftfang_shard', 'coins']) expect(ember.dropChance(item, 0.1)).toBe(0.1);
    for (const item of ['ash_logs', 'gloomstone_ore', 'herb_nettle']) expect(ember.extraGather(item)).toBe(true);
    expect(ember.extraGather('tin_ore')).toBe(false);
  });
  it('gives a new account its lantern and wick once', async () => {
    at('16:05');
    const fresh = await someone(1), old = await someone(30);
    expect([fresh.has('festival_lantern'), fresh.has('soul_wick')]).toEqual([1, 1]);
    expect(old.has('festival_lantern')).toBe(0);
    await gp.queue(fresh.p, fresh.d, async () => { fresh.d.inv = (await items.mutate(fresh.d.characterId, (c) => L.removeFromInventory(c, 'soul_wick', 1), 'item')).state; });
    await ember.join(fresh.p, fresh.d);
    await settle();
    expect(fresh.has('soul_wick')).toBe(0);
    for (const item of ['festival_lantern', 'soul_wick']) expect(data.itemMap.get(item)).toMatchObject({ tradeable: false, value: 0 });
  });
  it('holds each hub beat once, with few players online', async () => {
    at('16:30');
    const a = await someone(30);
    await ember.tick();
    expect(a.packet().call).toMatch(/Timber Rush/);
    expect(gp.living.rushIn(EMBER_HUB)).toBeTruthy();
    const count = () => [...gp.combat.monsters.values()].filter((m) => m.def.key.startsWith('patrol_')).length;
    at('17:30');
    await ember.tick();
    expect(gp.living.onAlert(EMBER_HUB)).toBe(true);
    const raiders = count();
    expect(raiders).toBe(3);
    await ember.tick();
    expect(count()).toBe(raiders);
  });
});

describe('the off switch', () => {
  it('stops every boost at once, and survives a restart of the events', async () => {
    at('16:05');
    const a = await someone(30);
    await gp.events!.run({ do: 'ember', on: false });
    expect(await a.earn('mining', 100)).toBe(100);
    await ember.tick();
    expect(a.packet()).toMatchObject({ on: false, active: false });
    await gp.events!.start();
    expect(ember.active).toBe(false);
    await gp.events!.run({ do: 'ember', on: true });
    expect(ember.active).toBe(true);
    expect(emberStatus(clock).isActive).toBe(true);
  });
});
