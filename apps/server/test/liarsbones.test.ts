import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { BONES_DICE, BONES_GATHER_S, BONES_REVEAL_S, BONES_TURN_S, RUN_ENERGY_MAX, TICK_MS, bonesCount, bonesRaises, type ServerPacket } from '@hollowmere/shared';
import { World } from '@hollowmere/world';
import { eq } from 'drizzle-orm';
import { createDb } from '../src/db/client.js';
import { accounts, characterCounters, characters, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createProgressService } from '../src/engine/progress.js';
import { createItemService } from '../src/items/service.js';
import { LiarsBones } from '../src/liarsbones/liarsbones.js';
import { chance, regularMove } from '../src/liarsbones/regulars.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const store = createPersistence(db);
const progress = createProgressService(db);
const spot = (() => {
  const i = world.data.obj.findIndex((o) => o?.t === 'bones');
  return { x: i % world.W, y: Math.floor(i / world.W) };
})();
const beside = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]].map(([a, b]) => ({ x: spot.x + a!, y: spot.y + b! })).filter((s) => world.passable(s.x, s.y));

type Bones = Extract<ServerPacket, { t: 'bones' }>;
let engine: GameEngine;
let gp: Gameplay;
let lb: LiarsBones;
let dice: () => number;
beforeEach(() => {
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => 0.01, store, progress);
  engine.hooks = gp;
  let k = 0;
  dice = () => (k++ % 6) + 1;
  lb = new LiarsBones(engine, gp, progress, () => dice(), () => 0.3);
  gp.minigames.add(lb);
});
afterAll(() => close());

let n = 0;
async function spawn(at = beside[n % beside.length]!) {
  const tag = `b${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y }).returning();
  await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: 0, itemKey: 'coins', qty: 500 });
  const got: ServerPacket[] = [];
  const who = (await store.load(a!.id))!;
  const player = engine.join(a!.id, tag, who.x, who.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(player, c!.id, who.hp, 'wayfarer', 'player');
  const id = a!.id;
  const p = () => engine.players.get(id)!;
  const view = () => got.filter((x): x is Bones => x.t === 'bones').at(-1)!;
  const send = (a_: 'open' | 'sit' | 'leave' | 'deal' | 'bid' | 'call' | 'wear', extra: { n?: number; f?: number; arg?: string } = {}) => gp.handle(p(), { t: 'bones', seq: 1, a: a_, ...extra });
  return { id, characterId: c!.id, name: tag, got, p, view, send };
}
const run = (seconds: number) => {
  for (let i = 0; i < Math.ceil((seconds * 1000) / TICK_MS) + 1; i++) lb.tick();
};
/** The engine's clock moved on, ticking the table as it goes. */
const pass = (seconds: number) => {
  for (let i = 0; i < Math.ceil((seconds * 1000) / TICK_MS) + 1; i++) {
    (engine as unknown as { tick: number }).tick++;
    lb.tick();
  }
};
const counter = async (characterId: number, key: string) => (await db.select().from(characterCounters).where(eq(characterCounters.characterId, characterId))).find((r) => r.key === key)?.value ?? 0;

describe('the rules', () => {
  it('raises by number of dice, then by face', () => {
    expect(bonesRaises({ q: 2, f: 3 }, null)).toBe(true);
    expect(bonesRaises({ q: 2, f: 4 }, { q: 2, f: 3 })).toBe(true);
    expect(bonesRaises({ q: 3, f: 2 }, { q: 2, f: 6 })).toBe(true);
    expect(bonesRaises({ q: 2, f: 3 }, { q: 2, f: 3 })).toBe(false);
    expect(bonesRaises({ q: 1, f: 6 }, { q: 2, f: 2 })).toBe(false);
    expect(bonesRaises({ q: 3, f: 1 }, null)).toBe(false);
  });
  it('counts skulls as any number', () => expect(bonesCount([1, 4, 4, 6, 1], 4)).toBe(4));
  it('gives the regulars sound odds and only legal moves', () => {
    expect(chance(0, 5)).toBe(1);
    expect(chance(6, 5)).toBe(0);
    expect(chance(1, 1)).toBeCloseTo(1 / 3);
    let seed = 7;
    const rand = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
    const who = { key: 'x', name: 'x', line: '', doubt: 0.4, bluff: 0.3 };
    for (let k = 0; k < 2000; k++) {
      const total = 2 + Math.floor(rand() * 29);
      const own = Array.from({ length: Math.min(5, total - 1) }, () => 1 + Math.floor(rand() * 6));
      const bid = k % 3 ? { q: 1 + Math.floor(rand() * total), f: 2 + Math.floor(rand() * 5) } : null;
      const move = regularMove(who, own, total, bid, rand);
      if (move === 'call') expect(bid).not.toBeNull();
      else {
        expect(bonesRaises(move, bid)).toBe(true);
        expect(move.q).toBeLessThanOrEqual(total);
      }
    }
  });
});

describe("Liar's Bones at the table", () => {
  it('will not seat anyone across the village', async () => {
    const far = await spawn({ x: spot.x + 14, y: spot.y });
    far.send('sit');
    expect(far.view()).toBeUndefined();
  });

  it('never sends one player another cup before the call', async () => {
    const a = await spawn(), b = await spawn();
    a.send('sit');
    b.send('sit');
    a.send('deal', { n: 2 });
    for (const me of [a, b]) {
      const v = me.view();
      expect(v.phase).toBe('turn');
      expect(v.seats).toHaveLength(4);
      expect(v.seats.filter((s) => s.regular)).toHaveLength(2);
      expect(v.mine).toHaveLength(BONES_DICE);
      expect(v.reveal).toBeNull();
      // nothing else in the packet carries dice
      expect(Object.keys(v.seats[0]!).sort()).toEqual(['count', 'dice', 'gone', 'name', 'regular', 'title']);
      expect(typeof v.seats[0]!.dice).toBe('string'); // the look of them, not the faces
    }
    expect(a.view().mine).not.toEqual(b.view().mine);
  });

  it('judges a call, takes a die from whoever was wrong, and pays the winner in points only', async () => {
    const a = await spawn(), b = await spawn();
    dice = () => 2;
    a.send('sit');
    b.send('sit');
    a.send('deal', { n: 0 });
    const turnOf = () => (a.view().turn === a.view().me ? [a, b] : [b, a]);
    // every die is a two, so any claim of sixes is a lie
    let rounds = 0;
    while (a.view().phase !== 'over' && rounds++ < 20) {
      const [first, second] = turnOf();
      if (first === a) {
        a.send('bid', { n: 1, f: 2 });
        b.send('bid', { n: 1, f: 6 });
        a.send('call');
      } else {
        b.send('bid', { n: 1, f: 6 });
        a.send('call');
      }
      expect(a.view().reveal!.count).toBe(0);
      expect(a.view().reveal!.loser).toBe(b.view().me);
      expect(second).toBeDefined();
      pass(BONES_REVEAL_S);
    }
    await gp.idle();
    expect(a.view().phase).toBe('over');
    expect(a.view().result).toMatchObject({ won: true, place: 1, total: 2, caught: 5, points: 9 });
    expect(b.view().result).toMatchObject({ won: false, place: 2, points: 0 });
    expect(await counter(a.characterId, 'lb_points')).toBe(9);
    expect(await counter(a.characterId, 'lb_wins')).toBe(1);
    const held = await db.select().from(itemSlots).where(eq(itemSlots.characterId, a.characterId));
    expect(held.map((r) => [r.itemKey, r.qty])).toEqual([['coins', 500]]);
  });

  it('ignores claims out of turn, too low or too large', async () => {
    const a = await spawn(), b = await spawn();
    a.send('sit');
    b.send('sit');
    a.send('deal', { n: 0 });
    const [first, second] = a.view().turn === a.view().me ? [a, b] : [b, a];
    second.send('bid', { n: 3, f: 3 });
    expect(a.view().bid).toBeNull();
    first.send('call');
    expect(a.view().phase).toBe('turn');
    first.send('bid', { n: 11, f: 3 });
    expect(a.view().bid).toBeNull();
    first.send('bid', { n: 3, f: 3 });
    expect(a.view().bid).toMatchObject({ q: 3, f: 3 });
    second.send('bid', { n: 3, f: 2 });
    expect(a.view().bid).toMatchObject({ q: 3, f: 3 });
  });

  it('plays a lone player against the house to the end', async () => {
    const a = await spawn();
    a.send('sit');
    a.send('deal', {});
    expect(a.view().seats.filter((s) => s.regular)).toHaveLength(3);
    for (let i = 0; i < 4000 && a.view().phase !== 'over'; i++) {
      const v = a.view();
      if (v.phase === 'turn' && v.turn === v.me) a.send(v.bid ? 'call' : 'bid', { n: 1, f: 2 });
      pass(1);
    }
    expect(a.view().phase).toBe('over');
    expect(a.view().result).not.toBeNull();
    await gp.idle();
  });

  it('deals two players in by itself, moves for a slow one and then gives up their seat', async () => {
    const a = await spawn(), b = await spawn();
    a.send('sit');
    b.send('sit');
    pass(BONES_GATHER_S);
    expect(a.view().phase).toBe('turn');
    for (let i = 0; i < 40 && a.view().phase !== 'idle' && b.view().phase !== 'idle'; i++) pass(BONES_TURN_S);
    expect([a.view().phase, b.view().phase]).toContain('idle');
  });

  it('takes the seat of someone who walks off, and lets the rest play on', async () => {
    const a = await spawn(), b = await spawn();
    a.send('sit');
    b.send('sit');
    a.send('deal', { n: 2 });
    b.p().x = spot.x + 20;
    run(0);
    expect(b.view().phase).toBe('idle');
    expect(a.view().seats[b === a ? 0 : 1]).toMatchObject({ count: 0, gone: true });
    expect(a.view().phase).toBe('turn');
  });

  it('unlocks looks by points and will not wear what is not earned', async () => {
    const a = await spawn();
    a.send('wear', { arg: 'charred' });
    await gp.idle();
    a.send('open');
    expect(a.view().dice).toBe('bone');
    await db.insert(characterCounters).values({ characterId: a.characterId, key: 'lb_points', value: 20 });
    gp.data.get(a.id)!.counters.set('lb_points', 20);
    a.send('wear', { arg: 'charred' });
    await gp.idle();
    expect(a.view().dice).toBe('charred');
    expect(await counter(a.characterId, 'lb_dice')).toBe(1);
    a.send('wear', { arg: 'bone' });
    await gp.idle();
    expect(a.view().dice).toBe('bone');
    expect(await counter(a.characterId, 'lb_dice')).toBe(0);
  });
});
