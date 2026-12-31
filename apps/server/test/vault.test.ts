import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, VAULT_SHOP, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { World, inDrowned, stairAt } from '@hollowmere/world';
import { eq } from 'drizzle-orm';
import { createDb } from '../src/db/client.js';
import { accounts, characterSkills, characters, itemSlots, phantomVault } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createProgressService } from '../src/engine/progress.js';
import { createItemService } from '../src/items/service.js';
import { createCrucibleStore } from '../src/crucible/store.js';
import { DrownedVault } from '../src/vault/vault.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const store = createPersistence(db);
const progress = createProgressService(db);
const camp = (() => {
  const i = world.data.obj.findIndex((o) => o?.t === 'npc' && o.k === 'vey');
  const x = i % world.W, y = Math.floor(i / world.W);
  return [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([a, b]) => ({ x: x + a!, y: y + b! })).filter((s) => world.passable(s.x, s.y));
})();
let engine: GameEngine;
let gp: Gameplay;
let vault: DrownedVault;
beforeEach(() => {
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => 0.01, store, progress);
  engine.hooks = gp;
  vault = new DrownedVault(engine, gp, data, createCrucibleStore(db), progress, () => 0.3, (err) => { throw err; });
  gp.minigames.add(vault);
  engine.onQuit = (id) => gp.minigames.quit(id);
  for (const m of gp.combat.monsters.values()) m.dead = true;
  gp.combat.monsters.clear();
  (gp.combat as unknown as { cells: Map<unknown, unknown> }).cells.clear();
});
afterAll(() => close());

let n = 0;
async function spawn() {
  const tag = `v${Date.now().toString(36).slice(-6)}${n++}`;
  const at = camp[n % camp.length]!;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 10 }).returning();
  await db.insert(characterSkills).values({ characterId: c!.id, skill: 'hitpoints', xp: xpForLevel(40) });
  await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: 0, itemKey: 'coins', qty: 500 });
  await db.insert(itemSlots).values({ characterId: c!.id, container: 'equipment', slot: 0, itemKey: 'voidalloy_shortsword', qty: 1 });
  const got: ServerPacket[] = [];
  const who = (await store.load(a!.id))!;
  const p = engine.join(a!.id, tag, who.x, who.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, who.hp, 'wayfarer', 'player');
  const last = <T extends ServerPacket['t']>(t: T) => [...got].reverse().find((x): x is Extract<ServerPacket, { t: T }> => x.t === t);
  return { p, got, last, id: a!.id, characterId: c!.id };
}
type Pl = Awaited<ReturnType<typeof spawn>>;
type A = 'join' | 'go' | 'loot' | 'climb' | 'flee' | 'buy';
const send = (a: Pl, act: A, extra: { n?: number; arg?: string } = {}) => {
  const pk = { t: 'vlt' as const, seq: 1, a: act, ...extra };
  if (vault.holds(a.id)) vault.act(a.p, pk);
  else gp.handle(a.p, pk);
};
const settle = async () => {
  const moving = (vault as unknown as { moving: Map<number, Promise<void>> }).moving;
  while (moving.size) await Promise.all(moving.values());
  await gp.idle();
};
async function run(ticks: number) {
  for (let i = 0; i < ticks; i++) {
    engine.step();
    await gp.idle();
  }
  await settle();
}
const down = async (...players: Pl[]) => {
  for (const a of players) send(a, 'join');
  send(players[0]!, 'go');
  await run(2);
};
const held = async (characterId: number) => (await db.select().from(itemSlots).where(eq(itemSlots.characterId, characterId))).map((r) => `${r.container}:${r.slot}:${r.itemKey}:${r.qty}`).sort();
const row = async (characterId: number) => (await db.select().from(characters).where(eq(characters.id, characterId)))[0]!;
const vaulted = async (characterId: number) => (await db.select().from(phantomVault).where(eq(phantomVault.characterId, characterId))).length;
const marks = async (a: Pl) => (await progress.loadCounters(a.characterId)).get('vault_marks') ?? 0;
/** Puts them beside the nearest find and takes it. */
async function take(a: Pl) {
  const map = a.last('vltmap')!, [num, tile] = map.finds[0]!;
  a.p.x = tile % world.W;
  a.p.y = Math.floor(tile / world.W);
  send(a, 'loot', { n: num });
  await run(12);
}
const toStair = (a: Pl) => {
  const s = stairAt(a.last('vltmap')!.tomb);
  a.p.x = s.x;
  a.p.y = s.y - 1;
};

describe('going down and coming up', () => {
  it('takes a party into one tomb with its doorways fallen, and puts the tomb back after', async () => {
    const a = await spawn(), b = await spawn();
    const floor = () => Buffer.from(world.data.tiles).toString('base64');
    const before = floor();
    await down(a, b);
    expect(inDrowned(a.p.x, a.p.y) && inDrowned(b.p.x, b.p.y)).toBe(true);
    expect(gp.data.has(a.id)).toBe(false);
    expect(await vaulted(a.characterId)).toBe(1);
    expect(a.last('vltmap')!.tomb).toBe(b.last('vltmap')!.tomb);
    for (const tile of a.last('vltmap')!.shut) expect(world.passable(tile % world.W, Math.floor(tile / world.W))).toBe(false);
    send(a, 'flee');
    await settle();
    expect(floor()).not.toBe(before);
    send(b, 'flee');
    await settle();
    expect(floor()).toBe(before);
  });

  it('counts the haul once on climbing out, and gives back everything they had', async () => {
    const a = await spawn();
    const before = await held(a.characterId), home = await row(a.characterId);
    await down(a);
    gp.handle(a.p, { t: 'bank', seq: 1, action: 'deposit_all' });
    await take(a);
    const worth = a.last('vlt')!.marks!;
    expect(worth).toBeGreaterThan(0);
    expect(await marks(a)).toBe(0);
    toStair(a);
    send(a, 'climb');
    send(a, 'climb');
    await settle();
    expect(await marks(a)).toBe(worth);
    expect(gp.data.get(a.id)!.counters.get('vault_marks')).toBe(worth);
    expect(await held(a.characterId)).toEqual(before);
    expect([a.p.x, a.p.y]).toEqual([home.x, home.y]);
    expect(await vaulted(a.characterId)).toBe(0);
    expect(a.last('vltend')).toMatchObject({ how: 'escaped', marks: worth });
  });

  it('leaves the haul below for someone who drops the line, and keeps their own things', async () => {
    const a = await spawn();
    const before = await held(a.characterId), home = await row(a.characterId);
    await down(a);
    await take(a);
    await engine.leave(a.id);
    expect(await marks(a)).toBe(0);
    expect(await held(a.characterId)).toEqual(before);
    expect(await row(a.characterId)).toMatchObject({ x: home.x, y: home.y, hitpoints: 10 });
    expect(await vaulted(a.characterId)).toBe(0);
    expect(vault.holds(a.id)).toBe(false);
  });

  it('drowns whoever is still below when the water meets the roof', async () => {
    const a = await spawn();
    await down(a);
    await take(a);
    await run(420);
    expect(a.last('vltend')).toMatchObject({ how: 'drowned', marks: 0 });
    expect(await marks(a)).toBe(0);
    expect(vault.holds(a.id)).toBe(false);
  });

  it('sells its wares for Salt Marks only, and will not give credit', async () => {
    const a = await spawn(), ware = VAULT_SHOP[0]!;
    send(a, 'buy', { arg: ware.id });
    await gp.idle();
    expect(await held(a.characterId)).toHaveLength(2);
    const d = gp.data.get(a.id)!;
    d.counters.set('vault_marks', await gp.addCounter(d, 'vault_marks', ware.marks));
    send(a, 'buy', { arg: ware.id });
    await gp.idle();
    expect((await held(a.characterId)).join()).toContain(ware.id);
    expect(await marks(a)).toBe(0);
    // the same Marks cannot be spent a second time
    send(a, 'buy', { arg: VAULT_SHOP[2]!.id });
    await gp.idle();
    expect(await held(a.characterId)).toHaveLength(3);
    expect(await marks(a)).toBe(0);
  });
});
