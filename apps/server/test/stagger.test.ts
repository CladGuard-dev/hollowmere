/** Stagger bars, the three shapes of a boss's warned blow, and a kill shared (docs/COMBAT.md). */
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { World } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characterDeeds, characters, characterSkills } from '../src/db/schema.js';
import { POISE, poiseOf } from '../src/engine/combat.js';
import { createDeedService } from '../src/engine/deeds.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createProgressService } from '../src/engine/progress.js';
import { createItemService } from '../src/items/service.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const store = createPersistence(db);
const progress = createProgressService(db);
let engine: GameEngine;
let gp: Gameplay;
beforeEach(() => {
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  // every roll high: blows miss, so the fight lasts as long as the test wants
  gp = new Gameplay(engine, items, data, () => 0.99, undefined, progress, undefined, undefined, undefined, undefined, undefined, undefined, createDeedService(db));
  engine.hooks = gp;
});
afterAll(() => close());

let n = 0;
/** A player who has taken on the Widow's quest, standing beside her. */
async function challenger() {
  const boss = [...gp.combat.monsters.values()].find((m) => m.def.key === 'bell_widow')!;
  const at = [[0, 1], [1, 0], [-1, 0], [0, -1]].map(([dx, dy]) => ({ x: boss.x + dx!, y: boss.y + dy! })).find((t) => world.passable(t.x, t.y))!;
  const tag = `b${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 99 }).returning();
  await db.insert(characterSkills).values(['attack', 'strength', 'defence', 'hitpoints'].map((skill) => ({ characterId: c!.id, skill, xp: xpForLevel(99) })));
  await db.insert(characterDeeds).values({ characterId: c!.id, deed: boss.def.quest!, step: 0, base: 0, done: false });
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, 99);
  await gp.handle(p, { t: 'attack', seq: 1, npcId: boss.id });
  const warns = () => got.filter((x) => x.t === 'warn') as Extract<ServerPacket, { t: 'warn' }>[];
  const said = () => got.filter((x) => x.t === 'msg').map((x) => (x as Extract<ServerPacket, { t: 'msg' }>).text).join('\n');
  return { p, boss, warns, said, hp: () => gp.data.get(p.id)!.hp };
}
async function run(ticks: number) {
  for (let i = 0; i < ticks; i++) {
    engine.step();
    await gp.idle();
  }
}
/** Runs until the boss has marked the ground `count` times. */
async function untilWarned(warns: () => unknown[], count: number) {
  for (let i = 0; i < 200 && warns().length < count; i++) await run(1);
  expect(warns().length).toBe(count);
}

describe('stagger', () => {
  it('gives way under enough blows, loses the blow being drawn up, and then holds', async () => {
    const f = await challenger();
    const max = poiseOf(f.boss.def);
    expect(max).toBe(Math.max(POISE.least, Math.round(f.boss.def.hitpoints * POISE.boss)));
    await untilWarned(f.warns, 1);
    gp.combat.unsteady(f.p, f.boss, max - 1);
    expect(f.boss.warned).toBeDefined();
    gp.combat.unsteady(f.p, f.boss, 1);
    expect(f.boss.warned).toBeUndefined();
    expect(f.said()).toContain('the blow never falls');
    const hp = f.hp();
    await run(POISE.ticks - 1); // reeling: nothing comes
    expect(f.hp()).toBe(hp);
    gp.combat.unsteady(f.p, f.boss, max); // and it keeps its feet for a while
    expect(f.boss.poise).toBeUndefined();
  });

  it('is only for bosses and creatures with something to fear', () => {
    expect(poiseOf(data.npcs.find((n) => n.key === 'sheep')!)).toBe(0);
    expect(poiseOf(data.npcs.find((n) => n.key === 'quarry_golem')!)).toBeGreaterThan(0);
  });
});

describe('a boss at bay', () => {
  it('draws a narrow blow, a sweep, then drives a lane through its target', async () => {
    const f = await challenger();
    for (let i = 1; i <= 3; i++) {
      await untilWarned(f.warns, i);
      gp.data.get(f.p.id)!.hp = 99;
    }
    const [narrow, wide, lane] = f.warns();
    expect([narrow!.name, wide!.name, lane!.name]).toEqual(['Heavy blow', 'Ground sweep', 'Rending lane']);
    expect(lane!.tiles).toContainEqual([f.p.x, f.p.y]);
    const dx = Math.sign(f.p.x - f.boss.x), dy = Math.sign(f.p.y - f.boss.y);
    for (const [x, y] of lane!.tiles) expect((x - f.boss.x) * dy - (y - f.boss.y) * dx).toBe(0); // one straight line
  });
});
