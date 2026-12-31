/** Kinship Ledger, Ward List and Missives: who can see whom, who may write to whom, and what a report carries. */
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import WebSocket from 'ws';
import { eq, sql } from 'drizzle-orm';
import { PROTOCOL_VERSION, WANDERER_ID_BASE, WANDERERS, KIN_MAX, WARD_MAX } from '@hollowmere/shared';
import { accounts, reports, socialLinks } from '../src/db/schema.js';
import { makeApp, startSmtp, tokenFrom, uniq } from './helpers.js';

let smtp: Awaited<ReturnType<typeof startSmtp>>;
let ctx: Awaited<ReturnType<typeof makeApp>>;
let url = '';
const sockets: WebSocket[] = [];
beforeAll(async () => {
  smtp = await startSmtp();
  ctx = await makeApp(smtp.url, { LOGIN_RATE_LIMIT: '1000', WS_MAX_PER_IP: '100' });
  await ctx.app.listen({ port: 0, host: '127.0.0.1' });
  ctx.engine.start();
  url = `ws://127.0.0.1:${(ctx.app.server.address() as AddressInfo).port}/ws`;
});
afterAll(async () => {
  vi.useRealTimers();
  for (const s of sockets) s.terminate();
  await ctx.app.close();
  await smtp.close();
});

let ip = 0;
const inject = (method: 'GET' | 'POST', path: string, token?: string, payload?: object) =>
  ctx.app.inject({ method, url: path, remoteAddress: `10.3.${(++ip >> 8) & 255}.${ip & 255}`, ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}), ...(payload ? { payload } : {}) });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(ok: () => T): Promise<NonNullable<T>> {
  for (let i = 0; i < 200; i++) {
    const v = await ok();
    if (v) return v as NonNullable<T>;
    await sleep(20);
  }
  throw new Error('timed out');
}
/** Long enough for the server to have done nothing it was going to do. */
const settle = () => sleep(250);

async function account(role: 'player' | 'moderator' = 'player', name = `S${uniq()}`) {
  const email = `s${uniq()}@example.com`, password = 'correct horse battery';
  await inject('POST', '/auth/register', undefined, { email, password, displayName: name, over13: true });
  await inject('POST', '/auth/verify-email', undefined, { token: tokenFrom(smtp.inbox.filter((m) => m.to === email).at(-1)) });
  const [a] = await ctx.db.select().from(accounts).where(sql`lower(${accounts.email}) = ${email.toLowerCase()}`);
  if (role !== 'player') await ctx.db.update(accounts).set({ role }).where(eq(accounts.id, a!.id));
  const token = (await inject('POST', '/auth/login', undefined, { email, password })).json().accessToken as string;
  return { id: a!.id, name, token };
}
type Account = Awaited<ReturnType<typeof account>>;

async function join(a: Account) {
  const ws = new WebSocket(url);
  sockets.push(ws);
  const msgs: { t: string; [k: string]: any }[] = [];
  ws.on('message', (d) => msgs.push(JSON.parse(d.toString())));
  await new Promise<void>((r) => ws.on('open', () => r()));
  ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token: a.token }));
  await until(() => msgs.some((m) => m.t === 'social' || m.t === 'kick'));
  let seq = 0;
  const social = async (body: object) => {
    ws.send(JSON.stringify({ t: 'social', seq: ++seq, ...body }));
    await ctx.gameplay.social!.idle();
    await settle();
  };
  const ledger = () => msgs.filter((m) => m.t === 'social').at(-1)!;
  const open = async () => { await sleep(1_050); await social({ a: 'open' }); return ledger(); };
  const missives = () => msgs.filter((m) => m.t === 'missive').map((m) => m.m);
  const lines = () => msgs.filter((m) => m.t === 'msg').map((m) => m.text as string);
  const chats = () => msgs.filter((m) => m.t === 'chat').map((m) => m.text as string);
  const send = (body: object) => ws.send(JSON.stringify({ seq: ++seq, ...body }));
  const leave = async () => { ws.close(); await until(() => !ctx.engine.players.has(a.id)); await ctx.gameplay.social!.idle(); };
  return { ...a, ws, msgs, social, ledger, open, missives, lines, chats, send, leave };
}
type Joined = Awaited<ReturnType<typeof join>>;
/** Each adds the other, which is what it takes to send Missives. */
async function befriend(a: Joined, b: Joined) {
  await a.social({ a: 'add', id: b.id });
  await b.social({ a: 'add', id: a.id });
}
const BOTH = /both need to add each other/;

describe('the Kinship Ledger', () => {
  it('adds by name in any case, keeps it over a relog, shows where they are, and removes', async () => {
    const a = await join(await account()), b = await join(await account());
    await a.social({ a: 'add', name: b.name.toUpperCase() });
    let [f] = a.ledger().state.friends;
    expect(f).toMatchObject({ targetAccountId: String(b.id), displayName: b.name, status: 'ONLINE', realmLabel: 'Realm 1', isMutual: false });
    expect(f.activityLabel).toBeTruthy();
    await b.social({ a: 'add', id: a.id });
    expect((await a.open()).state.friends[0].isMutual).toBe(true);
    await a.social({ a: 'add', name: b.name });
    expect(a.lines().at(-1)).toMatch(/already/);
    await b.leave();
    [f] = (await a.open()).state.friends;
    expect(f.status).toBe('OFFLINE');
    expect(f.lastSeenAtMs).toBeGreaterThan(Date.now() - 60_000);
    expect(f.activityLabel).toBeUndefined();
    await a.leave();
    const again = await join(a);
    expect(again.ledger().state.friends).toHaveLength(1);
    await again.social({ a: 'remove', id: b.id });
    expect(again.ledger().state.friends).toHaveLength(0);
  });

  it('refuses yourself, nobody, wanderers, and more than the limit', async () => {
    const a = await join(await account());
    await a.social({ a: 'add', name: a.name });
    expect(a.lines().at(-1)).toBe('That is you.');
    await a.social({ a: 'add', name: 'Nobody At All' });
    expect(a.lines().at(-1)).toMatch(/nobody called/);
    for (const body of [{ a: 'add', name: WANDERERS[0]!.username }, { a: 'add', id: WANDERER_ID_BASE }, { a: 'send', id: WANDERER_ID_BASE, text: 'hello' }, { a: 'ward', id: WANDERER_ID_BASE }]) {
      await a.social(body);
      expect(a.lines().at(-1)).toMatch(/Wanderers keep no ledger/);
    }
    expect(a.missives()).toHaveLength(0);
    const b = await account(), c = await account(), others = [];
    await a.leave();
    for (let i = 0; i < KIN_MAX; i++) others.push(await ctx.db.insert(accounts).values({ email: `bulk${uniq()}@example.com`, passwordHash: 'x', displayName: `Bulk${uniq()}` }).returning({ id: accounts.id }));
    await ctx.db.insert(socialLinks).values(others.map((o) => ({ accountId: a.id, targetId: o[0]!.id, kind: 'kin' as const })));
    const again = await join(a);
    await again.social({ a: 'add', name: b.name });
    expect(again.lines().at(-1)).toMatch(/full \(200\)/);
    await again.leave();
    await ctx.db.update(socialLinks).set({ kind: 'ward' }).where(eq(socialLinks.accountId, a.id));
    const third = await join(a);
    expect(WARD_MAX).toBe(100);
    await third.social({ a: 'ward', name: c.name });
    expect(third.lines().at(-1)).toMatch(/Ward List is full/);
  }, 60_000);

  it('hides the Deepwild depth unless they share it with their kin', async () => {
    const a = await join(await account()), b = await join(await account());
    await a.social({ a: 'add', id: b.id });
    const world = ctx.engine.world;
    let at: [number, number] | undefined;
    for (let y = world.data.deepwildY - 3; y > 0 && !at; y--) for (let x = 100; x < 2000 && !at; x += 7) if (world.passable(x, y)) at = [x, y];
    ctx.engine.teleport(b.id, at![0], at![1]);
    expect((await a.open()).state.friends[0]).toMatchObject({ zone: 'deepwild', activityLabel: 'The Deepwild' });
    await b.social({ a: 'set', shareLocation: true });
    expect((await a.open()).state.friends[0].activityLabel).toBe('The Deepwild'); // a is not yet on b's ledger
    await b.social({ a: 'add', id: a.id });
    expect((await a.open()).state.friends[0].activityLabel).toMatch(/^The Deepwild, Depth \d$/);
  });
});

describe('privacy', () => {
  it('KIN_ONLY and VEILED look exactly like being offline, to the ledger and to the sender', async () => {
    const a = await join(await account()), b = await join(await account()), gone = await join(await account());
    await befriend(a, gone);
    await gone.leave();
    await a.social({ a: 'add', id: b.id });
    await a.social({ a: 'send', id: gone.id, text: 'are you there' });
    const offline = a.lines().at(-1)!.replace(gone.name, 'X');
    expect(offline).toBe('X cannot be reached just now.');

    await b.social({ a: 'set', privacy: 'KIN_ONLY' });
    let [f] = (await a.open()).state.friends.filter((x: any) => x.targetAccountId === String(b.id));
    expect(f.status).toBe('OFFLINE');
    expect(f.realmLabel).toBeUndefined();
    expect(f.activityLabel).toBeUndefined();
    await a.social({ a: 'send', id: b.id, text: 'one' });
    expect(a.lines().at(-1)).toMatch(BOTH);
    await b.social({ a: 'add', id: a.id });
    [f] = (await a.open()).state.friends.filter((x: any) => x.targetAccountId === String(b.id));
    expect(f.status).toBe('ONLINE');
    await a.social({ a: 'send', id: b.id, text: 'two' });
    expect(b.missives().map((m) => m.body)).toEqual(['two']);

    await b.social({ a: 'set', privacy: 'VEILED' });
    [f] = (await a.open()).state.friends.filter((x: any) => x.targetAccountId === String(b.id));
    expect(f.status).toBe('OFFLINE');
    const said = b.lines().length;
    await a.social({ a: 'send', id: b.id, text: 'three' });
    expect(a.lines().at(-1)!.replace(b.name, 'X')).toBe(offline);
    expect(b.missives()).toHaveLength(1);
    expect(b.lines()).toHaveLength(said); // not a word to the veiled one
    // the veiled may write, and is told the answer will not arrive
    await b.social({ a: 'send', id: a.id, text: 'hush' });
    expect(a.missives().at(-1)!.body).toBe('hush');
    expect(b.lines().at(-1)).toMatch(/Veiled/);
  });
});

describe('the Ward List', () => {
  it('stops public chat, Missives and trade offers, without telling the warded', async () => {
    const a = await join(await account()), b = await join(await account());
    await befriend(a, b);
    await a.social({ a: 'ward', name: b.name });
    expect(a.ledger().state.friends).toHaveLength(0);
    expect(a.ledger().state.wardListIds).toEqual([String(b.id)]);
    b.send({ t: 'chat', channel: 'global', text: 'can you hear me' });
    await until(() => b.chats().includes('can you hear me'));
    await settle();
    expect(a.chats()).not.toContain('can you hear me');
    await b.social({ a: 'send', id: a.id, text: 'psst' });
    expect(a.missives()).toHaveLength(0);
    expect(b.lines().at(-1)).toMatch(BOTH); // no different from never having been added
    const p = ctx.engine.players.get(a.id)!;
    ctx.engine.teleport(b.id, p.x, p.y);
    b.send({ t: 'trade', action: 'request', target: a.id });
    await until(() => b.lines().some((l) => /ask .* to trade/.test(l)));
    await settle();
    expect(a.msgs.some((m) => m.t === 'trade')).toBe(false);
    await a.social({ a: 'unward', id: b.id });
    await a.social({ a: 'add', id: b.id });
    await b.social({ a: 'send', id: a.id, text: 'now?' });
    expect(a.missives().map((m) => m.body)).toEqual(['now?']);
  });

  it('cannot take staff', async () => {
    const a = await join(await account()), mod = await account('moderator');
    await a.social({ a: 'ward', id: mod.id });
    expect(a.lines().at(-1)).toMatch(/staff cannot be warded/);
  });
});

describe('Missives', () => {
  it('pass only between two who have each added the other, and stop when either removes', async () => {
    const a = await join(await account()), b = await join(await account());
    await a.social({ a: 'send', id: b.id, text: 'hello' });
    expect(a.lines().at(-1)).toMatch(BOTH);
    await a.social({ a: 'add', id: b.id });
    for (const [from, to] of [[a, b], [b, a]] as const) {
      await from.social({ a: 'send', id: to.id, text: 'half' });
      expect(from.lines().at(-1)).toMatch(BOTH);
    }
    await b.social({ a: 'add', id: a.id });
    await b.social({ a: 'send', id: a.id, text: 'hi' });
    await a.social({ a: 'send', id: b.id, text: 'hello back' });
    expect(a.missives().map((m) => m.body)).toEqual(['hi', 'hello back']);
    await b.social({ a: 'remove', id: a.id });
    for (const [from, to] of [[a, b], [b, a]] as const) {
      await from.social({ a: 'send', id: to.id, text: 'still?' });
      expect(from.lines().at(-1)).toMatch(BOTH);
    }
    expect(a.missives()).toHaveLength(2);
    // the same words whether the other is here, Veiled or gone
    const c = await account(), said = a.lines().at(-1)!.replace(b.name, 'X');
    await a.social({ a: 'send', id: c.id, text: 'x' });
    expect(a.lines().at(-1)!.replace(c.name, 'X')).toBe(said);
    await b.social({ a: 'set', privacy: 'VEILED' });
    await a.social({ a: 'send', id: b.id, text: 'y' });
    expect(a.lines().at(-1)!.replace(b.name, 'X')).toBe(said);
  });

  it('says who has added you, once, and never for someone warded', async () => {
    const a = await join(await account()), b = await join(await account()), c = await join(await account());
    const notes = () => b.lines().filter((l) => l.includes(`${a.name} added you`));
    await a.social({ a: 'add', id: b.id });
    expect(notes()).toHaveLength(1);
    expect(b.ledger().added).toEqual([[a.id, a.name]]);
    await a.social({ a: 'remove', id: b.id });
    await a.social({ a: 'add', id: b.id });
    expect(notes()).toHaveLength(1);
    await b.social({ a: 'ward', id: c.id });
    const before = b.lines().length;
    await c.social({ a: 'add', id: b.id });
    expect(b.lines()).toHaveLength(before);
    expect((await b.open()).added).toEqual([[a.id, a.name]]);

    // someone who was away hears of it on coming back, and adding back answers it
    await b.leave();
    const back = await join(b);
    await until(() => back.lines().some((l) => /1 player is waiting/.test(l)));
    await back.social({ a: 'add', id: a.id });
    expect(back.ledger().added).toEqual([]);
    expect(a.lines().some((l) => l.includes(`${b.name} added you back`))).toBe(true);
  });

  it('filters language, stops repeats and floods, obeys mutes, and keeps history over a relog', async () => {
    const a = await join(await account()), b = await join(await account()), mod = await account('moderator');
    await befriend(a, b);
    await a.social({ a: 'send', id: b.id, text: 'oh shit' });
    expect(b.missives()[0]!.body).toBe('oh ****');
    await a.social({ a: 'send', id: b.id, text: 'oh shit' });
    expect(a.lines().at(-1)).toBe('You have just sent that.');
    for (let i = 0; i < 6; i++) a.send({ t: 'social', a: 'send', id: b.id, text: `line ${i}` });
    await until(() => a.lines().some((l) => /too fast/.test(l)));
    await settle();
    expect(b.missives()).toHaveLength(5);

    await b.leave();
    const back = await join(b);
    expect(back.ledger().history).toHaveLength(5);
    expect(back.ledger().history.every((m: any) => m.read === false)).toBe(true);
    await back.social({ a: 'read', id: a.id });
    await back.leave();
    expect((await join(b)).ledger().history.every((m: any) => m.read)).toBe(true);

    expect((await inject('POST', '/admin/mute', mod.token, { accountId: a.id, hours: 1 })).statusCode).toBe(200);
    await sleep(5_100);
    const before = a.missives().length;
    await a.social({ a: 'send', id: b.id, text: 'muted?' });
    expect(a.lines().at(-1)).toMatch(/muted/);
    expect(a.missives()).toHaveLength(before);
  }, 30_000);

  it('gives staff the reported Missives, as typed, and only those sent to the reporter', async () => {
    const a = await join(await account()), b = await join(await account()), c = await join(await account());
    await befriend(a, b);
    await befriend(b, c);
    await b.social({ a: 'send', id: a.id, text: 'you are shit' });
    await b.social({ a: 'send', id: c.id, text: 'private to c' });
    await a.social({ a: 'send', id: b.id, text: 'go away' });
    expect((await inject('POST', '/reports', a.token, { accountId: b.id, category: 'harassment' })).statusCode).toBe(200);
    const [r] = await ctx.db.select().from(reports).where(eq(reports.reporterId, a.id));
    expect(r!.evidence).toEqual([expect.objectContaining({ channel: 'missive', text: 'you are shit' })]);
  });
});
