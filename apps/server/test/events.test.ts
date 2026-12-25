import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { loadGameData } from '@hollowmere/game-data';
import { accounts, staffSettings } from '../src/db/schema.js';
import { WorldEvents } from '../src/engine/events.js';
import { createEventStore } from '../src/engine/eventStore.js';
import { makeApp, startSmtp, tokenFrom, uniq } from './helpers.js';

let smtp: Awaited<ReturnType<typeof startSmtp>>;
let ctx: Awaited<ReturnType<typeof makeApp>>;

beforeAll(async () => {
  smtp = await startSmtp();
  ctx = await makeApp(smtp.url, { LOGIN_RATE_LIMIT: '100' });
});
beforeEach(async () => {
  await ctx.db.delete(staffSettings).where(eq(staffSettings.key, 'world'));
  await ctx.gameplay.events!.start();
});
afterAll(async () => {
  await ctx.db.delete(staffSettings).where(eq(staffSettings.key, 'world'));
  await ctx.app.close();
  await smtp.close();
});

async function person(role: 'player' | 'moderator' | 'admin') {
  const id = uniq(), email = `e${id}@example.com`, password = 'correct horse battery';
  expect((await ctx.app.inject({ method: 'POST', url: '/auth/register', payload: { email, password, displayName: `E${id}`, over13: true } })).statusCode).toBe(201);
  await ctx.app.inject({ method: 'POST', url: '/auth/verify-email', payload: { token: tokenFrom(smtp.inbox.filter((m) => m.to === email).at(-1)) } });
  if (role !== 'player') await ctx.db.update(accounts).set({ role }).where(sql`lower(${accounts.email}) = ${email}`);
  const login = await ctx.app.inject({ method: 'POST', url: '/auth/login', payload: { email, password } });
  const token = (login.json() as { accessToken: string }).accessToken;
  const headers = { authorization: `Bearer ${token}` };
  return {
    get: (url: string) => ctx.app.inject({ method: 'GET', url, headers }),
    post: (url: string, payload: object) => ctx.app.inject({ method: 'POST', url, headers, payload }),
    run: (action: object, more: object = {}) => ctx.app.inject({ method: 'POST', url: '/admin/world', headers, payload: { action, ...more } }),
  };
}

describe('world events', () => {
  it('are the owner’s alone', async () => {
    const mod = await person('moderator');
    expect((await mod.get('/admin/world')).statusCode).toBe(403);
    expect((await mod.run({ do: 'clear' })).statusCode).toBe(403);
  });

  it('hold weather, sky and boosts until their time is up, over a restart too', async () => {
    const boss = await person('admin');
    expect((await boss.run({ do: 'weather', kind: 'storm', minutes: 30 })).statusCode).toBe(200);
    expect((await boss.run({ do: 'sky', kind: 'night', minutes: 10 })).statusCode).toBe(200);
    expect((await boss.run({ do: 'boost', kind: 'xp', minutes: 20 })).statusCode).toBe(200);
    expect((await boss.run({ do: 'weather', kind: 'hail', minutes: 30 })).statusCode).toBe(400);
    expect((await boss.get('/admin/world')).json()).toMatchObject({ weather: 'storm', sky: 'night', dropsUntil: 0 });
    let later = 0;
    const again = new WorldEvents(ctx.engine, ctx.gameplay, loadGameData(), createEventStore(ctx.db), () => Date.now() + later);
    await again.start();
    expect([again.status().weather, again.xpTimes(), again.dropRolls()]).toEqual(['storm', 2, 1]);
    later = 25 * 60_000;
    expect([again.status().weather, again.status().sky, again.xpTimes()]).toEqual(['storm', 'auto', 1]);
    later = 31 * 60_000;
    expect(again.status().weather).toBe('clear');
  });

  it('summons creatures that count for no quest, caps them, and clears them away', async () => {
    const boss = await person('admin');
    const places = (await boss.get('/admin/world')).json().places as string[];
    const spawn = { do: 'spawn', monster: 'mudling', count: 20, minutes: 5, drops: false, hostile: false, place: places[0] };
    for (let i = 0; i < 3; i++) expect((await boss.run(spawn)).statusCode).toBe(200);
    expect((await boss.get('/admin/world')).json().summoned).toBe(60);
    expect((await boss.run(spawn)).statusCode).toBe(409);
    expect((await boss.run({ ...spawn, monster: 'dragon_of_nowhere' })).statusCode).toBe(409);
    expect((await boss.run({ ...spawn, place: 'me' })).statusCode).toBe(409);
    expect((await boss.run({ do: 'clear' })).json().done).toBe('60 summoned monsters removed.');
    expect((await boss.get('/admin/world')).json().summoned).toBe(0);
  });

  it('runs booked events when due and not long after, and lets them be cancelled', async () => {
    let now = Date.now();
    const events = new WorldEvents(ctx.engine, ctx.gameplay, loadGameData(), createEventStore(ctx.db), () => now);
    await events.start();
    await expect(events.book(now - 1, { do: 'clear' }, 'x')).rejects.toThrow('next 30 days');
    await events.book(now + 60_000, { do: 'weather', kind: 'snow', minutes: 5 }, 'x');
    const gone = await events.book(now + 90_000, { do: 'weather', kind: 'fog', minutes: 5 }, 'x');
    await events.cancel(gone);
    await events.tick();
    expect(events.status().weather).toBe('clear');
    now += 61_000;
    await events.tick();
    expect([events.status().weather, events.status().booked.length]).toEqual(['snow', 0]);
    await events.book(now + 60_000, { do: 'weather', kind: 'fog', minutes: 5 }, 'x');
    now += 3_600_000;
    await events.tick();
    expect([events.status().weather, events.status().booked.length]).toEqual(['clear', 0]);
  });

  it('opens and shuts the fair by hand, and keeps the login message', async () => {
    const boss = await person('admin');
    await boss.run({ do: 'fair', mode: 'open' });
    expect((await boss.get('/admin/world')).json()).toMatchObject({ fair: 'open', fairOpen: true });
    await boss.run({ do: 'fair', mode: 'shut' });
    expect((await boss.get('/admin/world')).json().fairOpen).toBe(false);
    await boss.run({ do: 'fair', mode: 'dates' });
    expect((await boss.post('/admin/world/login-message', { text: 'Welcome back' })).statusCode).toBe(200);
    expect((await boss.get('/admin/world')).json().motd).toBe('Welcome back');
    expect((await boss.get('/admin/log')).json().entries[0].text).toBe('Login message: Welcome back');
  });
});
