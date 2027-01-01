import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { loadGameData } from '@hollowmere/game-data';
import { BASTION_TIMBER, BUILDABLES, RUN_ENERGY_MAX, type ClientPacket, type ServerPacket } from '@hollowmere/shared';
import { BASTION, World, inBastion, planBastion } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characters, itemSlots, phantomVault } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createProgressService } from '../src/engine/progress.js';
import { createItemService } from '../src/items/service.js';
import { createCrucibleStore } from '../src/crucible/store.js';
import { Bastion, WAVES } from '../src/bastion/bastion.js';
import { far } from '../src/warband/warband.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const store = createPersistence(db);
const items = createItemService(db, data);
const plan = planBastion();

let engine: GameEngine;
let gp: Gameplay;
let yard: Bastion;
beforeEach(() => {
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => 0.01, store, createProgressService(db));
  engine.hooks = gp;
  yard = new Bastion(engine, gp, data, createCrucibleStore(db), () => 0.5, (err) => { throw err; });
  gp.minigames.add(yard);
  engine.onQuit = (id) => gp.minigames.quit(id);
  gp.combat.monsters.clear();
  (gp.combat as unknown as { cells: Map<unknown, unknown> }).cells.clear();
});
afterAll(() => close());

let n = 0;
/** The Castellan, and a square beside them. */
const brannoc = (() => {
  for (let y = 0; y < world.H; y++) for (let x = 0; x < world.W; x++) {
    const o = world.object(x, y);
    if (o?.t === 'npc' && o.k === 'brannoc') return { x, y };
  }
  throw new Error('no Castellan');
})();
const beside = { x: brannoc.x, y: brannoc.y + 1 };

async function spawn(at: { x: number; y: number } = world.spawn, role = 'admin') {
  const tag = `b${Date.now().toString(36).slice(-6)}${n++}`;
  const { x, y } = at;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x, y, hitpoints: 33 }).returning();
  await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: 0, itemKey: 'coins', qty: 500 });
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, x, y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, 33, 'wayfarer', role as 'admin');
  const last = <K extends ServerPacket['t']>(t: K) => [...got].reverse().find((q): q is Extract<ServerPacket, { t: K }> => q.t === t);
  const say = (text: string, role = 'admin') => gp.minigames.command(p, role, text);
  const act = (pk: Record<string, unknown>) => yard.act(p, { seq: 1, ...pk } as ClientPacket);
  return { p, got, last, say, act, id: a!.id, characterId: c!.id };
}
async function run(ticks: number) {
  for (let i = 0; i < ticks; i++) {
    engine.step();
    await gp.idle();
    await yard.settled();
    await new Promise((r) => setTimeout(r, 0));
  }
}
async function enter() {
  const a = await spawn();
  expect(a.say('/bastion')).toBe(true);
  await run(2);
  expect(yard.defence?.id).toBe(a.id);
  return a;
}
const pack = async (characterId: number) => (await db.select().from(itemSlots).where(eq(itemSlots.characterId, characterId))).map((s) => `${s.itemKey}x${s.qty}`);
const vaulted = async (characterId: number) => (await db.select().from(phantomVault).where(eq(phantomVault.characterId, characterId))).length;

describe('the Bastion', () => {
  it('lies on its own island and the lane runs to the gate and the core', () => {
    expect(inBastion(plan.core.x, plan.core.y)).toBe(true);
    for (const s of plan.spawns) {
      expect(world.passable(s.x, s.y)).toBe(true);
      const way = world.pathTo(s.x, s.y, plan.core.x, plan.core.y, 3000)!;
      expect(way.length).toBeGreaterThan(10);
      const gates = new Set(plan.gate.map((g) => g.y * world.W + g.x));
      expect(way.some((i) => gates.has(i))).toBe(true);
    }
  });

  it('lets any player in at the Castellan, and nobody from across the world', async () => {
    const away = await spawn(world.spawn, 'player');
    gp.handle(away.p, { t: 'bst', seq: 1, a: 'enter' });
    away.say('/bastion', 'player');
    await run(2);
    expect(yard.defences.size).toBe(0);

    const a = await spawn(beside, 'player');
    gp.handle(a.p, { t: 'bst', seq: 1, a: 'open' });
    await run(1);
    expect(a.last('bstcamp')).toMatchObject({ free: 8, yards: 8 });
    gp.handle(a.p, { t: 'bst', seq: 2, a: 'enter' });
    await run(2);
    expect(inBastion(a.p.x, a.p.y)).toBe(true);
    // the way out is open to them too
    a.say('/bastion leave', 'player');
    await run(2);
    expect({ x: a.p.x, y: a.p.y }).toEqual(beside);
    expect(await pack(a.characterId)).toEqual(['coinsx500']);
  });

  it('gives each of several defenders a yard to themselves, and turns away the ninth', async () => {
    const all = [];
    for (let i = 0; i < 9; i++) {
      const a = await spawn(beside, 'player');
      gp.handle(a.p, { t: 'bst', seq: 1, a: 'enter' });
      all.push(a);
    }
    await run(3);
    expect(yard.defences.size).toBe(8);
    const ninth = all[8]!;
    expect(yard.holds(ninth.id)).toBe(false);
    expect({ x: ninth.p.x, y: ninth.p.y }).toEqual(beside);
    expect(new Set(all.slice(0, 8).map((a) => `${a.p.x},${a.p.y}`)).size).toBe(8);
    for (const a of all.slice(0, 8)) a.act({ t: 'bst', a: 'horn' });
    await run(6);
    for (const a of all.slice(0, 8)) {
      const d = yard.defences.get(a.id)!;
      expect(d.mobs.size).toBeGreaterThan(0);
      for (const m of d.mobs.values()) expect(Math.abs(m.x - d.plan.core.x)).toBeLessThan(8);
    }
    // one leaving frees their yard and nobody else's
    all[3]!.say('/bastion leave', 'player');
    await run(2);
    gp.handle(ninth.p, { t: 'bst', seq: 2, a: 'enter' });
    await run(2);
    expect(yard.defences.size).toBe(8);
    expect(yard.defences.get(ninth.id)!.yard).toBe(3);
  });

  it('calls a defence home when it has gone on too long', async () => {
    const a = await enter();
    yard.defence!.until = engine.tick + 2;
    await run(6);
    expect(yard.defences.size).toBe(0);
    expect(inBastion(a.p.x, a.p.y)).toBe(false);
  });

  it('brings someone home, with their things, if the server stops under them', async () => {
    const a = await enter();
    await run(1);
    // no quit, no leaving: the next start finds only what was written down
    const back = await store.load(a.id);
    expect({ x: back!.x, y: back!.y }).toEqual({ x: world.spawn.x, y: world.spawn.y });
    expect(await vaulted(a.characterId)).toBe(0);
    expect(await pack(a.characterId)).toEqual(['coinsx500']);
  });

  it('takes a defender in with three beasts and brings them home with their own things', async () => {
    const a = await enter();
    const before = { x: world.spawn.x, y: world.spawn.y };
    expect(inBastion(a.p.x, a.p.y)).toBe(true);
    expect(await vaulted(a.characterId)).toBe(1);
    await run(1);
    expect(a.last('warband')!.units.map((u) => u[1])).toEqual(['dire_boar', 'ash_wolf', 'cinder_wisp']);
    a.say('/bastion leave');
    await run(2);
    expect(yard.defence).toBeNull();
    expect({ x: a.p.x, y: a.p.y }).toEqual(before);
    expect(await vaulted(a.characterId)).toBe(0);
    expect(await pack(a.characterId)).toEqual(['coinsx500']);
    expect(a.last('warband')!.units).toEqual([]);
    expect(yard.holds(a.id)).toBe(false);
  });

  it('has the beasts keep a loose spread, so that all three can be seen', async () => {
    const a = await enter();
    await run(6);
    const units = yard.defence!.squad.units;
    for (const u of units) expect(far(u, a.p)).toBe(2);
    for (const u of units) for (const o of units) if (u !== o) expect(far(u, o)).toBeGreaterThan(1);
  });

  it('spreads what comes down the lane, and takes an order to attack as soon as the wave is called', async () => {
    const a = await enter();
    a.act({ t: 'wb', a: 'stance' }); // passive, so that the beasts leave them be
    a.act({ t: 'bst', a: 'horn' });
    await run(1);
    const d = yard.defence!;
    expect(d.mobs.size).toBeGreaterThan(0);
    a.act({ t: 'wb', a: 'attack' });
    expect(d.squad.ordered).not.toBeNull();
    a.act({ t: 'wb', a: 'follow' });
    let pairs = 0, touching = 0;
    for (let i = 0; i < 25; i++) {
      await run(1);
      const m = [...d.mobs.values()];
      for (let x = 0; x < m.length; x++) for (let y = x + 1; y < m.length; y++) {
        expect(far(m[x]!, m[y]!)).toBeGreaterThan(0);
        pairs++;
        if (far(m[x]!, m[y]!) === 1) touching++;
      }
    }
    expect(touching / pairs).toBeLessThan(0.2);
  });

  it('builds one barricade from lent timber', async () => {
    const a = await enter();
    a.act({ t: 'bst', a: 'build' });
    a.act({ t: 'bst', a: 'build' });
    await run(1);
    expect(a.last('bst')!.wall).toBe(BUILDABLES.spike_barricade.hp);
    expect(a.last('bst')!.timber).toBe(BASTION_TIMBER - BUILDABLES.spike_barricade.timber);
  });

  it('holds both waves with the warband and the barricade', async () => {
    const a = await enter();
    a.act({ t: 'bst', a: 'build' });
    a.act({ t: 'wb', a: 'stance' });
    a.act({ t: 'wb', a: 'stance' }); // aggressive
    a.act({ t: 'bst', a: 'horn' });
    let waves = 0;
    for (let i = 0; i < 900 && yard.defence; i++) {
      const d = yard.defence;
      if (d.wave > waves) waves = d.wave;
      // between waves, sound the horn; in a wave, strike what is inside and set the warband on it
      if (!d.fighting && !d.over) a.act({ t: 'bst', a: 'horn' });
      const m = [...d.mobs.values()].sort((p, q) => far(p, a.p) - far(q, a.p))[0];
      if (m && d.target === null && i % 5 === 0) {
        a.act({ t: 'attack', npcId: m.id });
        a.act({ t: 'wb', a: 'attack' });
      }
      await run(1);
    }
    await run(3);
    expect(waves).toBe(WAVES.length);
    expect(a.last('bstend')!.how).toBe('held');
    expect(a.last('bstend')!.kills).toBe(WAVES.flat().reduce((s, [, k]) => s + k, 0));
    expect(await vaulted(a.characterId)).toBe(0);
    expect(await pack(a.characterId)).toEqual(['coinsx500']);
  });

  it('is lost when nobody defends the core', async () => {
    const a = await enter();
    a.act({ t: 'wb', a: 'stance' }); // passive
    for (let i = 0; i < 2000 && yard.defence; i++) {
      // out of the way, in a corner, and kept alive
      if (i === 0) engine.teleport(a.id, BASTION.x0 + 8, BASTION.y0 + 28);
      yard.defence.hp = 100;
      await run(1);
    }
    await run(3);
    expect(a.last('bstend')!.how).toBe('core');
    expect(a.last('bstend')!.core).toBe(0);
    expect(inBastion(a.p.x, a.p.y)).toBe(false);
  });

  it('lets someone who drops out wake where they were', async () => {
    const a = await enter();
    await engine.leave(a.id);
    expect(yard.defence).toBeNull();
    expect(yard.holds(a.id)).toBe(false);
    expect(await vaulted(a.characterId)).toBe(0);
    const [c] = await db.select().from(characters).where(eq(characters.id, a.characterId));
    expect({ x: c!.x, y: c!.y }).toEqual(world.spawn);
    expect(await pack(a.characterId)).toEqual(['coinsx500']);
  });
});
