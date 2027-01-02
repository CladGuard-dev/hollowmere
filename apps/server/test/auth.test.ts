import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { accounts, auditLog, characters, characterSkills, itemSlots } from '../src/db/schema.js';
import { makeApp, startSmtp, tokenFrom, uniq } from './helpers.js';

let smtp: Awaited<ReturnType<typeof startSmtp>>;
let ctx: Awaited<ReturnType<typeof makeApp>>;
const cookieOf = (res: { headers: Record<string, unknown> }) => String(res.headers['set-cookie']).split(';')[0]!;

beforeAll(async () => {
  smtp = await startSmtp();
  ctx = await makeApp(smtp.url, { LOGIN_RATE_LIMIT: '100' });
});
afterAll(async () => {
  await ctx.app.close();
  await smtp.close();
});

async function registerVerified() {
  const id = uniq();
  const email = `p${id}@example.com`;
  const password = 'correct horse battery';
  const r = await ctx.app.inject({ method: 'POST', url: '/auth/register', payload: { email, password, displayName: `P${id}` , over13: true} });
  expect(r.statusCode).toBe(201);
  const mail = smtp.inbox.filter((m) => m.to === email).at(-1);
  const v = await ctx.app.inject({ method: 'POST', url: '/auth/verify-email', payload: { token: tokenFrom(mail) } });
  expect(v.statusCode).toBe(200);
  return { email, password, name: `P${id}` };
}

describe('registration', () => {
  it('creates an account, a character with skills and the starter kit, and an audit entry', async () => {
    const u = await registerVerified();
    const [a] = await ctx.db.select().from(accounts).where(sql`lower(${accounts.email}) = ${u.email}`);
    expect(a!.passwordHash.startsWith('$argon2id$')).toBe(true);
    expect(a!.emailVerifiedAt).not.toBeNull();
    const [c] = await ctx.db.select().from(characters).where(eq(characters.accountId, a!.id));
    expect(await ctx.db.select().from(characterSkills).where(eq(characterSkills.characterId, c!.id))).toHaveLength(20);
    expect(await ctx.db.select().from(itemSlots).where(eq(itemSlots.characterId, c!.id))).toEqual(expect.arrayContaining([expect.objectContaining({ itemKey: 'coins', qty: 25 }), expect.objectContaining({ itemKey: 'tin_axe', qty: 1 }), expect.objectContaining({ itemKey: 'tinderbox', qty: 1 })]));
    expect((await ctx.db.select().from(auditLog).where(eq(auditLog.actorAccountId, a!.id))).map((r) => r.action)).toContain('account.register');
  });
  it('makes no account without the 13 or over tick, and refuses an offensive name', async () => {
    const send = (extra: object) => ctx.app.inject({ method: 'POST', url: '/auth/register', payload: { email: `t${uniq()}@example.com`, password: 'correct horse battery', displayName: `T${uniq()}`, ...extra } });
    for (const extra of [{}, { over13: false }]) {
      const r = await send(extra);
      expect(r.statusCode).toBe(400);
      expect(r.json().message).toContain('13 or over');
    }
    const rude = await send({ over13: true, displayName: 'Sh1t Lord' });
    expect(rude.statusCode).toBe(409);
    expect((await send({ over13: true })).statusCode).toBe(201);
  });

  it('stores the appearance chosen at registration on the character', async () => {
    const id = uniq();
    const look = { female: true, skin: 0xe0b090, hair: 0x3a2416, tunic: 0x3d5a80, hairStyle: 2, beard: false };
    const r = await ctx.app.inject({ method: 'POST', url: '/auth/register', payload: { email: `p${id}@example.com`, password: 'correct horse battery', displayName: `P${id}`, over13: true, appearance: look } });
    expect(r.statusCode).toBe(201);
    const [a] = await ctx.db.select().from(accounts).where(sql`lower(${accounts.email}) = ${`p${id}@example.com`}`);
    const [c] = await ctx.db.select().from(characters).where(eq(characters.accountId, a!.id));
    expect(c!.appearance).toEqual(look);
  });
  it('rejects duplicate emails and names regardless of case', async () => {
    const u = await registerVerified();
    const dupEmail = await ctx.app.inject({ method: 'POST', url: '/auth/register', payload: { email: u.email.toUpperCase(), password: 'another long pass', displayName: `Q${uniq()}` , over13: true} });
    expect(dupEmail.json()).toMatchObject({ ok: true });
    const dupName = await ctx.app.inject({ method: 'POST', url: '/auth/register', payload: { email: `x${uniq()}@example.com`, password: 'another long pass', displayName: u.name.toLowerCase() , over13: true} });
    expect(dupName.json()).toMatchObject({ error: 'name_taken' });
  });
  it('refuses names that would pass for the game or its staff', async () => {
    for (const displayName of ['Wyrdmere', 'wyrd-m3re', 'WyrdmereTeam', 'Hollowmere', 'Adm1n', 'System']) {
      const r = await ctx.app.inject({ method: 'POST', url: '/auth/register', payload: { email: `x${uniq()}@example.com`, password: 'another long pass', displayName, over13: true } });
      expect(r.json(), displayName).toMatchObject({ error: 'name_taken' });
    }
  });
  it('validates input', async () => {
    const r = await ctx.app.inject({ method: 'POST', url: '/auth/register', payload: { email: 'nope', password: 'short', displayName: '!' , over13: true} });
    expect(r.statusCode).toBe(400);
  });
  it('rejects concurrent sign-ups for the same name except one', async () => {
    const name = `C${uniq()}`;
    const results = await Promise.all([0, 1, 2, 3].map((i) => ctx.app.inject({ method: 'POST', url: '/auth/register', payload: { email: `c${i}${uniq()}@example.com`, password: 'long enough pass', displayName: name , over13: true} })));
    expect(results.filter((r) => r.statusCode === 201)).toHaveLength(1);
  });
});

describe('account modes', () => {
  it('can be chosen at sign-up and default to wayfarer', async () => {
    const id = uniq();
    const r = await ctx.app.inject({ method: 'POST', url: '/auth/register', payload: { email: `m${id}@example.com`, password: 'correct horse battery', displayName: `M${id}`, over13: true, mode: 'lone_hearth' } });
    expect(r.statusCode).toBe(201);
    const [a] = await ctx.db.select().from(accounts).where(eq(accounts.email, `m${id}@example.com`));
    const [c] = await ctx.db.select().from(characters).where(eq(characters.accountId, a!.id));
    expect(c!.mode).toBe('lone_hearth');
    const bad = await ctx.app.inject({ method: 'POST', url: '/auth/register', payload: { email: `n${id}@example.com`, password: 'correct horse battery', displayName: `N${id}`, over13: true, mode: 'god' } });
    expect(bad.statusCode).toBe(400);
  });
});

describe('login and sessions', () => {
  it('blocks login until the email is confirmed', async () => {
    const email = `u${uniq()}@example.com`;
    await ctx.app.inject({ method: 'POST', url: '/auth/register', payload: { email, password: 'correct horse battery', displayName: `U${uniq()}` , over13: true} });
    const r = await ctx.app.inject({ method: 'POST', url: '/auth/login', payload: { email, password: 'correct horse battery' } });
    expect(r.json()).toMatchObject({ error: 'bad_credentials', message: expect.stringContaining('not confirmed') });
  });
  it('issues an access token and an httpOnly refresh cookie', async () => {
    const u = await registerVerified();
    const r = await ctx.app.inject({ method: 'POST', url: '/auth/login', payload: { email: u.email, password: u.password } });
    expect(r.statusCode).toBe(200);
    expect(r.json().accessToken).toMatch(/^ey/);
    expect(String(r.headers['set-cookie'])).toMatch(/HttpOnly/i);
    expect(String(r.headers['set-cookie'])).toMatch(/SameSite=Strict/i);
  });
  it('keeps a framed game signed in with a cookie of its own, and only for our own pages', async () => {
    const u = await registerVerified();
    const framed = { 'x-wyrdmere-framed': '1', origin: 'http://localhost:5173' };
    const login = await ctx.app.inject({ method: 'POST', url: '/auth/login', headers: framed, payload: { email: u.email, password: u.password } });
    expect(login.statusCode).toBe(200);
    const set = String(login.headers['set-cookie']);
    expect(set).toMatch(/^hm_frame=/);
    for (const part of [/HttpOnly/i, /Secure/i, /SameSite=None/i, /Partitioned/i, /Path=\/auth/i]) expect(set).toMatch(part);
    const cookie = cookieOf(login);
    // without the header it is not read, and from another origin it is refused
    expect((await ctx.app.inject({ method: 'POST', url: '/auth/refresh', headers: { cookie } })).statusCode).toBe(401);
    for (const origin of ['https://gamejolt.net', 'null']) {
      for (const url of ['/auth/refresh', '/auth/logout']) {
        expect((await ctx.app.inject({ method: 'POST', url, headers: { ...framed, origin, cookie } })).statusCode, url).toBe(403);
      }
    }
    const again = await ctx.app.inject({ method: 'POST', url: '/auth/refresh', headers: { ...framed, cookie } });
    expect(again.statusCode).toBe(200);
    expect(String(again.headers['set-cookie'])).toMatch(/^hm_frame=/);
    const out = await ctx.app.inject({ method: 'POST', url: '/auth/logout', headers: { ...framed, cookie: cookieOf(again) } });
    expect(String(out.headers['set-cookie'])).toMatch(/^hm_frame=;.*Partitioned/i);
    expect((await ctx.app.inject({ method: 'POST', url: '/auth/refresh', headers: { ...framed, cookie: cookieOf(again) } })).statusCode).toBe(401);
  });
  it('gives the same error for an unknown email and a wrong password', async () => {
    const u = await registerVerified();
    const a = await ctx.app.inject({ method: 'POST', url: '/auth/login', payload: { email: u.email, password: 'wrong password!!' } });
    const b = await ctx.app.inject({ method: 'POST', url: '/auth/login', payload: { email: `nobody${uniq()}@example.com`, password: 'wrong password!!' } });
    expect(a.json()).toEqual(b.json());
  });
  it('rotates refresh tokens and revokes the whole family on reuse', async () => {
    const u = await registerVerified();
    const login = await ctx.app.inject({ method: 'POST', url: '/auth/login', payload: { email: u.email, password: u.password } });
    const first = cookieOf(login);
    const r1 = await ctx.app.inject({ method: 'POST', url: '/auth/refresh', headers: { cookie: first } });
    expect(r1.statusCode).toBe(200);
    const second = cookieOf(r1);
    expect(second).not.toBe(first);
    const replay = await ctx.app.inject({ method: 'POST', url: '/auth/refresh', headers: { cookie: first } });
    expect(replay.statusCode).toBe(401);
    const afterTheft = await ctx.app.inject({ method: 'POST', url: '/auth/refresh', headers: { cookie: second } });
    expect(afterTheft.statusCode).toBe(401);
  });
  it('locks the account after repeated wrong passwords', async () => {
    const u = await registerVerified();
    for (let i = 0; i < 8; i++) await ctx.app.inject({ method: 'POST', url: '/auth/login', payload: { email: u.email, password: 'wrong password!!' } });
    const r = await ctx.app.inject({ method: 'POST', url: '/auth/login', payload: { email: u.email, password: u.password } });
    expect(r.json()).toMatchObject({ error: 'locked' });
  });
});

describe('password reset', () => {
  it('resets once, logs out every session and rejects reuse of the link', async () => {
    const u = await registerVerified();
    const login = await ctx.app.inject({ method: 'POST', url: '/auth/login', payload: { email: u.email, password: u.password } });
    await ctx.app.inject({ method: 'POST', url: '/auth/request-reset', payload: { email: u.email } });
    const token = tokenFrom(smtp.inbox.filter((m) => m.to === u.email).at(-1));
    const ok = await ctx.app.inject({ method: 'POST', url: '/auth/reset-password', payload: { token, password: 'a brand new password' } });
    expect(ok.statusCode).toBe(200);
    expect((await ctx.app.inject({ method: 'POST', url: '/auth/reset-password', payload: { token, password: 'yet another password' } })).statusCode).toBe(400);
    expect((await ctx.app.inject({ method: 'POST', url: '/auth/refresh', headers: { cookie: cookieOf(login) } })).statusCode).toBe(401);
    expect((await ctx.app.inject({ method: 'POST', url: '/auth/login', payload: { email: u.email, password: 'a brand new password' } })).statusCode).toBe(200);
  });
  it('does not reveal whether an email exists', async () => {
    const r = await ctx.app.inject({ method: 'POST', url: '/auth/request-reset', payload: { email: `ghost${uniq()}@example.com` } });
    expect(r.statusCode).toBe(200);
  });
});

describe('audit log', () => {
  it('cannot be edited or deleted', async () => {
    await expect(ctx.db.execute(sql`update audit_log set action = 'x'`)).rejects.toThrow();
    await expect(ctx.db.execute(sql`delete from audit_log`)).rejects.toThrow();
  });
});

describe('health', () => {
  it('reports database and redis status', async () => {
    const r = await ctx.app.inject({ method: 'GET', url: '/healthz' });
    expect(r.json()).toMatchObject({ ok: true, db: true, redis: true });
  });
  it('counts every wrong password toward the lock', async () => {
    const u = await registerVerified();
    const rs = await Promise.all(Array.from({ length: 30 }, () => ctx.app.inject({ method: 'POST', url: '/auth/login', payload: { email: u.email, password: 'wrong password!!' } })));
    expect(rs.filter((r) => r.statusCode === 401).length).toBeLessThanOrEqual(8);
    const r = await ctx.app.inject({ method: 'POST', url: '/auth/login', payload: { email: u.email, password: u.password } });
    expect(r.json()).toMatchObject({ error: 'locked' });
  });
});
