import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Redis } from 'ioredis';
import { DAY_KEY, MAX_LINES, dailyReport, tidyLine } from '../src/ops/daily.js';
import { reports } from '../src/db/schema.js';
import { deviceKind } from '../src/ops/crash-routes.js';
import { makeApp, startSmtp } from './helpers.js';

let smtp: Awaited<ReturnType<typeof startSmtp>>;
let server: Awaited<ReturnType<typeof makeApp>>;
let redis: Redis;

beforeAll(async () => {
  smtp = await startSmtp();
  server = await makeApp(smtp.url, { ALERT_EMAIL: 'owner@example.test' });
  redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379');
});
afterAll(async () => {
  redis.disconnect();
  await server.app.close();
  await smtp.close();
});

const make = (sent: string[], now: () => number) => dailyReport({
  redis, db: server.db, now,
  send: async (subject, text) => void sent.push(`${subject}\n${text}`),
  status: () => ({ version: 'abcdef123', online: 2, slowTicks: 0, p95: 0.5 }),
});

describe('the daily report', () => {
  it('takes addresses, tokens and queries out of outside text', () => {
    const out = tidyLine('boom for someone@example.test at /play?token=abc\n' + 'x'.repeat(40));
    expect(out).not.toMatch(/someone|token|xxxx|\n/);
  });

  it('says what kind of device, not which one', () => {
    expect(deviceKind('Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X) Mobile/24B156 [FBAN/FBIOS;FBAV/591.0]')).toBe('iPhone, inside an app');
    expect(deviceKind('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/159.0.0.0 Safari/537.36')).toBe('computer');
    expect(deviceKind('facebookexternalhit/1.1')).toBe('automated');
    expect(deviceKind(undefined)).toBe('automated');
  });

  it('counts a crash sent by a browser, and a server error', async () => {
    const res = await server.app.inject({ method: 'POST', url: '/client-errors', payload: { message: 'TypeError: x is undefined', where: '/assets/play.js:4' }, headers: { 'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) Chrome/159.0 Mobile Safari/537.36' } });
    expect(res.statusCode).toBe(204);
    await expect.poll(() => redis.hget(DAY_KEY, 'crash|TypeError: x is undefined @ /assets/play.js:4 [Android]')).toBe('1');
  });

  it('sends once a day after five, then starts counting again', async () => {
    await redis.flushdb();
    // every test file shares the database, and reports others filed would be in this day's post
    await server.db.delete(reports);
    const sent: string[] = [];
    let now = Date.parse('2026-12-25T04:00:00Z');
    const daily = make(sent, () => now);
    await daily.count('error', 'tick failed (TypeError)');
    await daily.count('error', 'tick failed (TypeError)');
    expect(await daily.tick()).toBe(false);
    now = Date.parse('2026-12-25T05:01:00Z');
    expect(await daily.tick()).toBe(true);
    expect(await daily.tick()).toBe(false);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain('2 x tick failed (TypeError)');
    expect(sent[0]).toContain('New player reports (0 waiting in all): none');
    expect(await redis.exists(DAY_KEY)).toBe(0);
  });

  it('keeps the counts when the email fails', async () => {
    await redis.flushdb();
    const daily = dailyReport({ redis, db: server.db, now: () => Date.parse('2026-12-25T06:00:00Z'), send: async () => { throw new Error('mail down'); }, status: () => ({ version: null, online: 0, slowTicks: 0, p95: 0 }) });
    await daily.count('slow');
    await expect(daily.tick()).rejects.toThrow('mail down');
    expect(await redis.hget(DAY_KEY, 'slow|')).toBe('1');
  });

  it('cannot be made to grow without end', async () => {
    await redis.flushdb();
    const daily = make([], () => 0);
    for (let i = 0; i < MAX_LINES + 20; i++) await daily.count('crash', `made up ${i}`);
    expect(await redis.hlen(DAY_KEY)).toBeLessThanOrEqual(MAX_LINES + 1);
  });
});
