import { createHmac, timingSafeEqual } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { PRICES, staffRole, writOf, type Product } from '@hollowmere/shared';
import type { Db, Tx } from '../db/client.js';
import { accounts, charterPurchases, charterSubscriptions, characters, exchangeListings } from '../db/schema.js';
import * as L from '../items/logic.js';
import type { ItemService } from '../items/service.js';
import { audit } from '../lib/audit.js';
import type { CharterService } from './charter.js';
import type { Gameplay } from './gameplay.js';
import type { ListingsService } from './listings.js';

/** What anyone holding the free Charter is told if they try to pay. */
export const FREE_REFUSAL = 'Membership is free for everyone at the moment. There is nothing to pay for.';

/** Where Stripe sends someone back to: the game, or the account page on the website. */
export type PaidFrom = 'game' | 'site';

/** Money, through Stripe. Nothing is given for anything but a signed message from Stripe saying it was paid. */
export interface PaymentsConfig { secret: string; webhookSecret: string; origin: string; /** The preview: only staff may see or buy. */ staffOnly?: boolean }
export class PaymentError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const NAMES: Record<Product, string> = { charter: 'The Wyrdmere Charter', writ30: 'Royal Writ (30 days)', writ14: 'Royal Writ (14 days)' };
const WRIT: Record<Exclude<Product, 'charter'>, string> = { writ30: 'royal_writ_30d', writ14: 'royal_writ_14d' };
const SIGNED_WITHIN_S = 300;
const API_VERSION = '2025-03-31.basil';

/** Stripe's signature over the exact bytes it sent: `t=<seconds>,v1=<hmac>`, refused if old. */
export function signedByStripe(body: string, header: string, secret: string, now = Date.now()) {
  const parts = header.split(',').map((p) => p.split('='));
  const t = Number(parts.find(([k]) => k === 't')?.[1]);
  if (!secret || !t || Math.abs(now / 1000 - t) > SIGNED_WITHIN_S) return false;
  const want = createHmac('sha256', secret).update(`${t}.${body}`).digest();
  return parts.some(([k, v]) => k === 'v1' && !!v && v.length === 64 && timingSafeEqual(Buffer.from(v, 'hex').length === 32 ? Buffer.from(v, 'hex') : Buffer.alloc(32), want));
}

interface StripeObject { [key: string]: any }

export class Payments {
  constructor(private readonly cfg: PaymentsConfig, private readonly db: Db, private readonly items: ItemService, private readonly charter: CharterService,
    private readonly listings: ListingsService, private readonly gp: Gameplay, private readonly http: typeof fetch = fetch) {}

  private async stripe(method: 'GET' | 'POST' | 'DELETE', path: string, form?: Record<string, string>): Promise<StripeObject> {
    const r = await this.http(`https://api.stripe.com/v1/${path}`, {
      method,
      headers: { authorization: `Bearer ${this.cfg.secret}`, 'stripe-version': API_VERSION, ...(form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) },
      ...(form ? { body: new URLSearchParams(form).toString() } : {}),
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await r.json().catch(() => ({}))) as StripeObject;
    if (!r.ok) throw new PaymentError(502, `The payment service refused: ${body.error?.message ?? r.status}`);
    return body;
  }

  /** During the preview, anyone who is not staff has the free Charter, exactly as before it: nothing to pay for. */
  private async freeFor(accountId: number) {
    if (!this.cfg.staffOnly) return false;
    const [a] = await this.db.select({ role: accounts.role }).from(accounts).where(eq(accounts.id, accountId));
    return !staffRole(a?.role);
  }
  private async shut(accountId: number) {
    if (await this.freeFor(accountId)) throw new PaymentError(403, FREE_REFUSAL);
  }

  /** Where to send someone to pay. Stripe takes the card; this server never sees it. */
  async checkout(accountId: number, product: Product, from: PaidFrom = 'game'): Promise<string> {
    await this.shut(accountId);
    const back = `${this.cfg.origin}/${from === 'site' ? 'account' : 'play.html'}`;
    if (await this.barred(accountId)) throw new PaymentError(403, 'A payment on this account was returned. Write to support before buying again.');
    const sub = product === 'charter';
    if (sub && (await this.subscription(accountId))) throw new PaymentError(409, 'This account already pays for the Charter.');
    const form: Record<string, string> = {
      mode: sub ? 'subscription' : 'payment',
      'payment_method_types[0]': 'card',
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'gbp',
      'line_items[0][price_data][unit_amount]': String(PRICES[product]),
      'line_items[0][price_data][product_data][name]': NAMES[product],
      client_reference_id: String(accountId),
      'metadata[account]': String(accountId),
      'metadata[product]': product,
      success_url: `${back}?paid=1`,
      cancel_url: back,
    };
    if (sub) {
      form['line_items[0][price_data][recurring][interval]'] = 'month';
      form['subscription_data[metadata][account]'] = String(accountId);
    }
    const session = await this.stripe('POST', 'checkout/sessions', form);
    return String(session.url);
  }

  /** Stripe's own page for changing the card or cancelling. */
  async portal(accountId: number, from: PaidFrom = 'game'): Promise<string> {
    await this.shut(accountId);
    const sub = await this.subscription(accountId);
    if (!sub) throw new PaymentError(404, 'This account has no Charter payment to manage.');
    return String((await this.stripe('POST', 'billing_portal/sessions', { customer: sub.customer, return_url: `${this.cfg.origin}/${from === 'site' ? 'account' : 'play.html'}` })).url);
  }

  /**
   * What the account page shows. The renewal date is asked of Stripe, which is the only one that knows about a
   * cancellation before it takes effect; if Stripe cannot be reached it is left out rather than guessed.
   */
  async status(accountId: number) {
    if (await this.freeFor(accountId)) return { free: true as const };
    const [sub, held, barred] = await Promise.all([this.subscription(accountId), this.charter.of(accountId), this.barred(accountId)]);
    let renews: number | null = null, ends: number | null = null;
    if (sub) {
      try {
        const s = await this.stripe('GET', `subscriptions/${sub.subscription}`);
        const period = Number(s.items?.data?.[0]?.current_period_end ?? s.current_period_end) || 0;
        if (s.cancel_at || s.cancel_at_period_end) ends = (Number(s.cancel_at) || period) * 1000 || null;
        else renews = period * 1000 || null;
      } catch (err) {
        if (!(err instanceof PaymentError) && !(err instanceof Error && /abort|timeout|fetch/i.test(`${err.name} ${err.message}`))) throw err;
      }
    }
    const [ch] = await this.db.select({ name: characters.name }).from(characters).where(eq(characters.accountId, accountId));
    return { until: held.until, subscribed: !!sub, renews, ends, barred, character: ch?.name ?? null };
  }

  async subscription(accountId: number) {
    const [row] = await this.db.select().from(charterSubscriptions).where(and(eq(charterSubscriptions.accountId, accountId), eq(charterSubscriptions.active, true)));
    return row ?? null;
  }
  async barred(accountId: number) {
    const [row] = await this.db.select({ ref: charterPurchases.ref }).from(charterPurchases).where(and(eq(charterPurchases.accountId, accountId), eq(charterPurchases.short, true))).limit(1);
    return !!row;
  }

  /** One message from Stripe, already checked as theirs. Safe to receive twice: Stripe does resend. */
  async event(type: string, o: StripeObject) {
    if (o.livemode === true) throw new PaymentError(400, 'Live payments are not switched on.');
    if (type === 'checkout.session.completed') return this.completed(o);
    if (type === 'invoice.paid') return this.invoicePaid(o);
    if (type === 'customer.subscription.deleted') return void (await this.db.update(charterSubscriptions).set({ active: false }).where(eq(charterSubscriptions.subscription, String(o.id))));
    if (type === 'charge.refunded') {
      if (o.refunded === true) return this.reverse(await this.refOf(o), false);
      return audit(this.db, 'charter.part_refund', { target: String(o.payment_intent), data: { refunded: o.amount_refunded, of: o.amount } });
    }
    if (type === 'charge.dispute.created') return this.reverse(await this.refOf(o), true);
    if (type === 'charge.dispute.closed' && o.status === 'won') return audit(this.db, 'charter.dispute_won', { target: String(o.payment_intent), data: { dispute: o.id } });
  }

  private async completed(s: StripeObject) {
    const account = Number(s.metadata?.account), product = s.metadata?.product as Product;
    if (!account || !(product in PRICES)) return;
    if (product === 'charter') {
      // days come with the invoice; this only notes who the subscription belongs to
      return this.noteSubscription(String(s.subscription), account, String(s.customer));
    }
    if (s.payment_status !== 'paid') return;
    if (s.currency !== 'gbp' || s.amount_total !== PRICES[product]) return audit(this.db, 'charter.wrong_amount', { target: String(s.id), data: { amount: s.amount_total, currency: s.currency, product } });
    const [ch] = await this.db.select({ id: characters.id }).from(characters).where(eq(characters.accountId, account));
    if (!ch) throw new PaymentError(500, 'No character to deliver to.');
    const item = WRIT[product], ref = String(s.id);
    const twice = new Error('already delivered');
    try {
      await this.items.mutate(ch.id, (c) => stow(c, item), 'writ_bought', async (tx) => {
        const first = await tx.insert(charterPurchases).values({ ref, accountId: account, product, days: writOf(item)!.durationDays, paymentIntent: s.payment_intent ? String(s.payment_intent) : null }).onConflictDoNothing().returning({ ref: charterPurchases.ref });
        if (!first.length) throw twice;
        await audit(tx, 'writ.bought', { actor: account, target: String(ch.id), data: { item, ref } });
      });
    } catch (err) {
      if (err === twice) return;
      throw err;
    }
    await this.gp.storesChanged(ch.id, `Your ${NAMES[product]} has come to your bank.`);
  }

  private async noteSubscription(subscription: string, accountId: number, customer: string) {
    if (!subscription.startsWith('sub_')) return;
    await this.db.insert(charterSubscriptions).values({ subscription, accountId, customer }).onConflictDoNothing();
  }

  private async invoicePaid(inv: StripeObject) {
    const details = inv.parent?.subscription_details ?? inv.subscription_details;
    const subscription = String(details?.subscription ?? inv.subscription ?? '');
    const account = Number(details?.metadata?.account);
    if (!account || !subscription || !(inv.amount_paid > 0)) return;
    const period = inv.lines?.data?.[0]?.period;
    const month = period ? Math.round((period.end - period.start) / 86_400) : 30;
    // a day over on the first month, so that a renewal paid an hour late never shuts anyone out
    const days = Math.max(1, Math.min(32, month)) + (inv.billing_reason === 'subscription_create' ? 1 : 0);
    const ref = `inv:${inv.id}`;
    await this.noteSubscription(subscription, account, String(inv.customer));
    await this.db.transaction(async (tx) => {
      const first = await tx.insert(charterPurchases).values({ ref, accountId: account, product: 'charter', days }).onConflictDoNothing().returning({ ref: charterPurchases.ref });
      if (first.length) await this.charter.grant(account, days, 'payment', ref, tx);
    });
    await this.gp.charterChanged(account);
  }

  /** Which of our sales a charge or dispute is about. Not found yet: an error, so that Stripe sends it again. */
  private async refOf(o: StripeObject): Promise<string> {
    const intent = String(o.payment_intent ?? '');
    if (intent) {
      const [row] = await this.db.select({ ref: charterPurchases.ref }).from(charterPurchases).where(eq(charterPurchases.paymentIntent, intent));
      if (row) return row.ref;
      const found = await this.stripe('GET', `invoice_payments?payment[type]=payment_intent&payment[payment_intent]=${encodeURIComponent(intent)}`);
      const invoice = found.data?.[0]?.invoice;
      if (invoice) return `inv:${invoice}`;
    }
    throw new PaymentError(500, 'No sale is on record for that charge yet.');
  }

  /**
   * The money has gone back. A Writ still with its buyer (pack, bank or board) is taken. One already redeemed, given
   * or sold is left where it is, since whoever holds it did nothing wrong: the buyer loses the same days of their own
   * Charter instead, and may not deal in Writs or buy again until staff say so.
   */
  private async reverse(ref: string, disputed: boolean) {
    const [sale] = await this.db.select().from(charterPurchases).where(eq(charterPurchases.ref, ref));
    if (!sale) throw new PaymentError(500, 'That sale is not on record yet.');
    if (sale.status !== 'paid') return;
    const done = new Error('already returned');
    const claim = async (tx: Tx, short: boolean) => {
      const first = await tx.update(charterPurchases).set({ status: disputed ? 'disputed' : 'refunded', short }).where(and(eq(charterPurchases.ref, ref), eq(charterPurchases.status, 'paid'))).returning({ ref: charterPurchases.ref });
      if (!first.length) throw done;
      await audit(tx, 'charter.money_returned', { target: String(sale.accountId), data: { ref, product: sale.product, disputed, short } });
    };
    const [ch] = await this.db.select({ id: characters.id }).from(characters).where(eq(characters.accountId, sale.accountId));
    try {
      if (sale.product === 'charter') {
        await this.db.transaction(async (tx) => {
          await claim(tx, disputed);
          await this.charter.revoke(sale.accountId, sale.days, tx);
        });
      } else if (!(ch && (await this.takeBack(ch.id, WRIT[sale.product as 'writ30' | 'writ14'], claim)))) {
        await this.db.transaction(async (tx) => {
          await claim(tx, true);
          await this.charter.revoke(sale.accountId, sale.days, tx);
        });
      }
    } catch (err) {
      if (err !== done) throw err;
      return;
    }
    if (disputed && sale.product === 'charter') await this.cancelFor(sale.accountId);
    await this.gp.charterChanged(sale.accountId);
    if (ch) await this.gp.storesChanged(ch.id, 'A payment was returned, and what it bought has been taken back.');
  }

  /** Takes one such Writ from its buyer, if they still have it anywhere. */
  private async takeBack(characterId: number, item: string, claim: (tx: Tx, short: boolean) => Promise<void>): Promise<boolean> {
    const none = new L.ItemError('not_held', 'Not held.');
    try {
      await this.items.mutate(characterId, (c) => {
        const at = [c.inventory, c.bank, c.mount].map((list) => ({ list, i: list.findIndex((s) => s?.item === item) })).find((x) => x.i >= 0);
        if (!at) throw none;
        const s = at.list[at.i]!;
        at.list[at.i] = s.qty > 1 ? { item, qty: s.qty - 1 } : null;
      }, 'writ_returned', (tx) => claim(tx, false));
      return true;
    } catch (err) {
      if (err !== none) throw err;
    }
    const [listed] = await this.db.select({ id: exchangeListings.id }).from(exchangeListings).where(and(eq(exchangeListings.sellerId, characterId), eq(exchangeListings.item, item), sql`${exchangeListings.qty} > 0`)).limit(1);
    if (!listed) return false;
    return this.db.transaction(async (tx) => {
      if ((await this.listings.take(listed.id, 1, tx)) !== 1) return false;
      await claim(tx, false);
      return true;
    });
  }

  /** Stops the monthly payment at Stripe: after a chargeback, and before an account is deleted. */
  async cancelFor(accountId: number) {
    const sub = await this.subscription(accountId);
    if (!sub) return;
    await this.stripe('DELETE', `subscriptions/${sub.subscription}`);
    await this.db.update(charterSubscriptions).set({ active: false }).where(eq(charterSubscriptions.subscription, sub.subscription));
  }

  /** Staff: lets an account deal in Writs and buy again. */
  async lift(accountId: number) {
    await this.db.update(charterPurchases).set({ short: false }).where(eq(charterPurchases.accountId, accountId));
  }
}

/**
 * Something paid for goes to the bank, and always fits: a full pack or a full bank must never leave a buyer with
 * nothing. A full bank holds it one place over, as it already does for a Patron whose Charter has run out.
 */
export function stow(c: L.Containers, item: string) {
  const held = c.bank.find((s) => s?.item === item);
  if (held) return void (held.qty += 1);
  const gap = c.bank.indexOf(null);
  if (gap >= 0) c.bank[gap] = { item, qty: 1 };
  else c.bank.push({ item, qty: 1 });
}
