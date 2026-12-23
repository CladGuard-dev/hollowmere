import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { World, huntTiles, inReach, safeSpots, type Creature } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characters, characterSkills, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createTradeLog } from '../src/engine/trades.js';
import { createItemService } from '../src/items/service.js';

/* The safe spots the client paints, stood on against the real combat loop. */
const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const store = createPersistence(db);
let roll = 0.2;
let engine: GameEngine;
let gp: Gameplay;
beforeEach(() => {
  roll = 0.2;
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
const creatures = (): Creature[] => [...gp.combat.monsters.values()].filter((m) => !m.dead).map((m) => ({ id: m.id, x: m.x, y: m.y, range: m.def.range }));

/** For creatures of this kind, a marked tile and the creature it can shoot from there. */
function marked(kind: string, howMany: number) {
  const out: { target: number; spot: [number, number] }[] = [];
  const open = (x: number, y: number) => world.passable(x, y);
  for (const m of gp.combat.monsters.values()) {
    if (out.length >= howMany) break;
    if (m.def.key !== kind) continue;
    const beside = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).find(([dx, dy]) => open(m.x + dx, m.y + dy));
    if (!beside) continue;
    const mons = creatures().filter((o) => Math.abs(o.x - m.x) <= 24 && Math.abs(o.y - m.y) <= 24);
    const spot = safeSpots(world, { px: m.x + beside[0], py: m.y + beside[1], near: 11, range: 7, mons, open })
      .find(([x, y]) => inReach(world, x, y, m.x, m.y, 7) && !huntTiles(world, { x: m.x, y: m.y, range: m.def.range }).has(y * world.W + x));
    if (spot) out.push({ target: m.id, spot });
  }
  return out;
}

describe('marked safe spots', () => {
  it.each(['thornwolf', 'boar', 'sheep'])('an archer on a marked tile shoots a %s for a minute and is never struck', async (kind) => {
    const found = marked(kind, 4);
    expect(found.length).toBeGreaterThan(0);
    for (const { target, spot } of found) {
      const pl = await spawnPlayer({ x: spot[0], y: spot[1] }, [['ash_shortbow', 1], ['tin_arrows', 200]], 10, { ranged: 5 });
      gp.handle(pl.p, { t: 'item', seq: 1, slot: 0, action: 'equip' });
      await gp.idle();
      gp.handle(pl.p, { t: 'attack', seq: 2, npcId: target });
      await run(100);
      expect([pl.p.x, pl.p.y], 'the archer stays put').toEqual(spot);
      expect(pl.all('hits').flatMap((h) => h.list).filter((h) => h[0] === 1 && h[1] === pl.p.id)).toEqual([]);
      expect(pl.all('swings').flatMap((s) => s.list).filter((s) => s[2] === 1 && s[3] === pl.p.id)).toEqual([]);
      expect(pl.all('shots').length).toBeGreaterThan(0);
      engine.leave(pl.p.id);
      gp.combat.leave(pl.p.id);
    }
  });
});

describe('no marked tile can be reached by any creature', () => {
  it.each([['by the river, where boars are on both banks', 1659, 979, 0], ['by a lone pair of boars', 1188, 829, 1]])('holds %s', (_where, px, py, atLeast) => {
    const open = (x: number, y: number) => world.passable(x, y);
    const mons = creatures().filter((o) => Math.abs(o.x - px) <= 18 && Math.abs(o.y - py) <= 18);
    const spots = safeSpots(world, { px, py, near: 11, range: 7, mons, open });
    expect(spots.length).toBeGreaterThanOrEqual(atLeast);
    const reached = new Set<number>();
    for (const m of mons) huntTiles(world, m, reached);
    expect(spots.filter(([x, y]) => reached.has(y * world.W + x)).length, `of ${spots.length} marked tiles, reachable`).toBe(0);
  });
});

describe('last traded prices', () => {
  it('a sale to the brokers and a sale off the board are remembered, per unit', async () => {
    const log = createTradeLog(db);
    gp.tradeLog = log;
    await log.record('iron_bar', 40, 'sold');
    await log.record('iron_bar', 44, 'board');
    const again = createTradeLog(db);
    await again.load();
    expect(again.of(['iron_bar', 'tin_bar'])).toEqual({ iron_bar: [44, 'board', expect.any(Number)] });
  });
});
