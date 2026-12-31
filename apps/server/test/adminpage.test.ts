import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { WebSocket } from 'ws';
import { PROTOCOL_VERSION, levelForXp } from '@hollowmere/shared';
import { accounts, characterSkills, characters, itemSlots } from '../src/db/schema.js';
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
  const email = `p${id}@example.com`, password = 'correct horse battery', name = `P${id}`;
  expect((await ctx.app.inject({ method: 'POST', url: '/auth/register', payload: { email, password, displayName: name , over13: true} })).statusCode).toBe(201);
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

/** Joins the world and collects what the server says. */
async function play(who: Person) {
  const ws = new WebSocket(`ws://${origin}/ws`, { headers: { origin: 'http://localhost:5173' } });
  const got: { t: string; [k: string]: unknown }[] = [];
  ws.on('message', (m) => got.push(JSON.parse(String(m))));
  await new Promise((r) => ws.once('open', r));
  ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token: who.token }));
  await until(() => got.some((p) => p.t === 'welcome') && ctx.gameplay.data.has(who.id));
  return { ws, got };
}
async function until(ok: () => boolean) {
  for (let i = 0; i < 300 && !ok(); i++) await new Promise((r) => setTimeout(r, 20));
  expect(ok()).toBe(true);
}
const coins = async (who: Person) => (await ctx.db.select().from(itemSlots).where(eq(itemSlots.characterId, who.characterId))).filter((s) => s.itemKey === 'coins' && s.container === 'inventory').reduce((n, s) => n + s.qty, 0);
const xpOf = async (who: Person, skill: string) => (await ctx.db.select().from(characterSkills).where(eq(characterSkills.characterId, who.characterId))).find((r) => r.skill === skill)?.xp ?? 0;

describe('the admin page', () => {
  it('is for staff only, and the numbers that matter are on the first screen', async () => {
    const boss = await person('admin'), mod = await person('moderator'), player = await person();
    for (const url of ['/admin/overview', '/admin/players', `/admin/players/${player.id}`, '/admin/items']) {
      expect((await get(player, url)).statusCode).toBe(403);
      expect((await ctx.app.inject({ method: 'GET', url })).statusCode).toBe(401);
    }
    await ctx.app.inject({ method: 'POST', url: '/client-errors', payload: { message: 'boom in the browser', where: 'game.js:1' } });
    const o = (await get(boss, '/admin/overview')).json();
    expect(o).toMatchObject({ role: 'admin', db: true, redis: true, online: 0 });
    expect(o.newAccounts).toBeGreaterThanOrEqual(3);
    expect(o.crashes).toEqual([{ text: 'boom in the browser @ game.js:1 [other]', count: 1 }]);
    // moderators moderate: the server's errors and crashes are the owner's business
    const seen = (await get(mod, '/admin/overview')).json();
    expect(seen.role).toBe('moderator');
    expect(seen.crashes).toBeUndefined();
    expect(seen.errors).toBeUndefined();
    expect((await get(mod, '/admin/items')).statusCode).toBe(403);
  });

  it('lists who is online and who was here lately, and finds people by name', async () => {
    const boss = await person('admin'), mod = await person('moderator'), here = await person(), away = await person();
    const { ws } = await play(here);
    const list = (await get(boss, '/admin/players')).json();
    expect(list.online).toEqual([expect.objectContaining({ accountId: here.id, name: here.name, online: true, level: expect.any(Number), where: expect.any(String) })]);
    expect(list.recent.map((r: { accountId: number }) => r.accountId)).toContain(away.id);
    expect(list.recent.map((r: { accountId: number }) => r.accountId)).not.toContain(here.id);

    const byName = (await get(mod, `/admin/players?q=${away.name.toLowerCase()}`)).json();
    expect(byName.found.map((r: { accountId: number }) => r.accountId)).toEqual([away.id]);
    // only the owner can look people up by email, and only the owner is shown one
    expect((await get(mod, `/admin/players?q=${encodeURIComponent(away.email)}`)).json().found).toEqual([]);
    expect((await get(boss, `/admin/players?q=${encodeURIComponent(away.email)}`)).json().found).toHaveLength(1);
    expect((await get(mod, `/admin/players/${away.id}`)).json().email).toBeUndefined();
    expect((await get(boss, `/admin/players/${away.id}`)).json()).toMatchObject({ email: away.email, name: away.name, online: false, role: 'player', reports: 0, canAct: true });
    expect((await get(mod, `/admin/players/${boss.id}`)).json().canAct).toBe(false);
    expect((await get(boss, '/admin/players/999999')).statusCode).toBe(404);
    ws.close();
  });

  it('gives items and sets levels, whether or not the player is online, and keeps a history', async () => {
    const boss = await person('admin'), mod = await person('moderator'), who = await person();
    expect((await post(mod, '/admin/give', { accountId: who.id, item: 'coins', qty: 5 })).statusCode).toBe(403);
    expect((await post(mod, '/admin/level', { accountId: who.id, skill: 'mining', level: 5 })).statusCode).toBe(403);
    expect((await post(boss, '/admin/give', { accountId: who.id, item: 'nonsense', qty: 1 })).statusCode).toBe(400);
    expect((await post(boss, '/admin/level', { accountId: who.id, skill: 'nonsense', level: 5 })).statusCode).toBe(400);

    const before = await coins(who);
    expect((await post(boss, '/admin/give', { accountId: who.id, item: 'coins', qty: 100 })).statusCode).toBe(200);
    expect(await coins(who)).toBe(before + 100);
    expect((await post(boss, '/admin/level', { accountId: who.id, skill: 'mining', level: 40 })).statusCode).toBe(200);
    expect(levelForXp(await xpOf(who, 'mining'))).toBe(40);
    // a level can come down as well as go up
    expect((await post(boss, '/admin/level', { accountId: who.id, skill: 'mining', level: 3 })).statusCode).toBe(200);
    expect(levelForXp(await xpOf(who, 'mining'))).toBe(3);

    const { ws, got } = await play(who);
    got.length = 0;
    expect((await post(boss, '/admin/give', { accountId: who.id, item: 'coins', qty: 7 })).statusCode).toBe(200);
    await until(() => got.some((p) => p.t === 'items') && got.some((p) => p.t === 'msg' && String(p.text).includes('Staff gave you')));
    expect(await coins(who)).toBe(before + 107);
    expect((await post(boss, '/admin/level', { accountId: who.id, skill: 'fishing', level: 20 })).statusCode).toBe(200);
    await until(() => got.some((p) => p.t === 'xp' && p.skill === 'fishing'));
    expect(levelForXp(ctx.gameplay.data.get(who.id)!.xp.fishing!)).toBe(20);
    // a full pack is said, not swallowed
    const full = await post(boss, '/admin/give', { accountId: who.id, item: 'tin_shortsword', qty: 100 });
    expect(full.statusCode).toBe(409);
    expect(full.json().message).toMatch(/pack is full/i);

    const history = (await get(boss, `/admin/players/${who.id}`)).json().history as { text: string; by: string }[];
    expect(history.map((h) => h.text)).toEqual(expect.arrayContaining(['Given 100 × Coins', 'Mining set to 40', 'Fishing set to 20']));
    expect(history[0]!.by).toBe(boss.name);
    ws.close();
  });

  it('sends an announcement to everyone playing', async () => {
    const mod = await person('moderator'), who = await person();
    const { ws, got } = await play(who);
    expect((await post(who, '/admin/announce', { text: 'hello' })).statusCode).toBe(403);
    expect((await post(mod, '/admin/announce', { text: '   ' })).statusCode).toBe(400);
    const r = await post(mod, '/admin/announce', { text: ' Fair closes tonight ' });
    expect(r.json()).toMatchObject({ ok: true });
    expect(r.json().heard).toBeGreaterThanOrEqual(1);
    await until(() => got.some((p) => p.t === 'chat' && p.channel === 'system' && p.text === 'Fair closes tonight'));
    ws.close();
  });
});
