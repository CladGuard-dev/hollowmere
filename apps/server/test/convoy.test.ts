import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { CONVOY_SHOP, CONVOY_WAVES, RUN_ENERGY_MAX, convoySeals, raiderCount, xpForLevel, type ConvoyRole, type ServerPacket } from '@hollowmere/shared';
import { World, inConvoy, planConvoy } from '@hollowmere/world';
import { eq } from 'drizzle-orm';
import { createDb } from '../src/db/client.js';
import { accounts, characterCounters, characterSkills, characters, itemSlots, phantomVault } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createProgressService } from '../src/engine/progress.js';
import { createItemService } from '../src/items/service.js';
import { Convoy } from '../src/convoy/convoy.js';
import { createCrucibleStore } from '../src/crucible/store.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const store = createPersistence(db);
const vault = createCrucibleStore(db);
const progress = createProgressService(db);
const camp = (() => {
  const i = world.data.obj.findIndex((o) => o?.t === 'npc' && o.k === 'hesk');
  const x = i % world.W, y = Math.floor(i / world.W);
  return [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([a, b]) => ({ x: x + a!, y: y + b! })).filter((s) => world.passable(s.x, s.y));
})();
let engine: GameEngine;
let gp: Gameplay;
let convoy: Convoy;
let seed = 1;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
beforeEach(() => {
  seed = 12345;
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => 0.01, store, progress);
  engine.hooks = gp;
  convoy = new Convoy(engine, gp, data, vault, progress, rand, (err) => { throw err; });
  gp.minigames.add(convoy);
  engine.onQuit = (id) => gp.minigames.quit(id);
  for (const m of gp.combat.monsters.values()) m.dead = true;
  gp.combat.monsters.clear();
  (gp.combat as unknown as { cells: Map<unknown, unknown> }).cells.clear();
});
afterAll(() => close());

let n = 0;
async function spawn() {
  const tag = `v${Date.now().toString(36).slice(-6)}${n++}`;
  const at = camp[n % camp.length]!;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 33 }).returning();
  await db.insert(characterSkills).values({ characterId: c!.id, skill: 'hitpoints', xp: xpForLevel(40) });
  await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: 0, itemKey: 'coins', qty: 5000 });
  await db.insert(itemSlots).values({ characterId: c!.id, container: 'equipment', slot: 0, itemKey: 'voidalloy_shortsword', qty: 1 });
  const got: ServerPacket[] = [];
  const who = (await store.load(a!.id))!;
  const p = engine.join(a!.id, tag, who.x, who.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, who.hp, 'wayfarer', 'player');
  const last = <T extends ServerPacket['t']>(t: T) => [...got].reverse().find((x): x is Extract<ServerPacket, { t: T }> => x.t === t);
  return { p, got, last, id: a!.id, characterId: c!.id };
}
type Pl = Awaited<ReturnType<typeof spawn>>;
async function run(ticks: number) {
  for (let i = 0; i < ticks; i++) {
    engine.step();
    await gp.idle();
    await new Promise((r) => setImmediate(r));
  }
}
const inner = () => convoy as unknown as { moving: Map<number, Promise<void>>; run: any; crew: Map<number, any> };
const settle = async () => { while (inner().moving.size) await Promise.all(inner().moving.values()); };
const held = async (characterId: number) => (await db.select().from(itemSlots).where(eq(itemSlots.characterId, characterId))).map((r) => `${r.container}:${r.slot}:${r.itemKey}:${r.qty}`).sort();
const row = async (characterId: number) => (await db.select().from(characters).where(eq(characters.id, characterId)))[0]!;
const vaulted = async (characterId: number) => (await db.select().from(phantomVault).where(eq(phantomVault.characterId, characterId))).length;
const send = (a: Pl, act: 'join' | 'start' | 'role' | 'forfeit' | 'mend' | 'special' | 'bandage' | 'buy', arg?: string) => {
  const pk = { t: 'cvy' as const, seq: 1, a: act, ...(arg ? { arg } : {}) };
  if (convoy.holds(a.id)) convoy.act(a.p, pk);
  else gp.handle(a.p, pk);
};

/** A plain sort of player: mends when a wheel is bad, otherwise goes for the nearest raider and stays by the wagon. */
function bot(a: Pl) {
  const s = a.last('cvyrun');
  if (!s || s.downS || !inConvoy(a.p.x, a.p.y)) return;
  const raiders = [...(inner().run?.raiders.values() ?? [])] as { id: number; x: number; y: number; kind: string }[];
  const far = (r: { x: number; y: number }) => Math.max(Math.abs(r.x - a.p.x), Math.abs(r.y - a.p.y));
  const near = raiders.sort((x, y) => far(x) - far(y))[0];
  if (s.hp < s.maxHp * 0.5 && s.bandages && !s.bandageS) send(a, 'bandage');
  if (!s.specialS && (s.role === 'wright' ? raiders.length : near && far(near) <= (s.role === 'bowman' ? 7 : 1))) send(a, 'special');
  const worst = Math.min(...s.wheels);
  // fight what is there; mend when the road is quiet (a wheelwright mends through the fight if a wheel has gone)
  if (near && !(s.role === 'wright' && s.halt === 'wheel' && s.hp > 40)) {
    if (s.mending) convoy.moved(a.id);
    return convoy.act(a.p, { t: 'attack', seq: 1, npcId: near.id });
  }
  if (s.mending) return;
  if (worst < 100) {
    if (s.nearWagon) return send(a, 'mend');
    return void engine.queueMove(a.id, Math.round(s.wagon[0]) + 1, Math.round(s.wagon[1]), true);
  }
  if (engine.tick % 4 === 0) engine.queueMove(a.id, Math.round(s.wagon[0]) + 2, Math.round(s.wagon[1]), true);
}

async function play(crew: Pl[], brain = bot) {
  let t = 0;
  for (; t < 1400 && crew.some((a) => convoy.holds(a.id)); t++) {
    const r = inner().run, s = crew[0]!.last("cvyrun");
    if (process.env.TRACE && r && s && t % 25 === 0) console.log(t, "wave", r.wave, "at", r.at.toFixed(0), "cargo", r.cargo.toFixed(0), "wheels", r.wheels.join("/"), "hp", s.hp, s.downS, s.halt, "mend", s.mending, "raiders", [...r.raiders.values()].map((x: any) => `${x.kind.slice(7, 11)}:${x.hp}@${Math.max(Math.abs(x.x - crew[0]!.p.x), Math.abs(x.y - crew[0]!.p.y))}`).join(" "));
    for (const a of crew) if (convoy.holds(a.id)) brain(a);
    await run(1);
  }
  await settle();
  await run(2);
  return t;
}
async function setOut(roles: ConvoyRole[]) {
  const crew: Pl[] = [];
  for (const role of roles) {
    const a = await spawn();
    send(a, 'role', role);
    send(a, 'join');
    crew.push(a);
  }
  send(crew[0]!, 'start');
  await settle();
  await run(1);
  return crew;
}

describe('the night road', () => {
  it('runs from the yard to the waystation on ground that can be walked', () => {
    const { road } = planConvoy();
    expect(road.length).toBeGreaterThan(110);
    for (const p of road) expect(world.passable(Math.round(p.x), Math.round(p.y)), `${p.x},${p.y}`).toBe(true);
    expect(camp.length).toBeGreaterThan(3);
  });
  it('grows its ambushes with the crew', () => {
    expect(raiderCount(2, 1)).toBe(2);
    expect(raiderCount(2, 4)).toBeGreaterThan(raiderCount(2, 2));
    expect(convoySeals(6, 100, true)).toBe(30);
    expect(convoySeals(2, 0, false)).toBe(4);
  });
});

describe('a run', () => {
  it('lends a kit, keeps what is owned, and brings them home', async () => {
    const a = await spawn();
    const before = { items: await held(a.characterId), x: (await row(a.characterId)).x, y: a.p.y };
    send(a, 'join');
    send(a, 'start');
    await settle();
    await run(2);
    expect(inConvoy(a.p.x, a.p.y)).toBe(true);
    expect(convoy.holds(a.id)).toBe(true);
    expect(await vaulted(a.characterId)).toBe(1);
    expect(a.last('cvyrun')!.gear.filter(Boolean)).toContain('blacksteel_longsword');
    expect(await held(a.characterId)).toEqual(before.items);
    send(a, 'forfeit');
    await settle();
    await run(2);
    expect(inConvoy(a.p.x, a.p.y)).toBe(false);
    expect(a.last('cvyend')).toMatchObject({ how: 'forfeit', seals: 0 });
    expect(a.last('cvy')).toMatchObject({ on: false });
    expect(await vaulted(a.characterId)).toBe(0);
    expect(await held(a.characterId)).toEqual(before.items);
  });

  it('puts someone who drops out back at the yard', async () => {
    const [a] = await setOut(['warden']);
    await run(30);
    await engine.leave(a!.id);
    expect(await vaulted(a!.characterId)).toBe(0);
    const r = await row(a!.characterId);
    expect(inConvoy(r.x, r.y)).toBe(false);
    expect(r.hitpoints).toBe(33);
  });

  it('brings home a character left written in the vault', async () => {
    const [a] = await setOut(['warden']);
    await db.update(characters).set({ x: 80, y: 900 }).where(eq(characters.id, a!.characterId));
    const back = (await store.load(a!.id))!;
    expect(inConvoy(back.x, back.y)).toBe(false);
  });

  for (const role of ['warden', 'bowman', 'wright'] as const) {
    it(`can be delivered by one ${role} alone`, async () => {
      const crew = await setOut([role]);
      const t = await play(crew);
      const end = crew[0]!.last('cvyend')!;
      console.log(role, 'alone', { ticks: t, ...end });
      expect(end.how).toBe('delivered');
      expect(end.waves).toBe(CONVOY_WAVES.length);
      expect(end.seals).toBeGreaterThan(0);
      const [counter] = (await db.select().from(characterCounters).where(eq(characterCounters.characterId, crew[0]!.characterId))).filter((c) => c.key === 'cvy_seals');
      expect(counter!.value).toBe(end.seals);
    }, 120_000);
  }

  it('can be delivered by a crew of four', async () => {
    const crew = await setOut(['warden', 'bowman', 'wright', 'warden']);
    const t = await play(crew);
    for (const a of crew) console.log('four', { ticks: t, ...a.last('cvyend')! });
    expect(crew[0]!.last('cvyend')!.how).toBe('delivered');
  }, 240_000);

  it('is lost if the raiders are left to it, and pays nothing to the idle', async () => {
    const crew = await setOut(['warden']);
    const t = await play(crew, (a) => {
      const s = a.last('cvyrun');
      if (s && !s.downS && engine.tick % 4 === 0) engine.queueMove(a.id, Math.round(s.wagon[0]) + 6, Math.round(s.wagon[1]) + 3, true);
    });
    const end = crew[0]!.last('cvyend')!;
    console.log('idle', { ticks: t, ...end });
    expect(end.how).not.toBe('delivered');
    expect(end.seals).toBe(0);
  }, 120_000);

  it('sells its wares for seals', async () => {
    const a = await spawn();
    await progress.addCounter(a.characterId, 'cvy_seals', 100);
    gp.data.get(a.id)!.counters.set('cvy_seals', 100);
    send(a, 'buy', CONVOY_SHOP[0]!.id);
    await gp.idle();
    await run(2);
    expect(await held(a.characterId)).toContain(`inventory:1:${CONVOY_SHOP[0]!.id}:1`);
    expect(gp.data.get(a.id)!.counters.get('cvy_seals')).toBe(100 - CONVOY_SHOP[0]!.seals);
  });
});
