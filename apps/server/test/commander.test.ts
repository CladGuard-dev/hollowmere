import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { loadGameData } from '@hollowmere/game-data';
import { ABILITIES, COMMANDER_COUNTDOWN_S, COMMANDER_MARKS, CRUCIBLE_NPC, ESSENCE_START, RUN_ENERGY_MAX, TICK_MS, type ClientPacket, type ServerPacket } from '@hollowmere/shared';
import { CRUCIBLE_CENTRE, World, inCrucible } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characters, itemSlots, phantomVault } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createProgressService } from '../src/engine/progress.js';
import { createItemService } from '../src/items/service.js';
import { createCrucibleStore } from '../src/crucible/store.js';
import { Commander } from '../src/crucible/commander.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const store = createPersistence(db);
const items = createItemService(db, data);
const ticks = (s: number) => Math.round((s * 1000) / TICK_MS);
const camp = (() => {
  const i = world.data.obj.findIndex((o) => o?.t === 'npc' && o.k === CRUCIBLE_NPC.key);
  return { x: (i % world.W) + 1, y: Math.floor(i / world.W) + 1 };
})();

let engine: GameEngine;
let gp: Gameplay;
let war: Commander;
beforeEach(() => {
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => 0.01, store, createProgressService(db));
  engine.hooks = gp;
  world.walls.clear();
  war = new Commander(engine, gp, data, createCrucibleStore(db), createProgressService(db), () => 0.5);
  gp.minigames.add(war);
  gp.combat.monsters.clear();
  (gp.combat as unknown as { cells: Map<unknown, unknown> }).cells.clear();
});
afterAll(() => close());

let n = 0;
async function spawn(name = 'w') {
  const tag = `${name}${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: camp.x, y: camp.y, hitpoints: 33 }).returning();
  await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: 0, itemKey: 'coins', qty: 77 });
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, camp.x, camp.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  p.ipMark = tag;
  await gp.join(p, c!.id, 33, 'wayfarer', 'player');
  const last = <K extends ServerPacket['t']>(t: K) => [...got].reverse().find((q): q is Extract<ServerPacket, { t: K }> => q.t === t);
  const send = (pk: Record<string, unknown>) => {
    const packet = { seq: 1, ...pk } as ClientPacket;
    const held = gp.minigames.of(p.id);
    if (held) held.act(p, packet);
    else gp.handle(p, packet);
  };
  return { p, got, last, send, id: a!.id, characterId: c!.id };
}
/** The match, and walking, but nothing else in the world. */
async function run(count: number) {
  for (let i = 0; i < count; i++) {
    (engine as unknown as { tick: number }).tick++;
    (engine as unknown as { movePlayers?: () => void }).movePlayers?.();
    war.tick();
  }
  await new Promise((r) => setTimeout(r, 120));
  await gp.idle();
}
const start = async () => {
  await run(ticks(COMMANDER_COUNTDOWN_S) + 2);
  // the crossings write to the database, and the match waits for the last of them
  const moving = (war as unknown as { moving: Map<number, Promise<void>> }).moving;
  while (moving.size) await Promise.all(moving.values());
  await run(2);
};
const pack = async (characterId: number) => (await db.select().from(itemSlots).where(eq(itemSlots.characterId, characterId))).map((s) => `${s.itemKey}x${s.qty}`);
const units = (team: number) => [...war.match!.units.values()].filter((u) => u.team === team && u.kind !== 'hound');

describe('Commander Mode', () => {
  it('gives a lone commander three sworn hands and an enemy squad, and brings them home with their things', async () => {
    const a = await spawn();
    a.send({ t: 'cmd', a: 'join', role: 'commander' });
    await start();
    expect(units(0)).toHaveLength(3);
    expect(units(1)).toHaveLength(3);
    // the commander stays ashore; nothing of theirs is loaded
    expect(inCrucible(a.p.x, a.p.y)).toBe(false);
    expect(gp.data.has(a.p.id)).toBe(false);
    expect(await db.select().from(phantomVault).where(eq(phantomVault.characterId, a.characterId))).toHaveLength(1);
    const view = a.last('cmd')!;
    expect(view.role).toBe('commander');
    // the other camp is out of sight, so it is not told
    expect(view.units!.filter((u) => u[3] === 0)).toHaveLength(0);
    expect(view.foes).toHaveLength(0);
    a.send({ t: 'cmd', a: 'forfeit' });
    await run(3);
    expect(gp.data.has(a.p.id)).toBe(true);
    expect(war.match).toBeNull();
    expect(await pack(a.characterId)).toContain('coinsx77');
    expect(await db.select().from(phantomVault).where(eq(phantomVault.characterId, a.characterId))).toHaveLength(0);
  });

  it('spends essence only where the squad can see, and walls, shrines and barrages do their work', async () => {
    const a = await spawn();
    a.send({ t: 'cmd', a: 'join', role: 'commander' });
    await start();
    const m = war.match!, team = m.teams[0];
    const mine = units(0)[0]!;
    const theirs = units(1)[0]!;
    team.essence = ESSENCE_START;
    a.send({ t: 'cmd', a: 'wall', x: theirs.x, y: theirs.y });
    expect(m.things.size).toBe(0);
    team.essence = 250;
    const x = mine.x + 4, y = mine.y;
    a.send({ t: 'cmd', a: 'wall', x, y });
    expect([...m.things.values()].filter((t) => t.ability === 'wall').length).toBeGreaterThan(0);
    expect(team.essence).toBe(250 - ABILITIES.wall.cost);
    const walled = [...m.things.values()][0]!;
    expect(world.passable(walled.x, walled.y)).toBe(false);
    // a shrine heals the hurt
    mine.hp = 20;
    a.send({ t: 'cmd', a: 'shrine', x: mine.x - 1, y: mine.y });
    await run(6);
    expect(units(0).find((u) => u.id === mine.id)!.hp).toBeGreaterThan(20);
    // a barrage falls after its warning, not before
    const target = units(0)[1]!;
    theirs.m!.x = x - 1;
    theirs.m!.y = y;
    await run(1);
    const before = theirs.hp;
    a.send({ t: 'cmd', a: 'barrage', x: theirs.x, y: theirs.y });
    expect(theirs.hp).toBe(before);
    expect(m.barrages.length).toBeGreaterThan(0);
    await run(6);
    expect(theirs.hp).toBeLessThan(before);
    expect(target).toBeTruthy();
    a.send({ t: 'cmd', a: 'forfeit' });
    await run(3);
    expect(world.walls.size).toBe(0);
  });

  it('raises the fallen at a beacon, and ends when a squad has nobody left', async () => {
    const a = await spawn();
    a.send({ t: 'cmd', a: 'join', role: 'commander' });
    await start();
    const m = war.match!, team = m.teams[0];
    const down = units(0)[0]!, other = units(0)[1]!;
    (war as unknown as { hurt: (...q: unknown[]) => void }).hurt(m, down, 999, 1);
    team.essence = 200;
    a.send({ t: 'cmd', a: 'beacon', x: other.x + 2, y: other.y });
    await run(12);
    expect(units(0).filter((u) => u.hp > 0)).toHaveLength(3);
    for (const u of units(1)) (war as unknown as { hurt: (...q: unknown[]) => void }).hurt(m, u, 999, 0);
    for (const [k, t] of m.things) if (t.team === 1) m.things.delete(k);
    await run(3);
    expect(war.match).toBeNull();
    expect(a.last('cmdend')).toMatchObject({ won: true, sworn: true, marks: 0 });
  });

  it('makes two squads of players from five, and pays marks when both have them', async () => {
    const all = [await spawn(), await spawn(), await spawn(), await spawn(), await spawn()];
    all[0]!.send({ t: 'cmd', a: 'join', role: 'commander' });
    for (const p of all.slice(1)) p.send({ t: 'cmd', a: 'join', role: 'fighter' });
    await start();
    const m = war.match!;
    expect(m.contested).toBe(true);
    const roles = all.map((p) => p.last('cmd')!);
    expect(new Set(roles.map((r) => r.team))).toEqual(new Set([0, 1]));
    const fighter = all.find((p) => p.last('cmd')!.role === 'fighter')!;
    expect(inCrucible(fighter.p.x, fighter.p.y)).toBe(true);
    expect(fighter.p.gear?.[0]).toBeTruthy();
    // a fighter takes a step towards the middle of the island
    const from = fighter.p.x;
    fighter.send({ t: 'move', to: CRUCIBLE_CENTRE, run: false });
    expect(from).toBeTruthy();
    for (const u of units(1)) (war as unknown as { hurt: (...q: unknown[]) => void }).hurt(m, u, 999, 0);
    for (const [k, t] of m.things) if (t.team === 1) m.things.delete(k);
    await run(3);
    const ends = all.map((p) => p.last('cmdend')!);
    expect(new Set(ends.map((e) => e.marks))).toEqual(new Set([COMMANDER_MARKS.won, COMMANDER_MARKS.lost]));
    for (const p of all) {
      expect(gp.data.has(p.p.id)).toBe(true);
      expect(await pack(p.characterId)).toContain('coinsx77');
    }
  });

  it('puts a sworn hand in the place of a fighter who drops', async () => {
    const a = await spawn();
    const b = await spawn();
    a.send({ t: 'cmd', a: 'join', role: 'commander' });
    b.send({ t: 'cmd', a: 'join', role: 'fighter' });
    await start();
    expect(units(0).filter((u) => u.kind === 'player')).toHaveLength(1);
    await war.quit(b.p.id);
    expect(units(0).filter((u) => u.kind === 'player')).toHaveLength(0);
    expect(units(0)).toHaveLength(3);
    expect(war.match).toBeTruthy();
    a.send({ t: 'cmd', a: 'forfeit' });
    await run(3);
  });

  it('plays itself to an end with nobody giving orders', async () => {
    const a = await spawn();
    a.send({ t: 'cmd', a: 'join', role: 'commander' });
    await start();
    war.match!.teams[0].commander = null;
    for (let i = 0; i < 30 && war.match; i++) await run(30);
    expect(war.match).toBeNull();
  }, 60_000);
});
