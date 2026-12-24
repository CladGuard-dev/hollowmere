/** The server acts on what is there when a request takes effect, not on what was there when it arrived. */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { World, type WorldObject } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characters, characterSkills, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createMemoryListings } from '../src/engine/listings.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createStandingService } from '../src/engine/standing.js';
import { createItemService } from '../src/items/service.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const store = createPersistence(db);
const standing = createStandingService(db);
let engine: GameEngine;
let gp: Gameplay;
beforeEach(() => {
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => 0.99, undefined, undefined, undefined, undefined, createMemoryListings(), undefined, undefined, undefined, undefined, standing);
  engine.hooks = gp;
});
afterAll(() => close());

const settle = async () => { await gp.idle(); await new Promise((r) => setTimeout(r, 120)); await gp.idle(); };
let n = 0;
interface Opts { trusted?: boolean; levels?: number }
async function spawn(at: { x: number; y: number }, inv: [string, number][] = [], opts: Opts = {}) {
  const tag = `c${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 10 }).returning();
  await db.insert(characterSkills).values(data.skills.map((s) => ({ characterId: c!.id, skill: s.id, xp: xpForLevel(s.id === 'hitpoints' ? 10 : opts.levels ?? 1) })));
  for (const [i, [item, qty]] of inv.entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: i, itemKey: item, qty });
  if (opts.trusted) await standing.grant(a!.id);
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, 10, 'wayfarer');
  await settle();
  const d = gp.data.get(a!.id)!;
  for (const x of data.achievements) d.ach.add(x.key); // their coin rewards would muddy the counts
  /** Sends without waiting for it to take effect. */
  const send = (pk: object) => gp.handle(p, { seq: 1, ...pk } as never);
  const h = async (pk: object) => { send(pk); await settle(); };
  const count = (item: string) => d.inv.inventory.reduce((acc, s) => acc + (s?.item === item ? s.qty : 0), 0);
  const said = (re: RegExp) => got.some((x) => x.t === 'msg' && re.test(x.text));
  const last = <T extends ServerPacket['t']>(t: T) => got.filter((x) => x.t === t).at(-1) as Extract<ServerPacket, { t: T }> | undefined;
  return { id: a!.id, p, d, h, send, count, said, last };
}

function beside(pred: (o: WorldObject, x: number, y: number) => boolean) {
  for (let i = 0; i < world.data.obj.length; i++) {
    const o = world.data.obj[i];
    const x = i % world.W, y = Math.floor(i / world.W);
    if (!o || !pred(o, x, y)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (world.passable(x + dx!, y + dy!)) return { tile: i, stand: { x: x + dx!, y: y + dy! } };
  }
  throw new Error('nothing like that in the world');
}
const board = () => beside((o) => o.t === 'board');
const booth = () => beside((o) => o.t === 'booth');

afterEach(() => vi.restoreAllMocks());

describe('requests that follow a move in the pack', () => {
  it('leaves a kept item where it is', async () => {
    const a = await spawn(booth().stand, [['ash_logs', 1], ['sun_relicblade', 1]], { trusted: true });
    a.send({ t: 'swap', from: 1, to: 0 });
    await a.h({ t: 'item', action: 'drop', slot: 0 });
    expect([...gp.ground.values()]).toEqual([]);
    expect([a.count('sun_relicblade'), a.count('ash_logs')]).toEqual([1, 1]);
  });

  it('lists only what was checked', async () => {
    const at = board();
    const a = await spawn(at.stand, [['ash_logs', 1], ['sun_relicblade', 1]], { trusted: true });
    await a.h({ t: 'interact', objectId: at.tile, option: 0 });
    a.send({ t: 'swap', from: 1, to: 0 });
    await a.h({ t: 'market', action: 'list', slot: 0, qty: 1, price: 10 });
    expect(a.last('listings')!.mine).toEqual([]);
    expect([a.count('sun_relicblade'), a.count('ash_logs')]).toEqual([1, 1]);
  });

  it('drinks only what was chosen', async () => {
    const a = await spawn(booth().stand, [['ash_logs', 1], ['yarrow_brew', 1]]);
    a.send({ t: 'swap', from: 0, to: 1 });
    await a.h({ t: 'item', action: 'eat', slot: 1 });
    expect([...a.d.boosts.keys()]).toEqual([]);
    expect([a.count('yarrow_brew'), a.count('ash_logs')]).toEqual([1, 1]);
  });

  it('eats only what was chosen', async () => {
    const a = await spawn(booth().stand, [['mince_pie', 1], ['minnow', 1]]);
    a.d.hp = 1;
    a.send({ t: 'swap', from: 0, to: 1 });
    await a.h({ t: 'item', action: 'eat', slot: 0 });
    expect([a.count('mince_pie'), a.count('minnow'), a.count('half_mince_pie')]).toEqual([1, 1, 0]);
  });

  it('spends ammunition by kind', async () => {
    const a = await spawn(booth().stand, [['ash_logs', 1], ['tin_arrows', 5]]);
    a.send({ t: 'swap', from: 0, to: 1 });
    gp.consumeAmmo(a.p, a.d, 'tin_arrows');
    await settle();
    expect([a.count('tin_arrows'), a.count('ash_logs')]).toEqual([4, 1]);
  });
});

describe('places on the board', () => {
  it('are counted one listing at a time', async () => {
    const at = board();
    const a = await spawn(at.stand, Array.from({ length: 8 }, () => ['tin_shortsword', 1] as [string, number]));
    await a.h({ t: 'interact', objectId: at.tile, option: 0 });
    for (let slot = 0; slot < 8; slot++) a.send({ t: 'market', action: 'list', slot, qty: 1, price: 10 });
    await settle();
    await settle();
    expect(a.last('listings')!.mine.length).toBe(3);
    expect(a.count('tin_shortsword')).toBe(5);
  });
});

describe('confirming a trade', () => {
  async function trading() {
    const at = booth().stand;
    const a = await spawn(at, [['tin_bar', 1]], { trusted: true });
    const b = await spawn(at, [['coins', 500]], { trusted: true });
    await a.h({ t: 'trade', action: 'request', target: b.id });
    await b.h({ t: 'trade', action: 'accept' });
    await a.h({ t: 'trade', action: 'offer', slot: 0, qty: 1 });
    await b.h({ t: 'trade', action: 'offer', slot: 0, qty: 500 });
    const rev = () => b.last('trade')!.rev!;
    const unchanged = () => expect([a.count('coins'), b.count('coins')]).toEqual([0, 0]);
    return { a, b, rev, unchanged };
  }

  it('counts only for the offer it names', async () => {
    const { a, b, rev, unchanged } = await trading();
    const seen = rev();
    a.send({ t: 'trade', action: 'remove', index: 0 });
    b.send({ t: 'trade', action: 'confirm', rev: seen });
    a.send({ t: 'trade', action: 'confirm', rev: seen + 1 });
    await settle();
    unchanged();
    expect(b.last('trade')!.state).toBe('open');
    expect(b.last('trade')!.youOk).toBe(false);
  });

  it('waits a moment after something is taken back', async () => {
    const { a, b, rev, unchanged } = await trading();
    await a.h({ t: 'trade', action: 'remove', index: 0 });
    expect(b.last('trade')!.hold).toBeGreaterThan(0);
    await b.h({ t: 'trade', action: 'confirm', rev: rev() });
    expect(b.last('trade')!.youOk).toBe(false);
    unchanged();
    const later = Date.now() + 3_500;
    vi.spyOn(Date, 'now').mockReturnValue(later);
    await b.h({ t: 'trade', action: 'confirm', rev: rev() });
    await a.h({ t: 'trade', action: 'confirm', rev: rev() });
    expect(b.last('trade')!.state).toBe('done');
    expect(a.count('coins')).toBe(500);
  });

  it('asks an out of date page to reload', async () => {
    const { a, b, unchanged } = await trading();
    await a.h({ t: 'trade', action: 'confirm' });
    await b.h({ t: 'trade', action: 'confirm' });
    unchanged();
    expect(b.said(/reload/i)).toBe(true);
    await b.h({ t: 'trade', action: 'cancel' });
    expect([a.count('tin_bar'), b.count('coins')]).toEqual([1, 500]);
  });
});

describe('a server that stops dead in the middle of a trade', () => {
  async function offering() {
    const at = booth().stand;
    const a = await spawn(at, [['tin_bar', 3]], { trusted: true });
    const b = await spawn(at, [['coins', 500]], { trusted: true });
    await a.h({ t: 'trade', action: 'request', target: b.id });
    await b.h({ t: 'trade', action: 'accept' });
    await a.h({ t: 'trade', action: 'offer', slot: 0, qty: 1 });
    await b.h({ t: 'trade', action: 'offer', slot: 0, qty: 500 });
    return { at, a, b };
  }
  /** A fresh server over the same database: nothing held in memory survives. */
  async function signInAgain(who: { id: number; d: { characterId: number } }, at: { x: number; y: number }) {
    engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
    gp = new Gameplay(engine, items, data, () => 0.99, undefined, undefined, undefined, undefined, createMemoryListings(), undefined, undefined, undefined, undefined, standing);
    engine.hooks = gp;
    const p = engine.join(who.id, `again${who.id}`, at.x, at.y, RUN_ENERGY_MAX, () => {});
    await gp.join(p, who.d.characterId, 10, 'wayfarer');
    await settle();
  }
  const owned = async (characterId: number, item: string) => (await items.load(characterId)).inventory.reduce((n, s) => n + (s?.item === item ? s.qty : 0), 0);

  it('gives each side its own offer back at the next sign-in, and only once', async () => {
    const { at, a, b } = await offering();
    expect([await owned(a.d.characterId, 'tin_bar'), await owned(b.d.characterId, 'coins')]).toEqual([2, 0]);
    await signInAgain(a, at);
    await signInAgain(b, at);
    await signInAgain(a, at);
    expect([await owned(a.d.characterId, 'tin_bar'), await owned(b.d.characterId, 'coins')]).toEqual([3, 500]);
  });

  it('gives nothing back that was taken back or traded away before it stopped', async () => {
    const { at, a, b } = await offering();
    await a.h({ t: 'trade', action: 'remove', index: 0 });
    await a.h({ t: 'trade', action: 'offer', slot: a.d.inv.inventory.findIndex((s) => s?.item === 'tin_bar'), qty: 1 });
    await new Promise((r) => setTimeout(r, 3100));
    await b.h({ t: 'trade', action: 'confirm', rev: b.last('trade')!.rev });
    await a.h({ t: 'trade', action: 'confirm', rev: a.last('trade')!.rev });
    expect(a.last('trade')!.state).toBe('done');
    await signInAgain(a, at);
    await signInAgain(b, at);
    expect([await owned(a.d.characterId, 'tin_bar'), await owned(a.d.characterId, 'coins')]).toEqual([2, 500]);
    expect([await owned(b.d.characterId, 'tin_bar'), await owned(b.d.characterId, 'coins')]).toEqual([1, 0]);
  });

  it('moves neither side’s goods if the old session tries to finish after the offer went back', async () => {
    const { at, a, b } = await offering();
    const old = gp;
    const oldEngine = engine;
    await signInAgain(a, at);
    const fresh = gp;
    gp = old; engine = oldEngine;
    await b.h({ t: 'trade', action: 'confirm', rev: b.last('trade')!.rev });
    await a.h({ t: 'trade', action: 'confirm', rev: a.last('trade')!.rev });
    expect(a.last('trade')!.state).toBe('cancelled');
    await fresh.idle();
    expect([await owned(a.d.characterId, 'tin_bar'), await owned(b.d.characterId, 'tin_bar'), await owned(a.d.characterId, 'coins'), await owned(b.d.characterId, 'coins')]).toEqual([3, 0, 0, 500]);
  });
});
