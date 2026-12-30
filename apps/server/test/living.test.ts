/** The living world: rushes and alerts, the dark and the cold, wagons and ferries. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { DEPART_MS, EXPOSURE, TRANSIT, World, exposureAt, spawnMonsters, stopsFrom, type Exposure } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characterSkills, characters } from '../src/db/schema.js';
import { createDeedService } from '../src/engine/deeds.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { PATROL, RUSH } from '../src/engine/living.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createProgressService } from '../src/engine/progress.js';
import { createStandingService, openGate } from '../src/engine/standing.js';
import { createItemService } from '../src/items/service.js';
import * as L from '../src/items/logic.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const standing = createStandingService(db);
let engine: GameEngine;
let gp: Gameplay;
let clock = 1_000 * DEPART_MS;
beforeAll(async () => {
  await openGate(db);
  engine = new GameEngine(world, createPersistence(db), { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => 0.99, undefined, createProgressService(db), undefined, undefined, undefined, undefined, undefined, undefined, createDeedService(db), standing);
  engine.hooks = gp;
  gp.living.now = () => clock;
});
afterAll(async () => { await gp.idle(); await close(); });

const settle = async () => { await gp.idle(); await new Promise((r) => setTimeout(r, 120)); await gp.idle(); };
type Spot = { x: number; y: number };
let n = 0;
async function newcomer(at: Spot, level = 1) {
  const tag = `l${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 10 }).returning();
  await db.insert(characterSkills).values(data.skills.map((s) => ({ characterId: c!.id, skill: s.id, xp: xpForLevel(s.id === 'hitpoints' ? Math.max(10, level) : level) })));
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, 10, 'wayfarer');
  await settle();
  const d = gp.data.get(a!.id)!;
  const give = async (item: string, qty: number) => { d.inv = (await items.mutate(d.characterId, (x) => L.addToInventory(data, x, item, qty), 'item')).state; };
  const said = (re: RegExp) => got.some((x) => x.t === 'msg' && re.test(x.text));
  const last = <T extends ServerPacket['t']>(t: T) => got.filter((x): x is Extract<ServerPacket, { t: T }> => x.t === t).at(-1);
  return { p, d, got, give, said, last, has: (item: string) => L.countOf(d.inv, item), put: (s: Spot) => engine.teleport(p.id, s.x, s.y), tick: (k = 5) => { for (let i = 0; i < k; i++) { engine.tick++; gp.living.tick(); } } };
}

const stopAt = (kind: string, home: string) => {
  const i = world.data.obj.findIndex((o) => o?.t === 'transit' && o.k === kind && o.home === home);
  return { tile: i, x: i % world.W, y: Math.floor(i / world.W) };
};
function besideStop(kind: string, home: string) {
  const s = stopAt(kind, home);
  for (let r = 1; r <= 4; r++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (world.passable(s.x + dx! * r, s.y + dy! * r)) return { x: s.x + dx! * r, y: s.y + dy! * r };
  throw new Error(`no ground by the ${kind} at ${home}`);
}
const openGround = (kind: Exposure) => {
  for (let y = 40; y < world.H - 40; y += 7) for (let x = 40; x < world.W - 40; x += 7) if (exposureAt(world.data, x, y) === kind && world.passable(x, y)) return { x, y };
  throw new Error(`no ${kind} ground`);
};

describe('hidden patches', () => {
  const patch = () => world.data.obj.findIndex((o) => o?.veiled);

  it('lie in the Deepwild dark, well apart', () => {
    const at = world.data.obj.flatMap((o, i) => (o?.veiled ? [{ x: i % world.W, y: Math.floor(i / world.W) }] : []));
    expect(at.length).toBeGreaterThan(20);
    for (const s of at) expect(exposureAt(world.data, s.x, s.y)).toBe('dark');
  });

  it('are picked only by someone carrying a light, two at a time', async () => {
    const tile = patch(), x = tile % world.W, y = Math.floor(tile / world.W);
    const herb = `herb_${world.data.obj[tile]!.k}`;
    const a = await newcomer({ x: x - 1, y }, 99);
    const pick = async () => {
      gp.handle(a.p, { t: 'interact', seq: ++n, objectId: tile, option: 0 });
      for (let i = 0; i < 6; i++) { engine.tick++; gp.tick(); await gp.idle(); }
    };
    await pick();
    expect(a.has(herb)).toBe(0);
    expect(a.said(/Carry a light/)).toBe(true);
    await a.give('tallow_lantern', 1);
    a.d.inv.equipment[1] = a.d.inv.inventory.find((s) => s?.item === 'tallow_lantern')!;
    const dice = gp as unknown as { rand: () => number }, was = dice.rand;
    dice.rand = () => 0;
    await pick();
    dice.rand = was;
    expect(a.has(herb)).toBe(2);
  });
});

describe('wagons and ferries', () => {
  it('has a stop for every place on every line, that can be walked to, with no aggressive creature waiting by it', () => {
    const fierce = new Set(data.npcs.filter((c) => c.aggressive).map((c) => c.key));
    const spawns = spawnMonsters(world).filter((s) => fierce.has(s.kind));
    for (const line of TRANSIT) for (const home of line.stops) {
      const at = besideStop(line.kind, home);
      expect(stopAt(line.kind, home).tile, `${line.kind} ${home}`).toBeGreaterThanOrEqual(0);
      expect(world.data.reach[at.y * world.W + at.x], `${line.kind} ${home}`).toBe(1);
      expect(spawns.filter((s) => Math.hypot(s.x - at.x, s.y - at.y) < 8).map((s) => s.kind), `${line.kind} ${home}`).toEqual([]);
    }
  });

  it('takes the fare when it leaves, and carries whoever stayed by the stop', async () => {
    const a = await newcomer(besideStop('wagon', 'Hollowmere'));
    await a.give('coins', 500);
    const fare = gp.living.fare('Hollowmere', 'Thistlecombe');
    gp.handle(a.p, { t: 'living', seq: 1, a: 'ride', to: 'Thistlecombe' });
    expect(a.last('ride')?.to).toBe('Thistlecombe');
    a.tick();
    expect(a.has('coins'), 'nothing is paid before it leaves').toBe(500);
    clock += DEPART_MS;
    a.tick();
    await settle();
    expect(a.has('coins')).toBe(500 - fare);
    expect(a.last('ride')?.arrived).toBe('Thistlecombe');
    const there = stopAt('wagon', 'Thistlecombe');
    expect(Math.max(Math.abs(a.p.x - there.x), Math.abs(a.p.y - there.y))).toBeLessThanOrEqual(3);
  });

  it('goes without somebody who wandered off, and charges them nothing', async () => {
    const a = await newcomer(besideStop('wagon', 'Hollowmere'));
    await a.give('coins', 500);
    gp.handle(a.p, { t: 'living', seq: 1, a: 'ride', to: 'Embervale' });
    a.put(world.spawn);
    const far = { x: a.p.x, y: a.p.y };
    clock += DEPART_MS;
    a.tick();
    await settle();
    expect(a.has('coins')).toBe(500);
    expect({ x: a.p.x, y: a.p.y }).toEqual(far);
  });

  it('refuses without the fare, to a place off its lines, and away from a stop', async () => {
    const a = await newcomer(besideStop('wagon', 'Hollowmere'));
    gp.handle(a.p, { t: 'living', seq: 1, a: 'ride', to: 'Thistlecombe' });
    expect(a.said(/The fare is/)).toBe(true);
    await a.give('coins', 500);
    gp.handle(a.p, { t: 'living', seq: 2, a: 'ride', to: 'Fernwick' });
    expect(a.said(/Nothing is going there/)).toBe(true);
    a.put({ x: world.spawn.x, y: world.spawn.y + 3 });
    gp.handle(a.p, { t: 'living', seq: 3, a: 'ride', to: 'Thistlecombe' });
    expect(a.said(/need to be at the stop/)).toBe(true);
    expect(stopsFrom('ferry', 'Fernwick')).toContain('Cinderlea');
  });
});

describe('the dark and the cold', () => {
  it('leaves new players alone, and costs the unready aim until they carry a light', async () => {
    const dark = openGround('dark');
    const green = await newcomer(dark, 1);
    green.tick();
    expect(gp.living.aim(green.p.id)).toBe(1);
    const a = await newcomer(dark, 40);
    a.tick();
    expect(a.last('exposure')).toEqual({ t: 'exposure', kind: 'dark', shielded: false });
    expect(gp.living.aim(a.p.id)).toBe(EXPOSURE.aim);
    expect(gp.living.noticed(a.p.id)).toBe(EXPOSURE.notice);
    a.d.inv.equipment[6] = { item: 'tallow_lantern', qty: 1 };
    a.tick();
    expect(a.last('exposure')?.shielded).toBe(true);
    expect(gp.living.aim(a.p.id)).toBe(1);
    expect(gp.living.noticed(a.p.id)).toBe(0);
  });

  it('tires the runner in the cold until a draught warms them, and does nothing in town', async () => {
    const a = await newcomer(openGround('cold'), 40);
    a.tick();
    expect(a.p.strain).toBe(EXPOSURE.gait);
    a.d.boosts.set('accuracy', { amount: 1, until: engine.tick + 1000 });
    a.tick();
    expect(a.p.strain).toBe(1);
    a.put(world.spawn);
    a.tick();
    expect(a.last('exposure')?.kind).toBeNull();
    const lamp = data.shops.find((s) => s.key === 'general_store')!.stock.find((i) => i.item === 'tallow_lantern');
    expect(lamp, 'a lantern can be bought').toBeDefined();
  });
});

describe('town rushes and the watch', () => {
  it('starts a rush from much gathering, sells cheaper, and takes one order each', async () => {
    const town = world.data.settlements.find((s) => s.name === 'Thistlecombe')!;
    const a = await newcomer({ x: town.x, y: town.y + 1 });
    expect(gp.living.rushIn('Thistlecombe')).toBeNull();
    for (let i = 0; i < RUSH.gathers; i++) gp.living.gathered(a.p, 'woodcutting', 'oak_logs');
    expect(gp.living.rushIn('Thistlecombe')?.item).toBe('oak_logs');
    expect(a.said(/Timber rush at Thistlecombe/)).toBe(true);
    const buyRate = data.shops.find((s) => s.key === 'general_store')!.buyRate;
    expect(gp.living.price('Thistlecombe', 'tallow_lantern', 60, buyRate)).toBe(54);
    expect(gp.living.price('Hollowmere', 'tallow_lantern', 60, buyRate)).toBe(60);
    for (const e of data.shops.find((s) => s.key === 'general_store')!.stock) {
      const now = gp.living.price('Thistlecombe', e.item, e.price, buyRate);
      // a price only ever comes down, and never to where the shop would buy it straight back at a profit
      expect(now, e.item).toBeLessThanOrEqual(e.price);
      if (now < e.price) expect(now, e.item).toBeGreaterThan(data.itemMap.get(e.item)!.value * buyRate);
    }
    await a.give('oak_logs', RUSH.order + 5);
    gp.handle(a.p, { t: 'living', seq: 1, a: 'deliver' });
    gp.handle(a.p, { t: 'living', seq: 2, a: 'deliver' });
    await settle();
    expect(a.has('oak_logs')).toBe(5);
    expect(a.has('coins')).toBe(data.itemMap.get('oak_logs')!.value * RUSH.order);
    expect(a.said(/filled this order already/)).toBe(true);
    clock += RUSH.rushFor + 1;
    expect(gp.living.rushIn('Thistlecombe')).toBeNull();
  });

  it('puts the watch on alert after much killing outside town, and pays contracts more', async () => {
    const town = world.data.settlements.find((s) => s.name === 'Aldermere')!;
    const a = await newcomer({ x: town.x + town.r + 20, y: town.y });
    const prey = [...gp.combat.monsters.values()].find((m) => m.def.key === 'sporeling')!;
    for (let i = 0; i < RUSH.kills; i++) gp.living.killed(a.p, { ...prey, x: a.p.x, y: a.p.y });
    expect(gp.living.onAlert('Aldermere')).toBe(true);
    expect(gp.living.marksFactor(a.p)).toBe(RUSH.marks);
    // and armoured ones of what was hunted come looking
    const raiders = [...gp.combat.monsters.values()].filter((m) => m.def.key === 'patrol_sporeling');
    expect(raiders.length).toBeGreaterThan(0);
    expect(raiders.length).toBeLessThanOrEqual(PATROL.count);
    expect(raiders[0]!.def.hitpoints).toBe(prey.def.hitpoints * PATROL.hitpoints);
    clock += RUSH.alertFor + 1;
    expect(gp.living.marksFactor(a.p)).toBe(1);
  });

  it('pays everyone who did their share against a raider, by blood or by breaking its stance', async () => {
    const town = world.data.settlements.find((s) => s.name === 'Mossbank')!;
    const at = { x: town.x + town.r + 20, y: town.y };
    const [first, second, watcher] = [await newcomer(at), await newcomer(at), await newcomer(at)];
    const base = data.npcs.find((c) => c.key === 'sporeling')!;
    const m = gp.combat.place({ ...base, key: 'patrol_sporeling', name: 'Armoured sporeling', hitpoints: 100 }, at.x, at.y, 500)!;
    m.damage.set(first.p.id, 70);
    m.damage.set(second.p.id, 30);
    m.damage.set(watcher.p.id, 2);
    (gp.combat as unknown as { kill(m: object): void }).kill(m);
    await settle();
    const thanks = base.combatLevel * PATROL.thanks;
    const thanked = new RegExp(`thanks you: ${thanks} coins`);
    expect(first.said(thanked)).toBe(true);
    expect(second.said(thanked)).toBe(true);
    expect(watcher.said(/thanks you/)).toBe(false);
  });
});
