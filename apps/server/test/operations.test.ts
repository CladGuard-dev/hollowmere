/** Skilling loops, staff powers, collecting, and staying up through outages and deploys. */
import { spawn } from 'node:child_process';
import { connect as tcp, createServer, type AddressInfo, type Server, type Socket } from 'node:net';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import WebSocket from 'ws';
import { eq, sql } from 'drizzle-orm';
import { loadGameData } from '@hollowmere/game-data';
import { PROTOCOL_VERSION, RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { World, type WorldObject } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, auditLog, characters, characterSkills, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createListingsService } from '../src/engine/listings.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createItemService } from '../src/items/service.js';
import * as L from '../src/items/logic.js';
import { audit } from '../src/lib/audit.js';
import { makeApp, startSmtp, tokenFrom, uniq } from './helpers.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const listings = createListingsService(db);
let engine: GameEngine;
let gp: Gameplay;
let roll = 0;
beforeEach(() => {
  roll = 0.25; // gathering succeeds, the node does not deplete, no gem, nothing burns
  engine = new GameEngine(world, createPersistence(db), { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => roll, undefined, undefined, undefined, undefined, listings, undefined,
    (action, actor, target, d) => audit(db, action, { actor, data: d, ...(target === undefined ? {} : { target }) }));
  engine.hooks = gp;
});
afterAll(() => close());

const SKILLS = ['attack', 'strength', 'defence', 'hitpoints', 'woodcutting', 'mining', 'fishing', 'cooking', 'firemaking', 'smithing'];
async function spawnPlayer(at: { x: number; y: number }, inv: [string, number][] = [], role = 'player') {
  const tag = `o${uniq()}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 10 }).returning();
  await db.insert(characterSkills).values(SKILLS.map((skill) => ({ characterId: c!.id, skill, xp: skill === 'hitpoints' ? xpForLevel(10) : 0 })));
  for (const [i, [item, qty]] of inv.entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: i, itemKey: item, qty });
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, 10, 'wayfarer', role);
  const d = gp.data.get(a!.id)!;
  for (const x of data.achievements) d.ach.add(x.key);
  const count = (item: string) => L.countOf(d.inv, item);
  const msgs = (re: RegExp) => got.filter((x) => x.t === 'msg' && re.test(x.text)).length;
  return { p, d, got, count, msgs, characterId: c!.id };
}
async function run(ticks: number) {
  for (let i = 0; i < ticks; i++) {
    engine.step();
    await gp.idle();
  }
}
function beside(pred: (o: WorldObject) => boolean) {
  const found: { tile: number; stand: { x: number; y: number }; far: number }[] = [];
  for (const i of world.data.obj.keys()) {
    const o = world.data.obj[i];
    if (!o || !pred(o)) continue;
    const x = i % world.W, y = Math.floor(i / world.W);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (world.passable(x + dx!, y + dy!)) {
      found.push({ tile: i, stand: { x: x + dx!, y: y + dy! }, far: Math.hypot(x - world.spawn.x, y - world.spawn.y) });
      break;
    }
  }
  return found.sort((a, b) => a.far - b.far)[0]!; // nearest the village, away from monsters
}
const ashTree = () => beside((o) => o.t === 'tree' && o.k === 'ash');
const chopping = async (inv: [string, number][] = [['tin_axe', 1]]) => {
  const t = ashTree();
  const pl = await spawnPlayer(t.stand, inv);
  gp.handle(pl.p, { t: 'interact', seq: 1, objectId: t.tile, option: 0 });
  return { ...pl, tree: t };
};
const xpOf = (pl: { d: { xp: Record<string, number> } }, skill: string) => pl.d.xp[skill] ?? 0;

describe('skilling carries on', () => {
  it('keeps chopping from one tap, paying XP for every log', async () => {
    const pl = await chopping();
    await run(40);
    const logs = pl.count('ash_logs');
    expect(logs).toBeGreaterThanOrEqual(9);
    expect(xpOf(pl, 'woodcutting')).toBe(logs * data.nodes.find((n) => n.key === 'ash_tree')!.xp);
    expect(pl.msgs(/start fishing|swing your axe/)).toBe(1);
  });
  it('stops with one message when the pack is full', async () => {
    const pl = await chopping([['tin_axe', 1], ...Array.from({ length: 24 }, () => ['tinderbox', 1] as [string, number])]);
    await run(60);
    expect(pl.count('ash_logs')).toBe(3);
    expect(pl.msgs(/pack is full/)).toBe(1);
    expect(pl.d.action).toBeNull();
  });
  it('stops when the tree is used up', async () => {
    const pl = await chopping();
    await run(9);
    roll = 0; // the next swing fells it
    await run(4);
    const logs = pl.count('ash_logs');
    expect(gp.depleted.has(pl.tree.tile)).toBe(true);
    expect(pl.d.action).toBeNull();
    await run(12);
    expect(pl.count('ash_logs')).toBe(logs);
  });
  it('stops when the player moves away or is attacked', async () => {
    const moved = await chopping();
    await run(5);
    gp.onMove(moved.p.id);
    expect(moved.d.action).toBeNull();
    const hit = await chopping();
    await run(5);
    const combat = gp.combat as unknown as { damagePlayer(p: unknown, dmg: number, attacker: number, killer: null): void };
    combat.damagePlayer(hit.p, 0, 1_000_000_000, null);
    expect(hit.d.action).toBeNull();
  });
  it('keeps picking and cooking until the fish run out, and smelting until the ore does', async () => {
    const flax = beside((o) => o.t === 'flax');
    const picker = await spawnPlayer(flax.stand);
    const node = data.nodes.find((n) => n.key === 'flax_patch')!;
    const wears = node.depleteChance;
    node.depleteChance = 0; // this is about carrying on; wearing out is tested above
    gp.handle(picker.p, { t: 'interact', seq: 1, objectId: flax.tile, option: 0 });
    await run(20);
    node.depleteChance = wears;
    expect(picker.count('linen_thread')).toBeGreaterThanOrEqual(4);

    const range = beside((o) => o.t === 'range');
    const cook = await spawnPlayer(range.stand, [['raw_minnow', 1], ['raw_minnow', 1], ['raw_minnow', 1]]);
    gp.handle(cook.p, { t: 'interact', seq: 1, objectId: range.tile, option: 0 });
    await run(30);
    expect(cook.count('raw_minnow')).toBe(0);
    expect(cook.msgs(/nothing you can cook/)).toBe(1);
    expect(cook.d.action).toBeNull();

    const furnace = beside((o) => o.t === 'furnace');
    const smith = await spawnPlayer(furnace.stand, [['tin_ore', 1], ['copper_ore', 1], ['tin_ore', 1], ['copper_ore', 1], ['tin_ore', 1], ['copper_ore', 1]]);
    gp.handle(smith.p, { t: 'interact', seq: 1, objectId: furnace.tile, option: 0 });
    await run(30);
    expect(smith.count('tin_ore')).toBe(0);
    expect(smith.msgs(/no ore/)).toBe(1);
    expect(smith.d.action).toBeNull();
  });
  it('stops if the pack change is refused, and if the fire goes out', async () => {
    const range = beside((o) => o.t === 'range');
    const pl = await spawnPlayer(range.stand, [['raw_minnow', 1], ['raw_minnow', 1]]);
    // The server's copy of the pack is stale: the fish are gone underneath it.
    await items.mutate(pl.characterId, (c) => void c.inventory.fill(null));
    gp.handle(pl.p, { t: 'interact', seq: 1, objectId: range.tile, option: 0 });
    await run(20);
    expect(pl.msgs(/don't have enough/)).toBe(1);
    expect(pl.d.action).toBeNull();

    const spot = world.spawn;
    const cook = await spawnPlayer(spot, [['raw_minnow', 1], ['raw_minnow', 1], ['raw_minnow', 1]]);
    const tile = spot.y * world.W + spot.x + 1;
    gp.fires.set(tile, engine.tick + 6);
    cook.d.action = { kind: 'cook', tile, started: engine.tick };
    await run(20);
    expect(cook.count('raw_minnow')).toBe(2);
    expect(cook.msgs(/fire has gone out/)).toBe(1);
  });
});

describe('staff commands', () => {
  it('keeps /give and /setlevel for admins and audit-logs every staff action', async () => {
    const mod = await spawnPlayer(world.spawn, [], 'moderator');
    const admin = await spawnPlayer(world.spawn, [], 'admin');
    const other = await spawnPlayer(world.spawn);
    for (const cmd of [`/give ${other.p.name} coins 5`, `/setlevel ${other.p.name} attack 50`]) expect(gp.chatCommand(mod.p, cmd)).toBe(true);
    await gp.idle();
    expect(other.count('coins')).toBe(0);
    expect(xpOf(other, 'attack')).toBe(0);
    expect(mod.msgs(/Only an admin/)).toBe(2);
    gp.chatCommand(mod.p, '/help');
    expect(mod.got.some((x) => x.t === 'msg' && x.text.startsWith('Staff commands') && !/give|setlevel/.test(x.text))).toBe(true);
    gp.chatCommand(admin.p, '/help');
    expect(admin.msgs(/\/give .*\/setlevel/)).toBe(1);

    engine.disconnect = () => {};
    gp.chatCommand(mod.p, '/announce hello all');
    gp.chatCommand(mod.p, `/kick ${other.p.name}`);
    gp.chatCommand(admin.p, `/give ${other.p.name} coins 5`);
    gp.chatCommand(admin.p, `/setlevel ${other.p.name} attack 50`);
    await gp.idle();
    const log = async (id: number) => (await db.select().from(auditLog).where(eq(auditLog.actorAccountId, id))).map((r) => [r.action, r.target]);
    expect(await log(mod.p.id)).toEqual(expect.arrayContaining([['staff.announce', null], ['staff.kick', String(other.p.id)]]));
    expect(await log(mod.p.id)).toHaveLength(2);
    expect(await log(admin.p.id)).toEqual(expect.arrayContaining([['staff.give', String(other.p.id)], ['staff.setlevel', String(other.p.id)]]));
  });
});

describe('collecting more coins than one stack holds', () => {
  it('takes what fits and leaves the rest at the board', async () => {
    const board = beside((o) => o.t === 'board');
    const pl = await spawnPlayer(board.stand, [['coins', L.MAX_STACK - 100]]);
    await listings.addProceeds(pl.characterId, 5_000_000_000);
    pl.d.listTile = board.tile;
    const collect = async () => {
      gp.handle(pl.p, { t: 'market', seq: 1, action: 'collect' });
      await new Promise((r) => setTimeout(r, 30));
      await gp.idle();
    };
    await collect();
    expect(pl.count('coins')).toBe(L.MAX_STACK);
    expect(await listings.pendingOf(pl.characterId)).toBe(5_000_000_000 - 100);
    await collect();
    expect(pl.msgs(/cannot carry any more/)).toBe(1);
    expect(await listings.pendingOf(pl.characterId)).toBe(5_000_000_000 - 100);
  });
});

/** A TCP relay to Redis that the test can cut and restore, to stand in for an outage. */
async function redisRelay() {
  const real = new URL(process.env.REDIS_URL ?? 'redis://localhost:6379');
  const open = new Set<Socket>();
  let server: Server;
  let port = 0;
  const up = async () => {
    server = createServer((from) => {
      const to = tcp(Number(real.port || 6379), real.hostname);
      for (const s of [from, to]) {
        open.add(s);
        s.on('error', () => {});
        s.on('close', () => open.delete(s));
      }
      from.pipe(to).pipe(from);
    });
    await new Promise<void>((r) => server.listen(port, '127.0.0.1', r));
    port = (server.address() as AddressInfo).port;
  };
  const down = async () => {
    const closed = new Promise<void>((r) => server.close(() => r()));
    for (const s of open) s.destroy();
    await closed;
  };
  await up();
  return { up, down, url: `redis://127.0.0.1:${port}${real.pathname}` };
}
const flood = async (app: Awaited<ReturnType<typeof makeApp>>['app'], path: string, address: string) => {
  const codes = new Set<number>();
  let limited = 0;
  for (let i = 0; i < 130; i++) {
    const code = (await app.inject({ method: 'GET', url: path, remoteAddress: address })).statusCode;
    codes.add(code);
    if (code === 429) limited++;
  }
  return { codes: [...codes], limited };
};

describe('staying up', () => {
  it('serves /livez from the tick loop alone, and limits neither health check', async () => {
    const dead = await makeApp('smtp://127.0.0.1:1', { DATABASE_URL: 'postgres://x:y@127.0.0.1:1/none' });
    try {
      expect(await flood(dead.app, '/livez', '172.20.0.1')).toEqual({ codes: [200], limited: 0 });
      expect((await dead.app.inject({ method: 'GET', url: '/healthz' })).statusCode).toBe(503);
      const now = performance.now();
      const clock = vi.spyOn(performance, 'now').mockReturnValue(now + 6_000);
      expect((await dead.app.inject({ method: 'GET', url: '/livez' })).statusCode).toBe(503);
      dead.engine.step();
      expect((await dead.app.inject({ method: 'GET', url: '/livez' })).statusCode).toBe(200);
      clock.mockRestore();
    } finally {
      await dead.app.close();
    }
    const up = await makeApp('smtp://127.0.0.1:1');
    try {
      expect((await flood(up.app, '/healthz', '172.20.0.2')).limited).toBe(0);
    } finally {
      await up.app.close();
    }
    const toml = readFileSync(new URL('../fly.toml', import.meta.url), 'utf8');
    expect(toml).toContain('path = "/livez"');
    expect(toml).toMatch(/kill_timeout = "30s"/);
  });

  it('keeps serving and keeps limiting while Redis is down, and after it returns', async () => {
    const relay = await redisRelay();
    const ctx = await makeApp('smtp://127.0.0.1:1', { REDIS_URL: relay.url });
    try {
      expect((await flood(ctx.app, '/forum/boards', '172.21.0.1')).limited).toBe(10);
      await relay.down();
      // counted in memory meanwhile, so the same number get through
      expect((await flood(ctx.app, '/forum/boards', '172.21.0.2')).limited).toBe(10);
      const health = await ctx.app.inject({ method: 'GET', url: '/healthz' });
      expect(health.json()).toMatchObject({ db: true, redis: false });
      expect((await ctx.app.inject({ method: 'GET', url: '/livez' })).statusCode).toBe(200);
      await relay.up();
      await vi.waitFor(() => expect(ctx.redis.status).toBe('ready'), { timeout: 10_000 });
      expect((await flood(ctx.app, '/forum/boards', '172.21.0.3')).limited).toBe(10);
    } finally {
      await ctx.app.close();
      await relay.down();
    }
  });

  it('starts even if Redis is not there yet', async () => {
    const ctx = await makeApp('smtp://127.0.0.1:1', { REDIS_URL: 'redis://127.0.0.1:1' });
    try {
      expect((await ctx.app.inject({ method: 'GET', url: '/forum/boards' })).statusCode).toBe(200);
    } finally {
      await ctx.app.close();
    }
  });
});

describe('a deploy', () => {
  it('on SIGTERM tells players, saves them and exits cleanly, even with a connection that never closes', async () => {
    const smtp = await startSmtp();
    const port = await new Promise<number>((r) => {
      const s = createServer().listen(0, '127.0.0.1', () => {
        const { port } = s.address() as AddressInfo;
        s.close(() => r(port));
      });
    });
    const env = { ...process.env, NODE_ENV: 'development', PORT: String(port), HOST: '127.0.0.1', PUBLIC_ORIGIN: 'http://localhost:5173', JWT_SECRET: 'test-secret-that-is-definitely-long-enough-123', SMTP_URL: smtp.url };
    const child = spawn(process.execPath, ['--import', 'tsx', 'src/main.ts'], { cwd: fileURLToPath(new URL('..', import.meta.url)), env, stdio: 'ignore' });
    const exited = new Promise<number | null>((r) => child.on('exit', (code) => r(code)));
    const base = `http://127.0.0.1:${port}`;
    try {
      await vi.waitFor(async () => expect((await fetch(`${base}/livez`)).status).toBe(200), { timeout: 60_000, interval: 100 });
      const post = (path: string, body: object) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const email = `d${uniq()}@example.com`;
      const password = 'correct horse battery';
      await post('/auth/register', { email, password, displayName: `D${uniq()}` , over13: true});
      await post('/auth/verify-email', { token: tokenFrom(smtp.inbox.at(-1)) });
      const token = ((await (await post('/auth/login', { email, password })).json()) as { accessToken: string }).accessToken;
      const join = async () => {
        const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
        const msgs: { t: string; [k: string]: any }[] = [];
        ws.on('message', (d) => msgs.push(JSON.parse(d.toString())));
        await new Promise((r) => ws.on('open', r));
        ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token }));
        await vi.waitFor(() => expect(msgs.some((m) => m.t === 'skills')).toBe(true));
        return { ws, msgs };
      };
      const c = await join();
      const welcome = c.msgs.find((m) => m.t === 'welcome')!;
      c.ws.send(JSON.stringify({ t: 'move', seq: 1, to: { x: welcome.x + 3, y: welcome.y }, run: false }));
      await vi.waitFor(() => expect(c.msgs.some((m) => m.t === 'tick' && m.you[0] !== welcome.x)).toBe(true), { timeout: 5_000 });
      // A phone that has gone into a tunnel: it stops reading, so the close handshake never finishes.
      const silent = new WebSocket(`ws://127.0.0.1:${port}/ws`);
      await new Promise((r) => silent.on('open', r));
      silent.pause();
      const closed = new Promise((r) => c.ws.on('close', r));
      const t0 = Date.now();
      child.kill('SIGTERM');
      await closed;
      expect(c.msgs.some((m) => m.t === 'chat' && m.channel === 'system' && /server is restarting/i.test(m.text))).toBe(true);
      expect(await exited).toBe(0);
      expect(Date.now() - t0).toBeLessThan(10_000);
      silent.terminate();
      const last = c.msgs.filter((m) => m.t === 'tick').at(-1)!;
      const [ch] = await db.select({ x: characters.x, y: characters.y }).from(characters)
        .innerJoin(accounts, eq(accounts.id, characters.accountId)).where(sql`lower(${accounts.email}) = ${email}`);
      expect(ch!.x).not.toBe(welcome.x);
      expect(Math.abs(ch!.x - last.you[0])).toBeLessThanOrEqual(1);
    } finally {
      child.kill('SIGKILL');
      await smtp.close();
    }
  }, 90_000); // starting a second server from source takes most of this on a busy machine; the stop itself is timed above
});
