import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { TILE, World, inSanctum } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characters, characterSkills } from '../src/db/schema.js';
import { Beasts } from '../src/engine/beasts.js';
import { createBeastStore } from '../src/engine/beastStore.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import * as L from '../src/items/logic.js';
import { createItemService } from '../src/items/service.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const store = createPersistence(db);
afterAll(() => close());

let roll = 0;
let engine: GameEngine;
let gp: Gameplay;
beforeEach(() => {
  roll = 0;
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => roll, store);
  engine.hooks = gp;
  gp.beasts = new Beasts(engine, gp, items, data, createBeastStore(db), () => roll);
});

const wild = (kind: string) => [...gp.combat.monsters.values()].find((m) => m.def.key === kind && !m.dead)!;

let n = 0;
async function spawn(at: { x: number; y: number }, pack: Record<string, number> = {}, levels: Record<string, number> = {}, who?: { a: number; c: number; name: string }) {
  const tag = who?.name ?? `bt${Date.now().toString(36).slice(-6)}${n++}`;
  let a = who?.a, c = who?.c;
  if (!who) {
    a = (await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning())[0]!.id;
    c = (await db.insert(characters).values({ accountId: a, name: tag, x: at.x, y: at.y, hitpoints: 10 }).returning())[0]!.id;
    await db.insert(characterSkills).values(Object.entries({ hitpoints: 10, ...levels }).map(([skill, lv]) => ({ characterId: c!, skill, xp: xpForLevel(lv) })));
    if (Object.keys(pack).length) await items.mutate(c, (con) => { for (const [k, q] of Object.entries(pack)) L.addToInventory(data, con, k, q); });
  }
  const got: ServerPacket[] = [];
  const p = engine.join(a!, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!, 10, 'wayfarer');
  const d = () => gp.data.get(p.id)!;
  const roster = () => got.filter((x) => x.t === 'beasts').at(-1) as Extract<ServerPacket, { t: 'beasts' }>;
  const said = (re: RegExp) => got.some((x) => x.t === 'msg' && re.test(x.text));
  const send = async (pk: Record<string, unknown>) => { gp.handle(p, { t: 'beast', seq: n++, ...pk } as never); await gp.idle(); };
  const count = (k: string) => L.countOf(d().inv, k);
  const slot = (k: string) => d().inv.inventory.findIndex((s) => s?.item === k);
  return { p, got, d, roster, said, send, count, slot, who: { a: a!, c: c!, name: tag } };
}

/** A player beside a beast of this kind that they have worn down, its window open. */
async function hunt(kind: string, pack: Record<string, number>, levels: Record<string, number> = {}) {
  const m = wild(kind);
  const pl = await spawn({ x: m.x + 1, y: m.y }, pack, levels);
  m.damage.set(pl.p.id, m.def.hitpoints);
  m.hp = Math.floor(m.def.hitpoints * 0.3);
  gp.beasts!.wounded(m);
  return { pl, m };
}

describe('Taming', () => {
  it('puts every herd in the world', () => {
    for (const k of ['moor_mule', 'ashen_fox', 'glow_moth', 'fernwick_stag', 'bog_strider', 'cinder_hound', 'thornwolf', 'gloomdrake_hatchling']) expect(wild(k), k).toBeTruthy();
  });

  it('spends the tether, takes the beast off the world and keeps it across a rejoin', async () => {
    const { pl, m } = await hunt('moor_mule', { snare_net: 1, grain_mash: 2 });
    await pl.send({ act: 'throw', target: m.id });
    expect(pl.count('snare_net')).toBe(0);
    expect(pl.count('grain_mash')).toBe(1);
    expect(m.dead).toBe(true);
    expect(pl.roster().list.map((b) => b[1])).toEqual(['pack_mule']);
    await gp.leave(pl.p.id);
    engine.leave(pl.p.id);
    const back = await spawn({ x: pl.p.x, y: pl.p.y }, {}, {}, pl.who);
    expect(back.roster().list.map((b) => b[1])).toEqual(['pack_mule']);
  });

  it('refuses a healthy beast, and a throw without a tether', async () => {
    const m = wild('moor_mule');
    const pl = await spawn({ x: m.x + 1, y: m.y }, { snare_net: 1 });
    m.damage.set(pl.p.id, 1);
    await pl.send({ act: 'throw', target: m.id });
    expect(pl.said(/still too strong/)).toBe(true);
    expect(pl.count('snare_net')).toBe(1);
    const other = await hunt('moor_mule', {});
    await other.pl.send({ act: 'throw', target: other.m.id });
    expect(other.pl.said(/You need a/)).toBe(true);
  });

  it('loses the tether but gains nothing when the beast slips it', async () => {
    const { pl, m } = await hunt('moor_mule', { snare_net: 1 });
    roll = 0.99;
    await pl.send({ act: 'throw', target: m.id });
    expect(pl.count('snare_net')).toBe(0);
    expect(m.dead).toBe(false);
    expect(pl.roster().list).toEqual([]);
  });

  it('takes one beast only for two throws sent together', async () => {
    const { pl, m } = await hunt('moor_mule', { snare_net: 2 });
    gp.handle(pl.p, { t: 'beast', seq: 900, act: 'throw', target: m.id } as never);
    gp.handle(pl.p, { t: 'beast', seq: 901, act: 'throw', target: m.id } as never);
    await gp.idle();
    expect(pl.count('snare_net')).toBe(1);
    expect(pl.roster().list).toHaveLength(1);
  });
});

describe('Crates, saddles and saddlebags', () => {
  async function owner(pack: Record<string, number> = {}, levels: Record<string, number> = {}) {
    const { pl, m } = await hunt('moor_mule', { snare_net: 1, ...pack }, levels);
    await pl.send({ act: 'throw', target: m.id });
    return { pl, id: pl.roster().list[0]![0] };
  }

  it('crates and opens without ever making two', async () => {
    const { pl, id } = await owner();
    gp.handle(pl.p, { t: 'beast', seq: 910, act: 'box', id } as never);
    gp.handle(pl.p, { t: 'beast', seq: 911, act: 'box', id } as never);
    await gp.idle();
    expect(pl.count('crate_pack_mule')).toBe(1);
    expect(pl.roster().list).toEqual([]);
    const at = pl.slot('crate_pack_mule');
    gp.handle(pl.p, { t: 'beast', seq: 912, act: 'unbox', slot: at } as never);
    gp.handle(pl.p, { t: 'beast', seq: 913, act: 'unbox', slot: at } as never);
    await gp.idle();
    expect(pl.count('crate_pack_mule')).toBe(0);
    expect(pl.roster().list).toHaveLength(1);
  });

  it('needs a saddle to ride, carries cargo and will not be crated while laden', async () => {
    const { pl, id } = await owner({ saddle_tin: 1, ash_logs: 1 });
    await pl.send({ act: 'ride' });
    expect(pl.said(/needs a/)).toBe(true);
    await pl.send({ act: 'saddle', slot: pl.slot('saddle_tin') });
    expect(pl.roster().saddle).toBe('saddle_tin');
    await pl.send({ act: 'stow', slot: pl.slot('ash_logs') });
    expect(pl.roster().cargo).toEqual([[0, 'ash_logs', 1]]);
    await pl.send({ act: 'box', id });
    expect(pl.said(/Empty the saddlebags/)).toBe(true);
    await pl.send({ act: 'take', slot: 0 });
    expect(pl.count('ash_logs')).toBe(1);
    await pl.send({ act: 'ride' });
    expect(pl.roster().mounted).toBe(true);
    expect(gp.beasts!.pace(pl.p)!.tiles).toBeCloseTo(2.5);
  });

  it('will not ride into the Sanctum or stay mounted when struck', async () => {
    const { pl } = await owner({ saddle_tin: 1 });
    await pl.send({ act: 'saddle', slot: pl.slot('saddle_tin') });
    await pl.send({ act: 'ride' });
    let spot = -1;
    for (let i = 0; i < world.W * world.H && spot < 0; i++) if (inSanctum(i % world.W, Math.floor(i / world.W)) && world.tile(i % world.W, Math.floor(i / world.W)) !== TILE.FLOOR && world.passable(i % world.W, Math.floor(i / world.W))) spot = i;
    if (spot < 0) for (let i = 0; i < world.W * world.H && spot < 0; i++) if (inSanctum(i % world.W, Math.floor(i / world.W))) spot = i;
    const home = { x: pl.p.x, y: pl.p.y };
    pl.p.x = spot % world.W; pl.p.y = Math.floor(spot / world.W);
    gp.beasts!.tick();
    await gp.idle();
    expect(pl.roster().mounted).toBe(false);
    await pl.send({ act: 'ride' });
    expect(pl.roster().mounted).toBe(false);
    Object.assign(pl.p, home);
    await pl.send({ act: 'ride' });
    (gp.combat as any).damagePlayer(pl.p, 1, wild("moor_mule").id, null);
    await gp.idle();
    expect(pl.roster().mounted).toBe(false);
  });
});

describe('Companions', () => {
  it('a retriever fetches only what your own kills dropped', async () => {
    const { pl, m } = await hunt('ashen_fox', { snare_net: 1 }, { taming: 5 });
    await pl.send({ act: 'throw', target: m.id });
    expect(pl.roster().companion).not.toBeNull();
    gp.spawnGround('ash_logs', 1, pl.p.x, pl.p.y, pl.p.id);
    gp.spawnGround('potato', 1, pl.p.x, pl.p.y, pl.p.id + 1000);
    gp.spawnGround('cabbage', 1, pl.p.x, pl.p.y, pl.p.id + 2000);
    for (let i = 0; i < 24; i++) { (engine as { tick: number }).tick++; gp.beasts!.tick(); await gp.idle(); }
    expect(pl.count('ash_logs')).toBe(1);
    expect(pl.count('potato')).toBe(0);
    expect(pl.count('cabbage')).toBe(0);
  });
});
