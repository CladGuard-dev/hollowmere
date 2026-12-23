import { afterAll, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { loadGameData } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, type ServerPacket } from '@hollowmere/shared';
import { WORLD_VERSION, World, hallOf } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characterPatches, characters, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createItemService } from '../src/items/service.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const store = createPersistence(db, { spawn: world.spawn, crops: data.cropMap });
afterAll(() => close());

let n = 0;
async function character(worldVersion?: number) {
  const tag = `s${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: 140, y: 90, ...(worldVersion ? { worldVersion } : {}) }).returning();
  return { account: a!.id, id: c!.id };
}
const bank = async (id: number) => (await db.select().from(itemSlots).where(and(eq(itemSlots.characterId, id), eq(itemSlots.container, 'bank')))).map((r) => [r.slot, r.itemKey, r.qty]).sort();

describe('a character from the old map', () => {
  it('is moved to Hollowmere once, with a seed banked for every crop, and told so', async () => {
    const c = await character(1);
    const grown = new Date();
    await db.insert(characterPatches).values([4001, 4002, 4003].map((patch, i) => ({ characterId: c.id, patch, crop: i < 2 ? 'potato' : 'cabbage', plantedAt: grown, readyAt: grown })));
    await db.insert(itemSlots).values({ characterId: c.id, container: 'bank', slot: 0, itemKey: 'potato_seed', qty: 5 });

    // Several logins at once must still pay out only once.
    const loads = await Promise.all([store.load(c.account), store.load(c.account), store.load(c.account)]);
    for (const l of loads) expect([l!.x, l!.y]).toEqual([world.spawn.x, world.spawn.y]);
    await store.load(c.account);
    expect(await bank(c.id)).toEqual([[0, 'potato_seed', 7], [1, 'cabbage_seed', 1]]);
    expect(await db.select().from(characterPatches).where(eq(characterPatches.characterId, c.id))).toEqual([]);
    const [row] = await db.select().from(characters).where(eq(characters.id, c.id));
    expect(row!.worldVersion).toBe(WORLD_VERSION);

    const engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
    const gp = new Gameplay(engine, createItemService(db, data), data, Math.random, store);
    const got: ServerPacket[] = [];
    const told = () => got.filter((x) => x.t === 'msg' && /The land has shifted/.test(x.text)).length;
    const p = engine.join(c.account, 'x', world.spawn.x, world.spawn.y, RUN_ENERGY_MAX, (x) => void got.push(x));
    await gp.join(p, c.id, 10);
    expect(told()).toBe(1);
    await gp.join(p, c.id, 10);
    expect(told()).toBe(1);
    await gp.idle();
  });
  it('saved since only buildings were added: stays put with their crops, unless they are now inside a wall', async () => {
    const hall = hallOf(world.data)!;
    const stuckStore = createPersistence(db, { spawn: world.spawn, crops: data.cropMap, stuck: (x, y) => !world.passable(x, y) });
    const free = await character(2), walled = await character(2);
    await db.update(characters).set({ x: hall.x0, y: hall.y0 }).where(eq(characters.id, walled.id));
    const open = { x: hall.x0 + 4, y: hall.y0 + 7 };
    await db.update(characters).set(open).where(eq(characters.id, free.id));
    const grown = new Date();
    await db.insert(characterPatches).values({ characterId: walled.id, patch: 4001, crop: 'potato', plantedAt: grown, readyAt: grown });
    const stay = await stuckStore.load(free.account);
    expect([stay!.x, stay!.y]).toEqual([open.x, open.y]);
    const moved = await stuckStore.load(walled.account);
    expect([moved!.x, moved!.y]).toEqual([world.spawn.x, world.spawn.y]);
    expect(await db.select().from(characterPatches).where(eq(characterPatches.characterId, walled.id))).toHaveLength(1);
    expect(stuckStore.takeLandShift(walled.id)).toBe(false);
    for (const c of [free, walled]) expect((await db.select().from(characters).where(eq(characters.id, c.id)))[0]!.worldVersion).toBe(WORLD_VERSION);
  });
  it('leaves new characters where they are', async () => {
    const c = await character();
    const l = await store.load(c.account);
    expect([l!.x, l!.y]).toEqual([140, 90]);
    const [row] = await db.select().from(characters).where(eq(characters.id, c.id));
    expect(row!.worldVersion).toBe(WORLD_VERSION);
    expect(store.takeLandShift(c.id)).toBe(false);
  });
});
