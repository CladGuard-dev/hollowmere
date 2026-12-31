import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { FORGE_GATE_HITS, FORGE_HP, RUN_ENERGY_MAX, TICK_MS, forgeMarks, forgeNeeds, type ServerPacket } from '@hollowmere/shared';
import { FORGE_YARDS, World, inForgeWar, planForgeWar } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characters, itemSlots, phantomVault } from '../src/db/schema.js';
import { GameEngine, type PlayerState } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createProgressService } from '../src/engine/progress.js';
import { createItemService } from '../src/items/service.js';
import { ForgeWar } from '../src/forgewar/forgewar.js';
import { SafeKeeping } from '../src/minigame/safekeeping.js';
import { createCrucibleStore } from '../src/crucible/store.js';
import { eq } from 'drizzle-orm';
import { T, type ForgeMatch } from '../src/forgewar/match.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const store = createPersistence(db);
const progress = createProgressService(db);
const items = createItemService(db, data);
const camp = world.data.obj.findIndex((o) => o?.t === 'npc' && o.k === 'ulla');
const CAMP = { x: camp % world.W, y: Math.floor(camp / world.W) };
const things = planForgeWar().things;
const thing = (k: string, s?: 0 | 1, n = 0) => things.filter((t) => t.k === k && (s === undefined || t.s === s))[n]!;
const tileOf = (t: { x: number; y: number }) => t.y * world.W + t.x;

let engine: GameEngine;
let gp: Gameplay;
let war: ForgeWar;
beforeEach(() => {
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => 0.01, store, progress);
  engine.hooks = gp;
  war = new ForgeWar(engine, gp, new SafeKeeping(engine, gp, createCrucibleStore(db)), progress, () => 0.3, (err) => { throw err; });
  gp.minigames.add(war);
  engine.onQuit = (id) => gp.minigames.quit(id);
  for (const m of gp.combat.monsters.values()) m.dead = true;
  gp.combat.monsters.clear();
  (gp.combat as unknown as { cells: Map<unknown, unknown> }).cells.clear();
});
afterAll(() => close());

let n = 0;
async function spawn(mark = '') {
  const tag = `f${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: CAMP.x, y: CAMP.y + 1, hitpoints: 33 }).returning();
  await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: 0, itemKey: 'coins', qty: 500 });
  await db.insert(itemSlots).values({ characterId: c!.id, container: 'equipment', slot: 0, itemKey: 'voidalloy_shortsword', qty: 1 });
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, CAMP.x, CAMP.y + 1, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  p.ipMark = mark || tag;
  await gp.join(p, c!.id, 33, 'wayfarer', 'admin');
  const last = <K extends ServerPacket['t']>(t: K) => [...got].reverse().find((x): x is Extract<ServerPacket, { t: K }> => x.t === t);
  const send = (act: 'join' | 'rival' | 'forfeit' | 'swap' | 'use' | 'buy', extra: { n?: number; arg?: string } = {}) => {
    const pk = { t: 'fw' as const, seq: 1, a: act, ...extra };
    if (war.holds(a!.id)) war.act(p, pk);
    else war.handle(p, gp.data.get(a!.id)!, pk);
  };
  return { p, got, last, send, id: a!.id, characterId: c!.id };
}
type Pl = Awaited<ReturnType<typeof spawn>>;
async function run(ticks: number) {
  for (let i = 0; i < ticks; i++) {
    engine.step();
    await gp.idle();
    await war.settle();
    await new Promise((r) => setTimeout(r, 0));
  }
}
const match = () => war.match as ForgeMatch;
const smith = (a: Pl) => match().smiths.get(a.id)!;
async function cross(kind: 'join' | 'rival', ...players: Pl[]) {
  for (const a of players) a.send(kind);
  for (let i = 0; i < 60 && !(war.match && war.match.smiths.size === players.length); i++) await run(1);
  expect(war.match!.smiths.size).toBe(players.length);
  await run(T.muster);
}
/** What a sensible lone smith does next. */
function nextJob(a: Pl): number | null {
  const f = smith(a), y = match().yards[f.side], c = f.carry, s = f.side;
  const built = y.timber >= y.needT && y.fittings >= y.needF;
  const needT = y.needT - y.timber - c.timber, needF = y.needF - y.fittings - c.fitting;
  const wantBars = needF > 0 ? Math.min(needF, 8) : y.shotBars;
  if (y.loaded || c.shot || (c.fitting && (needF <= 0 || c.fitting >= 4)) || (c.timber && y.timber < y.needT && (needT <= 0 || c.timber >= 6))) return tileOf(thing('engine', s));
  if (needT > 0) return tileOf(thing('timber', s));
  if (needF <= 0 && !built) return tileOf(thing('engine', s));
  if (c.bar >= wantBars) return tileOf(thing('anvil', s));
  if (c.ore >= 2 && (c.ore >= Math.min(8, (wantBars - c.bar) * 2) || f.job?.k === 'furnace')) return tileOf(thing('furnace', s));
  return tileOf(thing('ore', s));
}

describe('the island', () => {
  it('has both yards reachable from their hearths, joined by the posterns and shut at the gates', () => {
    for (const s of [0, 1] as const) {
      const from = FORGE_YARDS[s].spawn[0]!;
      for (const t of things.filter((t) => ['ore', 'star', 'timber', 'furnace', 'anvil', 'engine'].includes(t.k))) {
        const reach = t.k === 'engine' ? 2 : 1;
        expect(world.findPath(from.x, from.y, (x, y) => Math.max(Math.abs(x - t.x), Math.abs(y - t.y)) <= reach && world.passable(x, y)), `${s} to ${t.k} ${t.x},${t.y}`).not.toBeNull();
      }
      const gate = FORGE_YARDS[s].gate;
      for (let j = -2; j <= 2; j++) expect(world.passable(gate.x, gate.y + j)).toBe(false);
    }
    expect(world.data.obj[camp]).toBeTruthy();
    expect(inForgeWar(CAMP.x, CAMP.y)).toBe(false);
  });
  it('asks more of a bigger yard, and pays nothing to the idle', () => {
    expect(forgeNeeds(5).timber).toBeGreaterThan(forgeNeeds(1).timber * 3);
    expect(forgeMarks(true, false, 0)).toBe(0);
    expect(forgeMarks(true, false, 30)).toBeGreaterThan(forgeMarks(true, true, 30));
  });
});

describe('racing the computer alone', () => {
  it('can be won by working steadily, with no experience paid and everyone brought home', async () => {
    const a = await spawn();
    const xp = JSON.stringify(gp.data.get(a.id)!.xp);
    await cross('rival', a);
    expect(a.last('fw')).toMatchObject({ on: true, rival: true, side: 0 });
    const start = engine.tick;
    for (let i = 0; i < 1500 && war.match && !war.match.over; i++) {
      const f = smith(a);
      if (!f.job && !f.p.path.length) {
        const tile = nextJob(a);
        if (tile !== null) a.send('use', { n: tile });
      }
      await run(1);
    }
    const seconds = Math.round(((engine.tick - start) * TICK_MS) / 1000);
    console.log(`solo race: ${seconds}s, struck`, war.match?.yards.map((y) => y.struck));
    expect(war.match?.over).toMatchObject({ winner: 0, how: 'gate' });
    await run(T.fall + 3);
    expect(war.match).toBeNull();
    expect(a.last('fwend')).toMatchObject({ result: 'won', rival: true, marks: 3 });
    expect(war.holds(a.id)).toBe(false);
    expect([a.p.x, a.p.y]).toEqual([CAMP.x, CAMP.y + 1]);
    expect(JSON.stringify(gp.data.get(a.id)!.xp)).toBe(xp);
  }, 120_000);
  it('is lost by standing about', async () => {
    const a = await spawn();
    await cross('rival', a);
    await run(T.rivalBuild + FORGE_GATE_HITS * (T.rivalShot + T.flight) + T.fall + 10);
    expect(a.last('fwend')).toMatchObject({ result: 'lost', how: 'gate', marks: 0 });
  }, 60_000);
});

describe('war between two yards', () => {
  it('waits for four, then splits them turn about', async () => {
    const ps = [await spawn(), await spawn(), await spawn()];
    for (const a of ps) a.send('join');
    await run(60);
    expect(war.match).toBeNull();
    const d = await spawn();
    ps.push(d);
    d.send('join');
    for (let i = 0; i < 60 && match()?.smiths.size !== 4; i++) await run(1);
    expect(ps.map((a) => smith(a).side)).toEqual([0, 1, 0, 1]);
    expect(ps[0]!.p.gear).not.toEqual(ps[1]!.p.gear);
  });
  it('lets fighters take a load and wreck an engine, and ends when one side is gone', async () => {
    const a = await spawn(), b = await spawn();
    war.min = 2;
    await cross('join', a, b);
    const fa = smith(a), fb = smith(b);
    // out on the moor, side by side
    engine.teleport(a.id, FORGE_YARDS[0].gate.x + 5, FORGE_YARDS[0].gate.y - 6);
    engine.teleport(b.id, FORGE_YARDS[0].gate.x + 6, FORGE_YARDS[0].gate.y - 6);
    fb.carry.bar = 3;
    fb.hp = 5;
    war.act(a.p, { t: 'attack', seq: 1, npcId: b.id });
    await run(2);
    expect(fa.stats.felled).toBe(1);
    expect(a.last('fwpiles')!.tiles).toHaveLength(1);
    a.send('use', { n: a.last('fwpiles')!.tiles[0]! });
    await run(8);
    expect(fa.carry.bar).toBe(3);
    await run(T.down);
    expect(fb.hp).toBe(FORGE_HP);
    // their engine, part built, is wrecked
    match().yards[1].timber = match().yards[1].needT;
    const e = FORGE_YARDS[1].engine;
    engine.teleport(a.id, e.x - 2, e.y);
    engine.teleport(b.id, FORGE_YARDS[1].hearth.x, FORGE_YARDS[1].hearth.y + 3);
    a.send('use', { n: tileOf(thing('engine', 1)) });
    await run(T.sabotage + 2);
    expect(match().yards[1].timber).toBeLessThan(match().yards[1].needT);
    b.send('forfeit');
    await run(3);
    expect(b.last('fwend')).toMatchObject({ result: 'left', marks: 0 });
    expect(a.last('fwend')).toMatchObject({ result: 'won', how: 'forfeit' });
  });
  it('cannot be fought by the hearth', async () => {
    const a = await spawn(), b = await spawn();
    war.min = 2;
    await cross('join', a, b);
    const h = FORGE_YARDS[1].hearth;
    engine.teleport(a.id, h.x - 2, h.y);
    engine.teleport(b.id, h.x - 1, h.y);
    war.act(a.p, { t: 'attack', seq: 1, npcId: b.id });
    await run(10);
    expect(smith(b).hp).toBe(FORGE_HP);
  });
});

describe('the yard mantles', () => {
  it('are sold for Forge Marks and not otherwise', async () => {
    const a = await spawn();
    const d = gp.data.get(a.id)!;
    a.send('buy', { arg: 'crow_mantle' });
    await gp.idle();
    expect(gp.holds(d, 'crow_mantle')).toBe(false);
    d.counters.set('fw_marks', await progress.addCounter(a.characterId, 'fw_marks', 45));
    a.send('buy', { arg: 'crow_mantle' });
    await gp.idle();
    expect(gp.holds(d, 'crow_mantle')).toBe(true);
  });
});

const held = async (characterId: number) => (await db.select().from(itemSlots).where(eq(itemSlots.characterId, characterId))).map((r) => `${r.container}:${r.slot}:${r.itemKey}:${r.qty}`).sort();
const vaulted = async (characterId: number) => (await db.select().from(phantomVault).where(eq(phantomVault.characterId, characterId))).length;

describe('their own things', () => {
  it('are never touched: written down while over there, struck off when home or gone', async () => {
    const a = await spawn(), b = await spawn();
    war.min = 2;
    const before = await held(a.characterId);
    await cross('join', a, b);
    expect(await vaulted(a.characterId)).toBe(1);
    expect(await held(a.characterId)).toEqual(before);
    expect(gp.data.has(a.id)).toBe(false);
    a.send('forfeit');
    await run(3);
    expect(await vaulted(a.characterId)).toBe(0);
    expect([a.p.x, a.p.y]).toEqual([CAMP.x, CAMP.y + 1]);
    expect(await held(a.characterId)).toEqual(before);
    // the other loses the line while over there
    await engine.leave(b.id);
    await war.settle();
    expect(await vaulted(b.characterId)).toBe(0);
    const row = (await db.select().from(characters).where(eq(characters.id, b.characterId)))[0]!;
    expect([row.x, row.y]).toEqual([CAMP.x, CAMP.y + 1]);
  });
});
