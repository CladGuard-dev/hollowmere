/** Gathering at a hearth, and wear and repair on the strongest gear. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadGameData, WEAR, WEAR_STEP, keyWithWear, repairCost, wearLimit } from '@hollowmere/game-data';
import { HEARTH, RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { World } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characterSkills, characters } from '../src/db/schema.js';
import { createDeedService } from '../src/engine/deeds.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createProgressService } from '../src/engine/progress.js';
import { createStandingService, openGate } from '../src/engine/standing.js';
import { createItemService } from '../src/items/service.js';
import * as L from '../src/items/logic.js';

const data = loadGameData();
const STEP = Math.ceil((WEAR.swings * WEAR_STEP) / 100);
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const progress = createProgressService(db);
let engine: GameEngine;
let gp: Gameplay;
beforeAll(async () => {
  await openGate(db);
  engine = new GameEngine(world, createPersistence(db), { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => 0.99, undefined, progress, undefined, undefined, undefined, undefined, undefined, undefined, createDeedService(db), createStandingService(db));
  engine.hooks = gp;
});
afterAll(async () => { await gp.idle(); await close(); });

const settle = async () => { await gp.idle(); await new Promise((r) => setTimeout(r, 120)); await gp.idle(); };
type Spot = { x: number; y: number };
let n = 0;
async function newcomer(at: Spot) {
  const tag = `h${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 10 }).returning();
  await db.insert(characterSkills).values(data.skills.map((s) => ({ characterId: c!.id, skill: s.id, xp: xpForLevel(80) })));
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, 10, 'wayfarer');
  await settle();
  const d = () => gp.data.get(a!.id)!;
  const give = async (item: string, qty: number) => { d().inv = (await items.mutate(d().characterId, (x) => L.addToInventory(data, x, item, qty), 'item')).state; };
  const said = (re: RegExp) => got.some((x) => x.t === 'msg' && re.test(x.text));
  const last = <T extends ServerPacket['t']>(t: T) => got.filter((x): x is Extract<ServerPacket, { t: T }> => x.t === t).at(-1);
  return { p, d, got, give, said, last, has: (item: string) => L.countOf(d().inv, item) };
}

const open = (() => {
  for (let y = 60; y < world.H - 60; y++) for (let x = 60; x < world.W - 60; x++) {
    let clear = true;
    for (let dy = -6; dy <= 6 && clear; dy++) for (let dx = -6; dx <= 6; dx++) if (!world.passable(x + dx, y + dy) || world.data.obj[(y + dy) * world.W + x + dx]) { clear = false; break; }
    if (clear) return { x, y };
  }
  throw new Error('no open ground');
})();
const anvil = (() => {
  const i = world.data.obj.findIndex((o) => o?.t === 'anvil');
  const x = i % world.W, y = Math.floor(i / world.W);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (world.passable(x + dx!, y + dy!)) return { x: x + dx!, y: y + dy! };
  throw new Error('no ground by the anvil');
})();

describe('gathering at a hearth', () => {
  it('counts those at work round a fire, widens its reach for each pair of hands, and forgets those who walk off', async () => {
    const a = await newcomer(open), b = await newcomer({ x: open.x + 1, y: open.y });
    const tile = open.y * world.W + open.x;
    gp.fires.set(tile, engine.tick + 100);
    gp.hearth.lit(tile, a.d().characterId);
    expect(gp.hearth.reach(tile)).toBe(HEARTH.reach);
    expect(gp.hearth.company(a.p.id)).toBe(0);
    gp.hearth.worked(a.p);
    gp.hearth.worked(b.p);
    expect(gp.hearth.company(a.p.id)).toBe(2);
    expect(gp.hearth.recovery(a.p.id)).toBeCloseTo(1 + 2 * HEARTH.recover);

    await b.give('oak_logs', 1);
    await gp.hearth.tend(b.p, b.d(), tile);
    await settle();
    expect(b.has('oak_logs')).toBe(0);
    expect(gp.fires.get(tile)).toBeGreaterThan(engine.tick + 100);
    expect(gp.hearth.reach(tile)).toBe(HEARTH.reach + 1);

    engine.teleport(b.p.id, open.x + 6, open.y);
    engine.tick = engine.tick + (5 - (engine.tick % 5));
    gp.hearth.tick();
    expect(gp.hearth.company(b.p.id)).toBe(0);
    expect(gp.hearth.company(a.p.id)).toBe(1);
    gp.fires.delete(tile);
  });
});

describe('wear and repair', () => {
  it('wears only the strongest gear', () => {
    expect(wearLimit(data.itemMap.get('tin_dagger'))).toBeNull();
    expect(wearLimit(data.itemMap.get('voidalloy_longsword'))).toBe(WEAR.swings);
    expect(wearLimit(data.itemMap.get('voidalloy_pickaxe'))).toBe(WEAR.gathers);
    expect(wearLimit(data.itemMap.get('voidalloy_darts'))).toBeNull();
  });

  it('has a repair material for every piece that wears, and takes a quarter off for a Master Artificer', () => {
    for (const item of data.items) {
      if (!wearLimit(item)) continue;
      const cost = repairCost(item, 1);
      expect(data.itemMap.has(cost.material), item.key).toBe(true);
      expect(cost.coins, item.key).toBeGreaterThanOrEqual(WEAR.coinMin);
      expect(repairCost(item, 1, (x) => Math.ceil(x * 0.75)).coins).toBeLessThan(cost.coins);
    }
  });

  it('works worse once worn out, never breaks, and is put right at an anvil for coins and metal', async () => {
    const who = await newcomer(anvil);
    const kind = 'voidalloy_longsword', nearly = keyWithWear(kind, 95);
    await who.give(nearly, 1);
    who.d().counters.set(`wear:${kind}`, STEP - 1);
    await progress.addCounter(who.d().characterId, `wear:${kind}`, STEP - 1);
    expect(gp.wear.factor(who.d(), nearly)).toBe(1);
    gp.wear.use(who.p, who.d(), nearly);
    await settle();
    const spent = keyWithWear(kind, 100);
    expect(who.has(spent)).toBe(1);
    expect(who.has(nearly)).toBe(0);
    expect(gp.wear.factor(who.d(), spent)).toBe(WEAR.worn);
    expect(who.said(/worn out/)).toBe(true);
    expect((await progress.loadCounters(who.d().characterId)).get(`wear:${kind}`)).toBe(0);

    await gp.wear.repair(who.p, who.d(), spent);
    await settle();
    expect(who.said(/repair takes/)).toBe(true);
    const cost = repairCost(data.itemMap.get(kind)!, 1);
    await who.give('coins', cost.coins);
    await who.give(cost.material, cost.qty);
    await gp.wear.repair(who.p, who.d(), spent);
    await settle();
    expect(who.has(kind)).toBe(1);
    expect(who.has(spent)).toBe(0);
    expect(who.has('coins')).toBe(0);
    expect(who.has(cost.material)).toBe(0);
  });

  it('keeps each piece\'s own wear: a second one of the same kind is unworn, and only one of them moves on', async () => {
    const who = await newcomer(open);
    const kind = 'voidalloy_longsword', old = keyWithWear(kind, 40);
    await who.give(old, 1);
    await who.give(kind, 1);
    who.d().counters.set(`wear:${kind}`, STEP - 1);
    await progress.addCounter(who.d().characterId, `wear:${kind}`, STEP - 1);
    gp.wear.use(who.p, who.d(), old);
    await settle();
    expect(who.has(keyWithWear(kind, 45))).toBe(1);
    expect(who.has(kind)).toBe(1);
    expect(data.itemMap.get(keyWithWear(kind, 45))!.name).toMatch(/45% worn/);
    expect(data.itemMap.get('tin_dagger~w45')).toBeUndefined();
    expect(data.itemMap.get(`${kind}~w7`)).toBeUndefined();
  });

  it('writes down what was worn as the player leaves', async () => {
    const who = await newcomer(open);
    const id = who.d().characterId;
    for (let i = 0; i < 3; i++) gp.wear.use(who.p, who.d(), 'voidalloy_pickaxe');
    engine.leave(who.p.id);
    await settle();
    expect((await progress.loadCounters(id)).get('wear:voidalloy_pickaxe')).toBe(3);
  });
});
