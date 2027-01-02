import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { loadGameData } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, WARBAND, type ClientPacket, type ServerPacket } from '@hollowmere/shared';
import { World } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characters, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createProgressService } from '../src/engine/progress.js';
import { createItemService } from '../src/items/service.js';
import { createCrucibleStore } from '../src/crucible/store.js';
import { Bastion } from '../src/bastion/bastion.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const store = createPersistence(db);
const items = createItemService(db, data);

let engine: GameEngine;
let gp: Gameplay;
let yard: Bastion;
beforeEach(() => {
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => 0.01, store, createProgressService(db));
  engine.hooks = gp;
  yard = new Bastion(engine, gp, data, createCrucibleStore(db), () => 0.5, (err) => { throw err; });
  gp.minigames.add(yard);
  engine.onQuit = (id) => gp.minigames.quit(id);
  gp.combat.monsters.clear();
  (gp.combat as unknown as { cells: Map<unknown, unknown> }).cells.clear();
});
afterAll(() => close());

let n = 0;
async function spawn(at: { x: number; y: number } = world.spawn, role = 'player') {
  const tag = `b${Date.now().toString(36).slice(-6)}${n++}`;
  const { x, y } = at;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x, y, hitpoints: 33 }).returning();
  await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: 0, itemKey: 'coins', qty: 500 });
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, x, y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, 33, 'wayfarer', role as 'admin');
  const last = <K extends ServerPacket['t']>(t: K) => [...got].reverse().find((q): q is Extract<ServerPacket, { t: K }> => q.t === t);
  const say = (text: string, role = 'admin') => gp.minigames.command(p, role, text);
  const act = (pk: Record<string, unknown>) => yard.act(p, { seq: 1, ...pk } as ClientPacket);
  return { p, got, last, say, act, id: a!.id, characterId: c!.id };
}
async function run(ticks: number) {
  for (let i = 0; i < ticks; i++) {
    engine.step();
    await gp.idle();
    await yard.settled();
    await new Promise((r) => setTimeout(r, 0));
  }
}
/** Open ground in the wild, well away from any town and above the Deepwild. */
const field = (() => {
  const w = world;
  for (let y = 60; y < w.H - 60; y++) for (let x = 60; x < w.W - 60; x++) {
    if (Math.abs(x - w.spawn.x) < 120 && Math.abs(y - w.spawn.y) < 120 || y < w.data.deepwildY + 40) continue;
    let open = true;
    for (let dy = -3; dy <= 3 && open; dy++) for (let dx = -3; dx <= 3 && open; dx++) open = w.passable(x + dx, y + dy);
    if (open) return { x, y };
  }
  throw new Error('no open ground');
})();
const dummy = data.npcs.find((d) => d.key === 'mudling')!;
const put = (x: number, y: number, over: Partial<typeof dummy> = {}) => gp.combat.place({ ...dummy, hitpoints: 60, aggressive: false, drops: [], ...over }, x, y, 500)!;

async function hunter() {
  const a = await spawn(field);
  const send = (pk: Record<string, unknown>) => gp.handle(a.p, { seq: 1, ...pk } as ClientPacket);
  return { ...a, send };
}

describe('a warband in the world', () => {
  it('comes when called, one beast at Companion 1, and goes when sent', async () => {
    const a = await hunter();
    a.send({ t: 'wb', a: 'call' });
    await run(2);
    expect(a.last('warband')!.units).toHaveLength(1);
    expect(a.last('wbroster')).toMatchObject({ cap: 1, out: true });
    a.send({ t: 'wb', a: 'dismiss' });
    expect(a.last('warband')!.units).toHaveLength(0);
  });

  it('fights what its master is on, pays no XP, and wins the kill for them', async () => {
    const a = await hunter();
    a.send({ t: 'wb', a: 'call' });
    const m = put(field.x + 3, field.y);
    const xp = () => JSON.stringify(gp.data.get(a.p.id)!.xp);
    const before = xp();
    a.send({ t: 'wb', a: 'attack', n: m.id });
    await run(60);
    expect(gp.combat.monsters.get(m.id)?.hp ?? 0).toBeLessThan(60);
    expect(xp()).toBe(before);
  });

  it('leaves alone what another player is on, and quest and great creatures', async () => {
    const a = await hunter(), b = await hunter();
    a.send({ t: 'wb', a: 'call' });
    const theirs = put(field.x + 3, field.y), great = put(field.x - 3, field.y, { slam: 3 });
    gp.combat.fighters.get(b.p.id)!.target = theirs.id;
    for (const m of [theirs, great]) a.send({ t: 'wb', a: 'attack', n: m.id });
    expect(a.got.filter((q) => q.t === 'msg' && q.text.includes('may take on'))).toHaveLength(2);
    expect(gp.warbands.out.get(a.p.id)!.squad.ordered).toBeNull();
  });

  it('does not start on a creature that is leaving its master alone', async () => {
    const a = await hunter();
    a.send({ t: 'wb', a: 'call' });
    const m = put(field.x + 2, field.y);
    await run(20);
    expect(gp.combat.monsters.get(m.id)!.hp).toBe(60);
  });

  it('has a vanguard that takes some blows meant for its master', async () => {
    const a = await hunter();
    a.send({ t: 'wb', a: 'call' });
    await run(1);
    const u = gp.warbands.out.get(a.p.id)!.squad.units[0]!;
    const m = put(u.x + 1, u.y);
    expect(WARBAND.guard).toBeGreaterThan(0.01);
    // the dice here always come up low
    expect(gp.warbands.guards(a.p, m, () => 9)).toBe(true);
    expect(u.hp).toBeLessThan(u.max);
  });

  it('is seen by players near it, and no longer once it goes', async () => {
    const a = await hunter(), b = await hunter();
    a.send({ t: 'wb', a: 'call' });
    await run(3);
    expect(b.last('wbsee')).toMatchObject({ id: a.p.id });
    expect(b.last('wbsee')!.units).toHaveLength(1);
    expect(a.last('wbsee')).toBeUndefined();
    a.send({ t: 'wb', a: 'dismiss' });
    await run(2);
    expect(b.last('wbsee')!.units).toHaveLength(0);
  });

  it('shows a crowd only the nearest few', async () => {
    const watcher = await hunter();
    for (let i = 0; i < WARBAND.seen + 2; i++) (await hunter()).send({ t: 'wb', a: 'call' });
    await run(3);
    expect(new Set(watcher.got.flatMap((q) => (q.t === 'wbsee' && q.units.length ? [q.id] : []))).size).toBe(WARBAND.seen);
  });
});
