import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { cp, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { eq, sql } from 'drizzle-orm';
import { loadGameData } from '@hollowmere/game-data';
import { BANK_SLOTS, BELT_ALL, BELT_SLOTS, INVENTORY_SLOTS, MAX_CLIENT_PACKET_BYTES, LOOT_RULES_MAX, RUN_ENERGY_MAX, levelForXp, parseClientPacket, xpForLevel, type ClientPacket, type ServerPacket } from '@hollowmere/shared';
import { World } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { migrationsFolder } from '../src/db/migrate.js';
import { accounts, characterPatches, characterPrefs, characters, characterSkills, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createFarmingService } from '../src/engine/farming.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createPrefsService } from '../src/engine/prefs.js';
import { createItemService } from '../src/items/service.js';
import { applyPreset, presetName, snapshot, type Preset } from '../src/items/presets.js';
import { EQUIP_SLOTS, ItemError, MAX_STACK, clone, emptyContainers, type Containers } from '../src/items/logic.js';
import { BALANCE } from '@hollowmere/shared';

// making takes time in the game (balance.ts); these tests are about what is made, not how long it takes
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
async function makeCharacter(level = 99, inv: Put[] = []) {
  const tag = `tb${Date.now().toString(36).slice(-6)}${n++}`;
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
const toolless = (d: { inv: Containers }) => [...d.inv.inventory, ...d.inv.equipment].every((s) => !s || !data.itemMap.get(s.item)!.tool);
/** Inputs as pack contents: one slot each for things that do not stack. */
const packFor = (inputs: { item: string; qty: number }[]): Put[] => inputs.flatMap((i) => (data.itemMap.get(i.item)!.stackable ? [[i.item, i.qty] as Put] : Array.from({ length: i.qty }, () => [i.item, 1] as Put)));

describe('the toolbelt', () => {
  it('is full for a new character and for one that existed before it, with nothing in the pack', async () => {
    const pl = await enter(await makeCharacter(1), world.spawn);
    expect(pl.last('belt')!.slots).toEqual(BELT_ALL.map((s) => s.id));
    expect(await db.select().from(characterPrefs).where(eq(characterPrefs.characterId, pl.c.id))).toEqual([]);
    for (const s of BELT_ALL) expect(pl.d.belt.get(s.kind)).toBe(s.item);
    expect(BELT_SLOTS.length).toBe(8);
    for (const s of BELT_ALL) expect(data.itemMap.get(s.item)?.tool?.kind).toBe(s.kind);
    // A row written for the settings alone leaves the belt NULL, which is still the full kit.
    await prefs.save(pl.c.id, { quickbar: true });
    expect((await prefs.load(pl.c.id)).belt).toBeNull();
  });
  it('covers every recipe that needs a tool', async () => {
    const needing = data.recipes.filter((r) => r.tool);
    // casting moulds are carried in the pack, not worn on the belt
    for (const r of needing.filter((r) => !r.tool!.endsWith('_mould'))) expect(BELT_ALL.some((s) => s.kind === r.tool), r.key).toBe(true);
    expect(new Set(needing.map((r) => r.tool))).toEqual(new Set(['hammer', 'tongs', 'knife', 'needle', 'chisel', 'tinderbox', 'neck_mould', 'ring_mould']));
  });
  it('makes every anvil and pack recipe that needs a tool from the belt alone', async () => {
    const anvil = besideObject((t) => t === 'anvil');
    const pl = await enter(await makeCharacter(), anvil.stand);
    // a saga-gated recipe needs more than a tool: see wares.test.ts
    const list = data.recipes.filter((r) => r.tool && !r.deed && (r.station === 'anvil' || r.station === 'pack'));
    expect(list.length).toBeGreaterThan(300);
    for (const r of list) {
      await pl.carry(packFor(r.inputs));
      expect(toolless(pl.d), r.key).toBe(true);
      await pl.send({ t: 'make', recipe: r.key });
      expect(pl.has(r.output!.item), r.key).toBeGreaterThanOrEqual(r.output!.qty);
    }
  }, 240_000);
  it('smelts with the tongs on the belt', async () => {
    const f = besideObject((t) => t === 'furnace');
    const pl = await enter(await makeCharacter(), f.stand);
    for (const r of data.recipes.filter((x) => x.station === 'furnace' && x.tool === 'tongs')) { /* necklaces and rings are cast by name, not smelted */
      await pl.carry(packFor(r.inputs));
      await pl.send({ t: 'interact', objectId: f.tile, option: 0 });
      await run(6);
      expect(pl.has(r.output!.item), r.key).toBe(1);
    }
  }, 60_000);
  it('lights every kind of log with the tinderbox on the belt', async () => {
    const pl = await enter(await makeCharacter(), world.spawn);
    const free = () => !world.object(pl.p.x, pl.p.y) && !gp.fires.has(pl.p.y * world.W + pl.p.x);
    for (const r of data.recipes.filter((x) => x.station === 'ground')) {
      gp.fires.clear();
      expect(free()).toBe(true);
      await pl.carry(packFor(r.inputs));
      await pl.send({ t: 'item', slot: 0, action: 'light' });
      await run(4);
      expect(pl.has(r.inputs[0]!.item), r.key).toBe(0);
      expect(gp.fires.size, r.key).toBe(1);
    }
  });
  it('fishes with the net and the rod on the belt, and shows them in the hand', async () => {
    for (const [spot, fish, tool] of [['minnow', 'raw_minnow', 'small_net'], ['pike', 'raw_pike', 'fishing_rod']] as const) {
      const s = besideObject((t, k) => t === 'spot' && k === spot);
      const pl = await enter(await makeCharacter(), s.stand);
      await pl.send({ t: 'interact', objectId: s.tile, option: 0 });
      await run(6);
      expect(pl.has(fish)).toBeGreaterThanOrEqual(1);
      expect(pl.got.some((x) => x.t === 'work' && x.tool === tool)).toBe(true);
    }
  });
  it('still does not give out axes, pickaxes or harpoons', async () => {
    const t = besideObject((a, b) => a === 'rock' && b === 'tin');
    const pl = await enter(await makeCharacter(), t.stand);
    await pl.send({ t: 'interact', objectId: t.tile, option: 0 });
    await run(3);
    expect(pl.said(/need a pickaxe/)).toBe(true);
    for (const k of ['axe', 'pickaxe', 'harpoon']) expect(pl.d.belt.has(k)).toBe(false);
  });
  it('reaps a ripe patch with the sickle on the belt', async () => {
    const patch = besideObject((t) => t === 'patch');
    const c = await makeCharacter();
    const then = new Date(Date.now() - 1000);
    await db.insert(characterPatches).values({ characterId: c.id, patch: patch.tile, crop: 'potato', plantedAt: then, readyAt: then });
    const pl = await enter(c, patch.stand);
    await pl.send({ t: 'interact', objectId: patch.tile, option: 0 });
    for (let i = 0; i < 5; i++) await run(1);
    expect(pl.has('potato')).toBeGreaterThanOrEqual(3);
  });
  it('can have its tools made again at level 1 and bought from a trader', () => {
    const made = data.recipes.filter((r) => r.key.startsWith('make_') && data.itemMap.get(r.output!.item)!.look?.family !== 'whip');
    expect(made.map((r) => r.output!.item).sort()).toEqual(['chisel', 'fletching_knife', 'hammer', 'needle', 'sickle', 'tinderbox', 'tongs']);
    for (const r of made) {
      expect(r.level).toBe(1);
      for (const i of r.inputs) expect(['tin_bar', 'iron_bar', 'ash_logs', 'oak_logs', 'leather_hide']).toContain(i.item);
      // Making one to sell is never worth more than selling what went into it.
      expect(data.itemMap.get(r.output!.item)!.value).toBeLessThanOrEqual(r.inputs.reduce((a, i) => a + data.itemMap.get(i.item)!.value * i.qty, 0));
    }
    const shop = data.shops.find((s) => s.key === 'general_store')!;
    for (const s of BELT_ALL) {
      const e = shop.stock.find((x) => x.item === s.item)!;
      expect(e, s.item).toBeTruthy();
      expect(e.price).toBeGreaterThan(data.itemMap.get(s.item)!.value * shop.buyRate);
    }
  });
});

/* ---------------------------------------------------------------- loadouts ---------------------------------------------------------------- */

function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const wearable = data.items.filter((i) => i.equip);
const stackables = data.items.filter((i) => i.stackable).map((i) => i.key);
const plain = data.items.filter((i) => !i.stackable).map((i) => i.key);
function totals(c: Containers) {
  const m: Record<string, number> = {};
  for (const s of [...c.inventory, ...c.bank, ...c.equipment]) if (s) m[s.item] = (m[s.item] ?? 0) + s.qty;
  return m;
}
function randomWorld(r: () => number) {
  const int = (k: number) => Math.floor(r() * k);
  const pick = <T>(a: readonly T[]) => a[int(a.length)]!;
  // A small cast of items, so that loadouts ask for things that are sometimes there and sometimes not.
  const cast = Array.from({ length: 4 + int(30) }, () => (r() < 0.5 ? pick(wearable).key : r() < 0.6 ? pick(plain) : pick(stackables)));
  const c = emptyContainers();
  const amount = (k: string) => (data.itemMap.get(k)!.stackable ? (r() < 0.02 ? MAX_STACK - int(5) : 1 + int(500)) : 1);
  for (let i = 0; i < INVENTORY_SLOTS; i++) if (r() < 0.6) {
    const k = pick(cast);
    if (!data.itemMap.get(k)!.stackable || !c.inventory.some((s) => s?.item === k)) c.inventory[i] = { item: k, qty: amount(k) };
  }
  EQUIP_SLOTS.forEach((slot, i) => { const fit = cast.filter((k) => data.itemMap.get(k)!.equip?.slot === slot); if (fit.length && r() < 0.7) c.equipment[i] = { item: pick(fit), qty: 1 }; });
  const filler = r() < 0.1 ? BANK_SLOTS - int(12) : int(20); // now and then a bank that is all but full
  const used = new Set<string>();
  // There are fewer kinds of item than bank slots, so a full bank is padded out with stand-ins.
  for (const k of [...Array.from({ length: filler }, (_, i) => `old_thing_${i}`), ...cast]) if (!used.has(k) && c.bank.length < BANK_SLOTS && (c.bank.length < filler || r() < 0.6)) {
    used.add(k);
    c.bank.push({ item: k, qty: r() < 0.02 ? MAX_STACK - int(3) : 1 + int(40) });
    if (r() < 0.1 && c.bank.length < BANK_SLOTS) c.bank.push(null);
  }
  const preset: Preset = {
    slot: int(5), name: 'x',
    worn: EQUIP_SLOTS.map((slot) => { const fit = cast.filter((k) => data.itemMap.get(k)!.equip?.slot === slot); return r() < 0.1 ? pick([...cast, 'no_such_item']) : fit.length && r() < 0.7 ? pick(fit) : null; }),
    pack: Array.from({ length: INVENTORY_SLOTS }, (_, i) => i).flatMap((i) => { if (r() > 0.55) return []; const k = r() < 0.03 ? 'no_such_item' : pick(cast); return [[i, k, data.itemMap.get(k)?.stackable ? 1 + int(800) : 1] as [number, string, number]]; }),
  };
  const xp: Record<string, number> = Object.fromEntries(SKILLS.map((s) => [s, xpForLevel(r() < 0.5 ? 99 : 1 + int(60))]));
  return { c, preset, xp };
}

describe('loadout swaps', () => {
  it('keep every item exactly once over thousands of random packs, banks and loadouts', () => {
    let swapped = 0, refused = 0, missed = 0;
    for (let seed = 1; seed <= 6000; seed++) {
      const { c, preset, xp } = randomWorld(rng(seed));
      const before = totals(c);
      const work = clone(c);
      let missing;
      try { missing = applyPreset(data, work, xp, preset); } catch (e) {
        expect(e, `seed ${seed}`).toBeInstanceOf(ItemError);
        refused++;
        continue; // the service throws the whole change away
      }
      swapped++;
      missed += missing.length;
      expect(totals(work), `seed ${seed}`).toEqual(before);
      expect(work.inventory.length).toBe(INVENTORY_SLOTS);
      expect(work.equipment.length).toBe(EQUIP_SLOTS.length);
      expect(work.bank.length).toBeLessThanOrEqual(BANK_SLOTS);
      for (const s of [...work.inventory, ...work.bank, ...work.equipment]) if (s) {
        expect(Number.isInteger(s.qty) && s.qty > 0 && s.qty <= MAX_STACK, `seed ${seed} ${s.item}`).toBe(true);
      }
      for (const s of work.inventory) if (s && !data.itemMap.get(s.item)!.stackable) expect(s.qty).toBe(1);
      const stacks = work.inventory.flatMap((s) => (s && data.itemMap.get(s.item)!.stackable ? [s.item] : []));
      expect(new Set(stacks).size).toBe(stacks.length);
      work.equipment.forEach((s, i) => {
        if (!s) return;
        const e = data.itemMap.get(s.item)!.equip!;
        expect(e.slot).toBe(EQUIP_SLOTS[i]);
        expect(s.qty).toBe(1);
        expect(preset.worn[i]).toBe(s.item);
        for (const q of e.requires) expect(levelForXp(xp[q.skill] ?? 0)).toBeGreaterThanOrEqual(q.level);
        if (e.twoHanded) expect(work.equipment[EQUIP_SLOTS.indexOf('offhand')]).toBeNull();
      });
      // Nothing is left out without being listed.
      preset.worn.forEach((k, i) => { if (k && work.equipment[i]?.item !== k) expect(missing!.some((m) => m[0] === k), `seed ${seed} worn ${k}`).toBe(true); });
    }
    expect(swapped).toBeGreaterThan(5000);
    expect(refused).toBeGreaterThan(0);
    expect(missed).toBeGreaterThan(1000);
  });
  it('applies levels and two-handed rules, and lists what it left out', () => {
    const c = emptyContainers();
    c.bank = [{ item: 'tin_twohander', qty: 1 }, { item: 'tin_buckler', qty: 1 }, { item: 'voidalloy_full_helm', qty: 1 }];
    const missing = applyPreset(data, c, {}, { slot: 0, name: 'x', worn: ['tin_twohander', 'voidalloy_full_helm', null, null, null, null, 'tin_buckler', null], pack: [[3, 'pike', 1]] });
    expect(c.equipment[0]?.item).toBe('tin_twohander');
    expect(c.equipment[6]).toBeNull();
    expect(missing.map((m) => [m[0], m[1]])).toEqual([['voidalloy_full_helm', 1], ['tin_buckler', 1], ['pike', 1]]);
    expect(missing[0]![2]).toMatch(/needs Attack 75/);
    expect(missing[1]![2]).toMatch(/both hands/);
  });
  it('refuses a swap into a bank with no room and changes nothing', async () => {
    const c = await makeCharacter(1, [['pike', 1]]);
    const keys = Array.from({ length: BANK_SLOTS }, (_, i) => `old_thing_${i}`);
    for (let i = 0; i < keys.length; i += 200) await db.insert(itemSlots).values(keys.slice(i, i + 200).map((itemKey, j) => ({ characterId: c.id, container: 'bank' as const, slot: i + j, itemKey, qty: 2 })));
    const before = await items.load(c.id);
    await expect(items.mutate(c.id, (k, xp) => applyPreset(data, k, xp, { slot: 0, name: 'x', worn: Array(8).fill(null), pack: [] }))).rejects.toThrow(/too full/);
    expect(await items.load(c.id)).toEqual(before);
    // The same bank takes a swap that leaves no new kind behind.
    await items.mutate(c.id, (k, xp) => applyPreset(data, k, xp, { slot: 0, name: 'x', worn: Array(8).fill(null), pack: [[0, 'pike', 1]] }));
    expect(totals(await items.load(c.id))).toEqual(totals(before));
  });
  it('leaves everything as it was when the database fails part way through', async () => {
    const c = await makeCharacter(99, [['pike', 1], ['coins', 500], ['tin_axe', 1]]);
    await db.insert(itemSlots).values([{ characterId: c.id, container: 'bank', slot: 0, itemKey: 'iron_longsword', qty: 1 }, { characterId: c.id, container: 'bank', slot: 1, itemKey: 'minnow', qty: 9 }, { characterId: c.id, container: 'equipment', slot: 0, itemKey: 'tin_shortsword', qty: 1 }]);
    const preset: Preset = { slot: 0, name: 'x', worn: ['iron_longsword', null, null, null, null, null, null, null], pack: [[0, 'minnow', 1], [1, 'minnow', 1], [5, 'coins', 100]] };
    const before = await items.load(c.id);
    await db.execute(sql.raw(`create or replace function tb_boom() returns trigger language plpgsql as $$ begin if new.character_id = ${c.id} then raise exception 'injected failure'; end if; return new; end $$`));
    try {
      for (const [what, when] of [['equipment', "new.container = 'equipment'"], ['bank', "new.container = 'bank'"], ['pack', "new.container = 'inventory' and new.slot = 5"]]) {
        await db.execute(sql.raw(`create trigger tb_boom before insert or update on item_slots for each row when (${when}) execute function tb_boom()`));
        await expect(items.mutate(c.id, (k, xp) => applyPreset(data, k, xp, preset)), what).rejects.toThrow();
        await db.execute(sql.raw('drop trigger tb_boom on item_slots'));
        expect(await items.load(c.id), what).toEqual(before);
      }
    } finally {
      await db.execute(sql.raw('drop trigger if exists tb_boom on item_slots'));
      await db.execute(sql.raw('drop function tb_boom()'));
    }
    await items.mutate(c.id, (k, xp) => applyPreset(data, k, xp, preset));
    expect(totals(await items.load(c.id))).toEqual(totals(before));
  });
  it('keep every item exactly once when two swaps and other changes land at the same moment', async () => {
    const other = createItemService(createDb(process.env.DATABASE_URL!).db, data); // a second pool, so they really race
    const c = await makeCharacter(99, [['pike', 1], ['pike', 1], ['coins', 900], ['tin_axe', 1]]);
    await db.insert(itemSlots).values([{ characterId: c.id, container: 'bank', slot: 0, itemKey: 'iron_longsword', qty: 1 }, { characterId: c.id, container: 'bank', slot: 1, itemKey: 'iron_buckler', qty: 1 }, { characterId: c.id, container: 'equipment', slot: 0, itemKey: 'tin_shortsword', qty: 1 }]);
    const a: Preset = { slot: 0, name: 'a', worn: ['iron_longsword', null, null, null, null, null, 'iron_buckler', null], pack: [[0, 'pike', 1], [2, 'coins', 300]] };
    const b: Preset = { slot: 1, name: 'b', worn: ['tin_shortsword', null, null, null, null, null, null, null], pack: [[0, 'tin_axe', 1], [1, 'iron_longsword', 1], [2, 'pike', 1], [3, 'pike', 1]] };
    const before = totals(await items.load(c.id));
    for (let i = 0; i < 25; i++) {
      await Promise.all([
        items.mutate(c.id, (k, xp) => applyPreset(data, k, xp, a)),
        other.mutate(c.id, (k, xp) => applyPreset(data, k, xp, b)),
        other.mutate(c.id, (k) => { const at = k.inventory.findIndex(Boolean); const at2 = k.inventory.indexOf(null); if (at >= 0 && at2 >= 0) [k.inventory[at2], k.inventory[at]] = [k.inventory[at]!, null]; }),
        items.mutate(c.id, (k, xp) => applyPreset(data, k, xp, b)),
      ]);
      expect(totals(await items.load(c.id))).toEqual(before);
    }
  }, 60_000);
  it('are saved, swapped, renamed and deleted at a bank, and two requests at once do no harm', async () => {
    const bank = besideObject((t, k) => t === 'chest' || (t === 'npc' && k === 'banker'));
    const c = await makeCharacter(99, [['pike', 1], ['coins', 90], ['tin_axe', 1]]);
    const pl = await enter(c, bank.stand);
    await pl.send({ t: 'preset', action: 'save', slot: 0 });
    expect(pl.said(/need to be at a bank/)).toBe(true);
    await pl.send({ t: 'interact', objectId: bank.tile, option: 0 });
    await pl.send({ t: 'preset', action: 'save', slot: 0, name: '  Gathering\u202e\u0000   kit  ' });
    expect(pl.last('presets')!.list).toEqual([{ slot: 0, name: 'Gathering kit', worn: Array(11).fill(null), pack: [[0, 'pike', 1], [1, 'coins', 90], [2, 'tin_axe', 1]] }]);
    const all = totals(pl.d.inv);
    await pl.send({ t: 'bank', action: 'deposit_all' });
    // two swaps sent together
    gp.handle(pl.p, { t: 'preset', seq: 1, action: 'swap', slot: 0 });
    gp.handle(pl.p, { t: 'preset', seq: 2, action: 'swap', slot: 0 });
    await gp.idle();
    expect(totals(pl.d.inv)).toEqual(all);
    const stored = await items.load(c.id);
    expect([stored.inventory, stored.equipment, totals(stored)]).toEqual([pl.d.inv.inventory, pl.d.inv.equipment, totals(pl.d.inv)]);
    expect(pl.has('coins')).toBe(90);
    expect(pl.last('presets')!.missing).toEqual([]);
    await pl.send({ t: 'preset', action: 'rename', slot: 0, name: 'Fishing' });
    expect((await prefs.presets(c.id))[0]!.name).toBe('Fishing');
    await pl.send({ t: 'preset', action: 'delete', slot: 0 });
    expect(await prefs.presets(c.id)).toEqual([]);
    await pl.send({ t: 'preset', action: 'swap', slot: 0 });
    expect(pl.said(/loadout is empty/)).toBe(true);
    expect(totals(pl.d.inv)).toEqual(all);
  });
  it('work for a Lone Hearth and an Emberbound as for anyone', async () => {
    const bank = besideObject((t, k) => t === 'chest' || (t === 'npc' && k === 'banker'));
    for (const mode of ['lone_hearth', 'emberbound'] as const) {
      const c = await makeCharacter(99, [['pike', 1]]);
      const p = engine.join(c.account, c.tag, bank.stand.x, bank.stand.y, RUN_ENERGY_MAX, () => {});
      await gp.join(p, c.id, 10, mode);
      for (const pk of [{ t: 'interact', objectId: bank.tile, option: 0 }, { t: 'preset', action: 'save', slot: 4 }, { t: 'bank', action: 'deposit_all' }, { t: 'preset', action: 'swap', slot: 4 }] as const) gp.handle(p, { seq: 1, ...pk } as ClientPacket);
      await gp.idle();
      expect((await items.load(c.id)).inventory[0]).toEqual({ item: 'pike', qty: 1 });
    }
  });
});

describe('settings and input', () => {
  const parse = (o: unknown) => parseClientPacket(JSON.stringify(o));
  const filter = { minValue: 10, rareValue: 500, hide: ['ash_logs'], show: ['rough_gem'], highlight: true, sound: false };
  it('refuses bad packets', () => {
    for (const bad of [
      { t: 'preset', seq: 1, action: 'save', slot: 10 }, { t: 'preset', seq: 1, action: 'save', slot: -1 }, { t: 'preset', seq: 1, action: 'save', slot: 1.5 },
      { t: 'preset', seq: 1, action: 'wipe', slot: 0 }, { t: 'preset', seq: 1, action: 'save', slot: 0, name: 'x'.repeat(61) },
      { t: 'prefs', seq: 1, filter: { ...filter, minValue: -1 } }, { t: 'prefs', seq: 1, filter: { ...filter, minValue: 1e12 } }, { t: 'prefs', seq: 1, filter: { ...filter, hide: ['<img>'] } },
      { t: 'prefs', seq: 1, filter: { ...filter, hide: Array(LOOT_RULES_MAX + 1).fill('pike') } }, { t: 'prefs', seq: 1, quickbar: 'yes' }, { t: 'prefs', seq: 1, filter: { minValue: 1 } },
    ]) expect(parse(bad), JSON.stringify(bad)).toBeNull();
    expect(parse({ t: 'prefs', seq: 1, filter })).not.toBeNull();
    const widest = { t: 'prefs', seq: 2_000_000_000, filter: { minValue: 10_000_000, rareValue: 10_000_000, hide: Array(LOOT_RULES_MAX).fill('a'.repeat(40)), show: Array(LOOT_RULES_MAX).fill('b'.repeat(40)), highlight: false, sound: false } };
    expect(JSON.stringify(widest).length).toBeLessThanOrEqual(MAX_CLIENT_PACKET_BYTES);
    expect(presetName('  ', 2)).toBe('Loadout 3');
    expect(presetName('😀'.repeat(40), 0)).toBe('😀'.repeat(24));
  });
  it('are kept with the character and come back on the next visit', async () => {
    const c = await makeCharacter();
    const pl = await enter(c, world.spawn);
    expect(pl.last('prefs')).toEqual({ t: 'prefs', quickbar: null, filter: null });
    await pl.send({ t: 'prefs', quickbar: true });
    await pl.send({ t: 'prefs', filter: { ...filter, hide: ['ash_logs', 'ash_logs'] } });
    await gp.leave(pl.p.id);
    const again = await enter(c, world.spawn);
    expect(again.last('prefs')).toEqual({ t: 'prefs', quickbar: true, filter });
    await db.update(characterPrefs).set({ filter: { nonsense: true } as never }).where(eq(characterPrefs.characterId, c.id));
    expect((await prefs.load(c.id)).filter).toBeNull();
  });
  it('tell a player which things on the ground are their own, so they are never filtered', async () => {
    const pl = await enter(await makeCharacter(1, [['pike', 1]]), world.spawn);
    gp.spawnGround('coins', 5, pl.p.x, pl.p.y, pl.p.id); // a monster's drop: theirs to take, but filterable
    await run(1);
    expect(pl.last('kept')).toBeUndefined();
    await pl.send({ t: 'item', slot: 0, action: 'drop' });
    await run(1);
    const mine = pl.last('ground')!.add.find((g) => g[1] === 'pike')![0];
    expect(pl.last('kept')!.ids).toEqual([mine]);
    expect(pl.got.findIndex((x) => x.t === 'kept')).toBeLessThan(pl.got.map((x) => x.t).lastIndexOf('ground'));
  });
});

describe('migration 0015 from the live schema', () => {
  it('adds the two tables beside existing characters and touches nothing else', async () => {
    const url = new URL(process.env.DATABASE_URL!);
    const name = `${url.pathname.slice(1)}_mig`;
    const admin = postgres(url.href, { max: 1, onnotice: () => {} });
    await admin.unsafe(`drop database if exists ${name}`);
    await admin.unsafe(`create database ${name}`);
    url.pathname = `/${name}`;
    const conn = postgres(url.href, { max: 1, onnotice: () => {} });
    try {
      const old = await mkdtemp(path.join(tmpdir(), 'mig-'));
      await cp(migrationsFolder, old, { recursive: true });
      const journal = JSON.parse(await readFile(path.join(old, 'meta/_journal.json'), 'utf8')) as { entries: { idx: number; when: number }[] };
      expect(journal.entries.find((e) => e.idx === 15)!.when).toBeGreaterThan(journal.entries.find((e) => e.idx === 14)!.when);
      await writeFile(path.join(old, 'meta/_journal.json'), JSON.stringify({ ...journal, entries: journal.entries.filter((e) => e.idx <= 14) }));
      await migrate(drizzle(conn), { migrationsFolder: old });
      expect(await conn`select to_regclass('character_prefs') as t`).toEqual([{ t: null }]);
      const [a] = await conn`insert into accounts (email, password_hash, display_name) values ('old@example.com', 'x', 'Old') returning id`;
      const [c] = await conn`insert into characters (account_id, name, x, y) values (${a!.id}, 'Old', 1, 2) returning id`;
      await conn`insert into item_slots (character_id, container, slot, item_key, qty) values (${c!.id}, 'inventory', 0, 'needle', 1)`;
      // a column added since (frozen) is not a change to what was there
      const rows = async () => ({ c: (await conn`select * from characters`).map(({ frozen: _added, ...c }) => c), i: await conn`select * from item_slots` });
      const before = await rows();
      await migrate(drizzle(conn), { migrationsFolder });
      await migrate(drizzle(conn), { migrationsFolder }); // a second run has nothing to do
      expect(await rows()).toEqual(before);
      expect((await conn`select count(*)::int as n from character_prefs`)[0]!.n).toBe(0);
      await conn`insert into character_presets (character_id, slot, name, worn, pack) values (${c!.id}, 4, 'x', '[]', '[]')`;
      await expect(conn`insert into character_presets (character_id, slot, name, worn, pack) values (${c!.id}, 5, 'x', '[]', '[]')`).rejects.toThrow();
      await expect(conn`insert into character_presets (character_id, slot, name, worn, pack) values (${c!.id}, 1, ${'x'.repeat(25)}, '[]', '[]')`).rejects.toThrow();
      await conn`delete from accounts where id = ${a!.id}`;
      expect((await conn`select count(*)::int as n from character_presets`)[0]!.n).toBe(0);
    } finally {
      await conn.end();
      await admin.unsafe(`drop database ${name}`);
      await admin.end();
    }
  }, 60_000);
});
