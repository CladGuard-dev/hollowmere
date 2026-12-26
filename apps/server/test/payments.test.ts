/** Charter money: only test keys, only Stripe's signed word, once each, and undone when the money goes back. */
import { createHmac } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { eq, inArray, sql } from 'drizzle-orm';
import { BANK_SLOTS } from '@hollowmere/shared';
import { loadConfig } from '../src/config.js';
import { deleteAccount, exportAccount } from '../src/ops/account-data.js';
import { accounts, characters, charterPurchases, itemSlots } from '../src/db/schema.js';
import { makeApp, startSmtp, tokenFrom, uniq } from './helpers.js';

const SECRET = 'whsec_test_only';
/** Stands in for api.stripe.com: nothing leaves the machine. */
const sent: { method: string; path: string; form: URLSearchParams }[] = [];
const invoiceOf = new Map<string, string>();
const real = globalThis.fetch;
const PERIOD_END = 1_900_000_000, ending = new Set<string>();

let ctx: Awaited<ReturnType<typeof makeApp>>;
let smtp: Awaited<ReturnType<typeof startSmtp>>;
const made: number[] = [];
beforeAll(async () => {
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    if (!String(input).startsWith('https://api.stripe.com/')) return real(input, init);
    const url = new URL(String(input)), path = url.pathname.slice(4);
    sent.push({ method: init?.method ?? 'GET', path, form: new URLSearchParams(String(init?.body ?? '')) });
    const body = path.startsWith('subscriptions/') && (init?.method ?? 'GET') === 'GET' ? { items: { data: [{ current_period_end: PERIOD_END }] }, cancel_at_period_end: ending.has(path.slice(14)) } : path === 'invoice_payments' ? { data: invoiceOf.has(url.searchParams.get('payment[payment_intent]')!) ? [{ invoice: invoiceOf.get(url.searchParams.get('payment[payment_intent]')!) }] : [] } : { url: 'https://checkout.stripe.test/go' };
    return new Response(JSON.stringify(body), { status: 200 });
  });
  smtp = await startSmtp();
  ctx = await makeApp(smtp.url, { CHARTER: 'on', STRIPE_SECRET_KEY: 'sk_test_not_a_real_key', STRIPE_WEBHOOK_SECRET: SECRET, LOGIN_RATE_LIMIT: '1000' });
  await ctx.app.ready();
});
afterAll(async () => {
  if (made.length) await ctx.db.delete(accounts).where(inArray(accounts.id, made));
  await ctx.app.close();
  await smtp.close();
  vi.unstubAllGlobals();
});

let ip = 0;
const post = (url: string, payload: object | string, headers: Record<string, string> = {}) =>
  ctx.app.inject({ method: 'POST', url, remoteAddress: `10.3.0.${++ip % 250}`, headers: { 'content-type': 'application/json', ...headers }, payload });

async function account() {
  const tag = uniq(), email = `p${tag}@example.com`, password = 'correct horse battery';
  await post('/auth/register', { email, password, displayName: `P${tag}`, over13: true });
  await post('/auth/verify-email', { token: tokenFrom(smtp.inbox.filter((m) => m.to === email).at(-1)) });
  const [a] = await ctx.db.select().from(accounts).where(sql`lower(${accounts.email}) = ${email.toLowerCase()}`);
  const [c] = await ctx.db.select().from(characters).where(eq(characters.accountId, a!.id));
  const token = (await post('/auth/login', { email, password })).json().accessToken as string;
  made.push(a!.id);
  const has = async (item: string) => (await ctx.db.select().from(itemSlots).where(eq(itemSlots.characterId, c!.id))).filter((r) => r.itemKey === item).reduce((n, r) => n + r.qty, 0);
  return { id: a!.id, characterId: c!.id, token, has };
}

const sign = (body: string, t = Math.floor(Date.now() / 1000), secret = SECRET) => `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;
const hook = (type: string, object: object, extra: object = {}) => {
  const body = JSON.stringify({ type, data: { object }, ...extra });
  return post('/charter/stripe', body, { 'stripe-signature': sign(body) });
};
const until = async (id: number) => (await ctx.gameplay.charter!.of(id)).until;
const DAY = 86_400_000;
let k = 0;
const bought = (account: number, product: 'writ30' | 'writ14' = 'writ30') => {
  const n = `${Date.now()}_${k++}`;
  return { id: `cs_test_${n}`, payment_intent: `pi_${n}`, payment_status: 'paid', currency: 'gbp', amount_total: product === 'writ30' ? 499 : 279, metadata: { account: String(account), product } };
};
const invoice = (account: number, id = `in_${Date.now()}_${k++}`, reason = 'subscription_create') => ({
  id, amount_paid: 399, customer: 'cus_1', billing_reason: reason,
  parent: { subscription_details: { subscription: `sub_${account}`, metadata: { account: String(account) } } },
  lines: { data: [{ period: { start: 0, end: 30 * 86_400 } }] },
});

describe('paying for the Charter', () => {
  it('refuses a live Stripe key outright', () => {
    expect(() => loadConfig({ DATABASE_URL: 'postgres://x', REDIS_URL: 'redis://x', JWT_SECRET: 'x'.repeat(40), PUBLIC_ORIGIN: 'http://localhost', SMTP_URL: 'smtp://x', STRIPE_SECRET_KEY: 'sk_live_abc' })).toThrow(/test key/);
  });

  it('sends a signed-in player to Stripe with the server\'s own price', async () => {
    const a = await account();
    expect((await post('/charter/checkout', { product: 'charter' })).statusCode).toBe(401);
    const r = await post('/charter/checkout', { product: 'charter', price: 1 }, { authorization: `Bearer ${a.token}` });
    expect(r.json()).toEqual({ url: 'https://checkout.stripe.test/go' });
    const form = sent.at(-1)!.form;
    expect([form.get('mode'), form.get('line_items[0][price_data][unit_amount]'), form.get('line_items[0][price_data][currency]'), form.get('subscription_data[metadata][account]')]).toEqual(['subscription', '399', 'gbp', String(a.id)]);
  });

  it('takes nothing on an unsigned, stale, badly signed or live message', async () => {
    const a = await account();
    const body = JSON.stringify({ type: 'checkout.session.completed', data: { object: bought(a.id) } });
    for (const header of ['', sign(body, undefined, 'whsec_wrong'), sign(body, Math.floor(Date.now() / 1000) - 3600)]) expect((await post('/charter/stripe', body, { 'stripe-signature': header })).statusCode).toBe(400);
    expect((await hook('checkout.session.completed', bought(a.id), { livemode: true })).statusCode).toBe(400);
    expect(await a.has('royal_writ_30d')).toBe(0);
  });

  it('delivers a paid Writ once, and none unpaid or short-paid', async () => {
    const a = await account(), sale = bought(a.id);
    await hook('checkout.session.completed', { ...bought(a.id), payment_status: 'unpaid' });
    await hook('checkout.session.completed', { ...bought(a.id), amount_total: 1 });
    expect(await a.has('royal_writ_30d')).toBe(0);
    await Promise.all([hook('checkout.session.completed', sale), hook('checkout.session.completed', sale)]);
    await hook('checkout.session.completed', sale);
    expect(await a.has('royal_writ_30d')).toBe(1);
  });

  it('delivers a paid Writ to the bank even when the pack and the bank are both full', async () => {
    const a = await account();
    await ctx.db.delete(itemSlots).where(eq(itemSlots.characterId, a.characterId));
    await ctx.db.insert(itemSlots).values([
      ...Array.from({ length: 28 }, (_, slot) => ({ characterId: a.characterId, container: 'inventory' as const, slot, itemKey: 'bronze_sword', qty: 1 })),
      ...Array.from({ length: BANK_SLOTS }, (_, slot) => ({ characterId: a.characterId, container: 'bank' as const, slot, itemKey: 'bronze_sword', qty: 1 })),
    ]);
    expect((await hook('checkout.session.completed', bought(a.id))).statusCode).toBe(200);
    expect(await a.has('royal_writ_30d')).toBe(1);
  });

  it('will not delete a paying account until the payment is stopped, and then keeps only the record of sales', async () => {
    const a = await account();
    await hook('invoice.paid', invoice(a.id));
    const [row] = await ctx.db.select().from(accounts).where(eq(accounts.id, a.id));
    const held = await exportAccount(ctx.db, row!.email, { forPlayer: true });
    expect([held.charter.monthly.length, held.charter.purchases.length]).toEqual([1, 1]);
    await expect(deleteAccount(ctx.db, row!.email)).rejects.toThrow(/still pays/);
    await ctx.gameplay.payments!.cancelFor(a.id);
    expect(sent.at(-1)!.method).toBe('DELETE');
    await deleteAccount(ctx.db, row!.email);
    expect(await until(a.id)).toBe(0);
    expect(await ctx.db.select().from(charterPurchases).where(eq(charterPurchases.accountId, a.id))).toHaveLength(1);
  });

  it('adds a month for each paid invoice, once, and refuses a second subscription', async () => {
    const a = await account(), first = invoice(a.id), start = Date.now();
    await hook('invoice.paid', first);
    await hook('invoice.paid', first);
    const one = await until(a.id);
    expect(Math.round((one - start) / DAY)).toBe(31);
    await hook('invoice.paid', invoice(a.id, undefined, 'subscription_cycle'));
    expect((await until(a.id)) - one).toBe(30 * DAY);
    expect((await post('/charter/checkout', { product: 'charter' }, { authorization: `Bearer ${a.token}` })).statusCode).toBe(409);
    expect((await post('/charter/portal', {}, { authorization: `Bearer ${a.token}` })).statusCode).toBe(200);
  });

  it('sends a website buyer back to the account page, and tells it where the account stands', async () => {
    const a = await account(), auth = { authorization: `Bearer ${a.token}` };
    const me = async () => (await ctx.app.inject({ method: 'GET', url: '/charter/me', headers: auth })).json();
    expect((await ctx.app.inject({ method: 'GET', url: '/charter/me' })).statusCode).toBe(401);
    expect(await me()).toEqual({ until: 0, subscribed: false, renews: null, ends: null, barred: false, character: expect.stringMatching(/^P/) });
    await post('/charter/checkout', { product: 'charter', from: 'site' }, auth);
    expect(sent.at(-1)!.form.get('success_url')).toMatch(/\/account\?paid=1$/);
    expect(sent.at(-1)!.form.get('cancel_url')).toMatch(/\/account$/);
    await post('/charter/checkout', { product: 'writ14' }, auth);
    expect(sent.at(-1)!.form.get('success_url')).toMatch(/\/play\.html\?paid=1$/);
    expect((await post('/charter/checkout', { product: 'charter', from: 'https://elsewhere.example' }, auth)).statusCode).toBe(400);

    const inv = invoice(a.id);
    await hook('invoice.paid', inv);
    const paying = await me();
    expect([paying.subscribed, paying.renews, paying.ends, paying.until > Date.now()]).toEqual([true, PERIOD_END * 1000, null, true]);
    await post('/charter/portal', { from: 'site' }, auth);
    expect(sent.at(-1)!.form.get('return_url')).toMatch(/\/account$/);
    const sub = sent.filter((x) => x.path.startsWith('subscriptions/')).at(-1)!.path.slice(14);
    ending.add(sub);
    const cancelled = await me();
    expect([cancelled.renews, cancelled.ends]).toEqual([null, PERIOD_END * 1000]);
  });

  it('takes a refunded month\'s days back', async () => {
    const a = await account(), inv = invoice(a.id);
    await hook('invoice.paid', inv);
    invoiceOf.set('pi_month', inv.id);
    await hook('charge.refunded', { payment_intent: 'pi_month', refunded: true });
    expect(await until(a.id)).toBeLessThanOrEqual(Date.now());
  });

  it('takes back an unused Writ that is refunded, and bars nobody', async () => {
    const a = await account(), sale = bought(a.id);
    await hook('checkout.session.completed', sale);
    await hook('charge.refunded', { payment_intent: sale.payment_intent, refunded: true });
    await hook('charge.refunded', { payment_intent: sale.payment_intent, refunded: true });
    expect(await a.has('royal_writ_30d')).toBe(0);
    expect(await ctx.gameplay.payments!.barred(a.id)).toBe(false);
  });

  it('leaves a passed-on Writ with its new owner, and charges the buyer', async () => {
    const buyer = await account(), friend = await account(), sale = bought(buyer.id);
    await hook('invoice.paid', invoice(buyer.id));
    await hook('checkout.session.completed', sale);
    // as a gift would: the Writ is now someone else's
    await ctx.db.update(itemSlots).set({ characterId: friend.characterId }).where(sql`${itemSlots.characterId} = ${buyer.characterId} and ${itemSlots.itemKey} = 'royal_writ_30d'`);
    const before = await until(buyer.id);
    await hook('charge.dispute.created', { payment_intent: sale.payment_intent });
    expect(await friend.has('royal_writ_30d')).toBe(1);
    expect(before - (await until(buyer.id))).toBeGreaterThan(29 * DAY);
    expect(await ctx.gameplay.payments!.barred(buyer.id)).toBe(true);
    expect((await post('/charter/checkout', { product: 'writ30' }, { authorization: `Bearer ${buyer.token}` })).statusCode).toBe(403);
    const [row] = await ctx.db.select().from(charterPurchases).where(eq(charterPurchases.ref, sale.id));
    expect([row!.status, row!.short]).toEqual(['disputed', true]);
    await ctx.gameplay.payments!.lift(buyer.id);
    expect(await ctx.gameplay.payments!.barred(buyer.id)).toBe(false);
  });

  it('asks Stripe to send again a refund it cannot place yet', async () => {
    expect((await hook('charge.refunded', { payment_intent: 'pi_unknown', refunded: true })).statusCode).toBe(500);
  });
});
