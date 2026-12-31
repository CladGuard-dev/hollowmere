import { SafeKeeping } from '../src/minigame/safekeeping.js';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { CRUCIBLE_HP, CRUCIBLE_MIN_PLAYERS, CRUCIBLE_SHOP, RUN_ENERGY_MAX, TICK_MS, crucibleMarks, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { World, inCrucible, planCrucible } from '@hollowmere/world';
import { eq } from 'drizzle-orm';
import { createDb } from '../src/db/client.js';
import { accounts, characterCounters, characterSkills, characters, itemSlots, phantomVault } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createProgressService } from '../src/engine/progress.js';
import { createItemService } from '../src/items/service.js';
import { Crucible } from '../src/crucible/crucible.js';
import { createCrucibleStore } from '../src/crucible/store.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const store = createPersistence(db);
const vault = createCrucibleStore(db);
const progress = createProgressService(db);
const camp = (() => {
  const i = world.data.obj.findIndex((o) => o?.t === 'npc' && o.k === 'cael');
  const x = i % world.W, y = Math.floor(i / world.W);
  const spots = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([a, b]) => ({ x: x + a!, y: y + b! })).filter((s) => world.passable(s.x, s.y));
  return spots;
})();
let engine: GameEngine;
let gp: Gameplay;
let cru: Crucible;
beforeEach(() => {
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => 0.01, store, progress);
  engine.hooks = gp;
  cru = new Crucible(engine, gp, data, vault, progress, () => 0.3, (err) => { throw err; });
  gp.minigames.add(cru);
  engine.onQuit = (id) => cru.quit(id);
  cru.min = 2;
  for (const m of gp.combat.monsters.values()) m.dead = true;
  gp.combat.monsters.clear();
  (gp.combat as unknown as { cells: Map<unknown, unknown> }).cells.clear();
});
afterAll(() => close());

let n = 0;
const PACK: [string, number][] = [['voidalloy_bar', 1], ['coins', 5000], ['pike', 3], ['iron_shortsword~w40', 1]];
async function spawn({ role = 'admin', fill = 0, mark = '' } = {}) {
  const tag = `c${Date.now().toString(36).slice(-6)}${n++}`;
  const at = camp[n % camp.length]!;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 33 }).returning();
  await db.insert(characterSkills).values({ characterId: c!.id, skill: 'hitpoints', xp: xpForLevel(40) });
  const inv = [...PACK, ...Array.from({ length: fill }, (): [string, number] => ['coal', 1])];
  for (const [i, [item, qty]] of inv.entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: i, itemKey: item, qty });
  await db.insert(itemSlots).values({ characterId: c!.id, container: 'equipment', slot: 0, itemKey: 'voidalloy_shortsword', qty: 1 });
  await db.insert(itemSlots).values({ characterId: c!.id, container: 'bank', slot: 0, itemKey: 'coins', qty: 99 });
  const got: ServerPacket[] = [];
  const join = async () => {
    const who = (await store.load(a!.id))!;
    const p = engine.join(a!.id, tag, who.x, who.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
    p.ipMark = mark || tag;
    await gp.join(p, c!.id, who.hp, 'wayfarer', role);
    return p;
  };
  const p = await join();
  const said = (re: RegExp) => got.some((x) => x.t === 'msg' && re.test(x.text));
  const last = <T extends ServerPacket['t']>(t: T) => [...got].reverse().find((x): x is Extract<ServerPacket, { t: T }> => x.t === t);
  return { p, got, said, last, join, id: a!.id, characterId: c!.id };
}
type Pl = Awaited<ReturnType<typeof spawn>>;
async function run(ticks: number) {
  for (let i = 0; i < ticks; i++) {
    engine.step();
    await gp.idle();
    await new Promise((r) => setTimeout(r, 0));
  }
}
const settle = async () => {
  const moving = (cru as unknown as { moving: Map<number, Promise<void>> }).moving;
  while (moving.size) await Promise.all(moving.values());
};
const held = async (characterId: number) => (await db.select().from(itemSlots).where(eq(itemSlots.characterId, characterId))).map((r) => `${r.container}:${r.slot}:${r.itemKey}:${r.qty}`).sort();
const row = async (characterId: number) => (await db.select().from(characters).where(eq(characters.id, characterId)))[0]!;
const vaulted = async (characterId: number) => (await db.select().from(phantomVault).where(eq(phantomVault.characterId, characterId))).length;
const fighter = (a: Pl) => (cru as unknown as { fighters: Map<number, any> }).fighters.get(a.id);
const send = (a: Pl, a_: 'join' | 'forfeit' | 'heavy' | 'interrupt' | 'special' | 'loot' | 'use' | 'buy' | 'mend', extra: { n?: number; arg?: string } = {}) => {
  const pk = { t: 'cru' as const, seq: 1, a: a_, ...extra };
  if (cru.holds(a.id)) cru.act(a.p, pk);
  else gp.handle(a.p, pk);
};
/** Both board, the skiffs leave and land. */
async function cross(...players: Pl[]) {
  for (const a of players) send(a, 'join');
  if (cru.min > players.length) cru.command(players[0]!.p, 'admin', '/crucible start');
  else {
    await run(1);
    await run(Math.round(31_000 / TICK_MS));
  }
  await settle();
  await run(10);
}
async function duel(a: Pl, b: Pl) {
  const fa = fighter(a), fb = fighter(b);
  fb.hp = 1;
  b.p.x = a.p.x; b.p.y = a.p.y;
  cru.act(a.p, { t: 'attack', seq: 1, npcId: b.id });
  for (let i = 0; i < 30 && fb.alive; i++) await run(1);
  expect(fa.kills).toBe(1);
  await settle();
}

describe('crossing over and coming back', () => {
  it('takes nothing with them and gives everything back exactly as it was', async () => {
    const a = await spawn(), b = await spawn();
    const before = [await held(a.characterId), await held(b.characterId)];
    const home = [await row(a.characterId), await row(b.characterId)];
    await cross(a, b);
    expect(inCrucible(a.p.x, a.p.y) && inCrucible(b.p.x, b.p.y)).toBe(true);
    expect(gp.data.has(a.id)).toBe(false);
    expect(await vaulted(a.characterId)).toBe(1);
    expect(a.last('cru')).toMatchObject({ on: true, alive: 2, total: 2, hp: CRUCIBLE_HP, weapons: [['tin_dagger', null]] });
    // drawn where it belongs: the blade in the hand, the torch in the other, nothing on the head
    expect(a.last('gear')!.eq.slice(0, 7)).toEqual(['tin_dagger', null, null, null, null, null, 'tallow_lantern']);
    // nothing of the ordinary game answers them
    gp.handle(a.p, { t: 'bank', seq: 1, action: 'deposit_all' });
    gp.handle(a.p, { t: 'item', seq: 1, slot: 0, action: 'drop' });
    await gp.idle();
    // the autosave writes the camp, never the island
    for (let i = 0; i < 60; i++) engine.step();
    await new Promise((r) => setTimeout(r, 100));
    expect(await row(a.characterId)).toMatchObject({ x: home[0]!.x, y: home[0]!.y, hitpoints: 33 });
    await duel(a, b);
    for (const [i, pl] of [a, b].entries()) {
      expect(await held(pl.characterId)).toEqual(before[i]);
      expect([pl.p.x, pl.p.y]).toEqual([home[i]!.x, home[i]!.y]);
      expect(await vaulted(pl.characterId)).toBe(0);
      expect(gp.data.get(pl.id)!.hp).toBeGreaterThanOrEqual(33);
      expect(pl.p.away).toBeNull();
    }
    expect(a.last('cruend')).toMatchObject({ rank: 1, how: 'victory', kills: 1 });
    expect(b.last('cruend')).toMatchObject({ rank: 2, how: 'eliminated' });
    const marks = (await progress.loadCounters(a.characterId)).get('cru_marks');
    expect(marks).toBe(crucibleMarks(1, 1, 1));
    expect(cru.holds(a.id) || cru.holds(b.id)).toBe(false);
  });

  it('brings home someone who drops out mid-match, and hands the win to the other', async () => {
    const a = await spawn(), b = await spawn();
    const before = await held(a.characterId);
    const at = { x: a.p.x, y: a.p.y };
    await cross(a, b);
    await engine.leave(a.id);
    await settle();
    expect(await row(a.characterId)).toMatchObject({ ...at, hitpoints: 33 });
    expect(await held(a.characterId)).toEqual(before);
    expect(await vaulted(a.characterId)).toBe(0);
    expect(b.last('cruend')).toMatchObject({ how: 'victory' });
    const back = await a.join();
    expect([back.x, back.y]).toEqual([at.x, at.y]);
    expect(await held(a.characterId)).toEqual(before);
  });

  it('brings home someone who drops while the skiff is still crossing', async () => {
    const a = await spawn(), b = await spawn();
    const before = await held(a.characterId);
    const at = { x: a.p.x, y: a.p.y };
    send(a, 'join'); send(b, 'join');
    cru.command(b.p, 'admin', '/crucible start');
    await engine.leave(a.id);
    await settle();
    expect(await row(a.characterId)).toMatchObject(at);
    expect(await held(a.characterId)).toEqual(before);
    expect(await vaulted(a.characterId)).toBe(0);
    expect(gp.data.has(a.id)).toBe(false);
  });

  it('puts them back at the camp after the server dies mid-match, once only', async () => {
    const a = await spawn(), b = await spawn();
    const before = await held(a.characterId);
    const at = { x: a.p.x, y: a.p.y };
    await cross(a, b);
    // the process is gone: nothing runs any more, and whatever the last save said is all there is
    await db.update(characters).set({ x: 1, y: 1, hitpoints: 1 }).where(eq(characters.id, a.characterId));
    const who = (await store.load(a.id))!;
    expect(who).toMatchObject({ ...at, hp: 33 });
    expect(await vaulted(a.characterId)).toBe(0);
    expect(await held(a.characterId)).toEqual(before);
    await db.update(characters).set({ x: at.x + 1 }).where(eq(characters.id, a.characterId));
    expect((await store.load(a.id))!.x).toBe(at.x + 1);
  });

  it('saves everyone at the camp on a clean restart', async () => {
    const a = await spawn(), b = await spawn();
    const home = [await row(a.characterId), await row(b.characterId)];
    await cross(a, b);
    await engine.stop();
    await gp.idle();
    for (const [i, pl] of [a, b].entries()) {
      expect(await row(pl.characterId)).toMatchObject({ x: home[i]!.x, y: home[i]!.y, hitpoints: 33 });
      expect(await vaulted(pl.characterId)).toBe(0);
    }
  });

  it('keeps nobody and takes nothing when the vault cannot be written', async () => {
    const a = await spawn();
    const real = vault.vault;
    vault.vault = async () => { throw new Error('db down'); };
    const errors: unknown[] = [];
    (cru as unknown as { log: (e: unknown) => void }).log = (e) => errors.push(e);
    try {
      send(a, 'join');
      cru.command(a.p, 'admin', '/crucible start');
      await settle();
      await run(2);
    } finally {
      vault.vault = real;
    }
    expect(errors).toHaveLength(1);
    expect(inCrucible(a.p.x, a.p.y)).toBe(false);
    expect(gp.data.has(a.id)).toBe(true);
    expect(cru.holds(a.id)).toBe(false);
  });
});

describe('the queue and the match', () => {
  it('waits for the number needed, and only staff may change it', async () => {
    const a = await spawn({ role: 'player' });
    cru.min = 3;
    send(a, 'join');
    await run(80);
    expect(a.last('crucamp')).toMatchObject({ queued: true, count: 1, min: 3, match: false });
    expect(cru.command(a.p, 'player', '/crucible start')).toBe(true);
    expect(cru.holds(a.id)).toBe(false);
  });
  it('leaves with fewer once eight have each waited three minutes', async () => {
    cru.min = CRUCIBLE_MIN_PLAYERS;
    const eight = [];
    for (let i = 0; i < 8; i++) eight.push(await spawn({ role: 'player' }));
    for (const pl of eight.slice(0, 7)) send(pl, 'join');
    await run(320);
    expect(eight[0]!.last('crucamp')).toMatchObject({ count: 7, min: 24, early: 8, countdown: 0 });
    send(eight[7]!, 'join');
    await run(290);
    expect(eight[0]!.last('crucamp')).toMatchObject({ count: 8, countdown: 0 });
    await run(12);
    expect(eight[0]!.last('crucamp')!.countdown).toBeGreaterThan(0);
    await run(52);
    expect(eight.every((pl) => cru.holds(pl.id))).toBe(true);
  });
  it('drains those outside the ring until one is left', async () => {
    const a = await spawn(), b = await spawn();
    await cross(a, b);
    const m = (cru as unknown as { match: any }).match;
    b.p.x = 9; b.p.y = 645;
    for (let i = 0; i < 400 && fighter(b)?.alive; i++) await run(1);
    await settle();
    expect(b.last('cruend')).toMatchObject({ how: 'eliminated', by: null });
    expect(m.state).toBe('FINISHED');
  });
  it('pays nothing between two on one address', async () => {
    const a = await spawn({ mark: 'same' }), b = await spawn({ mark: 'same' });
    await cross(a, b);
    await duel(a, b);
    expect(a.last('cruend')!.marks).toBe(0);
  });
  it('opens containers for better gear and leaves a pack where someone falls', async () => {
    const a = await spawn(), b = await spawn(), c = await spawn();
    await cross(a, b, c);
    const shrine = planCrucible().containers.find((k) => k.k === 'shrine')!;
    a.p.x = shrine.x - 1; a.p.y = shrine.y;
    send(a, 'loot', { n: shrine.y * world.W + shrine.x });
    expect(a.last('crumap')!.opened).toHaveLength(1);
    expect(fighter(a).weapons.some((w: { key: string }) => w.key !== 'tin_dagger') || fighter(a).worn.body || fighter(a).cons.vial + fighter(a).cons.bread > 1).toBeTruthy();
    fighter(b).cons.vial = 2;
    await duel(a, b);
    expect(a.last('crumap')!.piles).toHaveLength(1);
  });
  it('can be interrupted while winding up', async () => {
    const a = await spawn(), b = await spawn();
    await cross(a, b);
    b.p.x = a.p.x; b.p.y = a.p.y;
    cru.act(a.p, { t: 'attack', seq: 1, npcId: b.id });
    send(a, 'heavy');
    expect(fighter(a).cast).toBeTruthy();
    send(b, 'interrupt');
    expect(fighter(a).cast).toBeNull();
    expect(fighter(b).hp).toBe(CRUCIBLE_HP);
  });
});

describe('the camp stall', () => {
  it('sells looks for Marks, never twice over, and needs a free place in the pack', async () => {
    const a = await spawn(), full = await spawn({ fill: 24 });
    const cloak = CRUCIBLE_SHOP[0]!;
    for (const pl of [a, full]) {
      await db.insert(characterCounters).values({ characterId: pl.characterId, key: 'cru_marks', value: cloak.marks });
      gp.data.get(pl.id)!.counters.set('cru_marks', cloak.marks);
      send(pl, 'buy', { arg: cloak.id });
      send(pl, 'buy', { arg: cloak.id });
      await gp.idle();
    }
    expect((await held(a.characterId)).filter((s) => s.includes(cloak.id))).toHaveLength(1);
    expect((await progress.loadCounters(a.characterId)).get('cru_marks')).toBe(0);
    expect((await progress.loadCounters(full.characterId)).get('cru_marks')).toBe(cloak.marks);
    expect((await held(full.characterId)).some((s) => s.includes(cloak.id))).toBe(false);
  });

  it('never lets two minigames take the same player', async () => {
    const a = await spawn();
    const keep = new SafeKeeping(engine, gp, createCrucibleStore(db));
    const other = new SafeKeeping(engine, gp, createCrucibleStore(db));
    const [first, second] = await Promise.all([keep.takeAway(a.p), other.takeAway(a.p)]);
    expect(first).not.toBeNull();
    expect(second).toBeNull();
    expect(await other.takeAway(a.p)).toBeNull();
    expect(await keep.bringBack(first!)).toBe(true);
  });

  it('takes what was spent off the running total at once', async () => {
    const a = await spawn();
    const token = CRUCIBLE_SHOP.find((s) => s.kind === 'repair')!, emote = CRUCIBLE_SHOP.find((s) => s.kind === 'emote')!;
    const have = token.marks + emote.marks;
    await db.insert(characterCounters).values({ characterId: a.characterId, key: 'cru_marks', value: have });
    gp.data.get(a.id)!.counters.set('cru_marks', have);
    for (const id of [token.id, emote.id, token.id]) {
      send(a, 'buy', { arg: id });
      await gp.idle();
    }
    expect((await progress.loadCounters(a.characterId)).get('cru_marks')).toBe(0);
    expect(a.last('crucamp')).toMatchObject({ marks: 0, tokens: 1, owned: [emote.id] });
  });
});
