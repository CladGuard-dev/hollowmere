import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { AGGRO_RANGE, FIERCE_CLEAR, SPAWN_CLEAR, TOWN_GROUND, World, isWayTile, onTownGround, rawSpawns, spawnBeasts, spawnMonsters, townGap } from '@hollowmere/world';
import { eq } from 'drizzle-orm';
import { Gameplay } from '../src/engine/gameplay.js';
import { createDb } from '../src/db/client.js';
import { accounts, characters, characterSkills, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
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
  gp = new Gameplay(engine, items, data, () => roll, store);
  engine.hooks = gp;
});
afterAll(() => close());

let n = 0;
const SKILLS = ['attack', 'strength', 'defence', 'hitpoints', 'woodcutting', 'mining', 'fishing', 'cooking', 'firemaking', 'smithing'];
async function spawnPlayer(at: { x: number; y: number }, inv: [string, number][] = [], hp = 10, levels: Record<string, number> = {}, mode: 'wayfarer' | 'lone_hearth' | 'emberbound' = 'wayfarer') {
  const tag = `c${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: hp, mode }).returning();
  await db.insert(characterSkills).values(SKILLS.map((skill) => ({ characterId: c!.id, skill, xp: xpForLevel(levels[skill] ?? (skill === 'hitpoints' ? 10 : 1)) })));
  for (const [i, [item, qty]] of inv.entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: i, itemKey: item, qty });
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, hp, mode);
  const all = <T extends ServerPacket['t']>(t: T) => got.filter((x) => x.t === t) as Extract<ServerPacket, { t: T }>[];
  const xpIn = (skill: string) => all('xp').filter((x) => x.skill === skill).reduce((s, x) => s + x.gained, 0);
  return { p, got, all, xpIn, data: () => gp.data.get(p.id)!, characterId: c!.id };
}
async function run(ticks: number) {
  for (let i = 0; i < ticks; i++) {
    engine.step();
    await gp.idle();
  }
}
const cheb = (ax: number, ay: number, bx: number, by: number) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
/**
 * A monster of this kind with a free tile next to it, alone: monsters live in groups, so any others within
 * `clear` tiles are taken out of the world for the length of the test.
 */
function lonely(kind: string, clear = 6, where: (x: number, y: number) => boolean = () => true) {
  const all = [...gp.combat.monsters.values()];
  for (const m of all) {
    if (m.def.key !== kind || !where(m.x, m.y)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const) if (world.passable(m.x + dx, m.y + dy)) {
      for (const o of all) if (o !== m && cheb(o.x, o.y, m.x, m.y) <= clear) {
        (gp.combat as unknown as { unfile(x: Monster): void }).unfile(o);
        o.dead = true;
      }
      return { m, stand: { x: m.x + dx, y: m.y + dy } };
    }
  }
  throw new Error('no ' + kind);
}
import type { Monster } from '../src/engine/combat.js';

const DWELLERS = new Set(['courtyard_rat', 'cellar_rat']);
const fierce = new Set(data.npcs.filter((n) => n.aggressive).map((n) => n.key));
/** Leaves one creature in the world. */
function only(m: Monster) {
  for (const o of [...gp.combat.monsters.values()]) if (o !== m) {
    (gp.combat as unknown as { unfile(x: Monster): void }).unfile(o);
    o.dead = true;
  }
}

describe('where creatures live', () => {
  const now = spawnMonsters(world), raw = rawSpawns(world);
  const all = [...now, ...spawnBeasts(world, new Set(now.map((s) => s.y * world.W + s.x)))];

  it('none of the wild is drawn near a settlement, the fierce further than the harmless', () => {
    const near = all.filter((m) => !DWELLERS.has(m.kind) && townGap(world, m.x, m.y) < (fierce.has(m.kind) ? FIERCE_CLEAR : SPAWN_CLEAR));
    expect(near).toEqual([]);
  });
  it('moving them keeps every creature, in the same place in the list, on a square of its own', () => {
    expect(now.map((m) => m.kind)).toEqual(raw.map((m) => m.kind));
    expect(new Set(now.map((m) => m.y * world.W + m.x)).size).toBe(now.length);
    expect(now.every((m) => world.passable(m.x, m.y))).toBe(true);
  });
});

describe('who starts a fight', () => {
  /** A wolf, with a free straight line of five squares running from it. */
  function wolf(ok: (x: number, y: number) => boolean) {
    for (const m of gp.combat.monsters.values()) {
      if (m.def.key !== 'thornwolf') continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const at = { x: m.x + dx * AGGRO_RANGE, y: m.y + dy * AGGRO_RANGE };
        if (world.passable(at.x, at.y) && ok(at.x, at.y)) return { m, at };
      }
    }
    throw new Error('no wolf');
  }

  it('a fierce creature starts on someone five squares off', async () => {
    const { m, at } = wolf((x, y) => !isWayTile(world.tile(x, y)));
    only(m);
    const pl = await spawnPlayer(at);
    await run(1);
    expect(m.target).toBe(pl.p.id);
  });
  it('but not on someone standing on a road', async () => {
    const { m, at } = wolf(() => true);
    only(m);
    const was = world.tile(at.x, at.y);
    world.data.tiles[at.y * world.W + at.x] = 10;
    try {
      await spawnPlayer(at);
      await run(1);
      expect(m.target).toBeNull();
    } finally {
      world.data.tiles[at.y * world.W + at.x] = was;
    }
  });
  it('gives up at the edge of a town, healed, and never steps in', async () => {
    const town = world.data.settlements.find((s) => s.name === 'Thistlecombe')!;
    const m = [...gp.combat.monsters.values()].find((o) => o.def.key === 'thornwolf')!;
    only(m);
    // set it down just outside the town's ground, where the way in is open
    const edge = town.r + TOWN_GROUND;
    let y = town.y;
    for (; !(world.passable(town.x + edge + 1, y) && world.passable(town.x + edge, y) && world.passable(town.x + edge - 1, y)); y++);
    const pl = await spawnPlayer({ x: town.x + edge - 1, y }, [], 99, { hitpoints: 99, defence: 99 });
    Object.assign(m, { x: town.x + edge + 1, y, sx: town.x + edge + 1, sy: y, hp: 3, target: pl.p.id });
    (gp.combat as unknown as { file(x: Monster): void; engaged: Set<Monster> }).file(m);
    (gp.combat as unknown as { engaged: Set<Monster> }).engaged.add(m);
    for (let i = 0; i < 20; i++) {
      await run(1);
      expect(onTownGround(world, m.x, m.y)).toBe(false);
    }
    expect(m.target).toBeNull();
    expect(m.hp).toBe(m.def.hitpoints);
  });
});
