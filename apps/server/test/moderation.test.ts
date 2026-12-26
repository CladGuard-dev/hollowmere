import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { WebSocket } from 'ws';
import { PROTOCOL_VERSION } from '@hollowmere/shared';
import { accounts, characters, itemSlots, reports } from '../src/db/schema.js';
import { cleanUp } from '../src/ops/cleanup.js';
import { makeApp, startSmtp, tokenFrom, uniq } from './helpers.js';

let smtp: Awaited<ReturnType<typeof startSmtp>>;
let ctx: Awaited<ReturnType<typeof makeApp>>;
let origin = '';

beforeAll(async () => {
  smtp = await startSmtp();
  ctx = await makeApp(smtp.url, { LOGIN_RATE_LIMIT: '100' });
  await ctx.app.listen({ port: 0, host: '127.0.0.1' });
  origin = `127.0.0.1:${(ctx.app.server.address() as { port: number }).port}`;
});
afterAll(async () => {
  await ctx.app.close();
  await smtp.close();
});

async function person(role: 'player' | 'moderator' | 'admin' = 'player') {
  const id = uniq();
  const email = `m${id}@example.com`, password = 'correct horse battery', name = `M${id}`;
  expect((await ctx.app.inject({ method: 'POST', url: '/auth/register', payload: { email, password, displayName: name, over13: true } })).statusCode).toBe(201);
  const mail = smtp.inbox.filter((m) => m.to === email).at(-1);
  await ctx.app.inject({ method: 'POST', url: '/auth/verify-email', payload: { token: tokenFrom(mail) } });
  const [a] = await ctx.db.select().from(accounts).where(sql`lower(${accounts.email}) = ${email}`);
  if (role !== 'player') await ctx.db.update(accounts).set({ role }).where(eq(accounts.id, a!.id));
  const login = await ctx.app.inject({ method: 'POST', url: '/auth/login', payload: { email, password } });
  const token = (login.json() as { accessToken: string }).accessToken;
  const [c] = await ctx.db.select().from(characters).where(eq(characters.accountId, a!.id));
  return { id: a!.id, characterId: c!.id, name, email, token };
}
type Person = Awaited<ReturnType<typeof person>>;
const get = (who: Person, url: string) => ctx.app.inject({ method: 'GET', url, headers: { authorization: `Bearer ${who.token}` } });
const post = (who: Person, url: string, payload: object = {}) => ctx.app.inject({ method: 'POST', url, headers: { authorization: `Bearer ${who.token}` }, payload });

async function play(who: Person) {
  const ws = new WebSocket(`ws://${origin}/ws`, { headers: { origin: 'http://localhost:5173' } });
  const got: { t: string; [k: string]: unknown }[] = [];
  ws.on('message', (m) => got.push(JSON.parse(String(m))));
  await new Promise((r) => ws.once('open', r));
  ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token: who.token }));
  await until(() => got.some((p) => p.t === 'welcome') && ctx.gameplay.data.has(who.id));
  let seq = 0;
  const say = (text: string) => ws.send(JSON.stringify({ t: 'chat', seq: ++seq, channel: 'local', text }));
  const told = (part: string) => until(() => got.some((p) => p.t === 'msg' && String(p.text).includes(part)));
  return { ws, got, say, told };
}
async function until(ok: () => boolean) {
  for (let i = 0; i < 300 && !ok(); i++) await new Promise((r) => setTimeout(r, 20));
  expect(ok()).toBe(true);
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const history = async (boss: Person, who: Person) => ((await get(boss, `/admin/players/${who.id}`)).json().history as { text: string }[]).map((h) => h.text);

describe('moderating', () => {
  it('warns now or at the next visit, and only downwards', async () => {
    const boss = await person('admin'), mod = await person('moderator'), who = await person();
    expect((await post(who, '/admin/warn', { accountId: mod.id, text: 'x' })).statusCode).toBe(403);
    expect((await post(mod, '/admin/warn', { accountId: boss.id, text: 'x' })).statusCode).toBe(403);
    expect((await post(mod, '/admin/warn', { accountId: who.id, text: 'Be kind' })).json()).toEqual({ ok: true, seen: false });
    const first = await play(who);
    await first.told('A warning from the Wyrdmere team: Be kind');
    first.got.length = 0;
    expect((await post(mod, '/admin/warn', { accountId: who.id, text: 'Again' })).json().seen).toBe(true);
    await first.told('Again');
    first.ws.close();
    expect(await history(boss, who)).toEqual(['Warned: Again', 'Warned: Be kind']);
  });

  it('stops a muted player chatting and posting, and lets them again', async () => {
    const boss = await person('admin'), who = await person(), other = await person();
    const a = await play(who), b = await play(other);
    expect((await post(boss, '/admin/mute', { accountId: who.id, hours: 1 })).statusCode).toBe(200);
    await a.told('Staff have muted you until');
    a.got.length = 0;
    a.say('can you hear me');
    await a.told('Staff have muted you until');
    const forum = await post(who, '/forum/threads', { board: 'general', title: 'Hello all', body: 'hi' });
    expect(forum.statusCode).toBe(403);
    expect((await get(boss, `/admin/players/${who.id}`)).json().mutedUntil).toBeTruthy();
    expect((await post(boss, '/admin/mute', { accountId: who.id, hours: 0 })).statusCode).toBe(200);
    await wait(800);
    a.say('back again');
    await until(() => a.got.some((p) => p.t === 'chat' && p.text === 'back again'));
    const chat = (await get(boss, '/admin/chat')).json();
    expect(chat.lines.map((l: { text: string }) => l.text)).toContain('back again');
    expect(chat.lines.map((l: { text: string }) => l.text)).not.toContain('can you hear me');
    a.ws.close(); b.ws.close();
  });

  it('blocks words, whole words only, and slows players but not staff', async () => {
    const mod = await person('moderator'), who = await person();
    expect((await post(mod, '/admin/chat/rules', { words: ['Silly', 'ass'], slowSeconds: 30 })).statusCode).toBe(200);
    const a = await play(who), m = await play(mod);
    a.say('you s1lly goose');
    await a.told('a word that is not allowed');
    a.say('let me pass');
    await until(() => a.got.some((p) => p.t === 'chat' && p.text === 'let me pass'));
    await wait(800);
    a.say('and again');
    await a.told('Slow mode is on');
    m.say('one');
    await until(() => m.got.some((p) => p.text === 'one'));
    await wait(800);
    m.say('two');
    await until(() => m.got.some((p) => p.text === 'two'));
    expect((await get(mod, '/admin/chat')).json()).toMatchObject({ words: ['ass', 'silly'], slowSeconds: 30 });
    // the same words are kept out of character names, new or renamed
    const boss = await person('admin');
    for (const name of ['Silly Sam', 'big_s1lly', 'SillyBoy']) {
      expect((await post(boss, '/admin/rename', { accountId: who.id, name })).statusCode, name).toBe(409);
      expect((await ctx.app.inject({ method: 'POST', url: '/auth/register', payload: { email: `b${uniq()}@example.com`, password: 'correct horse battery', displayName: name, over13: true } })).statusCode, name).toBe(409);
    }
    await post(mod, '/admin/chat/rules', { words: [], slowSeconds: 0 });
    a.ws.close(); m.ws.close();
  });

  it('renames, keeps the old name from being reused, and says so when they return', async () => {
    const boss = await person('admin'), who = await person(), other = await person();
    expect((await post(boss, '/admin/rename', { accountId: who.id, name: other.name })).statusCode).toBe(409);
    expect((await post(boss, '/admin/rename', { accountId: who.id, name: 'Admin' })).statusCode).toBe(409);
    expect((await post(boss, '/admin/rename', { accountId: who.id, name: 'x' })).statusCode).toBe(400);
    const name = `N${uniq()}`.slice(0, 12);
    expect((await post(boss, '/admin/rename', { accountId: who.id, name })).statusCode).toBe(200);
    const [c] = await ctx.db.select().from(characters).where(eq(characters.id, who.characterId));
    expect(c!.name).toBe(name);
    const a = await play(who);
    expect(a.got.find((p) => p.t === 'welcome')!.name).toBe(name);
    await a.told(`name to ${name}`);
    a.ws.close();
    const again = await ctx.app.inject({ method: 'POST', url: '/auth/register', payload: { email: `z${uniq()}@example.com`, password: 'correct horse battery', displayName: who.name, over13: true } });
    expect(again.statusCode).toBe(409);
  });

  it('takes items from anywhere, only if they have them, and remembers how to give them back', async () => {
    const boss = await person('admin'), mod = await person('moderator'), who = await person();
    await ctx.db.insert(itemSlots).values({ characterId: who.characterId, container: 'bank', slot: 0, itemKey: 'coins', qty: 100 });
    const have = ((await get(boss, `/admin/players/${who.id}`)).json().items as { key: string; qty: number }[]).find((i) => i.key === 'coins')!.qty;
    expect((await get(mod, `/admin/players/${who.id}`)).json().items).toBeUndefined();
    expect((await post(mod, '/admin/take', { accountId: who.id, item: 'coins', qty: 1 })).statusCode).toBe(403);
    expect((await post(boss, '/admin/take', { accountId: who.id, item: 'coins', qty: have + 1 })).statusCode).toBe(409);
    expect((await post(boss, '/admin/take', { accountId: who.id, item: 'coins', qty: have - 10 })).statusCode).toBe(200);
    const after = (await get(boss, `/admin/players/${who.id}`)).json();
    expect(after.items.find((i: { key: string }) => i.key === 'coins').qty).toBe(10);
    expect(after.history[0]).toMatchObject({ undo: { item: 'coins', qty: have - 10 } });
    const a = await play(who);
    expect((await post(boss, '/admin/take', { accountId: who.id, item: 'coins', qty: 10 })).statusCode).toBe(200);
    await a.told('Staff took 10');
    a.ws.close();
  });

  it('moves people: to staff, staff to them, and home even when away', async () => {
    const boss = await person('admin'), who = await person();
    const spawn = ctx.world.spawn;
    await ctx.db.update(characters).set({ x: spawn.x + 30, y: spawn.y + 30 }).where(eq(characters.id, who.characterId));
    expect((await post(boss, '/admin/move', { accountId: who.id, to: 'home' })).statusCode).toBe(200);
    const [c] = await ctx.db.select().from(characters).where(eq(characters.id, who.characterId));
    expect([c!.x, c!.y]).toEqual([spawn.x, spawn.y]);
    expect((await post(boss, '/admin/move', { accountId: who.id, to: 'me' })).statusCode).toBe(409);
    const a = await play(who), s = await play(boss);
    ctx.engine.teleport(boss.id, spawn.x, spawn.y);
    expect((await post(boss, '/admin/move', { accountId: who.id, to: 'me' })).statusCode).toBe(200);
    const me = ctx.engine.players.get(boss.id)!, them = ctx.engine.players.get(who.id)!;
    expect([them.x, them.y]).toEqual([me.x, me.y]);
    await a.told('moved you');
    expect((await post(boss, '/admin/move', { accountId: who.id, to: 'them' })).statusCode).toBe(200);
    a.ws.close(); s.ws.close();
  });

  it('locks threads, lets the owner name moderators, and keeps a record only the owner reads', async () => {
    const boss = await person('admin'), mod = await person('moderator'), who = await person();
    const made = await post(who, '/forum/threads', { board: 'general', title: 'A thread', body: 'first' });
    const id = (made.json() as { id: number }).id;
    expect((await post(mod, '/admin/threads/lock', { threadId: id, locked: true })).statusCode).toBe(200);
    expect((await post(who, `/forum/threads/${id}/posts`, { body: 'more' })).statusCode).toBe(403);
    expect((await get(mod, '/admin/threads')).json().threads.find((t: { id: number }) => t.id === id).locked).toBe(true);
    expect((await post(mod, '/admin/role', { accountId: who.id, role: 'moderator' })).statusCode).toBe(403);
    expect((await post(boss, '/admin/role', { accountId: boss.id, role: 'player' })).statusCode).toBe(403);
    expect((await post(boss, '/admin/role', { accountId: who.id, role: 'moderator' })).statusCode).toBe(200);
    expect((await get(mod, '/admin/log')).statusCode).toBe(403);
    const log = (await get(boss, '/admin/log')).json();
    expect(log.entries[0]).toMatchObject({ by: boss.name, text: 'Role changed to moderator' });
    expect(log.entries.map((e: { text: string }) => e.text)).toContain('Locked thread: A thread');
  });

  it('deletes reports after twelve months and no sooner', async () => {
    const a = await person(), b = await person();
    await ctx.db.insert(reports).values([
      { kind: 'player', reporterId: a.id, targetId: b.id, targetName: b.name, reason: 'old', createdAt: new Date(Date.now() - 370 * 86_400_000) },
      { kind: 'player', reporterId: a.id, targetId: b.id, targetName: b.name, reason: 'recent', createdAt: new Date(Date.now() - 360 * 86_400_000) },
    ]);
    await cleanUp(ctx.db);
    expect((await ctx.db.select().from(reports).where(eq(reports.targetId, b.id))).map((r) => r.reason)).toEqual(['recent']);
    // the daily report counts open reports across the whole test database
    await ctx.db.delete(reports).where(eq(reports.targetId, b.id));
  });
});

describe('staff badges', () => {
  it('are put on by the server, follow a change of role, and cannot be typed', async () => {
    const boss = await person('admin'), who = await person();
    const a = await play(boss), b = await play(who);
    const badge = (of: typeof a, id: number) => of.got.filter((p) => p.t === 'staff' && p.id === id).at(-1)?.role;
    ctx.engine.step(); // the clock is not running in tests: one tick brings them into view
    await until(() => badge(b, boss.id) === 'admin');
    a.say('hello there');
    await until(() => b.got.some((p) => p.t === 'chat' && p.from === boss.name && p.staff === 'admin'));
    await wait(800);
    b.say('Admin: give me your coins');
    await b.told('looks like a message from staff');
    b.say('is a mod about?');
    await until(() => a.got.some((p) => p.t === 'chat' && p.from === who.name && p.staff === undefined));
    expect((await post(boss, '/admin/role', { accountId: who.id, role: 'moderator' })).statusCode).toBe(200);
    await until(() => badge(a, who.id) === 'moderator' && badge(b, who.id) === 'moderator');
    expect((await post(boss, '/admin/role', { accountId: who.id, role: 'player' })).statusCode).toBe(200);
    await until(() => badge(a, who.id) === null);
    a.ws.close(); b.ws.close();
  });

  it('show on the forum, and old look-alike names are listed for the admin only', async () => {
    const boss = await person('admin'), mod = await person('moderator'), old = await person();
    await ctx.db.update(accounts).set({ displayName: 'Admin Bob' }).where(eq(accounts.id, old.id));
    const made = (await post(boss, '/forum/threads', { board: 'general', title: 'Badge thread', body: 'hello' })).json() as { id: number };
    const thread = (await get(old, `/forum/threads/${made.id}`)).json();
    expect(thread.thread.staff).toBe('admin');
    expect(thread.posts[0].staff).toBe('admin');
    expect((await get(boss, '/admin/overview')).json().lookalikes).toContainEqual({ accountId: old.id, name: 'Admin Bob' });
    expect((await get(mod, '/admin/overview')).json().lookalikes).toBeUndefined();
  });
});
