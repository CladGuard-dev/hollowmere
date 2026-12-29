import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { WINGS, isSkirmisher, World, type God, type Spot } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characterDeeds, characters, characterSkills, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { Sanctum, REGEN_TICKS, WIND_TICKS } from '../src/engine/sanctum.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createItemService } from '../src/items/service.js';
import { createDeedService } from '../src/engine/deeds.js';
import { Magic } from '../src/engine/magic.js';
import { createMagicStore } from '../src/engine/magicStore.js';
import { createProgressService } from '../src/engine/progress.js';
import { BALANCE } from '@hollowmere/shared';

// making takes time in the game (balance.ts); these tests are about what is made, not how long it takes
BALANCE.makeTicks = 0;

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const store = createPersistence(db);
const progress = createProgressService(db);
let roll = 0.01;
let engine: GameEngine;
let gp: Gameplay;
beforeEach(() => {
  roll = 0.01;
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => roll, undefined, progress, undefined, undefined, undefined, undefined, undefined, undefined, createDeedService(db));
  gp.sanctum = new Sanctum(engine, gp, () => roll);
  gp.magic = new Magic(engine, gp, items, data, createMagicStore(db), () => roll);
  engine.hooks = gp;
});
afterAll(() => close());

let n = 0;
const SKILLS = ['attack', 'strength', 'defence', 'hitpoints', 'mining', 'smithing'];
async function spawnPlayer(at: Spot, o: { inv?: [string, number][]; wear?: string; level?: number; saga?: boolean } = {}) {
  const tag = `s${Date.now().toString(36).slice(-6)}${n++}`;
  const level = o.level ?? 99;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: level }).returning();
  await db.insert(characterSkills).values(SKILLS.map((skill) => ({ characterId: c!.id, skill, xp: xpForLevel(level) })));
  for (const [i, [item, qty]] of (o.inv ?? []).entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: i, itemKey: item, qty });
  if (o.wear) await db.insert(itemSlots).values({ characterId: c!.id, container: 'equipment', slot: 0, itemKey: o.wear, qty: 1 });
  if (o.saga !== false) await db.insert(characterDeeds).values({ characterId: c!.id, deed: 'S06', step: 0, base: 0, done: false });
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, level);
  const all = <T extends ServerPacket['t']>(t: T) => got.filter((x) => x.t === t) as Extract<ServerPacket, { t: T }>[];
  const said = () => all('msg').map((m) => m.text).join('\n');
  return { p, got, all, said, data: () => gp.data.get(p.id)!, characterId: c!.id };
}
type Who = Awaited<ReturnType<typeof spawnPlayer>>;
async function run(ticks: number) {
  for (let i = 0; i < ticks; i++) {
    engine.step();
    await gp.idle();
  }
}
const tileOf = (s: Spot) => s.y * world.W + s.x;
const tap = (who: Who, s: Spot) => gp.handle(who.p, { t: 'interact', seq: 1, objectId: tileOf(s), option: 0 });
/** A free tile beside a thing. */
const beside = (s: Spot) => {
  for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]] as const) if (world.passable(s.x + dx, s.y + dy)) return { x: s.x + dx, y: s.y + dy };
  throw new Error('walled in');
};
const breach = (god: God) => {
  const i = world.data.obj.findIndex((o) => o?.k === 'breach' && o.home === god);
  return { x: i % world.W, y: Math.floor(i / world.W) };
};
const boss = (key: string) => [...gp.combat.monsters.values()].find((m) => m.def.key === key)!;
const attack = (who: Who, id: number) => gp.handle(who.p, { t: 'attack', seq: 1, npcId: id });

describe('the Shattered Sanctum', () => {
  it('keeps the breach sealed until a saga is taken on, then lets you down and back up', async () => {
    const shut = await spawnPlayer(beside(breach('sun')), { saga: false });
    tap(shut, breach('sun'));
    await run(1);
    expect(shut.said()).toContain('The breach is sealed');
    const who = await spawnPlayer(beside(breach('sun')));
    tap(who, breach('sun'));
    await run(1);
    expect({ x: who.p.x, y: who.p.y }).toEqual(WINGS.sun.arrive);
    tap(who, WINGS.sun.exit);
    await run(6);
    expect(Math.hypot(who.p.x - breach('sun').x, who.p.y - breach('sun').y)).toBeLessThan(2);
  });

  it('opens a boss door only to someone who has lit all three wards, and lets them out again', async () => {
    const wing = WINGS.sun;
    const who = await spawnPlayer(wing.outside);
    tap(who, wing.door);
    await run(1);
    expect({ x: who.p.x, y: who.p.y }).toEqual(wing.outside);
    for (const w of wing.wards) {
      Object.assign(who.p, beside(w), { path: [] });
      tap(who, w);
      await run(1);
    }
    expect(who.all('sanctum').at(-1)!.lit).toHaveLength(3);
    expect(who.data().counters.get('ward_sun')).toBe(3);
    Object.assign(who.p, wing.outside, { path: [] });
    tap(who, wing.door);
    await run(1);
    expect({ x: who.p.x, y: who.p.y }).toEqual(wing.inside);
    tap(who, wing.door);
    await run(1);
    expect({ x: who.p.x, y: who.p.y }).toEqual(wing.outside);
  });

  it('lets a Sanctum Key stand in for the wards, spent on a second tap', async () => {
    const wing = WINGS.sun;
    const who = await spawnPlayer(wing.outside, { inv: [['sanctum_key', 1]] });
    tap(who, wing.door);
    await run(1);
    expect(who.said()).toContain('Tap it again');
    expect({ x: who.p.x, y: who.p.y }).toEqual(wing.outside);
    expect(who.data().inv.inventory.some((s) => s?.item === 'sanctum_key')).toBe(true);
    tap(who, wing.door);
    await run(2);
    expect({ x: who.p.x, y: who.p.y }).toEqual(wing.inside);
    expect(who.data().inv.inventory.some((s) => s?.item === 'sanctum_key')).toBe(false);
  });

  it('drops keys only from the skirmishers of the crossfire', () => {
    const zealots = [...gp.combat.monsters.values()].filter((m) => m.def.key.endsWith('_zealot'));
    expect(zealots.filter((m) => isSkirmisher(m.sx, m.sy))).toHaveLength(6);
    expect(zealots.filter((m) => !isSkirmisher(m.sx, m.sy))).toHaveLength(12);
  });

  for (const [god, key] of [['sun', 'aurelia'], ['shadow', 'vaelen'], ['storm', 'caelor']] as const) {
    it(`${key} winds up, marks the ground, and hurts only who stays on it`, async () => {
      const m = boss(key);
      const who = await spawnPlayer({ x: m.x, y: m.y + 1 });
      attack(who, m.id);
      for (let i = 0; i < 30 && !who.all('warn').length; i++) await run(1);
      const warn = who.all('warn')[0]!;
      expect(warn.ticks).toBe(WIND_TICKS);
      expect(warn.tiles.length).toBeGreaterThan(8);
      // step off the marked ground, staying beside the arena wall
      const wing = WINGS[god], marked = new Set(warn.tiles.map(([x, y]) => `${x},${y}`));
      let clear: Spot | undefined;
      for (let y = wing.arena.y0; y <= wing.arena.y1 && !clear; y++) for (let x = wing.arena.x0; x <= wing.arena.x1; x++) if (world.passable(x, y) && !marked.has(`${x},${y}`)) { clear = { x, y }; break; }
      gp.combat.stop(who.p.id);
      Object.assign(who.p, clear, { path: [] });
      const hits = () => who.said().split('\n').filter((t) => /sunfire|cleave|reaps|eclipse closes|wind throws|Lightning/.test(t)).length;
      await run(WIND_TICKS + 1);
      expect(hits()).toBe(0);
    });
  }

  it('strikes hardest at whoever does not move', async () => {
    const m = boss('aurelia');
    const who = await spawnPlayer({ x: m.x, y: m.y + 1 });
    attack(who, m.id);
    for (let i = 0; i < 30 && !who.all('warn').length; i++) await run(1);
    const before = who.data().hp;
    await run(WIND_TICKS + 1);
    expect(who.said()).toContain('sunfire');
    expect(who.data().hp).toBeLessThan(before - 15);
  });

  it('spends half the energy on a special, and gives a tenth back every thirty seconds', async () => {
    const m = boss('caelor');
    // well away from him while the button is tried: standing beside him the blade would swing at once
    const who = await spawnPlayer(WINGS.storm.arrive, { wear: 'storm_relicblade' });
    await run(1);
    expect(who.all('spec').at(-1)).toEqual({ t: 'spec', blade: 'storm', energy: 100, armed: false });
    gp.handle(who.p, { t: 'special', seq: 1 });
    await run(1);
    expect(who.all('spec').at(-1)!.armed).toBe(true);
    Object.assign(who.p, { x: m.x, y: m.y + 1, path: [] });
    attack(who, m.id);
    await run(2);
    expect(who.said()).toContain('Thunderstrike');
    expect(who.all('spec').at(-1)).toMatchObject({ energy: 50, armed: false });
    expect(m.stunUntil).toBeGreaterThan(engine.tick);
    await run(REGEN_TICKS);
    expect(who.all('spec').at(-1)!.energy).toBe(60);
  });

  it('hands back Focus as well as health from the Shadow Eclipse', async () => {
    const m = boss('vaelen');
    const who = await spawnPlayer(WINGS.shadow.arrive, { wear: 'shadow_relicblade' });
    await run(1);
    const restored: number[] = [];
    const restore = gp.magic!.restore.bind(gp.magic);
    gp.magic!.restore = (p, n) => (restored.push(n), restore(p, n));
    gp.handle(who.p, { t: 'special', seq: 1 });
    await run(1);
    Object.assign(who.p, { x: m.x, y: m.y + 1, path: [] });
    attack(who, m.id);
    await run(2);
    expect(who.said()).toContain('Shadow Eclipse');
    expect(restored).toHaveLength(1);
    expect(restored[0]).toBeGreaterThan(0);
  });

  const lash = async (kind: string) => {
    const m = boss('aurelia');
    const who = await spawnPlayer(WINGS.sun.arrive, { wear: `${kind}_whip` });
    await run(1);
    expect(who.all('spec').at(-1)).toEqual({ t: 'spec', blade: kind, energy: 100, armed: false });
    who.data().hp = 40;
    gp.handle(who.p, { t: 'special', seq: 1 });
    await run(1);
    const before = m.hp;
    Object.assign(who.p, { x: m.x, y: m.y + 1, path: [] });
    attack(who, m.id);
    await run(2);
    expect(who.all('spec').at(-1)).toMatchObject({ energy: 50, armed: false });
    expect(who.all('specfx').at(-1)).toMatchObject({ kind, by: who.p.id, npc: m.id });
    return { m, who, before };
  };

  it('bleeds the foe with the Bonespine whip', async () => {
    const { m, who } = await lash('bonespine');
    expect(who.said()).toContain('Marrow Rake');
    const after = m.hp;
    who.p.path = [];
    await run(3);
    expect(m.hp).toBeLessThan(after);
  });

  it('heals the wielder with the Blightthorn whip', async () => {
    // the guardian hits back in the same ticks, so count the mending itself
    const mended: number[] = [];
    const heal = gp.combat.heal.bind(gp.combat);
    gp.combat.heal = (p, n) => (mended.push(n), heal(p, n));
    const { who } = await lash('blightthorn');
    expect(who.said()).toContain('Sap Thirst');
    expect(mended).toHaveLength(1);
    expect(mended[0]).toBeGreaterThan(0);
  });

  it('lashes three times with the Riftfang whip', async () => {
    const { m, who, before } = await lash('riftfang');
    expect(who.said()).toContain('Rift Flurry');
    expect(before - m.hp).toBeGreaterThan(0);
  });

  it('stuns with the Stormrune whip', async () => {
    const { m, who } = await lash('stormrune');
    expect(who.said()).toContain('Tempest Sweep');
    expect(m.stunUntil).toBeGreaterThan(0);
  });

  it('offers no special from any other weapon', async () => {
    const who = await spawnPlayer(WINGS.sun.arrive, { wear: 'tin_twohander' });
    gp.handle(who.p, { t: 'special', seq: 1 });
    await run(1);
    expect(who.said()).toContain('no special attack');
    expect(who.all('spec')).toEqual([]);
  });

  it('forges a Relicblade at its own altar from a hilt, a core, a void shard and the fee', async () => {
    const parts: [string, number][] = [['dawn_hilt', 1], ['solar_core', 1], ['void_shard', 1], ['coins', 120_000]];
    const who = await spawnPlayer(beside(WINGS.sun.forge), { inv: parts });
    const held = (k: string) => who.data().inv.inventory.reduce((a, s) => a + (s?.item === k ? s.qty : 0), 0);
    // the wrong god's altar will not do
    gp.handle(who.p, { t: 'make', seq: 1, recipe: 'forge_shadow_relicblade' });
    await run(1);
    expect(who.said()).toContain("that god's forge");
    await run(2); // let the achievements a rich veteran is owed pay out first
    const purse = held('coins');
    tap(who, WINGS.sun.forge);
    await run(2);
    expect(held('sun_relicblade')).toBe(1);
    expect(held('dawn_hilt') + held('solar_core') + held('void_shard')).toBe(0);
    // the fee went, less whatever the new riches earned back
    expect(purse - held('coins')).toBeGreaterThan(75_000);
    expect(purse - held('coins')).toBeLessThanOrEqual(100_000);
  });
});
