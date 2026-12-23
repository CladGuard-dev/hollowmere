import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { GameData, Item } from '@hollowmere/game-data';
import type { Db } from '../db/client.js';
import type { Market } from '../engine/market.js';
import { createCache } from './cache.js';

/*
 * The Exchange, read from outside. Everything here only looks: no route moves a price, takes stock
 * or names anyone beyond the character name a listing already shows on the board in the game.
 */
export const CATEGORIES = ['Weapons', 'Armour', 'Ammunition', 'Tools', 'Ores and bars', 'Timber', 'Hides and cloth', 'Food and farming', 'Other'] as const;
export function categoryOf(i: Item): (typeof CATEGORIES)[number] {
  const piece = i.look?.piece;
  if (i.ammo || piece === 'arrowheads' || piece === 'shafts') return 'Ammunition';
  if (i.tool) return 'Tools';
  if (i.equip) return i.equip.slot === 'weapon' ? 'Weapons' : 'Armour';
  if (i.heal || piece === 'seed' || /^raw_/.test(i.key)) return 'Food and farming';
  if (piece === 'ore' || piece === 'bar') return 'Ores and bars';
  if (piece === 'logs') return 'Timber';
  if (i.look?.family === 'hide' || i.look?.family === 'fabric') return 'Hides and cloth';
  return 'Other';
}

const HOUR = 3_600_000;
/** How wide each point of the chart is, so that no range sends more than a couple of hundred. */
const BUCKET_HOURS = { 7: 1, 30: 4, 90: 24 } as const;

export function registerMarketRoutes(app: FastifyInstance, db: Db, market: Market, game: GameData, now: () => number = Date.now) {
  const board = createCache(10_000, 1), charts = createCache(60_000, 600);
  const goods = game.items.filter((i) => market.deals(i.key));
  const limit = (max: number) => ({ config: { rateLimit: { max, timeWindow: '1 minute' } } });
  const run = async <T>(q: ReturnType<typeof sql>) => (await db.execute(q)) as unknown as T[];
  const at = (ms: number) => sql`${new Date(ms).toISOString()}::timestamptz`;

  app.get('/market', limit(30), async (_req, reply) => reply.send(await board('all', async () => {
    const t = now();
    // yesterday's price: the last one written a day or more ago, but not older than two days
    let before = new Map<string, number>(), since: string | null = null, listings: { item: string; qty: number; price: number; seller: string; at: string }[] = [];
    let partial = false;
    try {
      before = new Map((await run<{ item: string; ask: number }>(sql`SELECT DISTINCT ON (item) item, ask FROM exchange_price_history
        WHERE hour <= ${at(t - 24 * HOUR)} AND hour > ${at(t - 48 * HOUR)} ORDER BY item, hour DESC`)).map((r) => [r.item, r.ask]));
      const [first] = await run<{ h: string | null }>(sql`SELECT min(hour) AS h FROM exchange_price_history`);
      since = first?.h ? new Date(first.h).toISOString() : null;
      listings = (await run<{ item: string; qty: number; price: number; seller: string; at: string }>(sql`SELECT l.item, l.qty, l.price, l.seller_name AS seller, l.created_at AS at
        FROM exchange_listings l JOIN characters c ON c.id = l.seller_id JOIN accounts a ON a.id = c.account_id
        WHERE a.banned_until IS NULL OR a.banned_until <= now() ORDER BY l.id DESC LIMIT 100`))
        .map((l) => ({ ...l, at: new Date(l.at).toISOString() }));
    } catch (err) {
      // the brokers' floor is in memory, so prices still show when the database cannot
      app.log.error({ err }, 'market history unreadable');
      partial = true;
    }
    return {
      at: new Date(t).toISOString(), since, partial, categories: CATEGORIES,
      items: goods.map((i) => {
        const { stock, drift } = market.peek(i.key);
        const buy = market.ask(i.key, drift), was = before.get(i.key);
        return { key: i.key, name: i.name, category: categoryOf(i), tier: i.look?.tier ?? null, buy, sell: market.bid(i.key, drift), stock, change: was === undefined ? null : buy - was };
      }),
      listings: listings.filter((l) => market.deals(l.item)),
    };
  })));

  app.get('/market/:item/history', limit(60), async (req, reply) => {
    const p = z.object({ item: z.string().max(64).regex(/^[a-z][a-z0-9_]*$/) }).safeParse(req.params);
    const q = z.object({ days: z.enum(['7', '30', '90']).default('7') }).safeParse(req.query);
    if (!p.success || !q.success) return reply.status(400).send({ error: 'market', message: 'Choose an item and 7, 30 or 90 days.' });
    const item = p.data.item;
    if (!market.deals(item)) return reply.status(404).send({ error: 'not_found', message: 'The brokers do not deal in that.' });
    const days = Number(q.data.days) as 7 | 30 | 90;
    return reply.send(await charts(`${item}:${days}`, async () => {
      const wide = BUCKET_HOURS[days], secs = wide * 3600;
      const points = await run<{ t: number; buy: number; sell: number; high: number; low: number; stock: number }>(sql`
        SELECT (floor(extract(epoch FROM hour) / ${sql.raw(String(secs))}) * ${sql.raw(String(secs))})::float8 AS t,
          (array_agg(ask ORDER BY hour DESC))[1] AS buy, (array_agg(bid ORDER BY hour DESC))[1] AS sell,
          max(ask_high) AS high, min(ask_low) AS low, (array_agg(stock ORDER BY hour DESC))[1] AS stock
        FROM exchange_price_history WHERE item = ${item} AND hour >= ${at(now() - days * 24 * HOUR)} GROUP BY 1 ORDER BY 1`);
      return {
        item, days, bucketHours: wide,
        high: points.length ? Math.max(...points.map((r) => r.high)) : null,
        low: points.length ? Math.min(...points.map((r) => r.low)) : null,
        points: points.map((r) => ({ ...r, t: new Date(r.t * 1000).toISOString() })),
      };
    }));
  });
}
