/** One regression test (or more) for each bug proven against the live server. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import WebSocket from 'ws';
import { eq, sql } from 'drizzle-orm';
import { PROTOCOL_VERSION } from '@hollowmere/shared';
import type { WorldObject } from '@hollowmere/world';
import { accounts, auditLog, characters, forumPosts, forumThreads, renownGatePasses, reports } from '../src/db/schema.js';
import * as L from '../src/items/logic.js';
import { makeApp, startSmtp, tokenFrom, uniq } from './helpers.js';

let smtp: Awaited<ReturnType<typeof startSmtp>>;
let ctx: Awaited<ReturnType<typeof makeApp>>;
let url = '';
const sockets: WebSocket[] = [];
beforeAll(async () => {
  smtp = await startSmtp();
  ctx = await makeApp(smtp.url, { LOGIN_RATE_LIMIT: '1000' });
  await ctx.app.listen({ port: 0, host: '127.0.0.1' });
  url = `ws://127.0.0.1:${(ctx.app.server.address() as AddressInfo).port}/ws`;
});
afterAll(async () => {
  for (const s of sockets) s.terminate();
  await ctx.app.close();
  await smtp.close();
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(ok: () => unknown, what = 'condition') {
  for (let i = 0; i < 200; i++) {
    if (await ok()) return;
    await sleep(20);
  }
  throw new Error(`timed out waiting for ${what}`);
}

const PASSWORD = 'correct horse battery';
let ip = 0;
/** Requests come from their own address each time, so the per-IP limit never gets in the way. */
const inject = (opts: { method: 'GET' | 'POST'; url: string; token?: string; payload?: object }) =>
  ctx.app.inject({ method: opts.method, url: opts.url, remoteAddress: `10.1.${(++ip >> 8) & 255}.${ip & 255}`, ...(opts.token ? { headers: { authorization: `Bearer ${opts.token}` } } : {}), ...(opts.payload ? { payload: opts.payload } : {}) });
const login = async (email: string) => (await inject({ method: 'POST', url: '/auth/login', payload: { email, password: PASSWORD } })).json().accessToken as string;

async function account(mode: 'wayfarer' | 'lone_hearth' = 'wayfarer', role: 'player' | 'moderator' | 'admin' = 'player') {
  const tag = uniq();
  const email = `h${tag}@example.com`;
  const name = `H${tag}`;
  await inject({ method: 'POST', url: '/auth/register', payload: { email, password: PASSWORD, displayName: name, over13: true, mode } });
  await inject({ method: 'POST', url: '/auth/verify-email', payload: { token: tokenFrom(smtp.inbox.filter((m) => m.to === email).at(-1)) } });
  const [a] = await ctx.db.select().from(accounts).where(sql`lower(${accounts.email}) = ${email.toLowerCase()}`);
  if (role !== 'player') await ctx.db.update(accounts).set({ role }).where(eq(accounts.id, a!.id));
  await ctx.db.insert(renownGatePasses).values({ accountId: a!.id }); // these are not about the new-account limits (economy.test.ts)
  return { id: a!.id, email, name, token: await login(email) };
}

type Msg = { t: string; [k: string]: any };
function socket() {
  const ws = new WebSocket(url);
  sockets.push(ws);
  const msgs: Msg[] = [];
  ws.on('message', (d) => msgs.push(JSON.parse(d.toString())));
  const opened = new Promise<void>((r) => ws.on('open', () => r()));
  return { ws, msgs, opened };
}
async function connect(token: string) {
  const c = socket();
  await c.opened;
  c.ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token }));
  await until(() => c.msgs.some((m) => m.t === 'skills' || m.t === 'kick'), 'join');
  return c;
}
async function disconnect(c: ReturnType<typeof socket>, id: number) {
  c.ws.close();
  await until(() => !ctx.engine.players.has(id), 'leave');
}

function beside(pred: (o: WorldObject) => boolean) {
  const w = ctx.world;
  for (let i = 0; i < w.data.obj.length; i++) {
    const o = w.data.obj[i];
    if (!o || !pred(o)) continue;
    const x = i % w.W, y = Math.floor(i / w.W);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (w.passable(x + a!, y + b!)) return { tile: i, x: x + a!, y: y + b! };
  }
  throw new Error('nothing like that in the world');
}

const settle = async () => {
  await sleep(30);
  await ctx.gameplay.idle();
  await sleep(10);
  await ctx.gameplay.idle();
};
/** A player in the world, standing where asked, with the given pack. */
async function player(at: { x: number; y: number }, inv: [string, number][] = [], mode: 'wayfarer' | 'lone_hearth' = 'wayfarer') {
  const a = await account(mode);
  const c = await connect(a.token);
  const p = ctx.engine.players.get(a.id)!;
  const d = ctx.gameplay.data.get(a.id)!;
  p.x = at.x;
  p.y = at.y;
  // Achievement rewards would muddy the coin counts.
  for (const x of ctx.gameData.achievements) d.ach.add(x.key);
  const { state } = await ctx.items.mutate(d.characterId, (k) => {
    k.inventory.fill(null);
    inv.forEach(([item, qty], i) => (k.inventory[i] = { item, qty }));
  });
  d.inv = state;
  const h = async (pk: object) => {
    ctx.gameplay.handle(p, { seq: 1, ...pk } as never);
    await settle();
  };
  const count = (item: string) => L.countOf(d.inv, item);
  const said = (re: RegExp) => c.msgs.some((m) => m.t === 'msg' && re.test(m.text));
  const last = (t: string) => c.msgs.filter((m) => m.t === t).at(-1);
  return { ...a, c, p, d, h, count, said, last };
}
const broker = () => beside((o) => o.t === 'booth');
const board = () => beside((o) => o.t === 'board');

describe('1: the Exchange broker cannot be farmed for coins', () => {
  it('loses coins on the loop that used to mint 4,000 a cycle, and shows the prices it charges', async () => {
    const b = broker();
    const pl = await player(b, [['coins', 100_000], ['tin_bolts', 1000]]);
    await pl.h({ t: 'interact', objectId: b.tile, option: 0 });
    const shown = pl.last('shop')!.quote.sell['tin_bolts:1000'];
    await pl.h({ t: 'shop', action: 'sell', slot: 1, qty: 1000 });
    expect(pl.count('coins')).toBe(100_000 + shown[1] - Math.floor(shown[1] * 0.015)); // less the Exchange's tax
    const start = pl.count('coins');
    for (let i = 0; i < 4; i++) {
      await pl.h({ t: 'shop', action: 'buy', item: 'tin_bolts', qty: 1000 });
      expect(pl.count('tin_bolts')).toBe(1000);
      await pl.h({ t: 'shop', action: 'sell', slot: pl.d.inv.inventory.findIndex((s) => s?.item === 'tin_bolts'), qty: 1000 });
    }
    expect(pl.count('coins')).toBeLessThan(start);
    await disconnect(pl.c, pl.id);
  });

  it('takes no junk keys, buys nothing worthless, and leaves the market alone when payment fails', async () => {
    const b = broker();
    const pl = await player(b, [['burnt_fish', 1]]);
    await pl.h({ t: 'interact', objectId: b.tile, option: 0 });
    const size = ctx.gameplay.market.entries.size;
    await pl.h({ t: 'shop', action: 'buy', item: 'made_up_thing', qty: 1 });
    await pl.h({ t: 'shop', action: 'sell', slot: 0, qty: 1 });
    expect(ctx.gameplay.market.entries.size).toBe(size);
    expect(pl.count('burnt_fish')).toBe(1);
    expect(pl.count('coins')).toBe(0);
    Object.assign(ctx.gameplay.market.entry('coal')!, { stock: 60 }); // the brokers start with no raw goods
    const before = { ...ctx.gameplay.market.entries.get('coal')! };
    await pl.h({ t: 'shop', action: 'buy', item: 'coal', qty: 5 });
    expect(pl.said(/afford/)).toBe(true);
    expect(ctx.gameplay.market.entries.get('coal')).toEqual(before);
    await disconnect(pl.c, pl.id);
  });
});

describe('2: a ban bites at once, whatever the access token says', () => {
  it('refuses a rejoin and a forum post with the old token', async () => {
    const target = await account(), mod = await account('wayfarer', 'moderator');
    const first = await connect(target.token);
    expect((await inject({ method: 'POST', url: '/admin/ban', token: mod.token, payload: { accountId: target.id, hours: 24 } })).statusCode).toBe(200);
    await until(() => first.ws.readyState === first.ws.CLOSED && !ctx.engine.players.has(target.id), 'kick');
    const again = await connect(target.token);
    expect(again.msgs.some((m) => m.t === 'welcome')).toBe(false);
    expect(again.msgs.find((m) => m.t === 'kick')?.reason).toBe('banned');
    const post = await inject({ method: 'POST', url: '/forum/threads', token: target.token, payload: { board: 'general', title: 'still here', body: 'x' } });
    expect(post.statusCode).toBe(403);
  });
  it('uses the role in the database, not the one in the token', async () => {
    const a = await account('wayfarer', 'moderator');
    await ctx.db.update(accounts).set({ role: 'player' }).where(eq(accounts.id, a.id));
    const c = await connect(a.token);
    expect(c.msgs.find((m) => m.t === 'welcome')?.role).toBe('player');
    expect((await inject({ method: 'GET', url: '/admin/reports', token: a.token })).statusCode).toBe(403);
    await disconnect(c, a.id);
  });
});

describe('3: staff only act on those ranked below them', () => {
  it('stops a moderator banning or unbanning an admin, a peer or themselves', async () => {
    const admin = await account('wayfarer', 'admin'), mod = await account('wayfarer', 'moderator'), peer = await account('wayfarer', 'moderator');
    const ban = (token: string, accountId: number, path = 'ban') => inject({ method: 'POST', url: `/admin/${path}`, token, payload: { accountId, ...(path === 'ban' ? { hours: 1 } : {}) } });
    for (const id of [admin.id, peer.id, mod.id]) {
      expect((await ban(mod.token, id)).statusCode).toBe(403);
      expect((await ban(mod.token, id, 'unban')).statusCode).toBe(403);
    }
    expect((await ban(admin.token, admin.id)).statusCode).toBe(403);
    expect((await ban(admin.token, mod.id)).statusCode).toBe(200);
  });
  it('stops an in-game /kick of a higher rank', async () => {
    const admin = await account('wayfarer', 'admin'), mod = await account('wayfarer', 'moderator');
    const a = await connect(admin.token), m = await connect(mod.token);
    expect(ctx.gameplay.chatCommand(ctx.engine.players.get(mod.id)!, `/kick ${admin.name}`)).toBe(true);
    await sleep(100);
    expect(a.ws.readyState).toBe(a.ws.OPEN);
    ctx.gameplay.chatCommand(ctx.engine.players.get(admin.id)!, `/kick ${mod.name}`);
    await until(() => m.ws.readyState === m.ws.CLOSED, 'kick');
    await disconnect(a, admin.id);
  });
});

describe('4: a second login cannot roll the character back', () => {
  it('keeps health and position across a second tab', async () => {
    const a = await account();
    const first = await connect(a.token);
    const p = ctx.engine.players.get(a.id)!;
    const spot = broker();
    p.x = spot.x;
    p.y = spot.y;
    ctx.gameplay.data.get(a.id)!.hp = 3;
    const second = await connect(a.token);
    expect(first.msgs.some((m) => m.t === 'kick' && m.reason === 'logged_in_elsewhere')).toBe(true);
    expect(ctx.gameplay.data.get(a.id)!.hp).toBe(3);
    expect(second.msgs.find((m) => m.t === 'welcome')).toMatchObject({ x: spot.x, y: spot.y });
    await disconnect(second, a.id);
  });
  it('settles many simultaneous hellos on one player', async () => {
    const a = await account();
    const cs = Array.from({ length: 6 }, socket);
    await Promise.all(cs.map((c) => c.opened));
    for (const c of cs) c.ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token: a.token }));
    await until(() => cs.filter((c) => c.ws.readyState === c.ws.OPEN).length === 1, 'one survivor');
    const alive = cs.find((c) => c.ws.readyState === c.ws.OPEN)!;
    await until(() => alive.msgs.some((m) => m.t === 'skills'), 'join');
    expect([...ctx.engine.players.keys()].filter((id) => id === a.id)).toHaveLength(1);
    expect(ctx.gameplay.data.has(a.id)).toBe(true);
    await disconnect(alive, a.id);
    expect(ctx.gameplay.data.has(a.id)).toBe(false);
  });
});

describe('5: no ghosts', () => {
  it('leaves nobody behind when the socket drops at any point during the join', async () => {
    const a = await account();
    for (const delay of [0, 1, 3, 6, 10, 15, 25, 40]) {
      const c = socket();
      await c.opened;
      c.ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token: a.token }));
      await sleep(delay);
      c.ws.terminate();
      await sleep(250);
      expect(ctx.engine.players.has(a.id), `delay ${delay}`).toBe(false);
      expect(ctx.gameplay.data.has(a.id), `delay ${delay}`).toBe(false);
    }
  });
  it('ignores a second hello while the first is in flight', async () => {
    const a = await account();
    const c = socket();
    await c.opened;
    const hello = JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token: a.token });
    c.ws.send(hello);
    c.ws.send(hello);
    await until(() => c.msgs.some((m) => m.t === 'skills'), 'join');
    await sleep(150);
    expect(c.msgs.filter((m) => m.t === 'welcome')).toHaveLength(1);
    expect(c.ws.readyState).toBe(c.ws.OPEN);
    await disconnect(c, a.id);
  });
});

describe('6: a database error costs one action, not the server or the goods', () => {
  const unhandled: unknown[] = [];
  const catchIt = (e: unknown) => void unhandled.push(e);
  beforeAll(() => void process.on('unhandledRejection', catchIt));
  afterAll(() => void process.off('unhandledRejection', catchIt));
  const boom = () => Promise.reject(new Error('connection lost'));
  type Svc = Record<'get' | 'addProceeds' | 'remove', (...a: any[]) => Promise<any>>;
  const listings = () => (ctx.gameplay as unknown as { listings: Svc }).listings;

  it('tells the player, and unwinds a sale whose seller cannot be paid', async () => {
    const b = board();
    const seller = await player(b, [['ash_logs', 5]]);
    const buyer = await player(b, [['coins', 100]]);
    await seller.h({ t: 'interact', objectId: b.tile, option: 0 });
    await buyer.h({ t: 'interact', objectId: b.tile, option: 0 });
    await seller.h({ t: 'market', action: 'list', slot: 0, qty: 5, price: 10 });
    const id = seller.last('listings')!.mine[0][0];

    const get = vi.spyOn(listings(), 'get').mockImplementationOnce(boom);
    await buyer.h({ t: 'market', action: 'buy', id });
    expect(buyer.said(/Something went wrong/)).toBe(true);
    get.mockRestore();

    const pay = vi.spyOn(listings(), 'addProceeds').mockImplementationOnce(boom);
    await buyer.h({ t: 'market', action: 'buy', id });
    pay.mockRestore();
    expect(buyer.count('coins')).toBe(100);
    expect(buyer.count('ash_logs')).toBe(0);
    await buyer.h({ t: 'interact', objectId: b.tile, option: 0 });
    expect(buyer.last('listings')!.listings.find((r: any[]) => r[1] === 'ash_logs' && r[4] === seller.name)?.[2]).toBe(5);
    expect(unhandled).toEqual([]);
    await disconnect(seller.c, seller.id);
    await disconnect(buyer.c, buyer.id);
  });

  it('puts a listing back when taking it down fails half way', async () => {
    const b = board();
    const pl = await player(b, [['ash_logs', 3]]);
    await pl.h({ t: 'interact', objectId: b.tile, option: 0 });
    await pl.h({ t: 'market', action: 'list', slot: 0, qty: 3, price: 10 });
    const id = pl.last('listings')!.mine[0][0];
    const write = vi.spyOn(ctx.items, 'mutate').mockImplementationOnce(boom);
    await pl.h({ t: 'market', action: 'cancel', id });
    write.mockRestore();
    await pl.h({ t: 'interact', objectId: b.tile, option: 0 });
    expect(pl.last('listings')!.mine).toHaveLength(1);
    expect(unhandled).toEqual([]);
    await disconnect(pl.c, pl.id);
  });

  it('does not copy a picked-up item when the work after it fails', async () => {
    const b = board();
    const pl = await player(b);
    const id = ctx.gameplay.spawnGround('oak_logs', 1, pl.p.x, pl.p.y, pl.id);
    const svc = (ctx.gameplay as unknown as { progress: { unlock: (...a: any[]) => Promise<boolean> } }).progress;
    const spy = vi.spyOn(svc, 'unlock').mockImplementation(boom);
    pl.d.ach.clear();
    await pl.h({ t: 'pickup', groundId: id });
    spy.mockRestore();
    expect(pl.count('oak_logs')).toBe(1);
    expect(ctx.gameplay.ground.has(id)).toBe(false);
    expect(unhandled).toEqual([]);
    await disconnect(pl.c, pl.id);
  });

  it('survives a failure inside the websocket handler itself', async () => {
    const a = await account();
    const c = await connect(a.token);
    const spy = vi.spyOn(ctx.gameplay, 'handle').mockImplementationOnce(() => { throw new Error('boom'); });
    c.ws.send(JSON.stringify({ t: 'style', seq: 1, style: 'attack' }));
    await until(() => c.msgs.some((m) => m.t === 'msg' && /Something went wrong/.test(m.text)), 'apology');
    spy.mockRestore();
    expect(unhandled).toEqual([]);
    await disconnect(c, a.id);
  });
});

describe('7: a Lone Hearth gets nothing from other hands', () => {
  it('cannot list or buy at the board or buy from the broker, but can take back and collect', async () => {
    const b = board();
    const seller = await player(b, [['ash_logs', 2]]);
    const lone = await player(b, [['coins', 500], ['oak_logs', 2]], 'lone_hearth');
    await seller.h({ t: 'interact', objectId: b.tile, option: 0 });
    await lone.h({ t: 'interact', objectId: b.tile, option: 0 });
    await seller.h({ t: 'market', action: 'list', slot: 0, qty: 2, price: 1 });
    await lone.h({ t: 'market', action: 'buy', id: seller.last('listings')!.mine[0][0] });
    await lone.h({ t: 'market', action: 'list', slot: 1, qty: 1, price: 1 });
    expect(lone.count('ash_logs')).toBe(0);
    expect(lone.count('oak_logs')).toBe(2);
    expect(lone.said(/Lone Hearth/)).toBe(true);

    // Anything listed or earned before the rule can still be recovered.
    const svc = (ctx.gameplay as unknown as { listings: { create: (...a: any[]) => Promise<{ id: number }>; addProceeds: (id: number, n: number) => Promise<void> } }).listings;
    const old = await svc.create(lone.d.characterId, lone.name, 'yew_logs', 1, 9);
    await svc.addProceeds(lone.d.characterId, 7);
    await lone.h({ t: 'market', action: 'cancel', id: old.id });
    await lone.h({ t: 'market', action: 'collect' });
    expect(lone.count('yew_logs')).toBe(1);
    expect(lone.count('coins')).toBe(507);

    const at = broker();
    lone.p.x = at.x;
    lone.p.y = at.y;
    await lone.h({ t: 'interact', objectId: at.tile, option: 0 });
    expect(lone.last('shop')!.stock).toEqual([]);
    await lone.h({ t: 'shop', action: 'buy', item: 'coal', qty: 1 });
    expect(lone.count('coal')).toBe(0);
    await lone.h({ t: 'shop', action: 'sell', slot: lone.d.inv.inventory.findIndex((s) => s?.item === 'oak_logs'), qty: 1 });
    expect(lone.count('oak_logs')).toBe(1);
    await disconnect(seller.c, seller.id);
    await disconnect(lone.c, lone.id);
  });
});

describe('8: rate limits cannot be dodged with a made-up header', () => {
  const flood = async (app: typeof ctx.app, headers: (i: number) => Record<string, string>) => {
    let blocked = 0;
    for (let i = 0; i < 130; i++) if ((await app.inject({ method: 'GET', url: '/forum/boards', remoteAddress: '172.16.0.9', headers: headers(i) })).statusCode === 429) blocked++;
    return blocked;
  };
  it('ignores X-Forwarded-For, and Fly-Client-IP outside production', async () => {
    await ctx.redis.flushdb();
    expect(await flood(ctx.app, (i) => ({ 'x-forwarded-for': `8.8.${i}.1`, 'fly-client-ip': `9.9.${i}.1` }))).toBe(10);
  });
  it('keys on Fly-Client-IP in production, and still not on X-Forwarded-For', async () => {
    const prod = await makeApp(smtp.url, { NODE_ENV: 'production' });
    prod.app.log.level = 'silent';
    try {
      expect(await flood(prod.app, (i) => ({ 'fly-client-ip': `9.9.${i}.1` }))).toBe(0);
      expect(await flood(prod.app, (i) => ({ 'x-forwarded-for': `8.8.${i}.1` }))).toBe(10);
      expect(await flood(prod.app, () => ({ 'fly-client-ip': '7.7.7.7' }))).toBe(10);
    } finally {
      await prod.app.close();
    }
  });
});

describe('9: a mail outage is not a server error', () => {
  it('still registers, and points at resend', async () => {
    const dead = await makeApp('smtp://127.0.0.1:1');
    try {
      const email = `m${uniq()}@example.com`;
      const r = await dead.app.inject({ method: 'POST', url: '/auth/register', payload: { email, password: PASSWORD, displayName: `M${uniq()}` , over13: true} });
      expect(r.statusCode).toBe(201);
      expect(r.json().message).toMatch(/resend/);
      for (const path of ['resend-verification', 'request-reset']) expect((await dead.app.inject({ method: 'POST', url: `/auth/${path}`, payload: { email } })).statusCode).toBe(200);
    } finally {
      await dead.app.close();
    }
  });
});

describe('10: forum moderation', () => {
  async function thread(authorId: number, posts = 1) {
    const [t] = await ctx.db.insert(forumThreads).values({ board: 'help', authorId, authorName: 'x', title: 'thread' }).returning();
    const rows = await ctx.db.insert(forumPosts).values(Array.from({ length: posts }, (_, i) => ({ threadId: t!.id, authorId, authorName: 'x', body: `post ${i}` }))).returning();
    return { id: t!.id, posts: rows.map((r) => r.id) };
  }

  it('takes reports, lists them for staff, and lets only staff delete, with an audit trail', async () => {
    const author = await account(), reader = await account(), mod = await account('wayfarer', 'moderator');
    const t = await thread(author.id, 2);
    expect((await inject({ method: 'POST', url: `/forum/posts/${t.posts[1]}/report`, token: reader.token, payload: { reason: 'rude words' } })).statusCode).toBe(200);
    for (const path of [`/admin/forum/posts/${t.posts[1]}/delete`, `/admin/forum/threads/${t.id}/delete`]) expect((await inject({ method: 'POST', url: path, token: reader.token })).statusCode).toBe(403);
    expect((await inject({ method: 'GET', url: '/admin/reports', token: reader.token })).statusCode).toBe(403);
    expect((await inject({ method: 'POST', url: `/admin/forum/posts/${t.posts[1]}/delete`, token: mod.token })).statusCode).toBe(200);
    expect((await inject({ method: 'POST', url: `/admin/forum/threads/${t.id}/delete`, token: mod.token })).statusCode).toBe(200);
    expect((await inject({ method: 'GET', url: `/forum/threads/${t.id}` })).statusCode).toBe(404);
    const listed = (await inject({ method: 'GET', url: '/admin/reports', token: mod.token })).json();
    expect(listed.reports.find((r: any) => r.postId === t.posts[1])).toMatchObject({ kind: 'post', excerpt: 'post 1', reason: 'rude words', targetId: author.id });
    const actions = (await ctx.db.select().from(auditLog).where(eq(auditLog.actorAccountId, mod.id))).map((r) => r.action);
    expect(actions).toEqual(expect.arrayContaining(['admin.forum.delete_post', 'admin.forum.delete_thread']));
  });

  it('takes /report from chat, spaces in names and all, without saying it aloud', async () => {
    const reporter = await account(), rude = await account();
    await ctx.db.update(characters).set({ name: 'Old Tom' }).where(eq(characters.accountId, rude.id));
    const c = await connect(reporter.token);
    c.ws.send(JSON.stringify({ t: 'chat', seq: 1, channel: 'global', text: '/report old tom shouting at the well' }));
    await until(() => c.msgs.some((m) => m.t === 'msg' && /passed to/.test(m.text)), 'reply');
    const [row] = await ctx.db.select().from(reports).where(eq(reports.reporterId, reporter.id));
    expect(row).toMatchObject({ kind: 'player', targetId: rude.id, reason: 'shouting at the well' });
    expect(c.msgs.some((m) => m.t === 'chat')).toBe(false);
    await disconnect(c, reporter.id);
  });

  it('pages threads and posts', async () => {
    const a = await account();
    await ctx.db.delete(forumThreads).where(eq(forumThreads.board, 'help'));
    const t = await thread(a.id, 55);
    for (let i = 0; i < 22; i++) await thread(a.id);
    const get = async (u: string) => (await inject({ method: 'GET', url: u })).json();
    const one = await get('/forum/threads?board=help');
    expect(one.threads).toHaveLength(20);
    expect(one.more).toBe(true);
    const two = await get(`/forum/threads?board=help&before=${one.threads.at(-1).id}`);
    expect(two.threads).toHaveLength(3);
    expect(two.more).toBe(false);
    expect((await get('/forum/threads?board=help&limit=999')).threads).toHaveLength(23);
    const first = await get(`/forum/threads/${t.id}`);
    expect(first.posts).toHaveLength(50);
    expect(first.more).toBe(true);
    const rest = await get(`/forum/threads/${t.id}?after=${first.posts.at(-1).id}`);
    expect(rest.posts).toHaveLength(5);
    expect(rest.more).toBe(false);
    expect((await inject({ method: 'GET', url: '/forum/threads?board=help&before=99999999999&limit=-1' })).statusCode).toBe(200);
  });
});

describe('11: patched dependencies', () => {
  it('keeps nodemailer and drizzle-orm at or above the fixed releases', () => {
    const require = createRequire(import.meta.url);
    const version = (pkg: string) => {
      const main = require.resolve(pkg);
      const root = main.slice(0, main.lastIndexOf(`node_modules/${pkg}/`) + `node_modules/${pkg}/`.length);
      return (JSON.parse(readFileSync(`${root}package.json`, 'utf8')).version as string).split('.').map(Number);
    };
    const atLeast = (pkg: string, min: number[]) => {
      const v = version(pkg);
      expect(v[0]! * 1e6 + v[1]! * 1e3 + v[2]!, pkg).toBeGreaterThanOrEqual(min[0]! * 1e6 + min[1]! * 1e3 + min[2]!);
    };
    atLeast('nodemailer', [10, 1, 4]);
    atLeast('drizzle-orm', [0, 45, 2]);
  });
});
