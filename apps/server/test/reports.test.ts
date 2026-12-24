/** Player reports: who may send and read them, limits, duplicates, evidence, handling. */
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import WebSocket from 'ws';
import { eq, sql } from 'drizzle-orm';
import { PROTOCOL_VERSION } from '@hollowmere/shared';
import { accounts, auditLog, characters, forumPosts, forumThreads, reports } from '../src/db/schema.js';
import { CHAT_LOG_LINES, CHAT_LOG_MS, createChatLog } from '../src/forum/chat-log.js';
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
  vi.useRealTimers();
  for (const s of sockets) s.terminate();
  await ctx.app.close();
  await smtp.close();
});

const PASSWORD = 'correct horse battery';
let ip = 0;
const inject = (method: 'GET' | 'POST', path: string, token?: string, payload?: object) =>
  ctx.app.inject({ method, url: path, remoteAddress: `10.2.${(++ip >> 8) & 255}.${ip & 255}`, ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}), ...(payload ? { payload } : {}) });

async function account(role: 'player' | 'moderator' | 'admin' = 'player') {
  const tag = uniq();
  const email = `r${tag}@example.com`;
  const name = `R${tag}`;
  await inject('POST', '/auth/register', undefined, { email, password: PASSWORD, displayName: name , over13: true});
  await inject('POST', '/auth/verify-email', undefined, { token: tokenFrom(smtp.inbox.filter((m) => m.to === email).at(-1)) });
  const [a] = await ctx.db.select().from(accounts).where(sql`lower(${accounts.email}) = ${email.toLowerCase()}`);
  if (role !== 'player') await ctx.db.update(accounts).set({ role }).where(eq(accounts.id, a!.id));
  const token = (await inject('POST', '/auth/login', undefined, { email, password: PASSWORD })).json().accessToken as string;
  return { id: a!.id, name, token };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(ok: () => unknown) {
  for (let i = 0; i < 200; i++) {
    if (await ok()) return;
    await sleep(20);
  }
  throw new Error('timed out');
}
async function connect(token: string) {
  const ws = new WebSocket(url);
  sockets.push(ws);
  const msgs: { t: string; [k: string]: any }[] = [];
  let closed = false;
  ws.on('message', (d) => msgs.push(JSON.parse(d.toString())));
  ws.on('close', () => (closed = true));
  await new Promise<void>((r) => ws.on('open', () => r()));
  ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token }));
  await until(() => msgs.some((m) => m.t === 'skills' || m.t === 'kick'));
  let seq = 0;
  const say = async (text: string, channel = 'local') => {
    await sleep(720); // the chat limit
    ws.send(JSON.stringify({ t: 'chat', seq: ++seq, channel, text }));
  };
  return { ws, msgs, say, closed: () => closed };
}

/** Moves the server's clock past the report cooldown without waiting it out. */
const later = () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(Date.now() + 31_000);
};
const send = (token: string | undefined, payload: object) => inject('POST', '/reports', token, payload);
const list = async (token: string, cursor = '') => (await inject('GET', `/admin/reports${cursor ? `?cursor=${cursor}` : ''}`, token)).json();
const rowsBy = (reporterId: number) => ctx.db.select().from(reports).where(eq(reports.reporterId, reporterId)).orderBy(reports.id);

describe('sending a report', () => {
  it('needs a log-in, a verified account that is not banned, a real target who is not you, and a listed reason', async () => {
    const a = await account(), b = await account();
    expect((await send(undefined, { name: b.name, category: 'spam' })).statusCode).toBe(401);
    expect((await send('not-a-token', { name: b.name, category: 'spam' })).statusCode).toBe(401);
    expect((await send(a.token, { name: a.name, category: 'spam' })).json().message).toBe('You cannot report yourself.');
    expect((await send(a.token, { accountId: a.id, category: 'spam' })).statusCode).toBe(400);
    expect((await send(a.token, { name: 'Nobody At All', category: 'spam' })).statusCode).toBe(404);
    expect((await send(a.token, { accountId: 9_999_999, category: 'spam' })).statusCode).toBe(404);
    expect((await send(a.token, { accountId: 'x', category: 'spam' })).statusCode).toBe(404);
    for (const bad of [{}, { category: 'rude' }, { reason: 'typed words' }]) expect((await send(a.token, { name: b.name, ...bad })).statusCode).toBe(400);
    expect((await send(a.token, { name: b.name, category: 'spam', note: 'x'.repeat(201) })).statusCode).toBe(400);
    expect((await send(a.token, { name: b.name, category: 'spam', note: 42 })).statusCode).toBe(400);
    await ctx.db.update(accounts).set({ bannedUntil: new Date(Date.now() + 3_600_000) }).where(eq(accounts.id, a.id));
    expect((await send(a.token, { name: b.name, category: 'spam' })).statusCode).toBe(403);
    expect(await rowsBy(a.id)).toHaveLength(0);
  });

  it('allows one open report per player, holds a cooldown, and lets them report again once handled', async () => {
    const a = await account(), b = await account(), c = await account(), mod = await account('moderator');
    expect((await send(a.token, { accountId: b.id, category: 'harassment' })).statusCode).toBe(200);
    const again = await send(a.token, { name: b.name.toUpperCase(), category: 'spam' });
    expect(again.statusCode).toBe(409);
    expect(again.json().message).toMatch(/already reported/);
    expect((await send(a.token, { name: c.name, category: 'spam' })).statusCode).toBe(429);
    later();
    expect((await send(a.token, { name: c.name, category: 'spam' })).statusCode).toBe(200);
    const [first] = await rowsBy(a.id);
    expect((await inject('POST', `/admin/reports/${first!.id}/handle`, mod.token)).statusCode).toBe(200);
    later();
    expect((await send(a.token, { name: b.name, category: 'abuse' })).statusCode).toBe(200);
  });

  it('lets only one of two simultaneous reports through', async () => {
    const a = await account(), b = await account(), c = await account();
    const same = await Promise.all([send(a.token, { name: b.name, category: 'spam' }), send(a.token, { name: b.name, category: 'spam' })]);
    expect(same.map((r) => r.statusCode).filter((s) => s === 200)).toHaveLength(1);
    later();
    const two = await Promise.all([send(a.token, { name: c.name, category: 'spam' }), send(a.token, { name: 'R-none', category: 'spam' })]);
    expect(two.map((r) => r.statusCode).sort()).toEqual([200, 404]);
    expect(await rowsBy(a.id)).toHaveLength(2);
  });

  it('counts each forum post separately, refuses your own, and shares the cooldown', async () => {
    const a = await account(), b = await account();
    const [t] = await ctx.db.insert(forumThreads).values({ board: 'help', authorId: b.id, authorName: b.name, title: 'thread' }).returning();
    const [one, two, mine] = await ctx.db.insert(forumPosts).values([b, b, a].map((who, i) => ({ threadId: t!.id, authorId: who.id, authorName: who.name, body: `words ${i}` }))).returning();
    const post = (id: number) => inject('POST', `/forum/posts/${id}/report`, a.token, { category: 'hate', note: 'see this' });
    expect((await post(mine!.id)).statusCode).toBe(400);
    expect((await post(one!.id)).statusCode).toBe(200);
    expect((await post(one!.id)).statusCode).toBe(409);
    expect((await post(two!.id)).statusCode).toBe(429);
    expect((await send(a.token, { name: b.name, category: 'spam' })).statusCode).toBe(429);
    later();
    expect((await post(two!.id)).statusCode).toBe(200);
    later();
    expect((await send(a.token, { name: b.name, category: 'spam' })).statusCode).toBe(200);
    expect((await rowsBy(a.id))[0]).toMatchObject({ kind: 'post', postId: one!.id, excerpt: 'words 0', category: 'hate', reason: 'Hate speech', note: 'see this', targetId: b.id });
  });

  it('keeps markup as plain text and strips control characters', async () => {
    const a = await account(), b = await account();
    expect((await send(a.token, { name: b.name, category: 'other', note: '  <img src=x onerror=alert(1)>\n\u0000"\u202e  ' })).statusCode).toBe(200);
    expect((await rowsBy(a.id))[0]!.note).toBe('<img src=x onerror=alert(1)> "');
  });
});

describe('evidence', () => {
  it('is taken from what the server delivered, never from the client, for buttons and /report alike', async () => {
    later();
    vi.useRealTimers();
    const a = await account(), b = await account(), c = await account();
    const cb = await connect(b.token);
    await cb.say('first <b>line</b>');
    await cb.say('second line', 'global');
    await cb.say('/report nobody-here words'); // a command, not said aloud
    await until(() => cb.msgs.some((m) => m.t === 'msg' && /nobody called/.test(m.text)));
    await sleep(50);
    expect((await send(a.token, { name: b.name, category: 'abuse', evidence: [{ text: 'forged' }], excerpt: 'forged' })).statusCode).toBe(200);
    const [row] = await rowsBy(a.id);
    expect(row!.evidence!.map((l) => [l.channel, l.text])).toEqual([['local', 'first <b>line</b>'], ['global', 'second line']]);
    expect(row!.excerpt).toBeNull();
    const cc = await connect(c.token);
    await cc.say(`/report ${b.name} shouting by the well`);
    await until(() => cc.msgs.some((m) => m.t === 'msg' && /passed to/.test(m.text)));
    expect((await rowsBy(c.id))[0]).toMatchObject({ kind: 'player', reason: 'shouting by the well', category: null });
    expect((await rowsBy(c.id))[0]!.evidence).toHaveLength(2);
    await cc.say(`/report ${b.name} shouting again`);
    await until(() => cc.msgs.some((m) => m.t === 'msg' && /already reported/.test(m.text)));
    expect(cb.msgs.some((m) => m.t === 'msg' && /report(ed)? (about )?you/i.test(m.text))).toBe(false);
    cb.ws.close();
    cc.ws.close();
  });

  it('holds ten lines for fifteen minutes and then forgets the player', () => {
    let now = 1_000_000;
    const log = createChatLog(() => now);
    for (let i = 0; i < 14; i++) log.record(1, 'local', `line ${i}`);
    expect(log.recent(1)).toHaveLength(CHAT_LOG_LINES);
    expect(log.recent(1)[0]!.text).toBe('line 4');
    now += CHAT_LOG_MS + 1;
    expect(log.recent(1)).toEqual([]);
    log.record(2, 'global', 'hello');
    expect(log.size()).toBe(1);
  });
});

describe('staff', () => {
  it('only moderators and admins reach the list, the count, handling and kicking', async () => {
    const p = await account(), mod = await account('moderator');
    for (const [m, path] of [['GET', '/admin/reports'], ['GET', '/admin/reports/count'], ['POST', '/admin/reports/1/handle'], ['POST', '/admin/kick']] as const) {
      expect((await inject(m, path, undefined, m === 'POST' ? { accountId: mod.id } : undefined)).statusCode).toBe(401);
      expect((await inject(m, path, p.token, m === 'POST' ? { accountId: mod.id } : undefined)).statusCode).toBe(403);
    }
    await ctx.db.update(accounts).set({ bannedUntil: new Date(Date.now() + 3_600_000) }).where(eq(accounts.id, mod.id));
    expect((await inject('GET', '/admin/reports', mod.token)).statusCode).toBe(401);
  });

  it('lists open first and newest first, pages through both, and records who handled what', async () => {
    await ctx.db.delete(reports);
    const a = await account(), b = await account(), mod = await account('moderator'), admin = await account('admin');
    const rows = await ctx.db.insert(reports).values(Array.from({ length: 70 }, (_, i) => ({
      kind: 'player' as const, reporterId: a.id, targetId: b.id, targetName: b.name, reason: `r${i}`,
      ...(i % 2 ? { handledAt: new Date(), handledBy: mod.id, handledByName: mod.name } : {}),
    }))).returning({ id: reports.id });
    const seen: any[] = [];
    let cursor = '';
    for (let i = 0; i < 5; i++) {
      const page = await list(mod.token, cursor);
      expect(page.open).toBe(35);
      seen.push(...page.reports);
      if (!page.more) break;
      cursor = page.next;
    }
    expect(new Set(seen.map((r) => r.id)).size).toBe(70);
    const open = rows.filter((_, i) => i % 2 === 0).map((r) => r.id).reverse();
    const done = rows.filter((_, i) => i % 2 === 1).map((r) => r.id).reverse();
    expect(seen.map((r) => r.id)).toEqual([...open, ...done]);
    expect(seen[0]).toMatchObject({ reporterName: a.name, targetName: b.name, outranked: true, online: false, banned: false, handledAt: null });
    expect((await inject('POST', `/admin/reports/${open[0]}/handle`, mod.token)).statusCode).toBe(200);
    const twice = await inject('POST', `/admin/reports/${open[0]}/handle`, admin.token);
    expect(twice.statusCode).toBe(409);
    expect(twice.json().message).toContain(mod.name);
    expect((await inject('POST', '/admin/reports/999999/handle', mod.token)).statusCode).toBe(404);
    const [h] = await ctx.db.select().from(reports).where(eq(reports.id, open[0]!));
    expect(h).toMatchObject({ handledBy: mod.id, handledByName: mod.name });
    expect(h!.handledAt).toBeInstanceOf(Date);
    const log = await ctx.db.select().from(auditLog).where(eq(auditLog.actorAccountId, mod.id));
    expect(log.map((l) => l.action)).toContain('admin.report.handle');
    expect((await inject('GET', '/admin/reports/count', mod.token)).json()).toEqual({ open: 34 });
    // exactly one page of open reports: the next page is the handled ones
    await ctx.db.update(reports).set({ handledAt: new Date() }).where(sql`${reports.id} in (${sql.join(open.slice(0, 5), sql`, `)})`);
    const p1 = await list(mod.token);
    const p2 = await list(mod.token, p1.next);
    expect(p1.reports).toHaveLength(30);
    expect(p1.reports.every((r: any) => !r.handledAt)).toBe(true);
    expect(p2.reports.every((r: any) => r.handledAt)).toBe(true);
    // the handler's account going away leaves the report readable
    await ctx.db.delete(accounts).where(eq(accounts.id, mod.id));
    expect((await list(admin.token)).reports).toHaveLength(30);
  });

  it('hides reports about a moderator from that moderator, and offers no ban over an equal', async () => {
    later();
    await ctx.db.delete(reports);
    const a = await account(), mod = await account('moderator'), other = await account('moderator'), admin = await account('admin');
    expect((await send(a.token, { name: mod.name, category: 'abuse' })).statusCode).toBe(200);
    expect((await list(mod.token)).reports).toHaveLength(0);
    expect((await list(mod.token)).open).toBe(0);
    const theirs = (await list(other.token)).reports[0];
    expect(theirs.outranked).toBe(false);
    expect((await inject('POST', `/admin/reports/${theirs.id}/handle`, mod.token)).statusCode).toBe(404);
    expect((await list(admin.token)).reports[0].outranked).toBe(true);
    expect((await inject('POST', '/admin/kick', other.token, { accountId: mod.id })).statusCode).toBe(403);
  });

  it('kicks, deletes the post and bans from a report, all audited, and the list survives', async () => {
    later();
    await ctx.db.delete(reports);
    const a = await account(), b = await account(), mod = await account('moderator');
    const [t] = await ctx.db.insert(forumThreads).values({ board: 'help', authorId: b.id, authorName: b.name, title: 'thread' }).returning();
    const [p] = await ctx.db.insert(forumPosts).values({ threadId: t!.id, authorId: b.id, authorName: b.name, body: 'nasty' }).returning();
    expect((await inject('POST', `/forum/posts/${p!.id}/report`, a.token, { category: 'abuse' })).statusCode).toBe(200);
    vi.useRealTimers();
    expect((await inject('POST', '/admin/kick', mod.token, { accountId: b.id })).statusCode).toBe(409);
    const cb = await connect(b.token);
    expect((await list(mod.token)).reports[0]).toMatchObject({ online: true, postExists: true, threadId: t!.id });
    expect((await inject('POST', '/admin/kick', mod.token, { accountId: b.id })).statusCode).toBe(200);
    await until(() => cb.closed());
    expect((await inject('POST', `/admin/forum/posts/${p!.id}/delete`, mod.token)).statusCode).toBe(200);
    expect((await inject('POST', '/admin/ban', mod.token, { accountId: b.id, hours: 24 })).statusCode).toBe(200);
    expect((await list(mod.token)).reports[0]).toMatchObject({ banned: true, postExists: false, excerpt: 'nasty', targetName: b.name });
    const actions = (await ctx.db.select().from(auditLog).where(eq(auditLog.actorAccountId, mod.id))).map((r) => r.action);
    expect(actions).toEqual(expect.arrayContaining(['staff.kick', 'admin.forum.delete_post', 'admin.ban']));
    await ctx.db.delete(characters).where(eq(characters.accountId, a.id));
    expect((await list(mod.token)).reports[0]).toMatchObject({ reporterName: 'Unknown' });
  });
});
