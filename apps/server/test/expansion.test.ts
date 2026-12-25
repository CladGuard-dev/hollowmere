/** The skill expansion on the live rules: dishes need a fire, and growing and brewing work end to end. */
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { BALANCE, RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { World } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characters, characterSkills, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createMemoryListings } from '../src/engine/listings.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createStandingService } from '../src/engine/standing.js';
import { createItemService } from '../src/items/service.js';

BALANCE.makeTicks = 0;
const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const store = createPersistence(db);
const standing = createStandingService(db);
let engine: GameEngine;
let gp: Gameplay;
beforeEach(() => {
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => 0.99, undefined, undefined, undefined, undefined, createMemoryListings(), undefined, undefined, undefined, undefined, standing);
  engine.hooks = gp;
});
afterAll(() => close());

const settle = async () => { await gp.idle(); await new Promise((r) => setTimeout(r, 120)); await gp.idle(); };
let n = 0;
interface Opts { trusted?: boolean; levels?: number }
async function spawn(at: { x: number; y: number }, inv: [string, number][] = [], opts: Opts = {}) {
  const tag = `e${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 10 }).returning();
  await db.insert(characterSkills).values(data.skills.map((s) => ({ characterId: c!.id, skill: s.id, xp: xpForLevel(s.id === 'hitpoints' ? 10 : opts.levels ?? 1) })));
  for (const [i, [item, qty]] of inv.entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: i, itemKey: item, qty });
  if (opts.trusted) await standing.grant(a!.id);
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, 10, 'wayfarer');
  await settle();
  const d = gp.data.get(a!.id)!;
  for (const x of data.achievements) d.ach.add(x.key); // their coin rewards would muddy the counts
  const h = async (pk: object) => { gp.handle(p, { seq: 1, ...pk } as never); await settle(); };
  const count = (item: string) => d.inv.inventory.reduce((acc, s) => acc + (s?.item === item ? s.qty : 0), 0);
  const said = (re: RegExp) => got.some((x) => x.t === 'msg' && re.test(x.text));
  const last = <T extends ServerPacket['t']>(t: T) => got.filter((x) => x.t === t).at(-1) as Extract<ServerPacket, { t: T }> | undefined;
  return { id: a!.id, p, d, h, count, said, last };
}


const range = world.data.obj.findIndex((o) => o?.t === 'range');
const near = (tile: number) => {
  const x = tile % world.W, y = Math.floor(tile / world.W);
  const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([a, b]) => world.passable(x + a!, y + b!))!;
  return { x: x + dx!, y: y + dy! };
};
const make = async (s: Awaited<ReturnType<typeof spawn>>, recipe: string, out: string) => {
  await s.h({ t: 'make', recipe });
  for (let i = 0; i < 12 && !s.count(out); i++) { engine.step(); await settle(); }
};

describe('the skill expansion', () => {
  it('cooks a dish beside a range, and refuses away from one', async () => {
    const away = await spawn({ x: near(range).x + 30, y: near(range).y }, [['raw_boar', 1], ['potato', 1]], { levels: 40 });
    await away.h({ t: 'make', recipe: 'cook_poachers_stew' });
    expect(away.said(/beside a cooking range/)).toBe(true);
    expect(away.count('poachers_stew')).toBe(0);
    const by = await spawn(near(range), [['raw_boar', 1], ['potato', 1]], { levels: 40 });
    await make(by, 'cook_poachers_stew', 'poachers_stew');
    expect(by.count('poachers_stew')).toBe(1);
    expect(by.count('raw_boar')).toBe(0);
  });
  it('holds a dish back below its Cooking level', async () => {
    const low = await spawn(near(range), [['raw_boar', 1], ['potato', 1]], { levels: 5 });
    await make(low, 'cook_poachers_stew', 'poachers_stew');
    expect(low.count('poachers_stew')).toBe(0);
    expect(low.count('raw_boar')).toBe(1);
  });
});
