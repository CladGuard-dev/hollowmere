import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { World } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characters, characterSkills, itemSlots } from '../src/db/schema.js';
import { type Monster } from '../src/engine/combat.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createItemService } from '../src/items/service.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const store = createPersistence(db);
let roll = 0.01;
let engine: GameEngine;
let gp: Gameplay;
beforeEach(() => {
  roll = 0.01;
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => roll);
  engine.hooks = gp;
});
afterAll(() => close());

let n = 0;
const SKILLS = ['attack', 'strength', 'defence', 'hitpoints', 'woodcutting', 'mining', 'fishing', 'cooking', 'firemaking', 'smithing'];
async function spawnPlayer(at: { x: number; y: number }, inv: [string, number][] = [], hp = 10, levels: Record<string, number> = {}) {
  const tag = `c${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: hp }).returning();
  await db.insert(characterSkills).values(SKILLS.map((skill) => ({ characterId: c!.id, skill, xp: xpForLevel(levels[skill] ?? (skill === 'hitpoints' ? 10 : 1)) })));
  for (const [i, [item, qty]] of inv.entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: i, itemKey: item, qty });
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, hp);
  const all = <T extends ServerPacket['t']>(t: T) => got.filter((x) => x.t === t) as Extract<ServerPacket, { t: T }>[];
  const xpIn = (skill: string) => all('xp').filter((x) => x.skill === skill).reduce((s, x) => s + x.gained, 0);
  return { p, got, all, xpIn, data: () => gp.data.get(p.id)! };
}
async function run(ticks: number) {
  for (let i = 0; i < ticks; i++) {
    engine.step();
    await gp.idle();
  }
}
const cheb = (ax: number, ay: number, bx: number, by: number) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
/** A monster of this kind with no other monster within `clear` tiles, and a free tile next to it. */
function lonely(kind: string, clear = 6) {
  const all = [...gp.combat.monsters.values()];
  for (const m of all) {
    if (m.def.key !== kind || all.some((o) => o !== m && cheb(o.x, o.y, m.x, m.y) <= clear)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const) if (world.passable(m.x + dx, m.y + dy)) return { m, stand: { x: m.x + dx, y: m.y + dy } };
  }
  throw new Error('no lonely ' + kind);
}
const freeze = (m: Monster) => {
  // Keep test monsters from wandering off between setup and the first swing.
  m.sx = m.x;
  m.sy = m.y;
};

describe('melee combat', () => {
  it('attacking a mudling trains attack and hitpoints, kills it, and drops loot for the killer', async () => {
    const { m, stand } = lonely('mudling');
    freeze(m);
    const pl = await spawnPlayer(stand);
    gp.handle(pl.p, { t: 'attack', seq: 1, npcId: m.id });
    await run(30);
    expect(pl.xpIn('attack')).toBeGreaterThan(0);
    expect(pl.xpIn('hitpoints')).toBeGreaterThan(0);
    expect(pl.got.some((x) => x.t === 'msg' && /defeat the mudling/.test(x.text))).toBe(true);
    expect([...gp.ground.values()].some((g) => g.item === 'coins' && g.owner === pl.p.id)).toBe(true);
    expect(pl.all('hits').flatMap((h) => h.list).some(([k, id]) => k === 0 && id === m.id)).toBe(true);
  });
  it('walks over to a monster up to the edge of view', async () => {
    const { m } = lonely('mudling');
    freeze(m);
    const from = world.findPath(m.x, m.y, (x, y) => cheb(x, y, m.x, m.y) >= 20, 20000)!.at(-1)!;
    const pl = await spawnPlayer({ x: from % world.W, y: Math.floor(from / world.W) });
    gp.handle(pl.p, { t: 'attack', seq: 1, npcId: m.id });
    await run(45);
    expect(pl.all('hits').flatMap((h) => h.list).some(([k, id, dmg]) => k === 0 && id === m.id && dmg > 0)).toBe(true);
  });
  it('trains the chosen style', async () => {
    const { m, stand } = lonely('mudling');
    freeze(m);
    const pl = await spawnPlayer(stand);
    gp.handle(pl.p, { t: 'style', seq: 1, style: 'strength' });
    gp.handle(pl.p, { t: 'attack', seq: 2, npcId: m.id });
    await run(12);
    expect(pl.xpIn('strength')).toBeGreaterThan(0);
    expect(pl.xpIn('attack')).toBe(0);
  });
  it('a dagger swings every 3 ticks, bare fists every 4', async () => {
    const { m, stand } = lonely('stone_warden', 0);
    freeze(m);
    const bare = await spawnPlayer(stand, [], 99, { hitpoints: 99, defence: 99 });
    gp.handle(bare.p, { t: 'attack', seq: 1, npcId: m.id });
    await run(13);
    const bareSwings = bare.all('hits').flatMap((h) => h.list).filter(([k]) => k === 0).length;
    engine.teleport(bare.p.id, 3, 3);
    gp.combat.stop(bare.p.id);
    m.hp = m.def.hitpoints;
    const stab = await spawnPlayer(stand, [['rust_dagger', 1]], 99, { hitpoints: 99, defence: 99 });
    gp.handle(stab.p, { t: 'item', seq: 1, slot: 0, action: 'equip' });
    await gp.idle();
    gp.handle(stab.p, { t: 'attack', seq: 2, npcId: m.id });
    await run(13);
    const stabSwings = stab.all('hits').flatMap((h) => h.list).filter(([k]) => k === 0).length;
    expect(bareSwings).toBe(4);
    expect(stabSwings).toBe(5);
  });
  it('walking away stops the attack', async () => {
    const { m, stand } = lonely('mudling');
    freeze(m);
    const pl = await spawnPlayer(stand);
    gp.handle(pl.p, { t: 'attack', seq: 1, npcId: m.id });
    await run(2);
    engine.queueMove(pl.p.id, stand.x, stand.y, false);
    expect(gp.combat.fighters.get(pl.p.id)!.target).toBeNull();
  });
});

describe('monsters', () => {
  it('aggressive monsters attack low-level players nearby, who fight back', async () => {
    const { m, stand } = lonely('thornwolf');
    freeze(m);
    const pl = await spawnPlayer(stand, [], 10, { hitpoints: 30, defence: 1 });
    await run(8);
    expect(m.target).toBe(pl.p.id);
    expect(pl.data().hp).toBeLessThan(30);
    expect(pl.all('hp').length).toBeGreaterThan(0);
    expect(gp.combat.fighters.get(pl.p.id)!.target).toBe(m.id);
  });
  it('give up the chase once you run far enough', async () => {
    const { m, stand } = lonely('thornwolf');
    freeze(m);
    const pl = await spawnPlayer(stand, [], 30, { hitpoints: 30 });
    await run(3);
    expect(m.target).toBe(pl.p.id);
    engine.teleport(pl.p.id, world.spawn.x, world.spawn.y);
    gp.combat.stop(pl.p.id);
    await run(2);
    expect(m.target).toBeNull();
    expect(m.hp).toBe(m.def.hitpoints);
  });
  it('respawn where they started', async () => {
    const { m, stand } = lonely('mudling');
    freeze(m);
    const pl = await spawnPlayer(stand);
    m.hp = 1;
    gp.handle(pl.p, { t: 'attack', seq: 1, npcId: m.id });
    await run(5);
    expect(m.dead).toBe(true);
    engine.teleport(pl.p.id, world.spawn.x, world.spawn.y);
    await run(m.def.respawnTicks + 1);
    expect(m.dead).toBe(false);
    expect(cheb(m.x, m.y, m.sx, m.sy)).toBeLessThanOrEqual(4);
  });
});

describe('death', () => {
  it('wakes you in Hollowmere with full health, and half your coins wait where you fell', async () => {
    const { m, stand } = lonely('duskbear');
    freeze(m);
    const pl = await spawnPlayer(stand, [['coins', 101]], 1, { hitpoints: 10 });
    await run(6);
    expect(pl.all('died')).toHaveLength(1);
    expect([pl.p.x, pl.p.y]).toEqual([world.spawn.x, world.spawn.y]);
    expect(pl.data().hp).toBe(10);
    const pile = [...gp.ground.values()].find((g) => g.item === 'coins');
    expect(pile).toMatchObject({ qty: 50, x: stand.x, y: stand.y, owner: pl.p.id });
    const inv = pl.all('items').at(-1)!.inv;
    expect(inv).toEqual([[0, 'coins', 51]]);
    expect(m.target).toBeNull();
  });
});

describe('recovery and visibility', () => {
  it('hitpoints come back slowly over time', async () => {
    const pl = await spawnPlayer(world.spawn, [], 5);
    await run(101);
    expect(pl.data().hp).toBe(6);
  });
  it('players only hear about monsters in view', async () => {
    const pl = await spawnPlayer(world.spawn);
    await run(1);
    const seen = pl.all('npcs').flatMap((x) => x.add);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every(([, , x, y]) => cheb(x, y, pl.p.x, pl.p.y) <= 24)).toBe(true);
  });
});
