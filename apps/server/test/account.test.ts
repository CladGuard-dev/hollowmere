import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { accounts, characters, refreshTokens } from '../src/db/schema.js';
import { makeApp, startSmtp, uniq, type Mail } from './helpers.js';

let smtp: Awaited<ReturnType<typeof startSmtp>>;
let ctx: Awaited<ReturnType<typeof makeApp>>;
const PASS = 'correct horse battery';

beforeAll(async () => {
  smtp = await startSmtp();
  ctx = await makeApp(smtp.url, { LOGIN_RATE_LIMIT: '200' });
});
afterAll(async () => {
  await ctx.app.close();
  await smtp.close();
});

const decoded = (m: Mail) => m.body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
const mailsTo = (email: string) => smtp.inbox.filter((m) => m.to === email).map(decoded);
const linkIn = (email: string, kind: string) => {
  const m = mailsTo(email).join('\n').match(new RegExp(`#${kind}=([\\w.-]+)`, 'g'));
  if (!m) throw new Error(`no ${kind} link for ${email}`);
  return m.at(-1)!.slice(kind.length + 2);
};

interface In { token: string; cookie: string }
type Res = Awaited<ReturnType<typeof ctx.app.inject>>;
const signedIn = (r: Res): In => ({ token: r.json().accessToken, cookie: String(r.headers['set-cookie']).split(';')[0]! });
const call = (who: In | null, method: 'GET' | 'POST', url: string, payload?: object) => ctx.app.inject({ method, url, ...(payload ? { payload } : {}), headers: who ? { authorization: `Bearer ${who.token}`, cookie: who.cookie, 'user-agent': 'Mozilla/5.0 (Linux; Android 14) Chrome/130' } : {} });
const login = (email: string, password = PASS) => ctx.app.inject({ method: 'POST', url: '/auth/login', payload: { email, password }, headers: { 'user-agent': 'Mozilla/5.0 (Linux; Android 14) Chrome/130' } });

async function player() {
  const id = uniq();
  const email = `a${id}@example.com`;
  expect((await call(null, 'POST', '/auth/register', { email, password: PASS, displayName: `A${id}`, over13: true })).statusCode).toBe(201);
  const token = mailsTo(email).join('').match(/token=([\w-]{20,})/)![1];
  expect((await call(null, 'POST', '/auth/verify-email', { token })).statusCode).toBe(200);
  return { email, name: `A${id}`, me: signedIn(await login(email)) };
}
const idOf = async (email: string) => (await ctx.db.select({ id: accounts.id }).from(accounts).where(sql`lower(${accounts.email}) = ${email}`))[0]?.id;
/** Passes are stamped to the second, so one made in the same second as a sign-out still counts. */
const nextSecond = () => new Promise((r) => setTimeout(r, 1100));

describe('my account', () => {
  it('shows the signed-in player their character and devices, and nobody else', async () => {
    const u = await player();
    signedIn(await login(u.email));
    const r = await call(u.me, 'GET', '/auth/account');
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ email: u.email, name: u.name, character: { name: u.name, mode: 'wayfarer', totalLevel: 29 } });
    expect(r.json().sessions).toHaveLength(2);
    expect(r.json().sessions[0]).toMatchObject({ current: true, device: 'Chrome on Android' });
    expect((await call(null, 'GET', '/auth/account')).statusCode).toBe(401);
  });

  it('changes the password only with the old one, keeping this device and dropping the others', async () => {
    const u = await player();
    const other = signedIn(await login(u.email));
    expect((await call(u.me, 'POST', '/auth/account/password', { current: 'wrong password!', password: 'another long secret' })).json().error).toBe('wrong_password');
    await nextSecond();
    const r = await call(u.me, 'POST', '/auth/account/password', { current: PASS, password: 'another long secret' });
    expect(r.statusCode).toBe(200);
    expect((await call(signedIn(r), 'GET', '/auth/account')).json().sessions).toHaveLength(1);
    expect((await call(other, 'GET', '/auth/account')).statusCode).toBe(401);
    expect((await call(other, 'POST', '/auth/refresh')).statusCode).toBe(401);
    expect((await login(u.email)).statusCode).toBe(401);
    expect((await login(u.email, 'another long secret')).statusCode).toBe(200);
    expect(mailsTo(u.email).some((m) => m.includes('password was just changed') || m.includes('was just changed'))).toBe(true);
  });

  it('locks after too many wrong passwords', async () => {
    const u = await player();
    const codes: number[] = [];
    for (let i = 0; i < 10; i++) codes.push((await call(u.me, 'POST', '/auth/account/email', { password: 'wrong password!', email: `x${uniq()}@example.com` })).statusCode);
    expect(codes.slice(0, 8)).toEqual(Array(8).fill(403));
    expect(codes.slice(8)).toEqual([429, 429]);
    expect((await call(u.me, 'POST', '/auth/account/password', { current: PASS, password: 'another long secret' })).statusCode).toBe(429);
  });

  it('moves the email only once the new address opens its link, and warns the old one', async () => {
    const u = await player();
    const first = `n1${uniq()}@example.com`, next = `n2${uniq()}@example.com`;
    expect((await call(u.me, 'POST', '/auth/account/email', { password: PASS, email: first })).statusCode).toBe(200);
    const stale = linkIn(first, 'email');
    expect((await call(u.me, 'POST', '/auth/account/email', { password: PASS, email: next })).statusCode).toBe(200);
    expect(mailsTo(u.email).some((m) => m.includes('asked to move'))).toBe(true);
    expect((await login(u.email)).statusCode).toBe(200);
    // the link for the address typed first is dead once a newer one is asked for
    expect((await call(null, 'POST', '/auth/account/confirm-email', { token: stale })).statusCode).toBe(400);
    const token = linkIn(next, 'email');
    expect((await call(null, 'POST', '/auth/account/confirm-email', { token })).statusCode).toBe(200);
    expect((await call(null, 'POST', '/auth/account/confirm-email', { token })).statusCode).toBe(400);
    expect((await login(u.email)).statusCode).toBe(401);
    expect((await login(next)).statusCode).toBe(200);
  });

  it('a password reset cancels a change of email someone else asked for', async () => {
    const u = await player();
    const thief = `t${uniq()}@example.com`;
    await call(u.me, 'POST', '/auth/account/email', { password: PASS, email: thief });
    await call(null, 'POST', '/auth/request-reset', { email: u.email });
    const reset = mailsTo(u.email).join('\n').match(/reset\?token=([\w-]{20,})/g)!.at(-1)!.split('=')[1];
    expect((await call(null, 'POST', '/auth/reset-password', { token: reset, password: 'mine again, thank you' })).statusCode).toBe(200);
    expect((await call(null, 'POST', '/auth/account/confirm-email', { token: linkIn(thief, 'email') })).statusCode).toBe(400);
  });

  it('does not say whether another account has the address asked for', async () => {
    const u = await player(), v = await player();
    const r = await call(u.me, 'POST', '/auth/account/email', { password: PASS, email: v.email });
    expect(r.statusCode).toBe(200);
    expect(mailsTo(v.email).join('')).not.toContain('#email=');
  });

  it('an emailed link is not a way into the game, and a pass is not a link', async () => {
    const u = await player();
    const next = `n${uniq()}@example.com`;
    await call(u.me, 'POST', '/auth/account/email', { password: PASS, email: next });
    expect((await call({ token: linkIn(next, 'email'), cookie: '' }, 'GET', '/auth/account')).statusCode).toBe(401);
    expect((await call(null, 'POST', '/auth/account/confirm-delete', { token: linkIn(next, 'email') })).statusCode).toBe(400);
    expect((await call(null, 'POST', '/auth/account/confirm-email', { token: u.me.token })).statusCode).toBe(400);
  });

  it('signs out one device, the others, or everywhere', async () => {
    const u = await player();
    const b = signedIn(await login(u.email)), c = signedIn(await login(u.email));
    const list = (await call(u.me, 'GET', '/auth/account')).json().sessions as { id: string; current: boolean }[];
    await nextSecond();
    const one = await call(u.me, 'POST', '/auth/account/sessions/end', { id: list.find((s) => !s.current)!.id });
    let me = { ...u.me, token: one.json().accessToken };
    expect((await call(me, 'GET', '/auth/account')).json().sessions).toHaveLength(2);
    const others = await call(me, 'POST', '/auth/account/sessions/end', { all: 'others' });
    me = { ...u.me, token: others.json().accessToken };
    expect((await call(me, 'GET', '/auth/account')).json().sessions).toHaveLength(1);
    for (const gone of [b, c]) expect((await call(gone, 'POST', '/auth/refresh')).statusCode).toBe(401);
    const all = await call(me, 'POST', '/auth/account/sessions/end', { all: 'everywhere' });
    expect(all.json().accessToken).toBeNull();
    expect((await call(me, 'POST', '/auth/refresh')).statusCode).toBe(401);
    expect(await ctx.db.select().from(refreshTokens).where(sql`${refreshTokens.accountId} = ${await idOf(u.email)} and ${refreshTokens.revokedAt} is null`)).toHaveLength(0);
  });

  it('hands over a copy of their data, without secrets', async () => {
    const u = await player();
    expect((await call(u.me, 'POST', '/auth/account/export', { password: 'wrong password!' })).statusCode).toBe(403);
    const r = await call(u.me, 'POST', '/auth/account/export', { password: PASS });
    expect(r.statusCode).toBe(200);
    expect(r.json().account.email).toBe(u.email);
    expect(r.body).not.toContain('$argon2');
    expect(r.body).not.toContain('token_hash');
  });

  it('deletes only after the emailed link, and frees the address', async () => {
    const u = await player();
    const id = (await idOf(u.email))!;
    expect((await call(u.me, 'POST', '/auth/account/delete', { password: PASS })).statusCode).toBe(200);
    expect(await idOf(u.email)).toBe(id);
    const token = linkIn(u.email, 'delete');
    expect((await call(null, 'POST', '/auth/account/confirm-delete', { token })).statusCode).toBe(200);
    expect(await idOf(u.email)).toBeUndefined();
    expect(await ctx.db.select().from(characters).where(eq(characters.accountId, id))).toHaveLength(0);
    expect((await call(u.me, 'GET', '/auth/account')).statusCode).toBe(401);
    expect((await login(u.email)).statusCode).toBe(401);
    expect((await call(null, 'POST', '/auth/account/confirm-delete', { token })).statusCode).toBe(400);
  });

  it('will not delete a staff account from the page', async () => {
    const u = await player();
    await ctx.db.update(accounts).set({ role: 'moderator' }).where(sql`lower(${accounts.email}) = ${u.email}`);
    expect((await call(u.me, 'POST', '/auth/account/delete', { password: PASS })).statusCode).toBe(403);
  });
});
