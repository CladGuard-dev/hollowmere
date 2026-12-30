import { WORLD_VERSION, worldHash } from '@hollowmere/world';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import WebSocket from 'ws';
import type { AddressInfo } from 'node:net';
import { PROTOCOL_VERSION } from '@hollowmere/shared';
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

async function accessToken() {
  const email = `w${uniq()}@example.com`;
  await ctx.app.inject({ method: 'POST', url: '/auth/register', payload: { email, password: 'correct horse battery', displayName: `W${uniq()}` , over13: true} });
  await ctx.app.inject({ method: 'POST', url: '/auth/verify-email', payload: { token: tokenFrom(smtp.inbox.filter((m) => m.to === email).at(-1)) } });
  return (await ctx.app.inject({ method: 'POST', url: '/auth/login', payload: { email, password: 'correct horse battery' } })).json().accessToken as string;
}
function connect() {
  const ws = new WebSocket(url);
  const msgs: { t: string; [k: string]: unknown }[] = [];
  ws.on('message', (d) => msgs.push(JSON.parse(d.toString())));
  const closed = new Promise<number>((r) => ws.on('close', (code) => r(code)));
  const open = new Promise<void>((r) => ws.on('open', () => r()));
  const next = async (t: string) => {
    for (let i = 0; i < 100; i++) {
      const m = msgs.find((x) => x.t === t);
      if (m) return m;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error(`no ${t}`);
  };
  return { ws, msgs, open, closed, next };
}

describe('websocket gateway', () => {
  it('welcomes a verified player and answers pings', async () => {
    const c = connect();
    await c.open;
    c.ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token: await accessToken() }));
    expect(await c.next('welcome')).toMatchObject({ tickMs: 600, worldSeed: expect.any(Number), worldHash: worldHash(), worldVersion: WORLD_VERSION });
    c.ws.send(JSON.stringify({ t: 'ping', seq: 7 }));
    expect(await c.next('pong')).toMatchObject({ seq: 7 });
    c.ws.close();
  });
  it('kicks a bad token', async () => {
    const c = connect();
    await c.open;
    c.ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token: 'x'.repeat(60) }));
    expect(await c.closed).toBe(4000);
  });
  it('kicks a client that sends malformed packets', async () => {
    const c = connect();
    await c.open;
    c.ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token: await accessToken() }));
    await c.next('welcome');
    for (let i = 0; i < 3; i++) c.ws.send('{"t":"teleport","x":1}');
    expect(await c.closed).toBe(4000);
    expect(c.msgs.some((m) => m.t === 'kick' && m.reason === 'malformed_packets')).toBe(true);
  });
  it('kicks a client that floods packets', async () => {
    const c = connect();
    await c.open;
    c.ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token: await accessToken() }));
    await c.next('welcome');
    for (let i = 0; i < 60; i++) c.ws.send(JSON.stringify({ t: 'ping', seq: i }));
    expect(await c.closed).toBe(4000);
    expect(c.msgs.some((m) => m.t === 'kick' && m.reason === 'rate_limited')).toBe(true);
  });
});

describe('a connection that has gone quiet', () => {
  let short: Awaited<ReturnType<typeof makeApp>>;
  let at = '';
  beforeAll(async () => {
    short = await makeApp(smtp.url, { WS_SILENT_MS: '1500' });
    await short.app.listen({ port: 0, host: '127.0.0.1' });
    at = `ws://127.0.0.1:${(short.app.server.address() as AddressInfo).port}/ws`;
  });
  afterAll(() => short.app.close());
  const join = async (options?: WebSocket.ClientOptions) => {
    const ws = new WebSocket(at, options);
    const closed = new Promise<number>((r) => ws.on('close', (code) => r(code)));
    await new Promise((r) => ws.on('open', r));
    const welcome = new Promise((r) => ws.on('message', (d) => JSON.parse(d.toString()).t === 'welcome' && r(null)));
    ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token: await accessToken() }));
    await welcome;
    return { ws, closed };
  };
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  it('is closed when nothing at all comes back, as from a phone that lost its signal', async () => {
    const c = await join({ autoPong: false });
    expect(await c.closed).toBe(1006);
    // Leaving saves the character first, which takes longer on a busy machine than on a quiet one.
    await vi.waitFor(() => expect(short.engine.players.size).toBe(0), { timeout: 4000 });
  });
  it('is kept while answers still arrive, however late', async () => {
    const c = await join({ autoPong: false });
    c.ws.on('ping', () => setTimeout(() => c.ws.readyState === WebSocket.OPEN && c.ws.pong(), 700));
    await wait(5000);
    expect(c.ws.readyState).toBe(WebSocket.OPEN);
    c.ws.close();
  }, 15_000);
});
