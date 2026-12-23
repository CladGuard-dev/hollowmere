/** What Renown unlocks, and the day the 10-Renown gate opens (docs/RENOWN.md). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadGameData, standingRule, type Deed } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, assemblyFee, blockSlots, exchangeTaxBp, lampWeek, presetSlots, teleportTable, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { World } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characterDeeds, characterSkills, characters, itemSlots, renownGate } from '../src/db/schema.js';
import { createDeedService } from '../src/engine/deeds.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createListingsService } from '../src/engine/listings.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createProgressService } from '../src/engine/progress.js';
import { createStandingService, openGate } from '../src/engine/standing.js';
import { createItemService } from '../src/items/service.js';

const real = loadGameData();
// Enough stand-in quests to reach any total, so every reward can be tried before the real quests exist.
const errand = real.deeds.find((q) => q.id === 'E02')!;
const stand: Deed[] = Array.from({ length: 280 }, (_, i) => ({ ...errand, id: `X${i}` }));
const data = { ...real, deeds: [...real.deeds, ...stand], deedMap: new Map([...real.deedMap, ...stand.map((q) => [q.id, q] as const)]) };

const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const store = createPersistence(db);
const standing = createStandingService(db);
let engine: GameEngine;
let gp: Gameplay;
beforeAll(() => {
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => 0.99, undefined, createProgressService(db), undefined, undefined, createListingsService(db), undefined, undefined, undefined, createDeedService(db), standing);
  engine.hooks = gp;
});
afterAll(async () => { await gp.idle(); await close(); });

const settle = async () => { await gp.idle(); await new Promise((r) => setTimeout(r, 120)); await gp.idle(); };
let n = 0;
async function character(renown = 0, inv: [string, number][] = []) {
  const tag = `r${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: world.spawn.x, y: world.spawn.y, hitpoints: 10 }).returning();
  await db.insert(characterSkills).values(data.skills.map((s) => ({ characterId: c!.id, skill: s.id, xp: xpForLevel(s.id === 'hitpoints' ? 10 : 1) })));
  for (const [i, [item, qty]] of inv.entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: i, itemKey: item, qty });
  if (renown) await db.insert(characterDeeds).values(stand.slice(0, renown).map((q) => ({ characterId: c!.id, deed: q.id, step: 9, done: true })));
  return { account: a!.id, id: c!.id, tag };
}
async function play(who: Awaited<ReturnType<typeof character>>, at: { x: number; y: number }) {
  const got: ServerPacket[] = [];
  const p = engine.join(who.account, who.tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, who.id, 10, 'wayfarer');
  await settle();
  const d = gp.data.get(who.account)!;
  for (const x of data.achievements) d.ach.add(x.key);
  const h = async (pk: object) => { gp.handle(p, { seq: 1, ...pk } as never); await settle(); };
  const said = (re: RegExp) => got.some((x) => x.t === 'msg' && re.test(x.text));
  const last = <T extends ServerPacket['t']>(t: T) => got.filter((x) => x.t === t).at(-1) as Extract<ServerPacket, { t: T }> | undefined;
  const go = (to: { x: number; y: number }) => engine.teleport(p.id, to.x, to.y);
  return { p, d, h, said, last, go, got };
}
function beside(t: string) {
  for (let i = 0; i < world.data.obj.length; i++) {
    if (world.data.obj[i]?.t !== t) continue;
    const x = i % world.W, y = Math.floor(i / world.W);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (world.passable(x + dx!, y + dy!)) return { tile: i, stand: { x: x + dx!, y: y + dy! } };
  }
  throw new Error(`no ${t}`);
}
const teleports = teleportTable(world.data.settlements);

describe('the numbers', () => {
  it('turn over exactly at their Renown', () => {
    expect([exchangeTaxBp(44), exchangeTaxBp(45)]).toEqual([150, 100]);
    expect([blockSlots(14), blockSlots(15), blockSlots(149), blockSlots(150)]).toEqual([0, 1, 1, 3]);
    expect([presetSlots(149), presetSlots(150)]).toEqual([5, 10]);
    expect([assemblyFee(1000, 199), assemblyFee(1000, 200)]).toEqual([1000, 750]);
    const monday = Date.UTC(2026, 11, 28);
    expect(lampWeek(monday)).toBe(lampWeek(monday - 1) + 1);
  });
});

describe('the 10-Renown gate', () => {
  it('keeps the gentler first rule until the quests can pay for it', () => {
    const only = (k: number) => standingRule({ deeds: stand.slice(0, k) });
    expect(only(9)).toMatchObject({ open: false, renown: 3, totalLevel: 75 });
    expect(only(10)).toEqual({ open: true, renown: 10, totalLevel: 0 });
  });

  it('lets everyone who had already played through, once, and nobody who comes after', async () => {
    await db.delete(renownGate);
    const before = await character();
    expect(await openGate(db)).toBe(true);
    expect(await standing.has(before.account)).toBe(true);
    const after = await character();
    expect(await openGate(db)).toBe(false);
    expect(await standing.has(after.account)).toBe(false);
    const pl = await play(after, world.spawn);
    expect(pl.last('standing')).toMatchObject({ trusted: false, renown: 0 });
    expect(pl.last('perks')!.gate).toEqual({ renown: 10, total: 0 });
  });

  it('opens to a new account at 10 Renown, not 9', async () => {
    const nine = await play(await character(9), world.spawn);
    expect(nine.d.trusted).toBe(false);
    const ten = await play(await character(10), world.spawn);
    expect(ten.d.trusted).toBe(true);
  });
});

describe('rewards', () => {
  it('15: a home to wake in, only from 15 and only in a settlement', async () => {
    const town = world.data.settlements.find((s) => s.name === 'Kestrelgate')!;
    const at = beside('well').stand;
    const poor = await play(await character(14), at);
    await poor.h({ t: 'renown', action: 'home' });
    expect(gp.wakeAt(poor.p.id)).toEqual(world.spawn);
    const pl = await play(await character(15), at);
    const spot = [...Array(100).keys()].map((i) => ({ x: town.x + (i % 10) - 5, y: town.y + Math.floor(i / 10) - 5 })).find((s) => world.passable(s.x, s.y))!;
    pl.go(spot);
    await pl.h({ t: 'renown', action: 'home' });
    expect(gp.wakeAt(pl.p.id)).toEqual(spot);
    expect(pl.last('perks')!.home).toBe('Kestrelgate');
  });

  it('30: the lamp pays the weakest skill once a week, at the shrine', async () => {
    const shrine = beside('elderspire');
    const pl = await play(await character(30), world.spawn);
    pl.go({ x: shrine.stand.x + 20, y: shrine.stand.y });
    await pl.h({ t: 'renown', action: 'lamp' });
    expect(pl.said(/at the Elderspire shrine/)).toBe(true);
    pl.go(shrine.stand);
    const total = () => Object.values(pl.d.xp).reduce((a, b) => a + b, 0);
    const before = total();
    await pl.h({ t: 'renown', action: 'lamp' });
    expect(total() - before).toBe(30 * 125);
    await pl.h({ t: 'renown', action: 'lamp' });
    expect(total() - before).toBe(30 * 125);
    expect(pl.last('perks')!.lampReady).toBe(false);
  });

  it('45: a lower tax on board sales, even for a seller who has gone', async () => {
    const at = beside('board');
    const seller = await character(45, [['tin_bar', 20]]);
    const s = await play(seller, at.stand);
    await s.h({ t: 'interact', objectId: at.tile, option: 0 });
    await s.h({ t: 'market', action: 'list', slot: 0, qty: 20, price: 10 });
    const listing = s.last('listings')!.mine[0]![0];
    await gp.leave(s.p.id);
    engine.leave(s.p.id);
    const b = await play(await character(10, [['coins', 200]]), at.stand);
    await b.h({ t: 'interact', objectId: at.tile, option: 0 });
    const fund = gp.sinkFund;
    await b.h({ t: 'market', action: 'buy', id: listing });
    expect(gp.sinkFund - fund).toBe(2);
  });

  it('60: the waystones waive Magic for their three towns, with no XP for it', async () => {
    const far = teleports.find((t) => ['Cinderlea', 'Kestrelgate', 'Varnholt'].includes(t.name) && t.level > 1)!;
    const poor = await play(await character(59), world.spawn);
    await poor.h({ t: 'teleport', to: far.name });
    expect(poor.said(/need Magic level/)).toBe(true);
    const pl = await play(await character(60), world.spawn);
    const magic = pl.d.xp.magic;
    await pl.h({ t: 'teleport', to: far.name });
    expect(pl.said(/You cast/)).toBe(true);
    expect(pl.d.xp.magic).toBe(magic);
  });

  it('150: the sixth loadout slot', async () => {
    const at = beside('chest');
    for (const [renown, ok] of [[149, false], [150, true]] as const) {
      const pl = await play(await character(renown), at.stand);
      await pl.h({ t: 'interact', objectId: at.tile, option: 0 });
      await pl.h({ t: 'preset', action: 'save', slot: 5 });
      expect(pl.said(/Loadout saved/)).toBe(ok);
    }
  });

  it('280: the cape is claimed once, waives Magic when worn, and keeps gold only while every saga is done', async () => {
    const shrine = beside('elderspire');
    const low = await play(await character(279), shrine.stand);
    await low.h({ t: 'renown', action: 'cape' });
    expect(low.d.inv.inventory.some((x) => x?.item.startsWith('chronicle'))).toBe(false);
    const who = await character(280);
    const pl = await play(who, shrine.stand);
    await pl.h({ t: 'renown', action: 'cape' });
    await pl.h({ t: 'renown', action: 'cape' });
    const capes = () => pl.d.inv.inventory.filter((x) => x?.item.startsWith('chronicle')).map((x) => x!.item);
    expect(capes()).toEqual(['chronicle_cape_gilded']);
    const slot = pl.d.inv.inventory.findIndex((x) => x?.item === 'chronicle_cape_gilded');
    pl.d.xp.defence = xpForLevel(5);
    await pl.h({ t: 'item', slot, action: 'equip' });
    const far = teleports.at(-1)!;
    await pl.h({ t: 'teleport', to: far.name });
    expect(pl.said(/You cast/)).toBe(true);
    // a new saga arrives that they have not done: the trim goes
    await gp.leave(pl.p.id);
    engine.leave(pl.p.id);
    data.deeds.push({ ...errand, id: 'S99', tier: 'saga' });
    try {
      const again = await play(who, shrine.stand);
      expect(again.d.inv.equipment.find((x) => x?.item.startsWith('chronicle'))!.item).toBe('chronicle_cape');
    } finally { data.deeds.pop(); }
  });
});
