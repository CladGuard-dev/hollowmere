import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { and, eq, inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { loadGameData } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, parseClientPacket, type AccountMode, type ServerPacket } from '@hollowmere/shared';
import { World } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, auditLog, characters, characterSkills, itemSlots, revelBalloons, revelChest, revelState } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { Revel } from '../src/engine/revel.js';
import { CRACKER, CROWN_KEYS, REVEL, shareOut, worth, type Loot } from '../src/engine/revelRules.js';
import { createRevelStore } from '../src/engine/revelStore.js';
import { createItemService } from '../src/items/service.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const people = createPersistence(db);
afterAll(() => close());

/** A repeatable stream of numbers, so that a failing storm can be run again. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let engine: GameEngine;
let gp: Gameplay;
let revel: Revel;
let now = 0;
let rand = seeded(1);
/** Everything that has been put on the floor, by item, since the last reset. */
let floored: Map<string, number>;

/** A server, as app.ts puts one together: the database stays, the process's memory starts empty. */
async function boot() {
  engine = new GameEngine(world, people, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => rand());
  engine.hooks = gp;
  const spawn = gp.spawnGround.bind(gp);
  gp.spawnGround = (item, qty, x, y, owner) => {
    floored.set(item, (floored.get(item) ?? 0) + qty);
    return spawn(item, qty, x, y, owner);
  };
  revel = new Revel(engine, gp, items, data, createRevelStore(db), () => rand(), () => now);
  gp.revel = revel;
  await revel.start();
}
beforeEach(async () => {
  await db.delete(revelBalloons);
  await db.delete(revelChest);
  await db.delete(revelState);
  now = 1_000_000_000;
  rand = seeded(1);
  floored = new Map();
  await boot();
});

let n = 0;
const hall = () => revel.hall;
const byChest = () => ({ x: hall().chest.x, y: hall().chest.y + 1 });
const byLever = () => ({ x: hall().lever.x, y: hall().lever.y + 1 });
const onFloor = () => ({ x: hall().x0 + 5, y: hall().y0 + 7 });

async function spawn(at: { x: number; y: number }, inv: [string, number][] = [], mode: AccountMode = 'wayfarer', role = 'player') {
  const tag = `r${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 10 }).returning();
  await db.insert(characterSkills).values({ characterId: c!.id, skill: 'hitpoints', xp: 1200 });
  for (const [i, [item, qty]] of inv.entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: i, itemKey: item, qty });
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, 10, mode, role);
  return {
    p, got, characterId: c!.id,
    last: <T extends ServerPacket['t']>(t: T) => got.filter((x) => x.t === t).at(-1) as Extract<ServerPacket, { t: T }> | undefined,
    said: (re: RegExp) => got.some((x) => x.t === 'msg' && re.test(x.text)),
    async has(item: string) {
      const rows = await db.select().from(itemSlots).where(and(eq(itemSlots.characterId, c!.id), eq(itemSlots.itemKey, item)));
      return rows.reduce((s, r) => s + r.qty, 0);
    },
  };
}
type Player = Awaited<ReturnType<typeof spawn>>;

const send = async (pl: Player, pk: object) => {
  const parsed = parseClientPacket(JSON.stringify({ seq: 1, ...pk }));
  expect(parsed, JSON.stringify(pk)).not.toBeNull();
  gp.handle(pl.p, parsed!);
  await gp.idle();
};
const give = async (pl: Player, item: string, qty: number | 'all') => {
  now += REVEL.GIVE_EVERY_MS;
  await send(pl, { t: 'revel', action: 'give', item, qty });
};
async function run(ticks: number) {
  for (let i = 0; i < ticks; i++) {
    engine.step();
    await gp.idle();
  }
}
/** Steps until every balloon the party will make has been made. */
async function toParty() {
  await run(REVEL.COUNTDOWN_TICKS + 1);
  expect(revel.phase).toBe('party');
}
const inChest = async () => new Map((await db.select().from(revelChest)).map((r) => [r.item, r.qty]));
const inAir = async (hallToo = false) => {
  const out = new Map<string, number>();
  for (const b of await db.select().from(revelBalloons)) for (const s of (b.contents as Loot).stacks) if (hallToo || !s.hall) out.set(s.item, (out.get(s.item) ?? 0) + s.qty);
  return out;
};
const move = (pl: Player, to: { x: number; y: number }) => {
  engine.teleport(pl.p.id, to.x, to.y);
  gp.onMove(pl.p.id);
};
/** A landed balloon and somewhere to stand beside it. */
async function landed() {
  await run(REVEL.FALL_TICKS + 1);
  return [...revel.balloons.values()].find((b) => engine.tick >= b.landAt)!;
}

describe('the chest', () => {
  it('takes goods out of the pack for good, shows everyone in the hall, and records the gift for staff', async () => {
    const giver = await spawn(byChest(), [['coins', 900], ['ash_logs', 1], ['ash_logs', 1], ['ash_logs', 1]]);
    const watcher = await spawn(onFloor());
    await give(giver, 'coins', 400);
    await give(giver, 'ash_logs', 'all');
    await run(1);
    expect(await giver.has('coins')).toBe(500);
    expect(await giver.has('ash_logs')).toBe(0);
    expect(await inChest()).toEqual(new Map([['coins', 400], ['ash_logs', 3]]));
    expect(watcher.last('revelChest')!.items.sort()).toEqual([['ash_logs', 3], ['coins', 400]]);
    const log = await db.select().from(auditLog).where(and(eq(auditLog.action, 'revel.give'), eq(auditLog.actorAccountId, giver.p.id)));
    expect(log.map((r) => [r.target, (r.data as { qty: number }).qty])).toEqual([['coins', 400], ['ash_logs', 3]]);
  });

  it('refuses what cannot be given: untradeable, unowned, too many, worn, from too far, or too fast', async () => {
    const pl = await spawn(byChest(), [['wardenfire_blade', 1], ['coins', 10]]);
    await give(pl, 'wardenfire_blade', 1);
    expect(pl.said(/yours alone/)).toBe(true);
    await give(pl, 'coins', 11);
    expect(pl.said(/don't have enough/)).toBe(true);
    await give(pl, 'ash_logs', 'all');
    await give(pl, 'no_such_thing', 1);
    now += REVEL.GIVE_EVERY_MS;
    await send(pl, { t: 'revel', action: 'give', item: 'coins', qty: 1 });
    await send(pl, { t: 'revel', action: 'give', item: 'coins', qty: 1 });
    expect(pl.said(/One thing at a time/)).toBe(true);
    move(pl, { x: hall().x0 + 1, y: hall().y0 + 11 });
    await give(pl, 'coins', 1);
    expect(pl.said(/Stand by the chest/)).toBe(true);
    for (const bad of [0, -1, 1.5, 'some']) expect(parseClientPacket(JSON.stringify({ t: 'revel', seq: 1, action: 'give', item: 'coins', qty: bad }))).toBeNull();
    expect(await inChest()).toEqual(new Map([['coins', 1]]));
    expect(await pl.has('coins')).toBe(9);
    expect(await pl.has('wardenfire_blade')).toBe(1);
  });

  it('will not overfill, and a refused gift stays in the pack', async () => {
    await db.insert(revelChest).values({ item: 'ash_logs', qty: REVEL.MAX_LOOSE });
    await db.insert(revelChest).values({ item: 'coins', qty: 2_147_483_600 });
    await revel.start();
    const pl = await spawn(byChest(), [['ash_logs', 1], ['coins', 100]]);
    await give(pl, 'ash_logs', 1);
    await give(pl, 'coins', 100);
    expect(pl.said(/too full/)).toBe(true);
    expect(pl.said(/any more of that/)).toBe(true);
    expect([await pl.has('ash_logs'), await pl.has('coins')]).toEqual([1, 100]);
  });

  it('lets a Lone Hearth give', async () => {
    const pl = await spawn(byChest(), [['coins', 50]], 'lone_hearth');
    await give(pl, 'coins', 50);
    expect(await inChest()).toEqual(new Map([['coins', 50]]));
  });
});

const partyWas = (at: number) => db.insert(revelState).values({ id: 1, lastPartyAt: new Date(at) }).onConflictDoUpdate({ target: revelState.id, set: { lastPartyAt: new Date(at) } });

describe('the lever', () => {
  it('needs someone at it, a chest worth a party, and ten minutes since the last one', async () => {
    const far = await spawn(onFloor());
    const pl = await spawn(byLever());
    await send(far, { t: 'revel', action: 'lever' });
    expect(far.said(/Stand by the lever/)).toBe(true);
    await send(pl, { t: 'revel', action: 'lever' });
    expect(pl.said(/worth 1,000 coins/)).toBe(true);
    expect(revel.phase).toBe('idle');
    await db.insert(revelChest).values({ item: 'coins', qty: REVEL.MIN_PARTY_VALUE });
    await partyWas(now - 60_000);
    await revel.start();
    await send(pl, { t: 'revel', action: 'lever' });
    expect(pl.said(/Try again in 9 min/)).toBe(true);
    now += REVEL.COOLDOWN_MS;
    await send(pl, { t: 'revel', action: 'lever' });
    expect(revel.phase).toBe('countdown');
    expect(far.got.filter((x) => x.t === 'chat' && x.channel === 'system' && /pulled the lever/.test(x.text))).toHaveLength(1);
    await send(pl, { t: 'revel', action: 'lever' });
    expect(pl.said(/already under way/)).toBe(true);
    await run(1);
    expect(far.last('revelState')).toMatchObject({ phase: 'countdown', by: pl.p.name });
  });

  it('lets staff start a party without waiting, though not on an empty chest', async () => {
    await partyWas(now);
    await revel.start();
    const staff = await spawn(byLever(), [], 'wayfarer', 'moderator');
    await send(staff, { t: 'revel', action: 'lever' });
    expect(staff.said(/worth/)).toBe(true);
    await db.insert(revelChest).values({ item: 'coins', qty: 5000 });
    await revel.start();
    await send(staff, { t: 'revel', action: 'lever' });
    expect(revel.phase).toBe('countdown');
  });
});

describe('sharing out', () => {
  const total = (loot: Loot[]) => {
    const out = new Map<string, number>();
    for (const l of loot) for (const s of l.stacks) if (!s.hall) out.set(s.item, (out.get(s.item) ?? 0) + s.qty);
    return out;
  };
  it('neither makes nor loses anything, whatever is in the chest', () => {
    const keys = data.items.filter((i) => i.tradeable && i.key !== CRACKER).map((i) => i.key);
    const r = seeded(7);
    for (let round = 0; round < 300; round++) {
      const chest = new Map<string, number>();
      let loose = 0;
      for (let k = 0, kinds = 1 + Math.floor(r() * REVEL.MAX_KINDS); k < kinds; k++) {
        const key = keys[Math.floor(r() * keys.length)]!;
        const stack = data.itemMap.get(key)!.stackable;
        const qty = stack ? 1 + Math.floor(r() ** 3 * 5_000_000) : Math.min(1 + Math.floor(r() * 4), REVEL.MAX_LOOSE - loose);
        if (qty <= 0) continue;
        if (!stack) loose += qty;
        chest.set(key, (chest.get(key) ?? 0) + qty);
      }
      const loot = shareOut(data, [...chest].map(([item, qty]) => ({ item, qty })), r);
      expect(total(loot)).toEqual(chest);
      expect(loot.length).toBeGreaterThanOrEqual(REVEL.MIN_BALLOONS);
      expect(loot.length).toBeLessThanOrEqual(REVEL.MAX_BALLOONS);
      expect(loot.every((l) => l.stacks.every((s) => s.qty > 0))).toBe(true);
    }
  });
  it('splits a stack evenly, puts valuables in gold and leaves some balloons to confetti', () => {
    const loot = shareOut(data, [{ item: 'coins', qty: 3601 }, { item: 'star_crown', qty: 1 }, { item: 'wardenfire_blade', qty: 0 }], () => 0.99);
    const coins = loot.flatMap((l) => l.stacks.filter((s) => s.item === 'coins').map((s) => s.qty));
    expect(Math.max(...coins) - Math.min(...coins)).toBeLessThanOrEqual(1);
    expect(coins.length).toBeGreaterThan(20);
    expect(loot.find((l) => l.stacks.some((s) => s.item === 'star_crown'))!.gold).toBe(true);
    expect(loot.filter((l) => !l.stacks.length).length).toBeGreaterThan(5);
  });
  it('adds its own crackers by a fixed number of rolls, so a richer chest buys no more', () => {
    const count = (qty: number) => {
      const r = seeded(3);
      let c = 0;
      for (let i = 0; i < 2000; i++) c += shareOut(data, [{ item: 'coins', qty }], r).flatMap((l) => l.stacks).filter((s) => s.hall).length;
      return c / 2000;
    };
    for (const q of [1000, 10_000_000]) expect(count(q)).toBeGreaterThan(0.85), expect(count(q)).toBeLessThan(1.15);
  });
});

describe('a party', () => {
  async function ready(coins = 3600, extra: [string, number][] = []) {
    const puller = await spawn(byLever(), [], 'wayfarer', 'admin');
    for (const [item, qty] of [['coins', coins] as [string, number], ...extra]) await db.insert(revelChest).values({ item, qty });
    await revel.start();
    await send(puller, { t: 'revel', action: 'lever' });
    return puller;
  }

  it('counts down, then drops balloons one by one onto separate floor tiles', async () => {
    const puller = await ready();
    await run(REVEL.COUNTDOWN_TICKS - 1);
    expect(revel.balloons.size).toBe(0);
    expect((await inChest()).get('coins')).toBe(3600);
    await run(2);
    expect(await inChest()).toEqual(new Map());
    const tiles = [...revel.balloons.values()].map((b) => `${b.x},${b.y}`);
    expect(new Set(tiles).size).toBe(tiles.length);
    expect(tiles.length).toBeGreaterThanOrEqual(REVEL.MIN_BALLOONS);
    for (const b of revel.balloons.values()) expect(world.passable(b.x, b.y)).toBe(true);
    const early = puller.got.flatMap((x) => (x.t === 'balloons' ? x.add : [])).length;
    await run(REVEL.DROP_TICKS);
    const all = puller.got.flatMap((x) => (x.t === 'balloons' ? x.add : [])).length;
    expect(early).toBeLessThan(5);
    expect(all).toBe(tiles.length);
  });

  it('gives a balloon to the first beside it, and only once however many tap', async () => {
    await ready();
    await toParty();
    const b = await landed();
    const a = await spawn(onFloor()), c = await spawn(onFloor()), crowd = await spawn(onFloor());
    for (const pl of [a, c, crowd]) move(pl, b);
    await run(1);
    gp.handle(a.p, { t: 'revel', seq: 1, action: 'burst', id: b.id });
    gp.handle(c.p, { t: 'revel', seq: 1, action: 'burst', id: b.id });
    await gp.idle();
    await run(1);
    expect(revel.balloons.has(b.id)).toBe(false);
    expect(await db.select().from(revelBalloons).where(eq(revelBalloons.id, b.id))).toEqual([]);
    const owners = new Set([...gp.ground.values()].map((g) => g.owner));
    expect(owners.has(c.p.id)).toBe(false);
    expect(c.last('balloons')!.pop).toContainEqual([b.id, a.p.name]);
    expect(await createRevelStore(db).pop(b.id, null)).toBeNull();
  });

  it('walks a player to the balloon they tapped, and tells the slower one', async () => {
    await ready();
    await toParty();
    await run(REVEL.DROP_TICKS);
    const b = [...revel.balloons.values()].find((x) => x.y > hall().y0 + 8)!;
    const near = await spawn({ x: b.x, y: b.y - 2 }), slow = await spawn({ x: hall().x0 + 2, y: hall().y0 + 3 });
    await send(slow, { t: 'revel', action: 'burst', id: b.id });
    await send(near, { t: 'revel', action: 'burst', id: b.id });
    await run(14);
    expect(near.said(/Pop!/)).toBe(true);
    expect(slow.said(/Someone got there first/)).toBe(true);
    expect(slow.said(/Pop!/)).toBe(false);
  });

  it('refuses a Lone Hearth, who cannot take what bursts either', async () => {
    await ready();
    await toParty();
    const b = await landed();
    const hearth = await spawn(b, [], 'lone_hearth');
    await send(hearth, { t: 'revel', action: 'burst', id: b.id });
    expect(hearth.said(/A Lone Hearth takes only/)).toBe(true);
    expect(revel.balloons.has(b.id)).toBe(true);
    await run(REVEL.LINGER_TICKS + REVEL.DROP_TICKS);
    const ground = [...gp.ground.values()][0];
    if (ground) {
      move(hearth, ground);
      await send(hearth, { t: 'pickup', groundId: ground.id });
      expect(await hearth.has(ground.item)).toBe(0);
    }
  });

  it('bursts the leftovers by itself, onto the floor for anyone, and then ends', async () => {
    await ready(1234);
    await toParty();
    await run(REVEL.DROP_TICKS + REVEL.FALL_TICKS + REVEL.LINGER_TICKS + 2);
    expect(revel.balloons.size).toBe(0);
    expect(revel.phase).toBe('idle');
    expect(await db.select().from(revelBalloons)).toEqual([]);
    expect(floored.get('coins')).toBe(1234);
    expect([...gp.ground.values()].every((g) => g.owner === 0 && g.publicAt <= engine.tick)).toBe(true);
  });

  it('cut short by a restart, puts everything not yet burst back in the chest, but not the Hall\'s own crackers', async () => {
    rand = () => 0.01; // every cracker roll comes up
    await ready(3600, [['ash_logs', 4]]);
    await toParty();
    const hallCrackers = (await inAir(true)).get(CRACKER);
    expect(hallCrackers).toBe(REVEL.CRACKER_ROLLS);
    rand = seeded(2);
    const b = await landed();
    const a = await spawn(b);
    await send(a, { t: 'revel', action: 'burst', id: b.id });
    const given = new Map(floored);
    await boot();
    const chest = await inChest();
    expect(chest.has(CRACKER)).toBe(false);
    expect((chest.get('coins') ?? 0) + (given.get('coins') ?? 0)).toBe(3600);
    expect((chest.get('ash_logs') ?? 0) + (given.get('ash_logs') ?? 0)).toBe(4);
    expect(await db.select().from(revelBalloons)).toEqual([]);
    expect(revel.phase).toBe('idle');
  });

  it('restarted during the countdown, leaves the chest untouched', async () => {
    await ready();
    await run(50);
    await boot();
    expect((await inChest()).get('coins')).toBe(3600);
    expect(revel.phase).toBe('idle');
  });
});

describe('a storm of gives, bursts, disconnects and a restart', () => {
  it('leaves exactly as much in the world as there was', async () => {
    const r = seeded(99);
    rand = seeded(5);
    const KINDS = ['coins', 'ash_logs', 'star_crown', 'raw_minnow'];
    const kit: [string, number][] = [['coins', 5000], ['ash_logs', 1], ['ash_logs', 1], ['ash_logs', 1], ['star_crown', 1], ['raw_minnow', 1], ['raw_minnow', 1]];
    let players: Player[] = [];
    const everyone: Player[] = [];
    const join = async () => {
      const pl = await spawn(byChest(), kit, 'wayfarer', 'admin');
      everyone.push(pl);
      players.push(pl);
    };
    const total = async () => {
      const out = new Map<string, number>(KINDS.map((k) => [k, 0]));
      const add = (m: Iterable<[string, number]>) => { for (const [k, v] of m) if (out.has(k)) out.set(k, out.get(k)! + v); };
      const rows = await db.select().from(itemSlots).where(inArray(itemSlots.characterId, everyone.map((p) => p.characterId)));
      add(rows.map((x) => [x.itemKey, x.qty] as [string, number]));
      add(await inChest());
      add(await inAir());
      add(floored);
      return out;
    };
    for (let i = 0; i < 5; i++) await join();
    const want = await total();
    for (let step = 0; step < 700; step++) {
      const pl = players[Math.floor(r() * players.length)]!;
      const q = r();
      now += 1000;
      if (step % 90 === 10) {
        move(pl, byLever());
        await send(pl, { t: 'revel', action: 'lever' });
      } else if (q < 0.25) {
        move(pl, byChest());
        const item = KINDS[Math.floor(r() * KINDS.length)]!;
        // two at once, so that gifts race each other
        gp.handle(pl.p, { t: 'revel', seq: 1, action: 'give', item, qty: item === 'coins' ? 1 + Math.floor(r() * 900) : 1 });
        const other = players[Math.floor(r() * players.length)]!;
        move(other, byChest());
        gp.handle(other.p, { t: 'revel', seq: 1, action: 'give', item, qty: 'all' });
      } else if (q < 0.55) {
        const balloons = [...revel.balloons.values()];
        if (balloons.length) gp.handle(pl.p, { t: 'revel', seq: 1, action: 'burst', id: balloons[Math.floor(r() * balloons.length)]!.id });
      } else if (q < 0.58 && players.length > 2) {
        gp.handle(pl.p, { t: 'revel', seq: 1, action: 'give', item: 'coins', qty: 5 });
        players = players.filter((x) => x !== pl);
        await engine.leave(pl.p.id); // gone with work still queued
      } else if (q < 0.6 && players.length < 6) await join();
      for (let i = 0; i < 1 + Math.floor(r() * 3); i++) engine.step();
      if (r() < 0.3) await gp.idle();
      if (step === 200 || step === 480) {
        await gp.idle();
        await boot();
        players = [];
        for (let i = 0; i < 4; i++) await join();
        for (const [k, v] of kit.reduce((m, [a, b]) => m.set(a, (m.get(a) ?? 0) + b), new Map<string, number>())) want.set(k, want.get(k)! + v * 4);
      }
    }
    await gp.idle();
    // players who joined as the storm went on brought their own kit
    const joinedLater = everyone.length - 5 - 8;
    for (const [k, v] of kit) want.set(k, want.get(k)! + v * joinedLater);
    expect(await total()).toEqual(want);
    const count = async (action: string) => (await db.select().from(auditLog).where(and(eq(auditLog.action, action), inArray(auditLog.actorAccountId, everyone.map((p) => p.p.id))))).length;
    // and the storm was a real one
    console.log('storm: gifts', await count('revel.give'), 'bursts', await count('revel.burst'), 'players', everyone.length);
    expect(await count('revel.give')).toBeGreaterThan(30);
    expect(await count('revel.burst')).toBeGreaterThan(30);
  }, 300_000);
});

describe('crackers', () => {
  const beside = async (inv: [string, number][] = [[CRACKER, 2]], theirs: [string, number][] = [], modes: [AccountMode, AccountMode] = ['wayfarer', 'wayfarer']) => {
    const at = onFloor();
    const a = await spawn(at, inv, modes[0]), b = await spawn({ x: at.x + 1, y: at.y }, theirs, modes[1]);
    return [a, b] as const;
  };
  const crowns = async (pl: Player) => (await Promise.all(CROWN_KEYS.map((k) => pl.has(k)))).reduce((x, y) => x + y, 0);

  it('gives one of the two a crown and the other a small prize, for one cracker', async () => {
    const [a, b] = await beside();
    await send(a, { t: 'cracker', action: 'request', target: b.p.id });
    expect(b.last('cracker')).toMatchObject({ state: 'requested', fromId: a.p.id });
    await send(b, { t: 'cracker', action: 'accept', target: a.p.id });
    expect(await a.has(CRACKER)).toBe(1);
    expect((await crowns(a)) + (await crowns(b))).toBe(1);
    const snap = a.last('cracker')!;
    expect(snap.state).toBe('snap');
    expect(await crowns(snap.winnerId === a.p.id ? a : b)).toBe(1);
    await send(b, { t: 'cracker', action: 'accept', target: a.p.id });
    expect(await a.has(CRACKER)).toBe(1);
  });

  it('keeps the cracker whole when a pack cannot take what is inside', async () => {
    const full = Array.from({ length: 28 }, () => ['ash_logs', 1] as [string, number]);
    const [a, b] = await beside([[CRACKER, 2]], full);
    await send(a, { t: 'cracker', action: 'request', target: b.p.id });
    await send(b, { t: 'cracker', action: 'accept', target: a.p.id });
    expect(await a.has(CRACKER)).toBe(2);
    expect((await crowns(a)) + (await crowns(b))).toBe(0);
    expect(a.said(/stays whole/)).toBe(true);
  });

  it('refuses: no cracker, apart, a Lone Hearth, mid-trade, declined, or unasked', async () => {
    const [a, b] = await beside([], [[CRACKER, 1]]);
    await send(a, { t: 'cracker', action: 'request', target: b.p.id });
    expect(a.said(/no Revel Cracker/)).toBe(true);
    await send(a, { t: 'cracker', action: 'accept', target: b.p.id });
    expect(a.said(/put away/)).toBe(true);
    await send(b, { t: 'cracker', action: 'request', target: a.p.id });
    await send(a, { t: 'cracker', action: 'decline', target: b.p.id });
    expect(b.last('cracker')).toMatchObject({ state: 'declined' });
    await send(a, { t: 'cracker', action: 'accept', target: b.p.id });
    expect(await b.has(CRACKER)).toBe(1);
    move(a, { x: a.p.x - 3, y: a.p.y });
    now += 5000;
    await send(b, { t: 'cracker', action: 'request', target: a.p.id });
    expect(b.said(/right beside/)).toBe(true);
    const [c, d] = await beside([[CRACKER, 1]], [], ['wayfarer', 'lone_hearth']);
    await send(c, { t: 'cracker', action: 'request', target: d.p.id });
    expect(c.said(/A Lone Hearth does not pull/)).toBe(true);
    const [e, f] = await beside([[CRACKER, 1]]);
    await send(e, { t: 'trade', action: 'request', target: f.p.id });
    await send(f, { t: 'trade', action: 'accept', target: e.p.id });
    await send(e, { t: 'cracker', action: 'request', target: f.p.id });
    expect(e.said(/Finish trading/)).toBe(true);
  });

  it("are Barnaby's welcome once, however often asked, and not for a Lone Hearth", async () => {
    const at = { x: hall().barnaby.x + 1, y: hall().barnaby.y };
    const pl = await spawn(at), hearth = await spawn(at, [], 'lone_hearth');
    gp.handle(pl.p, { t: 'revel', seq: 1, action: 'gift' });
    gp.handle(pl.p, { t: 'revel', seq: 2, action: 'gift' });
    await gp.idle();
    await send(pl, { t: 'revel', action: 'gift' });
    expect(await pl.has(CRACKER)).toBe(REVEL.GIFT_CRACKERS);
    expect(pl.said(/yours already|had yours/)).toBe(true);
    await send(hearth, { t: 'revel', action: 'gift' });
    expect(await hearth.has(CRACKER)).toBe(0);
  });

  it('crowns go on the head and give nothing but looks', () => {
    for (const k of CROWN_KEYS) {
      const e = data.itemMap.get(k)!.equip!;
      expect(e.slot).toBe('head');
      expect([e.accuracy, e.strength, e.defence, e.magicDefence, e.rangedAccuracy, e.magicAccuracy]).toEqual([0, 0, 0, 0, 0, 0]);
      expect(data.itemMap.get(k)!.tradeable).toBe(true);
    }
    expect(worth(data, [{ item: 'coins', qty: 5 }])).toBe(5);
  });
});

describe('the migration', () => {
  it('runs on the database as the live server has it (0014), keeping what is there', async () => {
    const url = new URL(process.env.DATABASE_URL!);
    const name = `${url.pathname.slice(1)}_from14`;
    // a database of its own, so that the shared one is left alone
    const root = postgres(url.toString(), { max: 1, onnotice: () => {} });
    await root.unsafe(`drop database if exists ${name}`);
    await root.unsafe(`create database ${name}`);
    await root.end();
    url.pathname = `/${name}`;
    const full = new URL('../drizzle', import.meta.url).pathname;
    const old = mkdtempSync(join(tmpdir(), 'mig14-'));
    cpSync(full, old, { recursive: true });
    const journal = JSON.parse(readFileSync(join(old, 'meta/_journal.json'), 'utf8')) as { entries: { idx: number }[] };
    journal.entries = journal.entries.filter((e) => e.idx <= 14);
    writeFileSync(join(old, 'meta/_journal.json'), JSON.stringify(journal));
    const sql = postgres(url.toString(), { max: 1, onnotice: () => {} });
    try {
      const d = drizzle(sql);
      await migrate(d, { migrationsFolder: old });
      await sql`insert into accounts (email, password_hash, display_name) values ('a@example.com', 'x', 'Old')`;
      expect(await sql`select to_regclass('revel_chest') as t`).toEqual([{ t: null }]);
      await migrate(d, { migrationsFolder: full });
      expect((await sql`select count(*)::int as n from accounts`)[0]!.n).toBe(1);
      expect((await sql`select count(*)::int as n from revel_chest`)[0]!.n).toBe(0);
    } finally {
      await sql.end();
      const done = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
      await done.unsafe(`drop database if exists ${name}`);
      await done.end();
    }
  });
});
