import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { eq } from 'drizzle-orm';
import type { AddressInfo } from 'node:net';
import { PROTOCOL_VERSION } from '@hollowmere/shared';
import { TILE } from '@hollowmere/world';
import { accounts, characterDeeds, characters } from '../src/db/schema.js';
import { makeApp, startSmtp, tokenFrom, uniq } from './helpers.js';

let smtp: Awaited<ReturnType<typeof startSmtp>>;
let ctx: Awaited<ReturnType<typeof makeApp>>;
let url = '';
beforeAll(async () => {
  smtp = await startSmtp();
  ctx = await makeApp(smtp.url, { LOGIN_RATE_LIMIT: '100' });
  await ctx.app.listen({ port: 0, host: '127.0.0.1' });
  url = `ws://127.0.0.1:${(ctx.app.server.address() as AddressInfo).port}/ws`;
});
afterAll(async () => {
  await ctx.app.close();
  await smtp.close();
});

async function player() {
  const email = `m${uniq()}@example.com`;
  const name = `M${uniq()}`;
  await ctx.app.inject({ method: 'POST', url: '/auth/register', payload: { email, password: 'correct horse battery', displayName: name , over13: true} });
  await ctx.app.inject({ method: 'POST', url: '/auth/verify-email', payload: { token: tokenFrom(smtp.inbox.filter((m) => m.to === email).at(-1)) } });
  // These two are old hands: past the starter courtyard, standing in the village.
  const [acc] = await ctx.db.select().from(accounts).where(eq(accounts.email, email));
  const [ch] = await ctx.db.update(characters).set(ctx.world.spawn).where(eq(characters.accountId, acc!.id)).returning();
  await ctx.db.update(characterDeeds).set({ done: true }).where(eq(characterDeeds.characterId, ch!.id));
  const token = (await ctx.app.inject({ method: 'POST', url: '/auth/login', payload: { email, password: 'correct horse battery' } })).json().accessToken as string;
  const ws = new WebSocket(url);
  const msgs: any[] = [];
  ws.on('message', (d) => msgs.push(JSON.parse(d.toString())));
  await new Promise((r) => ws.on('open', r));
  ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token }));
  const wait = async (f: (m: any) => boolean) => {
    for (let i = 0; i < 200; i++) {
      const m = msgs.find(f);
      if (m) return m;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error('timeout');
  };
  const welcome = await wait((m) => m.t === 'welcome');
  return { ws, msgs, wait, name, welcome };
}

describe('multiplayer over real sockets', () => {
  it('two players see each other and movement is server-driven', async () => {
    const a = await player();
    const b = await player();
    ctx.engine.step();
    const seen = await a.wait((m) => m.t === 'tick' && m.add.some((x: any[]) => x[1] === b.name));
    const bId = seen.add.find((x: any[]) => x[1] === b.name)[0];
    const s = ctx.world.spawn;
    const path = ctx.world.findPath(s.x, s.y, (x, y) => Math.max(Math.abs(x - s.x), Math.abs(y - s.y)) === 3 && ([TILE.PATH, TILE.ROAD, TILE.PAVING] as number[]).includes(ctx.world.tile(x, y)), 50_000)!;
    const goal = { x: path.at(-1)! % ctx.world.W, y: Math.floor(path.at(-1)! / ctx.world.W) };
    b.ws.send(JSON.stringify({ t: 'move', seq: 1, to: goal, run: false }));
    await new Promise((r) => setTimeout(r, 30));
    for (let i = 0; i < 8; i++) ctx.engine.step();
    const moved = await a.wait((m) => m.t === 'tick' && m.ents.some((e: number[]) => e[0] === bId && e[1] === goal.x && e[2] === goal.y));
    expect(moved).toBeTruthy();
    b.ws.send(JSON.stringify({ t: 'chat', seq: 2, channel: 'local', text: 'hello Vael' }));
    expect(await a.wait((m) => m.t === 'chat' && m.text === 'hello Vael')).toMatchObject({ from: b.name });
    // Swearing is starred out for everyone who hears it, the speaker too.
    await new Promise((r) => setTimeout(r, 720)); // the chat limit
    b.ws.send(JSON.stringify({ t: 'chat', seq: 3, channel: 'local', text: 'oh shit' }));
    expect(await a.wait((m) => m.t === 'chat' && m.text === 'oh ****')).toMatchObject({ from: b.name });
    await b.wait((m) => m.t === 'chat' && m.text === 'oh ****');
    b.ws.close();
    await new Promise((r) => setTimeout(r, 100));
    const [row] = await ctx.db.select().from(characters).where(eq(characters.accountId, bId));
    expect([row!.x, row!.y]).toEqual([goal.x, goal.y]);
    a.ws.close();
  });
  it('refuses a move into the sea', async () => {
    const a = await player();
    a.ws.send(JSON.stringify({ t: 'move', seq: 1, to: { x: 0, y: 0 }, run: false }));
    expect(await a.wait((m) => m.t === 'error')).toMatchObject({ code: 'cannot_move' });
    a.ws.close();
  });
});
