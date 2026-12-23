import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { levelForXp, xpForLevel } from '@hollowmere/shared';
import { accounts, characters, characterSkills, exchangeListings, exchangePriceHistory } from '../src/db/schema.js';
import { createPriceHistory, KEEP_DAYS } from '../src/site/price-history.js';
import { createCache } from '../src/site/cache.js';
import { makeApp, startSmtp } from './helpers.js';

let smtp: Awaited<ReturnType<typeof startSmtp>>;
let ctx: Awaited<ReturnType<typeof makeApp>>;
let ip = 0;
/** Each request from a fresh address, so the tests are not caught by the rate limit they are not testing. */
const get = (url: string, address = `10.1.${Math.floor(++ip / 250)}.${ip % 250}`) => ctx.app.inject({ method: 'GET', url, remoteAddress: address });
const HOUR = 3_600_000, DAY = 24 * HOUR;
const SKILLS = ['attack', 'strength', 'defence', 'hitpoints', 'ranged', 'magic', 'woodcutting', 'mining', 'fishing', 'cooking', 'firemaking', 'smithing', 'fletching', 'crafting', 'farming'];
const ids = new Map<string, number>();

async function person(name: string, xp: Record<string, number>, over: { mode?: 'wayfarer' | 'lone_hearth' | 'emberbound'; bannedUntil?: Date; role?: 'admin' } = {}) {
  const [a] = await ctx.db.insert(accounts).values({ email: `${name}@secret.example`, passwordHash: 'x', displayName: name, bannedUntil: over.bannedUntil ?? null, role: over.role ?? 'player' }).returning();
  const [c] = await ctx.db.insert(characters).values({ accountId: a!.id, name, x: 0, y: 0, mode: over.mode ?? 'wayfarer' }).returning();
  await ctx.db.insert(characterSkills).values(SKILLS.map((skill) => ({ characterId: c!.id, skill, xp: xp[skill] ?? (skill === 'hitpoints' ? xpForLevel(10) : 0) })));
  ids.set(name, c!.id);
}

beforeAll(async () => {
  smtp = await startSmtp();
  ctx = await makeApp(smtp.url);
  // other files' players would muddle the ranks
  await ctx.db.execute(sql`delete from accounts`);
  await ctx.db.delete(exchangePriceHistory);
  await person('Ada', { mining: xpForLevel(60), attack: xpForLevel(40) });
  await person('Bel', { mining: xpForLevel(50), woodcutting: xpForLevel(70) }, { mode: 'lone_hearth' });
  await person('Cyn', { mining: xpForLevel(50) }, { mode: 'emberbound' });
  await person('Dov', { mining: xpForLevel(20) });
  await person('Steward', { mining: xpForLevel(99), attack: xpForLevel(99) }, { role: 'admin' });
  await person('Newcomer', {});
  await person('Villain', { mining: xpForLevel(99), attack: xpForLevel(99) }, { bannedUntil: new Date(Date.now() + DAY) });
  await person('Forgiven', { mining: xpForLevel(10) }, { bannedUntil: new Date(Date.now() - DAY) });
});
afterAll(async () => {
  await ctx.app.close();
  await smtp.close();
});

const names = (r: { json(): { rows: { name: string }[] } }) => r.json().rows.map((x) => x.name);
const ranks = (r: { json(): { rows: { rank: number }[] } }) => r.json().rows.map((x) => x.rank);

describe('highscore tables', () => {
  it('works out levels in the database exactly as the game does', async () => {
    const xps = [0, 1, ...[2, 3, 10, 50, 98, 99].flatMap((l) => [xpForLevel(l) - 1, xpForLevel(l), xpForLevel(l) + 1]), 50_000_000];
    const table = `'{${Array.from({ length: 99 }, (_, i) => xpForLevel(i + 1)).join(',')}}'::bigint[]`;
    for (const xp of xps) {
      const [r] = (await ctx.db.execute(sql`select width_bucket(${xp}::bigint, ${sql.raw(table)}) as l`)) as unknown as { l: number }[];
      expect(r!.l).toBe(levelForXp(xp));
    }
  });

  it('ranks a skill by experience, shares ranks on ties, and leaves out the banned and the untried', async () => {
    const r = await get('/highscores/table?skill=mining');
    expect(r.statusCode).toBe(200);
    expect(names(r)).toEqual(['Ada', 'Bel', 'Cyn', 'Dov', 'Forgiven']);
    expect(ranks(r)).toEqual([1, 2, 2, 4, 5]);
    expect(r.json().total).toBe(5);
    expect(r.json().rows[0]).toEqual({ rank: 1, name: 'Ada', mode: 'wayfarer', combat: expect.any(Number), level: 60, xp: xpForLevel(60) });
  });

  it('keeps ties ranked right across pages', async () => {
    const second = await get('/highscores/table?skill=mining&size=2&page=2');
    expect(names(second)).toEqual(['Cyn', 'Dov']);
    expect(ranks(second)).toEqual([2, 4]);
    const past = await get('/highscores/table?skill=mining&size=2&page=9');
    expect(past.json().rows).toEqual([]);
    expect(past.json().total).toBe(5);
    expect((await get('/highscores/table?page=9')).json().total).toBe(5);
  });

  it('ranks overall by total level then experience, without those who have not played', async () => {
    const r = await get('/highscores/table');
    expect(names(r)).toEqual(['Bel', 'Ada', 'Cyn', 'Dov', 'Forgiven']);
    expect(ranks(r)).toEqual([1, 2, 3, 4, 5]);
    const bel = r.json().rows[0];
    expect(bel.level).toBe(50 + 70 + 10 + 12); // two trained, hitpoints, and twelve at level 1
    expect(bel.combat).toBe(3 > Math.floor((13 / 4) * 1.15) ? 3 : Math.floor((13 / 4) * 1.15));
  });

  it('filters by way of playing', async () => {
    expect(names(await get('/highscores/table?skill=mining&mode=lone_hearth'))).toEqual(['Bel']);
    expect(names(await get('/highscores/table?mode=emberbound'))).toEqual(['Cyn']);
    expect(ranks(await get('/highscores/table?skill=mining&mode=wayfarer'))).toEqual([1, 2, 3]);
  });

  it('opens the page a named adventurer is on', async () => {
    const r = await get('/highscores/table?skill=mining&size=2&find=dov');
    expect(r.json().page).toBe(2);
    expect(r.json().found).toBe('Dov');
    expect((await get('/highscores/table?size=2&find=Forgiven')).json().page).toBe(3);
    const none = await get('/highscores/table?skill=mining&find=Villain');
    expect(none.json().found).toBeNull();
    expect(none.json().page).toBe(1);
  });

  it('refuses bad input', async () => {
    for (const q of ['skill=cheating', 'mode=iron', 'page=0', 'page=abc', 'size=51', 'size=-1', 'find=%27%20or%201=1', "skill=mining'--"]) {
      expect((await get(`/highscores/table?${q}`)).statusCode, q).toBe(400);
    }
    for (const q of ['', 'name=', 'name=%25', 'name=' + 'x'.repeat(21), 'name=a&name=b']) expect((await get(`/highscores/player?${q}`)).statusCode, q).toBe(400);
  });

  it('limits how fast one address may ask', async () => {
    let last = 200;
    for (let i = 0; i < 31; i++) last = (await get('/highscores/player?name=Ada', '10.9.9.9')).statusCode;
    expect(last).toBe(429);
  });
});

describe('player card', () => {
  it('gives rank and level in every skill', async () => {
    const r = await get('/highscores/player?name=CYN');
    expect(r.statusCode).toBe(200);
    const c = r.json();
    expect(c.name).toBe('Cyn');
    expect(c.mode).toBe('emberbound');
    expect(c.total.rank).toBe(3);
    expect(c.skills).toHaveLength(17);
    expect(c.skills.find((s: { id: string }) => s.id === 'mining')).toMatchObject({ level: 50, rank: 2 });
    expect(c.skills.find((s: { id: string }) => s.id === 'hitpoints')).toMatchObject({ level: 10, rank: null });
    expect((await get('/highscores/player?name=Newcomer')).json().total.rank).toBeNull();
  });

  it('never lists staff or the banned, and says nothing private', async () => {
    expect((await get('/highscores/player?name=Dov')).statusCode).toBe(200);
    expect((await get('/highscores/player?name=Steward')).statusCode).toBe(404);
    expect((await get('/highscores/table?find=Steward')).json().found).toBeNull();
    expect((await get('/highscores/player?name=Villain')).statusCode).toBe(404);
    expect((await get('/highscores/player?name=Nobody')).statusCode).toBe(404);
    const all = [await get('/highscores/player?name=Dov'), await get('/highscores/table'), await get('/highscores'), await get('/highscores/table?skill=attack')];
    for (const r of all) {
      expect(r.body).not.toMatch(/secret\.example|Villain|Steward|accountId|account_id|characterId|"id":\d|"role"/);
    }
  });

  it('keeps the first highscores reply in its old shape', async () => {
    const b = (await get('/highscores')).json();
    expect(Object.keys(b)).toEqual(['overall', 'skills']);
    expect(b.skills).toHaveLength(17);
    expect(b.skills.find((s: { id: string }) => s.id === 'mining').top[0]).toEqual({ name: 'Ada', level: 60, xp: xpForLevel(60) });
    expect(b.overall).toHaveLength(5);
  });
});

describe('price history and the public market', () => {
  const quiet = { error: () => {} };
  // The brokers start with no raw goods, so these have what players would have sold to them.
  beforeAll(() => {
    for (const [item, stock] of [['iron_ore', 45], ['oak_logs', 60]] as const) Object.assign(ctx.gameplay.market.entry(item)!, { stock });
  });

  it('keeps one row per item per hour, with the hour’s high and low', async () => {
    const market = ctx.gameplay.market;
    let now = Math.floor(Date.now() / HOUR) * HOUR;
    const h = createPriceHistory(ctx.db, market, quiet, () => now);
    const e = market.entries.get('iron_ore')!;
    const rowsFor = async () => ctx.db.select().from(exchangePriceHistory).where(sql`item = 'iron_ore'`).orderBy(exchangePriceHistory.hour);
    expect(await h.sample()).toBe(market.entries.size);
    const base = (await rowsFor())[0]!.ask;
    e.drift = 1.8; now += 60_000; await h.sample();
    e.drift = 0.9; now += 60_000; await h.sample();
    let rows = await rowsFor();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.askHigh).toBeGreaterThan(base);
    expect(rows[0]!.askLow).toBeLessThanOrEqual(rows[0]!.ask);
    now += HOUR; await h.sample();
    rows = await rowsFor();
    expect(rows).toHaveLength(2);
    e.drift = 1;
  });

  it('prunes what is older than ninety days', async () => {
    await ctx.db.insert(exchangePriceHistory).values({ item: 'coal', hour: new Date(Date.now() - (KEEP_DAYS + 1) * DAY), ask: 1, bid: 1, askHigh: 1, askLow: 1, stock: 1 });
    await createPriceHistory(ctx.db, ctx.gameplay.market, quiet).sample();
    const [r] = (await ctx.db.execute(sql`select count(*)::int as n from exchange_price_history where hour < now() - interval '90 days'`)) as unknown as { n: number }[];
    expect(r!.n).toBe(0);
  });

  it('shrugs off a database that is down', async () => {
    let logged = 0;
    const broken = { insert: () => { throw new Error('gone'); }, delete: () => { throw new Error('gone'); } };
    const h = createPriceHistory(broken as never, ctx.gameplay.market, { error: () => { logged++; } });
    await expect(h.sample()).resolves.toBe(0);
    await expect(h.sample()).resolves.toBe(0);
    expect(logged).toBe(1);
  });

  it('serves prices, change since yesterday and listings, without moving the market', async () => {
    const day = new Date(Math.floor((Date.now() - 25 * HOUR) / HOUR) * HOUR);
    await ctx.db.insert(exchangePriceHistory).values({ item: 'oak_logs', hour: day, ask: 1, bid: 0, askHigh: 1, askLow: 1, stock: 5 });
    await ctx.db.insert(exchangeListings).values([
      { sellerId: ids.get('Ada')!, sellerName: 'Ada', item: 'oak_logs', qty: 4, price: 30 },
      { sellerId: ids.get('Villain')!, sellerName: 'Villain', item: 'oak_logs', qty: 1, price: 1 },
    ]);
    const before = JSON.stringify([...ctx.gameplay.market.entries]);
    const r = await get('/market');
    expect(r.statusCode).toBe(200);
    const b = r.json();
    const oak = b.items.find((i: { key: string }) => i.key === 'oak_logs');
    expect(oak).toMatchObject({ name: 'Oak logs', category: 'Timber', stock: 60, change: oak.buy - 1 });
    expect(b.items.find((i: { key: string }) => i.key === 'coins')).toBeUndefined();
    expect(b.listings).toEqual([{ item: 'oak_logs', qty: 4, price: 30, seller: 'Ada', at: expect.any(String) }]);
    expect(r.body).not.toMatch(/secret\.example|Villain|Steward|sellerId|seller_id|drift/);
    expect(JSON.stringify([...ctx.gameplay.market.entries])).toBe(before);
    expect((await ctx.app.inject({ method: 'POST', url: '/market', payload: {} })).statusCode).toBe(404);
  });

  it('serves a chart of only what was recorded', async () => {
    const empty = (await get('/market/rough_gem/history?days=30')).json();
    expect(empty).toMatchObject({ points: [], high: null, low: null });
    const r = (await get('/market/oak_logs/history?days=7')).json();
    expect(r.points.length).toBeGreaterThanOrEqual(2);
    expect(r.low).toBe(1);
    expect(r.high).toBeGreaterThan(1);
    expect(r.points[0]).toEqual({ t: expect.any(String), buy: 1, sell: 0, high: 1, low: 1, stock: 5 });
    expect((await get('/market/oak_logs/history?days=90')).json().bucketHours).toBe(24);
  });

  it('refuses bad chart requests', async () => {
    expect((await get('/market/oak_logs/history?days=8')).statusCode).toBe(400);
    expect((await get('/market/OAK%20LOGS/history')).statusCode).toBe(400);
    expect((await get('/market/no_such_thing/history')).statusCode).toBe(404);
    expect((await get('/market/coins/history')).statusCode).toBe(404);
  });
});

describe('the short cache', () => {
  it('shares one answer, forgets failures and stays small', async () => {
    const cache = createCache(1000, 2);
    let n = 0;
    const make = async () => ++n;
    expect(await Promise.all([cache('a', make), cache('a', make)])).toEqual([1, 1]);
    await expect(cache('bad', async () => { throw new Error('no'); })).rejects.toThrow('no');
    expect(await cache('bad', make)).toBe(2);
    await cache('c', make);
    expect(await cache('a', make)).toBe(4);
  });
});
