import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { LONGNIGHT_HP, LONGNIGHT_WAVES, RUN_ENERGY_MAX, TICK_MS, longNightMarks, xpForLevel, type ClientPacket, type ServerPacket } from '@hollowmere/shared';
import { World, inLongNight, planLongNight } from '@hollowmere/world';
import { eq } from 'drizzle-orm';
import { createDb } from '../src/db/client.js';
import { accounts, characterSkills, characters, itemSlots, phantomVault } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createProgressService } from '../src/engine/progress.js';
import { createItemService } from '../src/items/service.js';
import { LongNight, type Night } from '../src/longnight/longnight.js';
import { createCrucibleStore } from '../src/crucible/store.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const store = createPersistence(db);
const vault = createCrucibleStore(db);
const progress = createProgressService(db);
const camp = (() => {
  const i = world.data.obj.findIndex((o) => o?.t === 'npc' && o.k === 'sexton');
  const x = i % world.W, y = Math.floor(i / world.W);
  return [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([a, b]) => ({ x: x + a!, y: y + b! })).filter((s) => world.passable(s.x, s.y));
})();
let engine: GameEngine;
let gp: Gameplay;
let night: LongNight;
beforeEach(() => {
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => 0.01, store, progress);
  engine.hooks = gp;
  night = new LongNight(engine, gp, data, vault, progress, () => 0.3, (err) => { throw err; });
  gp.minigames.add(night);
  engine.onQuit = (id) => gp.minigames.quit(id);
  for (const m of gp.combat.monsters.values()) m.dead = true;
  gp.combat.monsters.clear();
  (gp.combat as unknown as { cells: Map<unknown, unknown> }).cells.clear();
});
afterAll(() => close());

let n = 0;
async function spawn() {
  const tag = `n${Date.now().toString(36).slice(-6)}${n++}`;
  const at = camp[n % camp.length]!;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 33 }).returning();
  await db.insert(characterSkills).values({ characterId: c!.id, skill: 'hitpoints', xp: xpForLevel(40) });
  await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: 0, itemKey: 'coins', qty: 5000 });
  await db.insert(itemSlots).values({ characterId: c!.id, container: 'equipment', slot: 0, itemKey: 'voidalloy_shortsword', qty: 1 });
  const got: ServerPacket[] = [];
  const join = async () => {
    const who = (await store.load(a!.id))!;
    const p = engine.join(a!.id, tag, who.x, who.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
    await gp.join(p, c!.id, who.hp, 'wayfarer', 'player');
    return p;
  };
  const p = await join();
  const said = (re: RegExp) => got.some((x) => x.t === 'msg' && re.test(x.text));
  const last = <T extends ServerPacket['t']>(t: T) => [...got].reverse().find((x): x is Extract<ServerPacket, { t: T }> => x.t === t);
  return { p, got, said, last, join, id: a!.id, characterId: c!.id };
}
async function run(ticks: number) {
  for (let i = 0; i < ticks; i++) {
    engine.step();
    await gp.idle();
    await new Promise((r) => setTimeout(r, 0));
  }
}
const vigil = (p: Parameters<LongNight['act']>[0], a: Extract<ClientPacket, { t: 'vigil' }>['a'], n?: number) => ({ t: 'vigil', seq: 1, a, ...(n === undefined ? {} : { n }) }) as Extract<ClientPacket, { t: 'vigil' }>;
const owns = async (characterId: number) => (await db.select().from(itemSlots).where(eq(itemSlots.characterId, characterId))).map((r) => `${r.container}:${r.slot}:${r.itemKey}:${r.qty}`).sort();
const vaulted = async (characterId: number) => (await db.select().from(phantomVault).where(eq(phantomVault.characterId, characterId))).length;
const marksOf = async (characterId: number) => (await progress.loadCounters(characterId)).get('vigil_marks') ?? 0;
async function setOut(...who: Awaited<ReturnType<typeof spawn>>[]) {
  if (who.length === 1) night.handle(who[0]!.p, gp.data.get(who[0]!.p.id)!, vigil(who[0]!.p, 'alone'));
  else {
    for (const w of who) night.handle(w.p, gp.data.get(w.p.id)!, vigil(w.p, 'join'));
    night.handle(who[0]!.p, gp.data.get(who[0]!.p.id)!, vigil(who[0]!.p, 'begin'));
    await run(20);
  }
  await night.settled();
  await run(2);
  return night.nights.find((x): x is Night => !!x)!;
}

describe('the chapels', () => {
  it('stand on their own ground that the rest of the world cannot walk to', () => {
    const plan = planLongNight();
    expect(plan.chapels).toHaveLength(3);
    for (const c of plan.chapels) {
      for (const s of c.start) expect(world.passable(s.x, s.y)).toBe(true);
      for (const d of c.doors) {
        expect(world.passable(d.x, d.y)).toBe(false);
        for (const at of d.spawns) expect(world.pathTo(at.x, at.y, d.outside.x, d.outside.y, 900)?.at(-1), `${at.x},${at.y}`).toBe(d.outside.y * world.W + d.outside.x);
        expect(world.passable(d.inside.x, d.inside.y)).toBe(true);
        expect(world.pathTo(c.start[0]!.x, c.start[0]!.y, d.inside.x, d.inside.y, 900)).toBeTruthy();
      }
      // every fire and the woodpile can be stood beside
      for (const t of [...c.fires, c.wood]) expect([[0, 1], [0, -1], [1, 0], [-1, 0]].some(([a, b]) => world.passable(t.x + a!, t.y + b!))).toBe(true);
      // no way out of the chapel
      expect(world.pathTo(c.start[0]!.x, c.start[0]!.y, c.doors[0]!.outside.x, c.doors[0]!.outside.y, 4000)?.at(-1)).not.toBe(c.doors[0]!.outside.y * world.W + c.doors[0]!.outside.x);
    }
    expect(camp.length).toBeGreaterThan(3);
  });
});

describe('a night alone', () => {
  it('takes you over, keeps your things, and brings you home with them', async () => {
    const a = await spawn();
    const before = await owns(a.characterId);
    const home = { x: a.p.x, y: a.p.y };
    const n1 = await setOut(a);
    expect(n1.total).toBe(1);
    expect(inLongNight(a.p.x, a.p.y)).toBe(true);
    expect(gp.data.has(a.p.id)).toBe(false);
    expect(await vaulted(a.characterId)).toBe(1);
    night.act(a.p, vigil(a.p, 'quit'));
    await night.settled();
    await run(2);
    expect({ x: a.p.x, y: a.p.y }).toEqual(home);
    expect(await owns(a.characterId)).toEqual(before);
    expect(await vaulted(a.characterId)).toBe(0);
    expect(gp.data.get(a.p.id)!.hp).toBe(33);
    expect(night.nights.every((x) => !x)).toBe(true);
  });

  it('feeds fires and boards doors with timber from the pile', async () => {
    const a = await spawn();
    const n1 = await setOut(a);
    const w = n1.wardens.get(a.p.id)!;
    night.act(a.p, vigil(a.p, 'feed', 0));
    expect(a.said(/no timber/)).toBe(true);
    night.act(a.p, vigil(a.p, 'take'));
    await run(14);
    expect(w.timber).toBe(5);
    n1.fires[0] = 10;
    night.act(a.p, vigil(a.p, 'feed', 0));
    await run(20);
    expect(n1.fires[0]!).toBeGreaterThan(60);
    expect(w.timber).toBeLessThan(5);
    n1.doors[2] = 0;
    w.timber = 5;
    night.act(a.p, vigil(a.p, 'bar', 2));
    await run(20);
    expect(n1.doors[2]).toBe(100);
  });

  it('loses the night when every fire dies', async () => {
    const a = await spawn();
    const n1 = await setOut(a);
    n1.nextAt = 1e9;
    n1.fires = [0, 0, 0];
    await run(40);
    await night.settled();
    expect(a.last('vigilend')).toMatchObject({ how: 'dark', marks: 0 });
    expect(await vaulted(a.characterId)).toBe(0);
  });

  it('calls a lone defender back once, and ends the night on the second fall', async () => {
    const a = await spawn();
    const n1 = await setOut(a);
    n1.nextAt = 1e9;
    const w = n1.wardens.get(a.p.id)!;
    const fell = () => (night as unknown as { hurt(n: Night, w: unknown, d: number): void }).hurt(n1, w, 999);
    fell();
    await run(12);
    expect(w.down).toBe(false);
    expect(w.hp).toBeGreaterThanOrEqual(50);
    fell();
    await run(2);
    await night.settled();
    expect(a.last('vigilend')?.how).toBe('fallen');
  });

  it('can be held until dawn, and pays for it', async () => {
    const a = await spawn();
    const n1 = await setOut(a);
    const w = () => n1.wardens.get(a.p.id);
    let seen = 0;
    for (let i = 0; i < 6000 && w(); i++) {
      // a tireless defender: this is about the waves running their course
      n1.fires = [100, 100, 100];
      n1.doors = [100, 100, 100, 100];
      w()!.hp = LONGNIGHT_HP;
      n1.nextAt = Math.min(n1.nextAt, engine.tick + 2);
      for (const m of n1.mobs.values()) m.hp = Math.min(m.hp, 1);
      if (w()!.target === null) {
        w()!.bow = true;
        const m = [...n1.mobs.values()][0];
        if (m) night.act(a.p, { t: 'attack', seq: 1, npcId: m.id });
      }
      seen = Math.max(seen, n1.wave);
      await run(1);
    }
    await night.settled();
    expect(a.got.some((x) => x.t === 'vigil' && x.dawn)).toBe(true);
    expect(seen).toBe(LONGNIGHT_WAVES);
    expect(a.last('vigilend')).toMatchObject({ how: 'dawn', waves: LONGNIGHT_WAVES, marks: longNightMarks(8, true, 3) });
    expect(await marksOf(a.characterId)).toBe(29);
  }, 120_000);
});

describe('with friends', () => {
  it('sets out together, lets one raise another, and survives a logout', async () => {
    const a = await spawn(), b = await spawn(), c = await spawn();
    const n1 = await setOut(a, b, c);
    expect(n1.total).toBe(3);
    n1.nextAt = 1e9;
    const wb = n1.wardens.get(b.p.id)!;
    (night as unknown as { hurt(n: Night, w: unknown, d: number): void }).hurt(n1, wb, 999);
    night.act(b.p, vigil(b.p, 'take'));
    expect(wb.job).toBeNull();
    night.act(a.p, vigil(a.p, 'raise', b.p.id));
    await run(20);
    expect(wb.down).toBe(false);
    const before = await owns(c.characterId);
    await engine.leave(c.p.id);
    expect(n1.total).toBe(2);
    expect(await vaulted(c.characterId)).toBe(0);
    const [row] = await db.select().from(characters).where(eq(characters.id, c.characterId));
    expect(inLongNight(row!.x, row!.y)).toBe(false);
    expect(row!.hitpoints).toBe(33);
    expect(await owns(c.characterId)).toEqual(before);
  });

  it('is beaten if the company falls together', async () => {
    const a = await spawn(), b = await spawn();
    const n1 = await setOut(a, b);
    n1.nextAt = 1e9;
    for (const w of [...n1.wardens.values()]) (night as unknown as { hurt(n: Night, w: unknown, d: number): void }).hurt(n1, w, 999);
    await run(2);
    await night.settled();
    expect(a.last('vigilend')?.how).toBe('fallen');
    expect(b.last('vigilend')?.how).toBe('fallen');
    expect(TICK_MS).toBe(600);
  });
});
