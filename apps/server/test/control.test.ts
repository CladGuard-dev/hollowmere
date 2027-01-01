import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { loadGameData } from '@hollowmere/game-data';
import { CARAVAN_HP, CONTROL_LAPSE_S, CONTROL_RADIUS, CONTROL_SITES, CONTROL_VAULT_S, RUN_ENERGY_MAX, TICK_MS, type ClientPacket, type ServerPacket } from '@hollowmere/shared';
import { World, controlSites, inDeepwild } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characters, controlSiteRows, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createProgressService } from '../src/engine/progress.js';
import { createItemService } from '../src/items/service.js';
import { Control } from '../src/control/control.js';
import { createControlStore } from '../src/control/store.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const store = createPersistence(db);
const items = createItemService(db, data);
const ticks = (s: number) => Math.round((s * 1000) / TICK_MS);

let engine: GameEngine;
let gp: Gameplay;
let control: Control;
const friends = new Set<string>();
beforeEach(() => {
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => 0.01, store, createProgressService(db));
  engine.hooks = gp;
  friends.clear();
  control = new Control(engine, gp, data, (a, b) => friends.has(`${a}:${b}`) || friends.has(`${b}:${a}`), () => 0.5);
  gp.control = control;
  gp.combat.monsters.clear();
  (gp.combat as unknown as { cells: Map<unknown, unknown> }).cells.clear();
});
afterAll(() => close());

let n = 0;
async function spawn(at: { x: number; y: number }) {
  const tag = `c${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 33 }).returning();
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, 33, 'wayfarer', 'player');
  const last = <K extends ServerPacket['t']>(t: K) => [...got].reverse().find((q): q is Extract<ServerPacket, { t: K }> => q.t === t);
  const claim = (site: string) => gp.handle(p, { t: 'ctl', seq: 1, a: 'claim', site } as ClientPacket);
  return { p, got, last, claim, name: tag, id: a!.id, characterId: c!.id };
}
/** Only the sites and the wagon are run: nothing else in the world moves. */
async function run(count: number) {
  for (let i = 0; i < count; i++) {
    (engine as unknown as { tick: number }).tick++;
    control.tick();
  }
  await gp.idle();
}
const pack = async (characterId: number) => (await db.select().from(itemSlots).where(eq(itemSlots.characterId, characterId))).map((s) => `${s.itemKey}x${s.qty}`);
const mine = () => control.sites[0]!;

describe('Deepwild control', () => {
  it('puts three sites in the Deepwild, well apart', () => {
    const all = controlSites(world);
    expect(all.map((s) => s.key)).toEqual(CONTROL_SITES.map((s) => s.key));
    for (const s of all) expect(inDeepwild(world, s.x, s.y)).toBe(true);
    for (const a of all) for (const b of all) if (a !== b) expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))).toBeGreaterThan(40);
  });

  it('is taken by standing in its ring for a minute, and stalls while a stranger is there too', async () => {
    const a = await spawn(mine().at);
    await run(ticks(30));
    expect(mine().progress).toBeGreaterThan(0);
    const b = await spawn(mine().at);
    const was = mine().progress;
    await run(ticks(40));
    expect(mine()).toMatchObject({ contested: true, progress: was, holder: null });
    expect(a.last('ctl')!.sites[0]![6]).toBe(1);
    engine.teleport(b.id, mine().at.x + CONTROL_RADIUS + 3, mine().at.y);
    await run(ticks(31));
    expect(mine().holder).toMatchObject({ id: a.id });
    expect(a.last('ctl')!.sites[0]).toMatchObject({ 3: a.name, 8: 1 });
    expect(b.last('ctl')!.sites[0]).toMatchObject({ 3: a.name, 8: 0 });
  });

  it('counts a friend as the same side, and gives both the bonus only in the Deepwild', async () => {
    const a = await spawn(mine().at), b = await spawn(mine().at);
    friends.add(`${a.id}:${b.id}`);
    await run(ticks(61));
    expect(mine().holder).not.toBeNull();
    for (const q of [a, b]) expect(control.boost(q.id, 'mining')).toBeCloseTo(1.1);
    expect(control.boost(a.id, 'woodcutting')).toBe(1);
    engine.teleport(a.id, world.spawn.x, world.spawn.y);
    expect(control.boost(a.id, 'mining')).toBe(1);
  });

  it('fills a vault up to its cap, opens it only to the holder, and gives it once', async () => {
    const a = await spawn(mine().at);
    await run(ticks(61));
    await run(ticks(CONTROL_VAULT_S * 8));
    expect(mine().vault).toBe(CONTROL_SITES[0].cap);
    const b = await spawn(mine().at);
    await run(1);
    b.claim('mine');
    a.claim('mine');
    await gp.idle();
    expect(mine().vault).toBe(CONTROL_SITES[0].cap); // fought over
    engine.teleport(b.id, world.spawn.x, world.spawn.y);
    await run(1);
    a.claim('mine');
    a.claim('mine');
    await gp.idle();
    expect(mine().vault).toBe(0);
    expect(await pack(a.characterId)).toContain(`marrowstonex1`);
    expect((await pack(a.characterId)).filter((s) => s.startsWith('marrowstone'))).toHaveLength(CONTROL_SITES[0].cap);
    expect((await pack(b.characterId)).filter((s) => s.startsWith('marrowstone'))).toHaveLength(0);
  });

  it('is let go when the holder has been out of the game a long while', async () => {
    const a = await spawn(mine().at);
    await run(ticks(61));
    await engine.leave(a.id);
    await run(ticks(CONTROL_LAPSE_S) - 5);
    expect(mine().holder).not.toBeNull();
    await run(10);
    expect(mine().holder).toBeNull();
  });
});

describe('the supply wagon', () => {
  it('runs for the border with its guards and gets through if nobody stops it', async () => {
    const a = await spawn(world.spawn);
    expect(control.setOut()).toBe(true);
    const w = control.wagon!, from = w.m.y;
    expect(inDeepwild(world, w.m.x, w.m.y)).toBe(true);
    expect(w.guards).toHaveLength(3);
    await run(30);
    expect(w.m.y).toBeGreaterThan(from);
    expect(a.last('ctl')!.wagon).toEqual([w.m.x, w.m.y, 100]);
    await run(3 * w.route.length + 200);
    expect(control.wagon).toBeNull();
    expect(gp.combat.monsters.size).toBe(0);
    expect(a.last('ctl')!.wagon).toBeUndefined();
  });

  it('sets its guards on whoever strikes it, however strong they are', async () => {
    const a = await spawn(world.spawn);
    control.setOut();
    const w = control.wagon!;
    w.m.damage.set(a.id, 5);
    await run(1);
    for (const g of w.guards) expect(g.target).toBe(a.id);
    expect(w.m.target).toBeNull();
  });

  it('strews its cargo for anyone when it is broken', async () => {
    const a = await spawn(world.spawn);
    control.setOut();
    const w = control.wagon!, ground = (gp as unknown as { ground: Map<number, { item: string; publicAt: number }> }).ground;
    ground.clear();
    w.m.hp = CARAVAN_HP / 2;
    await run(3);
    expect(a.last('ctl')!.wagon![2]).toBe(50);
    w.m.hp = 0;
    await run(3);
    expect(control.wagon).toBeNull();
    const cargo = [...ground.values()];
    expect(cargo.map((g) => g.item).sort()).toEqual(['coins', 'ember_pitch', 'herb_wightsbane', 'marrowstone']);
    for (const g of cargo) expect(g.publicAt).toBeLessThanOrEqual(engine.tick);
  });

  it('keeps holder and vault through a restart, and pays a vault out once only', async () => {
    await db.delete(controlSiteRows);
    const kept = createControlStore(db);
    const restart = async () => {
      control = new Control(engine, gp, data, () => false, () => 0.5, kept);
      gp.control = control;
      await control.start();
    };
    await restart();
    const a = await spawn(mine().at);
    control.command(a.p, 'admin', '/vaults');
    mine().holder = { id: a.id, name: a.name };
    control.command(a.p, 'admin', '/vaults');
    await gp.idle();
    await restart();
    expect(mine().holder).toEqual({ id: a.id, name: a.name });
    expect(mine().vault).toBe(mine().def.cap);
    // two presses at once, and then a server that still believes the vault full
    const before = control;
    a.claim('mine');
    a.claim('mine');
    await gp.idle();
    expect((await pack(a.characterId)).filter((i) => i.startsWith('marrowstone'))).toHaveLength(mine().def.cap);
    await restart();
    expect(mine().vault).toBe(0);
    before.sites[0]!.vault = 5;
    gp.control = control = before;
    a.claim('mine');
    await gp.idle();
    expect((await pack(a.characterId)).filter((i) => i.startsWith('marrowstone'))).toHaveLength(mine().def.cap);
    await db.delete(controlSiteRows);
  });
});
