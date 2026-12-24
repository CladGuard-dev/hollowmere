/** Connections and accounts: what outlives a closed socket, and what is limited across new ones. */
import { eq, sql } from 'drizzle-orm';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION } from '@hollowmere/shared';
import { accounts, forumPosts, forumThreads } from '../src/db/schema.js';
import { makeApp, startSmtp, tokenFrom, uniq } from './helpers.js';

let smtp: Awaited<ReturnType<typeof startSmtp>>;
let ctx: Awaited<ReturnType<typeof makeApp>>;
let url = '';
const password = 'correct horse battery';
beforeAll(async () => {
  smtp = await startSmtp();
  ctx = await makeApp(smtp.url, { LOGIN_RATE_LIMIT: '1000', WS_MAX_PER_IP: '6' });
  await ctx.app.listen({ port: 0, host: '127.0.0.1' });
  url = `ws://127.0.0.1:${(ctx.app.server.address() as AddressInfo).port}/ws`;
});
afterAll(async () => {
  await ctx.app.close();
  await smtp.close();
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(check: () => boolean, what: string, ms = 5_000) {
  for (let t = 0; t < ms; t += 20) { if (check()) return; await sleep(20); }
  throw new Error(`never: ${what}`);
}
const post = (path: string, payload: object, remoteAddress?: string) => ctx.app.inject({ method: 'POST', url: path, payload, ...(remoteAddress ? { remoteAddress } : {}) });
async function member(name = `S${uniq()}`) {
  const email = `s${uniq()}@example.com`;
  expect((await post('/auth/register', { email, password, displayName: name , over13: true})).statusCode).toBe(201);
  await post('/auth/verify-email', { token: tokenFrom(smtp.inbox.filter((m) => m.to === email).at(-1)) });
  const token = (await post('/auth/login', { email, password })).json().accessToken as string;
  const [a] = await ctx.db.select().from(accounts).where(eq(accounts.email, email));
  return { email, name, token, id: a!.id };
}
function connect() {
  const ws = new WebSocket(url);
  const msgs: { t: string; [k: string]: unknown }[] = [];
  ws.on('message', (d) => msgs.push(JSON.parse(d.toString())));
  const closed = new Promise<number>((r) => ws.on('close', (code) => r(code)));
  const open = new Promise<void>((r) => ws.on('open', () => r()));
  const send = (p: object) => ws.send(JSON.stringify(p));
  return { ws, msgs, open, closed, send };
}
async function play(token: string) {
  const c = connect();
  await c.open;
  c.send({ t: 'hello', v: PROTOCOL_VERSION, token });
  await until(() => c.msgs.some((m) => m.t === 'welcome'), 'welcome');
  await sleep(200);
  return c;
}
const world = () => (ctx.gameplay as unknown as { engine: { players: Map<number, unknown>; tick: number } }).engine;

describe('a connection lost during a fight', () => {
  it('leaves the character standing until the attack is old', async () => {
    const u = await member();
    const c = await play(u.token);
    const d = ctx.gameplay.data.get(u.id)!;
    d.pvpAt = world().tick;
    c.ws.close();
    await c.closed;
    await sleep(1_500);
    expect(world().players.has(u.id)).toBe(true);
    d.pvpAt = -1_000; // ten seconds pass
    await until(() => !world().players.has(u.id), 'left');
  });

  it('gives the character back, still in the fight, on reconnecting', async () => {
    const u = await member();
    const c = await play(u.token);
    ctx.gameplay.data.get(u.id)!.pvpAt = world().tick;
    c.ws.close();
    await c.closed;
    const again = await play(u.token);
    expect(world().tick - ctx.gameplay.data.get(u.id)!.pvpAt).toBeLessThan(17);
    again.ws.close();
    ctx.gameplay.data.get(u.id)!.pvpAt = -1_000;
    await until(() => !world().players.has(u.id), 'left');
  });

  it('takes a character out at once when nobody is attacking', async () => {
    const u = await member();
    const c = await play(u.token);
    c.ws.close();
    await until(() => !world().players.has(u.id), 'left', 1_000);
  });
});

describe('a password reset', () => {
  it('closes the game and refuses the old pass', async () => {
    const u = await member();
    const c = await play(u.token);
    await sleep(1_100);
    await post('/auth/request-reset', { email: u.email });
    await until(() => smtp.inbox.filter((m) => m.to === u.email).length > 1, 'reset mail');
    expect((await post('/auth/reset-password', { token: tokenFrom(smtp.inbox.filter((m) => m.to === u.email).at(-1)), password: 'a different long password' })).statusCode).toBe(200);
    expect(await c.closed).toBe(4000);
    const stale = connect();
    await stale.open;
    stale.send({ t: 'hello', v: PROTOCOL_VERSION, token: u.token });
    expect(await stale.closed).toBe(4000);
    const fresh = (await post('/auth/login', { email: u.email, password: 'a different long password' })).json().accessToken as string;
    (await play(fresh)).ws.close();
  });
});

describe('limits that last past one connection', () => {
  it('keeps the chat pause across a reconnect', async () => {
    const u = await member();
    const c = await play(u.token);
    c.send({ t: 'chat', seq: 1, channel: 'global', text: 'one' });
    await until(() => c.msgs.some((m) => m.t === 'chat' && m.text === 'one'), 'first line');
    c.ws.close();
    await c.closed;
    const again = await play(u.token);
    again.send({ t: 'chat', seq: 2, channel: 'global', text: 'two' });
    await until(() => again.msgs.some((m) => m.t === 'error' && m.code === 'chat_too_fast'), 'pause');
    again.ws.close();
  });

  it('allows only so many connections from one address', async () => {
    await sleep(300);
    const all = Array.from({ length: 7 }, connect);
    await Promise.all(all.map((c) => c.open));
    expect(await all[6]!.closed).toBe(4000);
    expect(all.slice(0, 6).every((c) => c.ws.readyState === WebSocket.OPEN)).toBe(true);
    all.forEach((c) => c.ws.close());
    await Promise.all(all.map((c) => c.closed));
  });

  it('caps forum posts in an hour', async () => {
    const u = await member();
    const [thread] = await ctx.db.insert(forumThreads).values({ board: 'general', authorId: u.id, authorName: u.name, title: 'busy' }).returning();
    await ctx.db.insert(forumPosts).values(Array.from({ length: 30 }, () => ({ threadId: thread!.id, authorId: u.id, authorName: u.name, body: 'x' })));
    const r = await ctx.app.inject({ method: 'POST', url: `/forum/threads/${thread!.id}/posts`, headers: { authorization: `Bearer ${u.token}` }, payload: { body: 'one more' } });
    expect(r.statusCode).toBe(429);
  });
});

describe('accounts', () => {
  it('answers a sign-up for a taken email like any other, and tells its owner', async () => {
    const u = await member();
    const before = smtp.inbox.filter((m) => m.to === u.email).length;
    const r = await post('/auth/register', { email: u.email.toUpperCase(), password, displayName: `N${uniq()}` , over13: true});
    const fresh = await post('/auth/register', { email: `n${uniq()}@example.com`, password, displayName: `N${uniq()}` , over13: true});
    expect([r.statusCode, r.json()]).toEqual([fresh.statusCode, fresh.json()]);
    await until(() => smtp.inbox.filter((m) => m.to.toLowerCase() === u.email).length > before, 'notice');
    const rows = await ctx.db.select().from(accounts).where(sql`lower(${accounts.email}) = ${u.email}`);
    expect(rows).toHaveLength(1);
  });

  it('refuses a name that only looks different', async () => {
    const tag = uniq().replace(/[01l5]/g, 'q');
    await member(`Robin${tag}`);
    for (const name of [`R0bin${tag}`, `Robln${tag}`, `Rob1n${tag}`]) {
      const r = await post('/auth/register', { email: `n${uniq()}@example.com`, password, displayName: name , over13: true});
      expect(r.json(), name).toMatchObject({ error: 'name_taken' });
    }
  });

  it('lets the owner in from a known address while others are locked out', async () => {
    const u = await member();
    expect((await post('/auth/login', { email: u.email, password }, '10.1.1.1')).statusCode).toBe(200);
    for (let i = 0; i < 9; i++) await post('/auth/login', { email: u.email, password: 'wrong password!!' }, '10.9.9.9');
    expect((await post('/auth/login', { email: u.email, password }, '10.9.9.9')).json()).toMatchObject({ error: 'locked' });
    expect((await post('/auth/login', { email: u.email, password }, '10.1.1.1')).statusCode).toBe(200);
  });

  it('gives the same answers about an email whether or not it already has an account', async () => {
    const owner = await member();
    const probe = async (email: string, ip: string) => {
      // the one asking does not know the owner's password
      const name = `P${uniq()}`, password = 'a guess of their own';
      const made = await post('/auth/register', { email, password, displayName: name , over13: true}, ip);
      const again = await post('/auth/register', { email: `n${uniq()}@example.com`, password, displayName: name , over13: true}, ip);
      const tries: unknown[] = [];
      for (let i = 0; i < 10; i++) { const r = await post('/auth/login', { email, password }, ip); tries.push([r.statusCode, r.json()]); }
      return [made.json(), again.json(), tries];
    };
    expect(await probe(owner.email, '10.2.2.2')).toEqual(await probe(`n${uniq()}@example.com`, '10.3.3.3'));
  });

  it('answers wrong passwords for an email nobody has like any other', async () => {
    const owner = await member();
    const guess = async (email: string, ip: string) => {
      const tries: unknown[] = [];
      for (let i = 0; i < 10; i++) { const r = await post('/auth/login', { email, password: 'wrong password!!' }, ip); tries.push([r.statusCode, r.json()]); }
      return tries;
    };
    expect(await guess(owner.email, '10.4.4.4')).toEqual(await guess(`n${uniq()}@example.com`, '10.5.5.5'));
  });

  it('will not take a report against a character who has never been confirmed', async () => {
    const reporter = await member();
    const name = `U${uniq()}`;
    await post('/auth/register', { email: `n${uniq()}@example.com`, password, displayName: name , over13: true});
    const c = await play(reporter.token);
    c.send({ t: 'chat', seq: 1, channel: 'local', text: `/report ${name} rude words` });
    await until(() => c.msgs.some((m) => m.t === 'msg' && /nobody called/i.test(String(m.text))), 'refusal');
    c.ws.close();
  });
});
