import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { JEWEL_USES, loadGameData, partUsed, usesLeft } from '@hollowmere/game-data';
import { INVENTORY_SLOTS, BALANCE, RUN_ENERGY_MAX, xpForLevel, type ClientPacket, type ServerPacket } from '@hollowmere/shared';
import { World } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characters, characterSkills, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createFarmingService } from '../src/engine/farming.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createPrefsService } from '../src/engine/prefs.js';
import { createItemService } from '../src/items/service.js';
import * as L from '../src/items/logic.js';
import { applyPreset, snapshot } from '../src/items/presets.js';

BALANCE.makeTicks = 0;

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const store = createPersistence(db);
const prefs = createPrefsService(db);
let engine: GameEngine;
let gp: Gameplay;
let roll = 0;
beforeEach(() => {
  roll = 0.01;
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => roll, store, undefined, createFarmingService(db), undefined, undefined, undefined, undefined, prefs);
  engine.hooks = gp;
});
afterAll(() => close());

let n = 0;
const SKILLS = data.skills.map((s) => s.id);
type Put = [string, number];
async function makeCharacter(level = 40, inv: Put[] = []) {
  const tag = `ju${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: world.spawn.x, y: world.spawn.y, hitpoints: 10 }).returning();
  await db.insert(characterSkills).values(SKILLS.map((skill) => ({ characterId: c!.id, skill, xp: xpForLevel(skill === 'hitpoints' ? Math.max(10, level) : level) })));
  for (const [i, [item, qty]] of inv.entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: i, itemKey: item, qty });
  return { account: a!.id, id: c!.id, tag };
}
async function enter(c: Awaited<ReturnType<typeof makeCharacter>>, at: { x: number; y: number }) {
  const got: ServerPacket[] = [];
  const p = engine.join(c.account, c.tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c.id, 10);
  await gp.idle();
  const d = gp.data.get(p.id)!;
  const last = <T extends ServerPacket['t']>(t: T) => got.filter((x) => x.t === t).at(-1) as Extract<ServerPacket, { t: T }> | undefined;
  const has = (item: string) => d.inv.inventory.reduce((a, s) => a + (s?.item === item ? s.qty : 0), 0);
  const said = (re: RegExp) => got.some((x) => x.t === 'msg' && re.test(x.text));
  const carry = async (list: Put[]) => {
    const { state } = await items.mutate(c.id, (k) => { k.inventory = Array.from({ length: INVENTORY_SLOTS }, (_, i) => (list[i] ? { item: list[i]![0], qty: list[i]![1] } : null)); });
    d.inv = state;
  };
  const send = async (pk: Record<string, unknown>) => { gp.handle(p, { seq: 1, ...pk } as ClientPacket); await gp.idle(); };
  return { p, d, got, last, has, said, carry, send, c };
}
async function run(ticks: number) {
  for (let i = 0; i < ticks; i++) { engine.step(); await gp.idle(); }
}
function besideObject(match: (t: string, k?: string) => boolean) {
  const { x: sx, y: sy } = world.spawn;
  for (let r = 0; r < Math.max(world.W, world.H); r++) for (let y = sy - r; y <= sy + r; y++) for (let x = sx - r; x <= sx + r; x += Math.abs(y - sy) === r ? 1 : 2 * r || 1) {
    const o = world.object(x, y);
    if (!o || !match(o.t, o.k)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (world.passable(x + dx!, y + dy!)) return { tile: y * world.W + x, stand: { x: x + dx!, y: y + dy! } };
  }
  throw new Error('no such object');
}

const all = Object.fromEntries(data.skills.map((s) => [s.id, xpForLevel(99)]));
const RING = 9;

describe('jewellery with limited uses', () => {
  it('is a small share of the pieces, and every dull one can be recharged', () => {
    const keys = Object.keys(JEWEL_USES);
    expect(keys.length).toBeGreaterThanOrEqual(15);
    expect(keys.length).toBeLessThanOrEqual(20);
    for (const k of keys) {
      const item = data.itemMap.get(k)!, u = JEWEL_USES[k]!;
      expect(item.effect ?? item.perk, k).toBeTruthy();
      expect(item.note, k).toContain(`${u.uses} uses`);
      expect(!!data.recipes.find((r) => r.key === `recharge_${k}`), k).toBe(!!u.recharge);
    }
  });
  it('knows a part-used and a dull piece, and only counts that can exist', () => {
    const dull = data.itemMap.get('black_steel_torc~0')!, part = data.itemMap.get('black_steel_torc~7')!;
    expect([part.effect, part.name]).toEqual(['bleed', 'Black Steel Torc (7 left)']);
    expect([dull.effect, dull.name]).toEqual([undefined, 'Black Steel Torc (dull)']);
    expect(dull.equip).toEqual(data.itemMap.get('black_steel_torc')!.equip);
    for (const bad of ['black_steel_torc~150', 'black_steel_torc~-1', 'black_steel_torc~07', 'copper_coin_band~0', 'coins~3']) expect(data.itemMap.has(bad), bad).toBe(false);
  });
  it('keeps two counts apart in the bank, and a loadout takes back the same kind of piece', () => {
    const c = L.emptyContainers();
    c.inventory[0] = { item: 'cobalt_thornback_ring~3', qty: 1 };
    c.inventory[1] = { item: 'cobalt_thornback_ring', qty: 1 };
    c.equipment[RING] = { item: 'copper_coin_band~9', qty: 1 };
    const saved = snapshot(c, 0, 'a');
    L.deposit(data, c, 0, 'all');
    L.deposit(data, c, 1, 'all');
    expect(c.bank.filter(Boolean).map((s) => [s!.item, s!.qty])).toEqual([['cobalt_thornback_ring~3', 1], ['cobalt_thornback_ring', 1]]);
    c.equipment[RING] = { item: 'copper_coin_band~8', qty: 1 };
    applyPreset(data, c, all, saved);
    expect(c.equipment[RING]?.item).toBe('copper_coin_band~8');
  });
  it('never wears two of one ring, whatever their counts', () => {
    const c = L.emptyContainers();
    c.inventory[0] = { item: 'copper_coin_band', qty: 1 };
    c.inventory[1] = { item: 'copper_coin_band~9', qty: 1 };
    L.equip(data, c, 0, all, 999);
    L.equip(data, c, 1, all, 999);
    expect(c.equipment.filter(Boolean)).toHaveLength(1);
  });
  it('counts a use down, warns once, and breaks a cheap ring at zero', async () => {
    const pl = await enter(await makeCharacter(), world.spawn);
    await pl.carry([['copper_coin_band~21', 1]]);
    await pl.send({ t: 'item', slot: 0, action: 'equip' });
    for (let i = 0; i < 25; i++) { gp.wearOut(pl.p, pl.d, 'coin_gleaner'); await gp.idle(); }
    expect(pl.d.inv.equipment[RING]).toBeNull();
    expect(pl.got.filter((x) => x.t === 'msg' && /running low/.test(x.text))).toHaveLength(1);
    expect(pl.said(/used up, and breaks/)).toBe(true);
    expect((await db.select().from(itemSlots).where(eq(itemSlots.characterId, pl.c.id))).length).toBe(0);
  });
  it('lets a better piece go dull, keeps it, and saves the count', async () => {
    const pl = await enter(await makeCharacter(), world.spawn);
    await pl.carry([['black_steel_torc~2', 1]]);
    await pl.send({ t: 'item', slot: 0, action: 'equip' });
    for (let i = 0; i < 4; i++) { gp.wearOut(pl.p, pl.d, 'bleed'); await gp.idle(); }
    expect(pl.d.inv.equipment[8]?.item).toBe('black_steel_torc~0');
    expect(gp.has(pl.d, 'bleed')).toBe(false);
    expect((await items.load(pl.c.id)).equipment[8]?.item).toBe('black_steel_torc~0');
    expect(pl.said(/gone dull/)).toBe(true);
  });
  it('spends nothing while a piece that never runs out gives the same thing', async () => {
    const pl = await enter(await makeCharacter(60), world.spawn);
    await pl.carry([['gravestone_gorget', 1], ['gaolers_ring', 1]]);
    await pl.send({ t: 'item', slot: 0, action: 'equip' });
    await pl.send({ t: 'item', slot: 1, action: 'equip' });
    gp.wearOut(pl.p, pl.d, 'thorns');
    await gp.idle();
    expect(pl.d.inv.equipment[8]?.item).toBe('gravestone_gorget');
  });
  it('recharges a dull piece at the furnace, for materials', async () => {
    const f = besideObject((t) => t === 'furnace');
    const pl = await enter(await makeCharacter(), f.stand);
    await pl.carry([['black_steel_torc~0', 1], ['blacksteel_bar', 1], ['chisel', 1]]);
    await pl.send({ t: 'make', recipe: 'recharge_black_steel_torc', qty: 1 });
    await run(8);
    expect([pl.has('black_steel_torc'), pl.has('black_steel_torc~0'), pl.has('blacksteel_bar')]).toEqual([1, 0, 0]);
    expect(partUsed('black_steel_torc')).toBe(false);
    expect(usesLeft('black_steel_torc')).toBe(150);
  });
  it('always uses up the dull piece, even when the materials are spared', async () => {
    const f = besideObject((t) => t === 'furnace');
    const pl = await enter(await makeCharacter(99), f.stand);
    await items.mutate(pl.c.id, (k) => { k.equipment[RING] = { item: 'tinkers_thimble_ring', qty: 1 }; }).then((r) => { pl.d.inv = r.state; });
    await pl.carry([['black_steel_torc~0', 1], ['blacksteel_bar', 1], ['chisel', 1]]);
    roll = 0;
    await pl.send({ t: 'make', recipe: 'recharge_black_steel_torc', qty: 1 });
    await run(8);
    expect([pl.has('black_steel_torc'), pl.has('black_steel_torc~0'), pl.has('blacksteel_bar')]).toEqual([1, 0, 1]);
  });
  it('always uses up gear that goes into making other gear', async () => {
    const f = besideObject((t) => t === 'altar');
    const pl = await enter(await makeCharacter(99), f.stand);
    const r = data.recipes.find((x) => x.key === 'socket_ash_staff_fire')!;
    await pl.carry([['ash_staff', 1], ['fire_orb', 1]]);
    vi.spyOn(gp as unknown as { keeps: () => boolean }, 'keeps').mockReturnValue(true);
    vi.spyOn(gp as unknown as { makeable: () => unknown }, 'makeable').mockReturnValue(r);
    await pl.send({ t: 'make', recipe: r.key, qty: 1 });
    await run(8);
    expect([pl.has('ash_staff_fire'), pl.has('ash_staff'), pl.has('fire_orb')]).toEqual([1, 0, 1]);
  });
  it('will not buy a part-used piece', () => {
    const c = L.emptyContainers();
    c.inventory[0] = { item: 'black_steel_torc~9', qty: 1 };
    expect(() => L.sellToShop(data, c, data.shops.find((s) => s.key === 'general_store')!, 0, 1)).toThrow(/part used/);
  });
});
