import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { World } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characters, characterSkills, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createItemService } from '../src/items/service.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const store = createPersistence(db);
let engine: GameEngine;
let gp: Gameplay;
beforeEach(() => {
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => 0.25);
  engine.hooks = gp;
});
afterAll(() => close());

let n = 0;
const SKILLS = ['attack', 'strength', 'defence', 'hitpoints', 'woodcutting', 'mining', 'fishing', 'cooking', 'firemaking', 'smithing'];
async function spawnPlayer(at: { x: number; y: number }, inv: [string, number][] = []) {
  const tag = `x${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 10 }).returning();
  await db.insert(characterSkills).values(SKILLS.map((skill) => ({ characterId: c!.id, skill, xp: skill === 'hitpoints' ? xpForLevel(10) : 0 })));
  for (const [i, [item, qty]] of inv.entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: i, itemKey: item, qty });
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, 10, 'wayfarer');
  const last = <T extends ServerPacket['t']>(t: T) => got.filter((x) => x.t === t).at(-1) as Extract<ServerPacket, { t: T }> | undefined;
  const has = (item: string) => (last('items')?.inv ?? []).filter((s) => s[1] === item).reduce((acc, s) => acc + s[2], 0);
  const said = (re: RegExp) => got.some((x) => x.t === 'msg' && re.test(x.text));
  return { p, got, last, has, said };
}
const settle = async () => { await gp.idle(); await new Promise((r) => setTimeout(r, 120)); await gp.idle(); };

function besideBoard() {
  for (const i of world.data.obj.keys()) {
    const o = world.data.obj[i];
    if (!o || o.t !== 'board') continue;
    const x = i % world.W, y = Math.floor(i / world.W);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (world.passable(x + dx!, y + dy!)) return { tile: i, stand: { x: x + dx!, y: y + dy! } };
  }
  throw new Error('no board in the world');
}

describe('exchange player listings', () => {
  it('lists, sells in part, collects the coins, and takes a listing down', async () => {
    const b = besideBoard();
    const seller = await spawnPlayer(b.stand, [['ash_logs', 10]]);
    const buyer = await spawnPlayer(b.stand, [['coins', 500]]);
    gp.handle(seller.p, { t: 'interact', seq: 1, objectId: b.tile, option: 0 });
    gp.handle(buyer.p, { t: 'interact', seq: 1, objectId: b.tile, option: 0 });
    await settle();
    expect(seller.last('listings')?.listings).toEqual([]);

    // Seller lists 4 logs at 25 coins each: the logs leave the pack into escrow.
    gp.handle(seller.p, { t: 'market', seq: 2, action: 'list', slot: 0, qty: 4, price: 25 });
    await settle();
    expect(seller.has('ash_logs')).toBe(6);
    const board = seller.last('listings');
    expect(board?.mine.length).toBe(1);
    expect(board?.mine[0]).toMatchObject([expect.any(Number), 'ash_logs', 4, 25, expect.any(String)]);
    const id = board!.mine[0]![0];

    // The seller cannot buy their own listing.
    gp.handle(seller.p, { t: 'market', seq: 3, action: 'buy', id, qty: 1 });
    await settle();
    expect(seller.said(/your own listing/)).toBe(true);
    expect(seller.has('ash_logs')).toBe(6);

    // Buyer takes 2 of the 4: coins move to the seller's pending pot, not the pack.
    gp.handle(buyer.p, { t: 'market', seq: 2, action: 'buy', id, qty: 2 });
    await settle();
    expect(buyer.has('ash_logs')).toBe(2);
    expect(buyer.has('coins')).toBe(450);
    expect(buyer.last('listings')?.listings.find((r) => r[0] === id)?.[2]).toBe(2);

    // Buyer takes the rest; the listing disappears.
    gp.handle(buyer.p, { t: 'market', seq: 3, action: 'buy', id, qty: 2 });
    await settle();
    expect(buyer.has('ash_logs')).toBe(4);
    expect(buyer.has('coins')).toBe(400);
    expect(buyer.last('listings')?.listings.some((r) => r[0] === id)).toBe(false);

    // Seller collects 100 coins at the board.
    gp.handle(seller.p, { t: 'interact', seq: 4, objectId: b.tile, option: 0 });
    await settle();
    expect(seller.last('listings')?.pending).toBe(99); // 100, less the Exchange's tax
    gp.handle(seller.p, { t: 'market', seq: 5, action: 'collect' });
    await settle();
    expect(seller.has('coins')).toBe(99);
    expect(seller.last('listings')?.pending).toBe(0);

    // A fresh listing can be taken down again and the items come back.
    gp.handle(seller.p, { t: 'market', seq: 6, action: 'list', slot: 0, qty: 3, price: 10 });
    await settle();
    expect(seller.has('ash_logs')).toBe(3);
    const id2 = seller.last('listings')!.mine[0]![0];
    gp.handle(seller.p, { t: 'market', seq: 7, action: 'cancel', id: id2 });
    await settle();
    expect(seller.has('ash_logs')).toBe(6);
    expect(seller.last('listings')?.mine).toEqual([]);
  });

  it('refuses market actions away from the board', async () => {
    const b = besideBoard();
    const pl = await spawnPlayer({ x: b.stand.x + 30, y: b.stand.y }, [['ash_logs', 2]]);
    gp.handle(pl.p, { t: 'market', seq: 1, action: 'list', slot: 0, qty: 1, price: 5 });
    await settle();
    expect(pl.said(/Exchange board/)).toBe(true);
    expect(pl.has('ash_logs')).toBe(2);
  });
});
