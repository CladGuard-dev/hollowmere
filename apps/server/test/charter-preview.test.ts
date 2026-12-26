/** CHARTER=staff: staff try the Charter on the live game, and for everyone else it is switched off. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { eq, inArray, sql } from 'drizzle-orm';
import { LISTING_SLOTS, RUN_ENERGY_MAX, type ServerPacket } from '@hollowmere/shared';
import { accounts, characters, charterLaunch, characterSkills, itemSlots } from '../src/db/schema.js';
import { makeApp, startSmtp, tokenFrom, uniq } from './helpers.js';

const real = globalThis.fetch;
let ctx: Awaited<ReturnType<typeof makeApp>>;
let smtp: Awaited<ReturnType<typeof startSmtp>>;
let launched = 0;
const made: number[] = [];
beforeAll(async () => {
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => (String(input).startsWith('https://api.stripe.com/') ? new Response(JSON.stringify({ url: 'https://checkout.stripe.test/go' })) : real(input, init)));
  smtp = await startSmtp();
  const before = await makeApp(smtp.url);
  await before.db.delete(charterLaunch);
  await before.app.close();
  ctx = await makeApp(smtp.url, { CHARTER: 'staff', STRIPE_SECRET_KEY: 'sk_test_not_a_real_key', STRIPE_WEBHOOK_SECRET: 'whsec_test_only', LOGIN_RATE_LIMIT: '1000' });
  await ctx.app.ready();
  launched = (await ctx.db.select().from(charterLaunch)).length;
});
afterAll(async () => {
  if (made.length) await ctx.db.delete(accounts).where(inArray(accounts.id, made));
  await ctx.app.close();
  await smtp.close();
  vi.unstubAllGlobals();
});

let ip = 0;
const post = (url: string, payload: object, headers: Record<string, string> = {}) => ctx.app.inject({ method: 'POST', url, remoteAddress: `10.4.0.${++ip % 250}`, headers: { 'content-type': 'application/json', ...headers }, payload });

async function player(role: 'player' | 'admin', pack: string[] = []) {
  const tag = uniq(), email = `v${tag}@example.com`, password = 'correct horse battery';
  await post('/auth/register', { email, password, displayName: `V${tag}`, over13: true });
  await post('/auth/verify-email', { token: tokenFrom(smtp.inbox.filter((m) => m.to === email).at(-1)) });
  const [a] = await ctx.db.select().from(accounts).where(sql`lower(${accounts.email}) = ${email.toLowerCase()}`);
  made.push(a!.id);
  await ctx.db.update(accounts).set({ role }).where(eq(accounts.id, a!.id));
  const [c] = await ctx.db.select().from(characters).where(eq(characters.accountId, a!.id));
  // an old hand at mining, well past the free level
  await ctx.db.insert(characterSkills).values({ characterId: c!.id, skill: 'mining', xp: 5_000_000 }).onConflictDoUpdate({ target: [characterSkills.characterId, characterSkills.skill], set: { xp: 5_000_000 } });
  await ctx.db.delete(itemSlots).where(eq(itemSlots.characterId, c!.id));
  for (const [slot, itemKey] of pack.entries()) await ctx.db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot, itemKey, qty: 1 });
  const token = (await post('/auth/login', { email, password })).json().accessToken as string;
  const got: ServerPacket[] = [];
  const gp = ctx.gameplay;
  const p = ctx.engine.join(a!.id, `V${tag}`, 1600, 1100, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, 10, 'wayfarer', role);
  await gp.idle();
  const h = async (pk: object) => { gp.handle(p, { seq: 1, ...pk } as never); await new Promise((r) => setTimeout(r, 120)); await gp.idle(); };
  const said = (re: RegExp) => got.some((x) => x.t === 'msg' && re.test(x.text));
  const has = async (item: string) => (await ctx.db.select().from(itemSlots).where(eq(itemSlots.characterId, c!.id))).filter((r) => r.itemKey === item).length;
  return { id: a!.id, name: `V${tag}`, d: gp.data.get(a!.id)!, got, h, said, has, auth: { authorization: `Bearer ${token}` } };
}
const me = (auth: Record<string, string>) => ctx.app.inject({ method: 'GET', url: '/charter/me', headers: auth });

describe('the staff-only preview', () => {
  it('leaves a player exactly as with the Charter off: nothing shown, nothing for sale, no new limits, no Writs', async () => {
    const p = await player('player', ['royal_writ_30d']);
    expect((await me(p.auth)).statusCode).toBe(404);
    for (const url of ['/charter/checkout', '/charter/portal']) expect((await post(url, { product: 'charter' }, p.auth)).statusCode).toBe(404);
    expect(p.got.some((x) => x.t === 'charter')).toBe(false);
    expect(p.d.charter).toBeNull();
    expect((ctx.gameplay as unknown as { listingSlots(d: unknown): number }).listingSlots(p.d)).toBe(p.d.trusted ? LISTING_SLOTS.trusted : LISTING_SLOTS.fresh);
    await p.h({ t: 'writ', action: 'redeem', slot: 0 });
    expect(await p.has('royal_writ_30d')).toBe(1);
  });

  it('lets staff see it, check out and hold it, under the free limits until then, keeping what they earned', async () => {
    const s = await player('admin');
    expect(s.got.some((x) => x.t === 'charter')).toBe(true);
    expect((await me(s.auth)).json()).toMatchObject({ until: 0, subscribed: false });
    for (const product of ['charter', 'writ30', 'writ14']) expect((await post('/charter/checkout', { product, from: 'site' }, s.auth)).json()).toEqual({ url: 'https://checkout.stripe.test/go' });
    expect(s.d.charter!.kept!.skills.mining).toBeGreaterThan(75);
  });

  it('never notes what accounts keep, which waits for the real opening', async () => {
    expect([launched, (await ctx.db.select().from(charterLaunch)).length]).toEqual([0, 0]);
  });

  it('keeps preview Writs among staff', async () => {
    const p = await player('player'), s = await player('admin', ['royal_writ_30d']);
    await s.h({ t: 'writ', action: 'gift', slot: 0, to: p.name });
    expect(await s.has('royal_writ_30d')).toBe(1);
    expect((ctx.gameplay as unknown as { writHeldBack(a: unknown, b: unknown, c: string): boolean }).writHeldBack(ctx.engine.players.get(s.id), s.d, 'royal_writ_30d')).toBe(true);
  });

  it('takes it all away the moment someone stops being staff', async () => {
    const s = await player('admin');
    await ctx.db.update(accounts).set({ role: 'player' }).where(eq(accounts.id, s.id));
    ctx.gameplay.setRole(s.id, 'player');
    expect(s.d.charter).toBeNull();
    expect((await me(s.auth)).statusCode).toBe(404);
  });
});
