import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { accounts, auditLog, characters, itemSlots } from '../src/db/schema.js';
import { makeApp, startSmtp, tokenFrom, uniq } from './helpers.js';

let smtp: Awaited<ReturnType<typeof startSmtp>>;
let ctx: Awaited<ReturnType<typeof makeApp>>;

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
  const email = `a${id}@example.com`;
  const password = 'correct horse battery';
  const r = await ctx.app.inject({ method: 'POST', url: '/auth/register', payload: { email, password, displayName: `A${id}` , over13: true} });
  expect(r.statusCode).toBe(201);
  const mail = smtp.inbox.filter((m) => m.to === email).at(-1);
  const v = await ctx.app.inject({ method: 'POST', url: '/auth/verify-email', payload: { token: tokenFrom(mail) } });
  expect(v.statusCode).toBe(200);
  const [a] = await ctx.db.select().from(accounts).where(sql`lower(${accounts.email}) = ${email}`);
  return { email, password, name: `A${id}`, id: a!.id };
}
async function login(email: string, password: string) {
  const r = await ctx.app.inject({ method: 'POST', url: '/auth/login', payload: { email, password } });
  return r;
}
async function accessToken(email: string, password: string) {
  const r = await login(email, password);
  expect(r.statusCode).toBe(200);
  return (r.json() as { accessToken: string }).accessToken;
}
const asAdmin = (token: string) => ({ authorization: `Bearer ${token}` });

describe('admin api', () => {
  it('rejects players, lets staff search, ban, unban, promote and grant — all audited', async () => {
    const staff = await registerVerified();
    const target = await registerVerified();
    await ctx.db.update(accounts).set({ role: 'admin' }).where(eq(accounts.id, staff.id));

    const playerToken = await accessToken(target.email, target.password);
    const denied = await ctx.app.inject({ method: 'GET', url: `/admin/accounts?q=${target.name}`, headers: asAdmin(playerToken) });
    expect(denied.statusCode).toBe(403);
    const noToken = await ctx.app.inject({ method: 'GET', url: '/admin/accounts' });
    expect(noToken.statusCode).toBe(401);

    const staffToken = await accessToken(staff.email, staff.password);
    const found = await ctx.app.inject({ method: 'GET', url: `/admin/accounts?q=${target.name}`, headers: asAdmin(staffToken) });
    expect(found.statusCode).toBe(200);
    const rows = (found.json() as { accounts: { accountId: number; characterId: number }[] }).accounts;
    expect(rows.map((r) => r.accountId)).toContain(target.id);
    const characterId = rows.find((r) => r.accountId === target.id)!.characterId;

    const grant = await ctx.app.inject({ method: 'POST', url: '/admin/grant', headers: asAdmin(staffToken), payload: { characterId, item: 'coins', qty: 500 } });
    expect(grant.statusCode).toBe(200);
    const slots = await ctx.db.select().from(itemSlots).where(eq(itemSlots.characterId, characterId));
    expect(slots.find((s) => s.itemKey === 'coins')!.qty).toBe(525); // 25 starter + 500 granted

    const ban = await ctx.app.inject({ method: 'POST', url: '/admin/ban', headers: asAdmin(staffToken), payload: { accountId: target.id, hours: 24, reason: 'test' } });
    expect(ban.statusCode).toBe(200);
    const blocked = await login(target.email, target.password);
    expect(blocked.statusCode).toBe(403);
    expect((blocked.json() as { error: string }).error).toBe('banned');

    const unban = await ctx.app.inject({ method: 'POST', url: '/admin/unban', headers: asAdmin(staffToken), payload: { accountId: target.id } });
    expect(unban.statusCode).toBe(200);
    expect((await login(target.email, target.password)).statusCode).toBe(200);

    const role = await ctx.app.inject({ method: 'POST', url: '/admin/role', headers: asAdmin(staffToken), payload: { accountId: target.id, role: 'moderator' } });
    expect(role.statusCode).toBe(200);
    const [t] = await ctx.db.select().from(accounts).where(eq(accounts.id, target.id));
    expect(t!.role).toBe('moderator');

    const actions = (await ctx.db.select().from(auditLog).where(eq(auditLog.actorAccountId, staff.id))).map((r) => r.action);
    expect(actions).toEqual(expect.arrayContaining(['admin.grant', 'admin.ban', 'admin.unban', 'admin.role']));
  });
});
