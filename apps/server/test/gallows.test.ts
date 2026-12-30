import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { GALLOWS_COUNTDOWN_MS, GALLOWS_LOAN, RUN_ENERGY_MAX, TICK_MS, gallowsWeek, medalFor, type ServerPacket, xpForLevel } from '@hollowmere/shared';
import { MAIN, SHORTCUTS, STEP_MS, World, inGallows, newRide, replay, ride, type Rein } from '@hollowmere/world';
import { eq } from 'drizzle-orm';
import { createDb } from '../src/db/client.js';
import { accounts, characterSkills, characters, gallowsRuns, itemSlots, phantomVault } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createProgressService } from '../src/engine/progress.js';
import { createItemService } from '../src/items/service.js';
import { GallowsRun } from '../src/gallows/gallows.js';
import { createGallowsStore } from '../src/gallows/store.js';
import { createCrucibleStore } from '../src/crucible/store.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const store = createPersistence(db);
const board = createGallowsStore(db);
const progress = createProgressService(db);
const beside = (() => {
  const i = world.data.obj.findIndex((o) => o?.t === 'npc' && o.k === 'crane');
  const x = i % world.W, y = Math.floor(i / world.W);
  return [{ x, y: y + 1 }, { x: x + 1, y: y + 1 }, { x: x - 1, y: y + 1 }].filter((s) => world.passable(s.x, s.y));
})();
let engine: GameEngine;
let gp: Gameplay;
let gal: GallowsRun;
let clock: number;
beforeEach(async () => {
  await db.delete(gallowsRuns);
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => 0.5, store, progress);
  engine.hooks = gp;
  gal = new GallowsRun(engine, gp, board, createCrucibleStore(db), progress, (err) => { throw err; });
  clock = Date.UTC(2027, 0, 6, 12);
  gal.now = () => clock;
  gp.minigames.add(gal);
  engine.onQuit = (id) => gp.minigames.quit(id);
});
afterAll(() => close());

let n = 0;
async function spawn() {
  const tag = `g${Date.now().toString(36).slice(-6)}${n++}`;
  const at = beside[n % beside.length]!;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 8 }).returning();
  await db.insert(characterSkills).values({ characterId: c!.id, skill: 'hitpoints', xp: xpForLevel(20) });
  await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: 0, itemKey: 'coins', qty: 50 });
  const got: ServerPacket[] = [];
  const who = (await store.load(a!.id))!;
  const p = engine.join(a!.id, tag, who.x, who.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, who.hp, 'wayfarer', 'player');
  const last = <T extends ServerPacket['t']>(t: T) => [...got].reverse().find((x): x is Extract<ServerPacket, { t: T }> => x.t === t);
  return { p, got, last, at, id: a!.id, characterId: c!.id, name: tag };
}
type Who = Awaited<ReturnType<typeof spawn>>;
const d = (w: Who) => gp.data.get(w.p.id)!;
const settle = async () => { for (let i = 0; i < 20; i++) { await gp.idle(); await new Promise((r) => setTimeout(r, 15)); } };
const start = async (w: Who, trail: 'none' | 'witchfire' = 'none') => {
  gal.handle(w.p, d(w), { t: 'gal', seq: 1, a: 'start', trail });
  await settle();
};
/** Reins a sensible rider would send: hold the middle, leap what is coming. */
function reinsFor(): { reins: Rein[]; ms: number } {
  const r = newRide(), reins: Rein[] = [];
  let held = 0;
  while (!r.ms && r.n < 4000) {
    let want = r.u > 0.3 ? -2 : r.u < -0.3 ? 2 : 0;
    // a leap is worth it if riding on without one would stumble within a moment
    const look = (j: boolean) => { const t = { ...r }; for (let i = 0; i < 9; i++) ride(t, want, j && i === 0); return t; };
    const jump = !r.air && look(false).falls > r.falls && look(true).falls === r.falls;
    if (want !== held || jump) reins.push([r.n + 1, want, jump ? 1 : 0]);
    held = want;
    ride(r, want, jump);
  }
  return { reins, ms: r.ms };
}
/** Sends each rein as its moment comes, the clock and the server moving together. */
async function gallop(w: Who, reins: Rein[], from: number) {
  let i = 0;
  for (let k = 0; k < 400 && gal.holds(w.p.id); k++) {
    clock += TICK_MS;
    const now = Math.floor((clock - from) / STEP_MS);
    while (i < reins.length && reins[i]![0] <= now) gal.act(w.p, { t: 'gal', seq: 2 + i, a: 'rein', n: reins[i]![0], r: reins[i]![1], j: reins[i++]![2] === 1 });
    gal.tick();
  }
  await settle();
}

describe('the course', () => {
  it('can be ridden cleanly, plays back the same, and is quicker by the short ways', () => {
    const { reins, ms } = reinsFor();
    expect(ms).toBeGreaterThan(55_000);
    expect(ms).toBeLessThan(75_000);
    expect(replay(reins, 4000).ms).toBe(ms);
    for (const c of SHORTCUTS) expect(c.path.length).toBeLessThan((c.b - c.a) * 0.7);
    expect(MAIN.length).toBeGreaterThan(450);
  });
  it('keeps the whole track on dry ground', () => {
    for (const way of [MAIN, ...SHORTCUTS.map((c) => c.path)]) for (let i = 0; i < way.x.length; i++) for (const u of [-2, 0, 2]) {
      const x = Math.floor(8 + way.x[i]! - way.ty[i]! * u), y = Math.floor(1496 + way.y[i]! + way.tx[i]! * u);
      expect(inGallows(x, y)).toBe(true);
    }
  });
  it('has a week that turns on Monday', () => {
    expect(gallowsWeek(Date.UTC(2027, 0, 10, 23, 59))).toBe('2027-01-04');
    expect(gallowsWeek(Date.UTC(2027, 0, 11, 0, 0))).toBe('2027-01-11');
  });
});

describe('a ride', () => {
  it('lends a mount, times the run itself and puts it on the board', async () => {
    const w = await spawn();
    await start(w);
    expect(w.last('galgo')).toMatchObject({ mount: GALLOWS_LOAN, ghost: null });
    expect(inGallows(w.p.x, w.p.y)).toBe(true);
    expect(w.p.away).toMatchObject({ x: w.at.x, y: w.at.y });
    // their things are put away for the ride, and are theirs again after it
    expect(gp.data.has(w.p.id)).toBe(false);
    const { reins, ms } = reinsFor();
    await gallop(w, reins, clock + GALLOWS_COUNTDOWN_MS);
    const end = w.last('galend')!;
    expect(end.how).toBe('finish');
    expect(end.ms).toBe(ms);
    expect(end.rank).toBe(1);
    expect(end.medal).toBe(medalFor(ms));
    expect(w.p).toMatchObject({ x: w.at.x, y: w.at.y, away: null, steed: null });
    expect(d(w).counters.get('gal_medal')).toBe(medalFor(ms));
    const row = (await board.top(gallowsWeek(clock), 1, 5))[0]!;
    expect(row).toMatchObject({ characterId: w.characterId, ms });
    // the reins kept are a ghost that rides the same ride
    expect(replay(row.reins, 4000).ms).toBe(ms);
    // and whoever rides next chases it
    const other = await spawn();
    await start(other, 'witchfire');
    expect(other.last('galgo')).toMatchObject({ trail: 'none', ghost: { name: w.name, ms } });
  });
  it('cannot be hurried: reins dated ahead of the clock count only from now', async () => {
    const w = await spawn();
    await start(w);
    for (const [i, [at, r, j]] of reinsFor().reins.slice(0, 40).entries()) gal.act(w.p, { t: 'gal', seq: i, a: 'rein', n: at, r, j: j === 1 });
    gal.tick();
    expect(w.last('galsync')).toBeUndefined();
    clock += GALLOWS_COUNTDOWN_MS + 4000;
    gal.tick();
    // a second behind the clock, however much was sent
    expect(w.last('galsync')!.ride.n).toBe(60);
  });
  it('records nothing for a ride given up', async () => {
    const w = await spawn();
    await start(w);
    gal.act(w.p, { t: 'gal', seq: 2, a: 'quit' });
    await settle();
    expect(w.last('galend')).toMatchObject({ how: 'quit', ms: 0 });
    expect(w.p).toMatchObject({ x: w.at.x, y: w.at.y, away: null });
    expect(await board.top(gallowsWeek(clock), 1, 5)).toHaveLength(0);
  });
  it('saves only the spot by the Steward for someone who drops mid-ride', async () => {
    const w = await spawn();
    const hp = d(w).hp;
    await start(w);
    clock += 20_000;
    gal.tick();
    await engine.leave(w.p.id);
    expect(gal.holds(w.id)).toBe(false);
    expect(await db.select().from(phantomVault).where(eq(phantomVault.characterId, w.characterId))).toHaveLength(0);
    const [row] = await db.select().from(characters).where(eq(characters.id, w.characterId));
    expect(row).toMatchObject({ x: w.at.x, y: w.at.y, hitpoints: hp });
  });
  it('is refused away from the Steward', async () => {
    const w = await spawn();
    engine.teleport(w.p.id, w.at.x, w.at.y + 30);
    await start(w);
    expect(gal.holds(w.p.id)).toBe(false);
  });
});
