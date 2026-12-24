/** The Exchange tax, the item sink, the limits on new accounts and the sanity limits (docs/ECONOMY.md). */
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadGameData, rawGoods, standingRule } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { World, resourceNodeKey, wardedGround, type WorldObject } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characters, characterSkills, itemSlots } from '../src/db/schema.js';
import { createTax, priceCeiling, runSink, sinkItem } from '../src/engine/economy.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay, GATHER_LIMIT_TICKS } from '../src/engine/gameplay.js';
import { createMemoryListings } from '../src/engine/listings.js';
import { Market } from '../src/engine/market.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createStandingService } from '../src/engine/standing.js';
import { createItemService } from '../src/items/service.js';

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

function beside(pred: (o: WorldObject, x: number, y: number) => boolean) {
  for (let i = 0; i < world.data.obj.length; i++) {
    const o = world.data.obj[i];
    const x = i % world.W, y = Math.floor(i / world.W);
    if (!o || !pred(o, x, y)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (world.passable(x + dx!, y + dy!)) return { tile: i, stand: { x: x + dx!, y: y + dy! } };
  }
  throw new Error('nothing like that in the world');
}
const board = () => beside((o) => o.t === 'board');
const booth = () => beside((o) => o.t === 'booth');

describe('the Exchange tax', () => {
  it('cannot be dodged by selling a coin at a time', () => {
    const tax = createTax(150);
    let paid = 0;
    for (let i = 0; i < 1000; i++) paid += tax.take(1, 10);
    expect(paid).toBe(150);
    expect(tax.take(2, 1)).toBe(0);
    expect(createTax(10_000).take(1, 5)).toBe(4); // never the last coin
  });

  it('comes out of a board sale, and goes to the sink', async () => {
    const b = board();
    const seller = await spawn(b.stand, [['ash_logs', 20]], { trusted: true });
    const buyer = await spawn(b.stand, [['coins', 2000]], { trusted: true });
    await seller.h({ t: 'interact', objectId: b.tile, option: 0 });
    await buyer.h({ t: 'interact', objectId: b.tile, option: 0 });
    await seller.h({ t: 'market', action: 'list', slot: 0, qty: 20, price: 100 });
    await buyer.h({ t: 'market', action: 'buy', id: seller.last('listings')!.mine[0]![0] });
    await seller.h({ t: 'interact', objectId: b.tile, option: 0 });
    expect(buyer.count('coins')).toBe(0);
    expect(seller.last('listings')?.pending).toBe(1970);
    expect(gp.sinkFund).toBe(30);
  });

  it('comes out of a sale to the brokers', async () => {
    const b = booth();
    const pl = await spawn(b.stand, [['tin_bar', 20]], { trusted: true });
    await pl.h({ t: 'interact', objectId: b.tile, option: 0 });
    const gross = pl.last('shop')!.quote!.sell['tin_bar:20']![0];
    await pl.h({ t: 'shop', action: 'sell', slot: 0, qty: 1 });
    expect(pl.count('coins')).toBe(gross - Math.floor(gross * 0.015));
  });
});

describe('a new account', () => {
  const raw = rawGoods(data);

  it('counts what is unworked as raw, and what has been worked as not', () => {
    for (const k of ['tin_ore', 'coal', 'void_shard', 'ash_logs', 'ash_shafts', 'raw_minnow', 'raw_gravecarp', 'potato', 'leather_hide', 'arcanesilk_thread', 'rough_gem', 'tin_bar', 'minnow']) expect(raw.has(k), k).toBe(true);
    for (const k of ['tin_shortsword', 'linen_cloth', 'coins']) expect(raw.has(k), k).toBe(false);
  });

  it('cannot pass raw goods on by the brokers, the board, a trade or the floor', async () => {
    const b = booth();
    const pl = await spawn(b.stand, [['tin_ore', 5], ['tin_shortsword', 1]]);
    await pl.h({ t: 'interact', objectId: b.tile, option: 0 });
    await pl.h({ t: 'shop', action: 'sell', slot: 0, qty: 5 });
    expect(pl.count('tin_ore')).toBe(5);
    expect(pl.said(/cannot sell the brokers raw goods/)).toBe(true);
    await pl.h({ t: 'shop', action: 'sell', slot: 1, qty: 1 });
    expect(pl.count('tin_shortsword')).toBe(0);

    const at = board();
    const lister = await spawn(at.stand, [['ash_logs', 5]]);
    await lister.h({ t: 'interact', objectId: at.tile, option: 0 });
    await lister.h({ t: 'market', action: 'list', slot: 0, qty: 5, price: 10 });
    expect(lister.count('ash_logs')).toBe(5);

    const friend = await spawn(at.stand, [], { trusted: true });
    await lister.h({ t: 'trade', action: 'request', target: friend.id });
    await friend.h({ t: 'trade', action: 'accept' });
    await lister.h({ t: 'trade', action: 'offer', slot: 0, qty: 5 });
    expect(lister.count('ash_logs')).toBe(5);
    expect(lister.said(/cannot trade away raw goods/)).toBe(true);
    await lister.h({ t: 'trade', action: 'cancel' });

    await lister.h({ t: 'item', action: 'drop', slot: 0 });
    const dropped = [...gp.ground.values()].find((g) => g.item === 'ash_logs')!;
    expect(dropped.publicAt).toBe(Infinity);
    await friend.h({ t: 'pickup', groundId: dropped.id });
    expect(friend.count('ash_logs')).toBe(0);
    await lister.h({ t: 'pickup', groundId: dropped.id });
    expect(lister.count('ash_logs')).toBe(5);
    // Raw goods lost in a fight stay the loser's too.
    gp.spawnGround('coal', 3, at.stand.x, at.stand.y, friend.id, lister.id);
    expect([...gp.ground.values()].find((g) => g.item === 'coal')!.owner).toBe(lister.id);
  });

  it('gets three places on the board, where a trusted one gets ten', async () => {
    const at = board();
    const pl = await spawn(at.stand, [['tin_shortsword', 1], ['tin_shortsword', 1], ['tin_shortsword', 1], ['tin_shortsword', 1]]);
    await pl.h({ t: 'interact', objectId: at.tile, option: 0 });
    for (let slot = 0; slot < 4; slot++) await pl.h({ t: 'market', action: 'list', slot, qty: 1, price: 10 });
    expect(pl.last('listings')!.mine.length).toBe(3);
    expect(pl.count('tin_shortsword')).toBe(1);
  });

  it('is kept off the richer rocks and trees of the warded places, but not the starter ones', async () => {
    const rich = beside((o, x, y) => resourceNodeKey(o) === 'yew_tree' && wardedGround(world.data, x, y) && y > world.data.deepwildY);
    const pl = await spawn(rich.stand, [['tin_axe', 1]], {});
    pl.d.xp.woodcutting = xpForLevel(30);
    await pl.h({ t: 'interact', objectId: rich.tile, option: 0 });
    expect(pl.said(/border warden/)).toBe(true);
    expect(pl.d.action).toBeNull();

    const old = await spawn(rich.stand, [['tin_axe', 1]], { trusted: true });
    old.d.xp.woodcutting = xpForLevel(30);
    await old.h({ t: 'interact', objectId: rich.tile, option: 0 });
    expect(old.d.action?.kind).toBe('gather');

    const elsewhere = beside((o, x, y) => resourceNodeKey(o) === 'yew_tree' && !wardedGround(world.data, x, y));
    const free = await spawn(elsewhere.stand, [['tin_axe', 1]]);
    await free.h({ t: 'interact', objectId: elsewhere.tile, option: 0 });
    expect(free.said(/border warden/)).toBe(false);
  });

  it('is trusted for good once it has made its name', async () => {
    const at = board();
    const pl = await spawn(at.stand, [], { levels: 10 }); // total level well past the mark, no Renown yet
    expect(pl.last('standing')).toMatchObject({ trusted: false, renown: 0 });
    // whichever rule stands today: the first one, or 10 Renown once the quests for it are in
    const rule = standingRule(data);
    expect(pl.last('standing')!.total).toBeGreaterThanOrEqual(rule.totalLevel);
    for (const { id } of data.deeds.filter((q) => q.tier === 'errand').slice(0, rule.renown)) pl.d.deeds.set(id, { deed: id, step: 2, base: 0, done: true });
    gp.poke(pl.p, pl.d);
    await settle();
    expect(pl.last('standing')).toMatchObject({ trusted: true, renown: rule.renown });
    expect(await standing.has(pl.id)).toBe(true);
  });
});

describe('sanity limits', () => {
  it('refuses a price far above what a thing is worth', async () => {
    const at = board();
    const pl = await spawn(at.stand, [['tin_bar', 1]], { trusted: true });
    await pl.h({ t: 'interact', objectId: at.tile, option: 0 });
    await pl.h({ t: 'market', action: 'list', slot: 0, qty: 1, price: priceCeiling(data.itemMap.get('tin_bar')!.value) + 1 });
    expect(pl.count('tin_bar')).toBe(1);
  });

  it('slows a run of listings', async () => {
    const at = board();
    const pl = await spawn(at.stand, [['tin_bar', 1]], { trusted: true });
    await pl.h({ t: 'interact', objectId: at.tile, option: 0 });
    for (let i = 0; i < 8; i++) {
      await pl.h({ t: 'market', action: 'list', slot: 0, qty: 1, price: 10 });
      await pl.h({ t: 'market', action: 'cancel', id: pl.last('listings')!.mine[0]?.[0] ?? 0 });
    }
    expect(pl.said(/Slow down/)).toBe(true);
  });

  it('stops one click gathering after ten minutes', async () => {
    const tin = beside((o) => resourceNodeKey(o) === 'minnow_shoal');
    const pl = await spawn(tin.stand, [['small_net', 1]]);
    await pl.h({ t: 'interact', objectId: tin.tile, option: 0 });
    gp.tick();
    expect(pl.d.action).not.toBeNull();
    pl.d.action!.started -= GATHER_LIMIT_TICKS;
    gp.tick();
    expect(pl.d.action).toBeNull();
    expect(pl.said(/stop to rest/)).toBe(true);
  });
});

describe('the item sink', () => {
  const sword = 'cobalt_longsword'; // tier 5
  const value = data.itemMap.get(sword)!.value;

  it('deals only in high-tier gear and tools', () => {
    expect(sinkItem(data, sword)).toBe(true);
    for (const k of ['tin_longsword', 'voidalloy_bar', 'voidalloy_arrows', 'coins']) expect(sinkItem(data, k), k).toBe(false);
  });

  it('destroys the brokers\' excess, then buys cheap listings with tax it holds, and no more', async () => {
    const market = new Market(data);
    market.entry(sword)!.stock = 7;
    const listings = createMemoryListings();
    await listings.create(1, 'a', sword, 4, Math.floor(value * 0.5));
    await listings.create(2, 'b', sword, 1, value * 3); // too dear: left alone
    const done = await runSink(data, market, listings, value, { keep: 5, perRound: 5, payRate: 0.9, minTier: 5 });
    expect(market.entries.get(sword)!.stock).toBe(2); // five a round, all from the shelf
    expect(done.fund).toBe(value);

    const next = await runSink(data, market, listings, value, { keep: 0, perRound: 5, payRate: 0.9, minTier: 5 });
    expect(market.entries.get(sword)!.stock).toBe(0);
    expect(next.destroyed[sword]).toBe(4); // 2 off the shelf, 2 bought: all the fund runs to
    expect(next.spent).toBe(Math.floor(value * 0.5) * 2);
    expect(await listings.pendingOf(1)).toBe(next.spent);
    expect((await listings.open(10)).map((r) => r.qty).sort()).toEqual([1, 2]);
  });
});
