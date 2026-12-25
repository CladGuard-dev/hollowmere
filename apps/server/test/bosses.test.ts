import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { World } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characterDeeds, characters, characterSkills } from '../src/db/schema.js';
import { ENRAGE_HIT, LEAN } from '../src/engine/combat.js';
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

describe('quest bosses', () => {
  it('marks one tile, then nine, and hits only someone still on them', async () => {
    const f = await challenger();
    await untilWarned(f.warns, 1);
    expect(f.warns()[0]!.tiles).toEqual([[f.p.x, f.p.y]]);
    const before = f.hp();
    await run(f.boss.def.attackSpeedTicks + 1); // stayed put
    expect(before - f.hp()).toBe(f.boss.def.maxHit * 2);
    await untilWarned(f.warns, 2);
    const wide = f.warns()[1]!.tiles;
    expect(wide.length).toBeGreaterThan(1);
    expect(wide).toContainEqual([f.p.x, f.p.y]);
    expect(f.said()).toContain('Get well clear!');
    const hp = f.hp();
    await run(f.boss.def.attackSpeedTicks + 1);
    expect(hp - f.hp()).toBe(Math.round(f.boss.def.maxHit * 1.5));
  });

  it('turns aside a style that is leaned on', async () => {
    const f = await challenger();
    expect(f.boss.guard).toBeUndefined();
    await run(LEAN * 6);
    expect(f.boss.guard).toBe('melee');
    expect(f.said()).toContain('Try another way.');
  });

  it('turns vicious in its last quarter, once, and calms down when the fight is over', async () => {
    const f = await challenger();
    await run(3);
    f.boss.hp = Math.floor(f.boss.def.hitpoints / 4);
    gp.combat.harm(f.p, f.boss, 1);
    gp.combat.harm(f.p, f.boss, 1);
    expect(f.boss.enraged).toBe(true);
    expect(f.said().split(f.boss.def.cry!).length).toBe(2);
    expect(ENRAGE_HIT).toBeGreaterThan(0);
    engine.leave(f.p.id);
    await run(3);
    expect(f.boss.enraged).toBe(false);
    expect(f.boss.hp).toBe(f.boss.def.hitpoints);
  });
});
