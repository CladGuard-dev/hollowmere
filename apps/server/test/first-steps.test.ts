import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { WebSocket } from 'ws';
import { BALANCE, PROTOCOL_VERSION, RUN_ENERGY_MAX } from '@hollowmere/shared';
import { courtyardOf } from '@hollowmere/world';
import { accounts, characters, firstSteps } from '../src/db/schema.js';
import { cleanUp } from '../src/ops/cleanup.js';
import { makeApp, startSmtp, tokenFrom, uniq } from './helpers.js';

BALANCE.makeTicks = 0;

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

async function register(verify = true) {
  const id = uniq();
  const email = `f${id}@example.com`, password = 'correct horse battery', name = `F${id}`;
  expect((await ctx.app.inject({ method: 'POST', url: '/auth/register', payload: { email, password, displayName: name, over13: true } })).statusCode).toBe(201);
  const [a] = await ctx.db.select().from(accounts).where(sql`lower(${accounts.email}) = ${email}`);
  let token = '';
  if (verify) {
    await ctx.app.inject({ method: 'POST', url: '/auth/verify-email', payload: { token: tokenFrom(smtp.inbox.filter((m) => m.to === email).at(-1)) } });
    token = ((await ctx.app.inject({ method: 'POST', url: '/auth/login', payload: { email, password } })).json() as { accessToken: string }).accessToken;
  }
  const [c] = await ctx.db.select().from(characters).where(eq(characters.accountId, a!.id));
  return { id: a!.id, characterId: c!.id, name, token };
}
async function until(ok: () => boolean) {
  for (let i = 0; i < 300 && !ok(); i++) await new Promise((r) => setTimeout(r, 20));
  expect(ok()).toBe(true);
}
const marks = async (characterId: number) => (await ctx.db.select().from(firstSteps).where(eq(firstSteps.characterId, characterId))).map((m) => m.mark).sort();
type List = { steps: string[]; players: { name: string; confirmed: string | null; in: string | null; left: string | null; steps: (string | null)[]; lastSeen: string | null }[] };
const list = (token: string, query = '') => ctx.app.inject({ method: 'GET', url: `/admin/newplayers${query}`, headers: { authorization: `Bearer ${token}` } });

describe('new players’ first steps', () => {
  it('records each step of the yard and the gate, once, and shows them to the owner alone', async () => {
    const boss = await register(), mod = await register(), stranger = await register(false), who = await register();
    await ctx.db.update(accounts).set({ role: 'admin' }).where(eq(accounts.id, boss.id));
    await ctx.db.update(accounts).set({ role: 'moderator' }).where(eq(accounts.id, mod.id));
    expect(await marks(who.characterId)).toEqual([]);

    const ws = new WebSocket(`ws://${origin}/ws`, { headers: { origin: 'http://localhost:5173' } });
    await new Promise((r) => ws.once('open', r));
    ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token: who.token, energy: RUN_ENERGY_MAX }));
    await until(() => ctx.gameplay.data.has(who.id));
    await ctx.gameplay.idle();
    // the mark is written just after the player is loaded, so give it a moment to land
    for (let i = 0; i < 100 && !(await marks(who.characterId)).includes('in'); i++) await new Promise((r) => setTimeout(r, 50));
    expect(await marks(who.characterId)).toEqual(['in']);

    const gp = ctx.gameplay, p = ctx.engine.players.get(who.id)!, d = gp.data.get(who.id)!;
    const court = courtyardOf(ctx.world.data), W = ctx.world.W;
    const def = ctx.gameData.deedMap.get('E00')!;
    const beside = () => ctx.engine.teleport(p.id, court.spawn.x, court.spawn.y - 1);
    for (const step of def.steps) {
      const c = step.check;
      if (c.kind === 'talk') { beside(); gp.handle(p, { t: 'deed', seq: 1, id: 'E00' }); }
      else if (c.kind === 'wear') { d.inv.equipment[0] = { item: c.item, qty: 1 }; gp.bump(p, d, 'fires', 0); }
      else if (c.kind === 'stat') gp.bump(p, d, c.stat, c.gte);
      await gp.idle(); await gp.idle();
    }
    expect(d.deeds.get('E00')!.done).toBe(true);
    ctx.engine.teleport(p.id, court.gate.x, court.gate.y + 1);
    gp.handle(p, { t: 'interact', seq: 2, objectId: court.gate.y * W + court.gate.x, option: 0 });
    for (let i = 0; i < 100 && !(await marks(who.characterId)).includes('left'); i++) await new Promise((r) => setTimeout(r, 50));
    expect(await marks(who.characterId)).toEqual(['in', 'left', ...def.steps.map((_, i) => `court_${i + 1}`)].sort());
    ws.close();

    expect((await list(mod.token)).statusCode).toBe(403);
    expect((await list(who.token)).statusCode).toBe(403);
    const got = (await list(boss.token)).json() as List;
    expect(got.steps).toHaveLength(def.steps.length);
    const row = got.players.find((x) => x.name === who.name)!;
    expect(row.confirmed && row.in && row.left && row.lastSeen).toBeTruthy();
    expect(row.steps.every(Boolean)).toBe(true);
    expect(got.players.find((x) => x.name === stranger.name)).toMatchObject({ confirmed: null, in: null, left: null, lastSeen: null });
    // staff are not testers, and nobody's address is on it
    expect(got.players.some((x) => x.name === boss.name || x.name === mod.name)).toBe(false);
    expect((await list(boss.token)).body).not.toContain('@example.com');
    // older sign-ups fall outside the window asked for
    await ctx.db.update(accounts).set({ createdAt: new Date(Date.now() - 5 * 3_600_000) }).where(eq(accounts.id, stranger.id));
    expect(((await list(boss.token, '?hours=3')).json() as List).players.some((x) => x.name === stranger.name)).toBe(false);
  });

  it('forgets them after ninety days', async () => {
    const who = await register(false);
    await ctx.db.insert(firstSteps).values([
      { characterId: who.characterId, mark: 'in', at: new Date(Date.now() - 91 * 86_400_000) },
      { characterId: who.characterId, mark: 'left', at: new Date(Date.now() - 89 * 86_400_000) },
    ]);
    await cleanUp(ctx.db);
    expect(await marks(who.characterId)).toEqual(['left']);
  });
});
