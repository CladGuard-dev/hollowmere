/** Royal Writs: spent once, moved whole, earned only from shards, and sealed at the Exchange. */
import { afterAll, describe, expect, it } from 'vitest';
import { eq, inArray } from 'drizzle-orm';
import { RENOWN_BY_TIER, loadGameData } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, waxSealFee, type ServerPacket } from '@hollowmere/shared';
import { World } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, auditLog, characterDeeds, characters, itemSlots } from '../src/db/schema.js';
import { createCharterService } from '../src/engine/charter.js';
import { createDeedService } from '../src/engine/deeds.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createStandingService } from '../src/engine/standing.js';
import { Writs } from '../src/engine/writs.js';
import { createItemService } from '../src/items/service.js';
import { createListingsService } from '../src/engine/listings.js';

const data = loadGameData();
const { db, close } = createDb(process.env.DATABASE_URL!);
const charter = createCharterService(db);
const world = new World();
const items = createItemService(db, data);
const store = createPersistence(db);
const listings = createListingsService(db);
const made: number[] = [];
afterAll(async () => {
  if (made.length) await db.delete(accounts).where(inArray(accounts.id, made));
  await close();
});

/** Enough finished deeds to make this much Renown. */
function deedsFor(renown: number) {
  const out: string[] = [];
  let n = 0;
  for (const d of data.deeds) {
    if (n >= renown) break;
    out.push(d.id);
    n += RENOWN_BY_TIER[d.tier];
  }
  return out;
}

const engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
const gp = new Gameplay(engine, items, data, () => 0.99, undefined, undefined, undefined, undefined, listings, undefined, undefined, undefined, createDeedService(db), createStandingService(db));
engine.hooks = gp;
gp.charter = charter;
gp.writs = new Writs(gp, db, items, charter);

let n = 0;
async function play(opts: { renown?: number; pack?: [string, number][] } = {}) {
  const tag = `w${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: 1, y: 1, hitpoints: 10 }).returning();
  made.push(a!.id);
  for (const deed of deedsFor(opts.renown ?? 0)) await db.insert(characterDeeds).values({ characterId: c!.id, deed, done: true });
  for (const [slot, [itemKey, qty]] of (opts.pack ?? []).entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot, itemKey, qty });
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, 1600, 1100, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, 10, 'wayfarer');
  await gp.idle();
  const said = (re: RegExp) => got.some((x) => x.t === 'msg' && re.test(x.text));
  const h = async (...pks: object[]) => { for (const pk of pks) gp.handle(p, { seq: 1, ...pk } as never); await new Promise((r) => setTimeout(r, 120)); await gp.idle(); };
  const has = async (item: string) => (await db.select().from(itemSlots).where(eq(itemSlots.characterId, c!.id))).filter((r) => r.itemKey === item).reduce((s, r) => s + r.qty, 0);
  return { p, d: gp.data.get(a!.id)!, said, h, has, id: a!.id, name: tag };
}

describe('Royal Writs', () => {
  it('is spent once however many times it is redeemed at once, and gives no Renown', async () => {
    const a = await play({ pack: [['royal_writ_14d', 1]] });
    const before = gp.renownOf(a.d), start = Date.now();
    await a.h({ t: 'writ', action: 'redeem', slot: 0 }, { t: 'writ', action: 'redeem', slot: 0 });
    const { until } = await charter.of(a.id);
    expect(until).toBeGreaterThanOrEqual(start + 14 * 86_400_000);
    expect(until).toBeLessThan(start + 15 * 86_400_000);
    expect(await a.has('royal_writ_14d')).toBe(0);
    expect(gp.patron(a.d)).toBe(true);
    expect(gp.renownOf(a.d)).toBe(before);
  });

  it('is gifted only between people with 10 Renown, and moves whole', async () => {
    const a = await play({ renown: 10, pack: [['royal_writ_30d', 1]] });
    const green = await play();
    await a.h({ t: 'writ', action: 'gift', slot: 0, to: green.name });
    expect(a.said(/needs 10 Renown before a Writ can reach them/)).toBe(true);
    expect(await a.has('royal_writ_30d')).toBe(1);
    const b = await play({ renown: 10 });
    await a.h({ t: 'writ', action: 'gift', slot: 0, to: b.name.toUpperCase() });
    expect(await a.has('royal_writ_30d')).toBe(0);
    expect(await b.has('royal_writ_30d')).toBe(1);
    const c = await play({ pack: [['royal_writ_30d', 1]] });
    await c.h({ t: 'writ', action: 'gift', slot: 0, to: b.name });
    expect(await c.has('royal_writ_30d')).toBe(1);
  });

  it('sells at the board for nine tenths, the tenth destroyed, and only to someone with 10 Renown', async () => {
    const at = world.data.obj.findIndex((o) => o?.t === 'board');
    const x = at % world.W, y = Math.floor(at / world.W);
    const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([i, j]) => world.passable(x + i!, y + j!))!;
    const stand = async (who: Awaited<ReturnType<typeof play>>) => { engine.teleport(who.id, x + dx!, y + dy!); who.d.listTile = at; };
    const seller = await play({ renown: 10, pack: [['royal_writ_30d', 1]] });
    await stand(seller);
    await seller.h({ t: 'market', action: 'list', slot: 0, qty: 1, price: 50_000 });
    expect(await seller.has('royal_writ_30d')).toBe(0);
    const [listing] = await listings.mine(seller.d.characterId);
    const green = await play({ pack: [['coins', 60_000]] });
    await stand(green);
    await green.h({ t: 'market', action: 'buy', id: listing!.id });
    expect(green.said(/Royal Writs needs 10 Renown/)).toBe(true);
    const buyer = await play({ renown: 10, pack: [['coins', 60_000]] });
    await stand(buyer);
    await buyer.h({ t: 'market', action: 'buy', id: listing!.id });
    expect([await buyer.has('royal_writ_30d'), await buyer.has('coins')]).toEqual([1, 10_000]);
    expect(await listings.pendingOf(seller.d.characterId)).toBe(45_000);
  });

  it('writes down, for staff, a pair who pass both a Writ and coins', async () => {
    const a = await play({ renown: 10, pack: [['royal_writ_30d', 1]] }), b = await play({ renown: 10 });
    await a.h({ t: 'writ', action: 'gift', slot: 0, to: b.name });
    const flags = async () => (await db.select().from(auditLog).where(eq(auditLog.action, 'writ.gift_and_coins'))).filter((r) => r.target!.split(':').includes(String(a.d.characterId))).length;
    expect(await flags()).toBe(0);
    await gp.writs!.noteCoinTrade(a.d.characterId, b.d.characterId, [], [{ item: 'coins', qty: 9000 }]);
    expect(await flags()).toBe(1);
  });

  it('cannot be dropped', async () => {
    const a = await play({ renown: 10, pack: [['royal_writ_30d', 1]] });
    await a.h({ t: 'item', slot: 0, action: 'drop' });
    expect(await a.has('royal_writ_30d')).toBe(1);
  });

  it('is crafted from ten shards and no fewer', async () => {
    const a = await play({ pack: [['writ_shard', 9]] });
    await a.h({ t: 'writ', action: 'craft', slot: 0 });
    expect([await a.has('writ_shard'), await a.has('royal_writ_30d')]).toEqual([9, 0]);
    const b = await play({ pack: [['writ_shard', 10]] });
    await b.h({ t: 'writ', action: 'craft', slot: 0 }, { t: 'writ', action: 'craft', slot: 0 });
    expect([await b.has('writ_shard'), await b.has('royal_writ_30d')]).toEqual([0, 1]);
  });

  it('pays a shard on every tenth contract with Vex or the High Warden, and no other', async () => {
    const a = await play();
    for (const [master, streak] of [['vex', 9], ['vex', 10], ['high_warden', 20], ['nobody', 30]] as const) await gp.writs!.contractDone(a.p, a.d, master, streak);
    expect(await a.has('writ_shard')).toBe(2);
  });

  it('pays one shard, once, for each Renown milestone', async () => {
    const a = await play({ renown: 240 });
    expect(await a.has('writ_shard')).toBe(2);
    await gp.writs!.renownShards(a.p, a.d);
    a.d.counters.delete('writ_ms_200');
    await gp.writs!.renownShards(a.p, a.d);
    expect(await a.has('writ_shard')).toBe(2);
  });

  it('takes a tenth of the price as the wax seal', () => {
    expect([waxSealFee(1000), waxSealFee(999), waxSealFee(1)]).toEqual([100, 100, 1]);
  });
});
