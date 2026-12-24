import { describe, expect, it } from 'vitest';
import { Redis } from 'ioredis';
import { rateStore } from '../src/ops/rate-store.js';
import { safeError } from '../src/ops/safe-log.js';
import { ALERT_AFTER, errorAlerts } from '../src/ops/alerts.js';
import { watchdog } from '../src/ops/watchdog.js';

describe('running the server', () => {
  it('goes on counting requests when Redis cannot be reached', async () => {
    const redis = new Redis('redis://127.0.0.1:1', { lazyConnect: true, enableOfflineQueue: false, maxRetriesPerRequest: 0, retryStrategy: () => null });
    redis.on('error', () => {});
    const Store = rateStore(redis);
    const store = new Store();
    const hit = () => new Promise<number>((r) => store.incr('1.2.3.4', (_e, res) => r(res!.current), 60_000));
    expect([await hit(), await hit(), await hit()]).toEqual([1, 2, 3]);
    redis.disconnect();
  });

  it('keeps query values out of the log', () => {
    const err = Object.assign(new Error('Failed query: insert into "accounts" values ($1, $2)\nparams: a@b.test,$argon2id$secret'), { cause: Object.assign(new Error('connection refused'), { code: 'ECONNREFUSED' }) });
    const out = JSON.stringify(safeError(err));
    expect(out).toContain('insert into');
    expect(out).toContain('ECONNREFUSED');
    expect(out).not.toContain('a@b.test');
    expect(out).not.toContain('argon2id');
  });

  it('writes once when errors pile up, then keeps quiet', () => {
    let now = 0;
    const sent: string[] = [];
    const alert = errorAlerts(async (subject) => void sent.push(subject), () => now);
    for (let i = 0; i < ALERT_AFTER - 1; i++) alert('x');
    expect(sent.length).toBe(0);
    for (let i = 0; i < 50; i++) alert('x');
    expect(sent.length).toBe(1);
    now += 61 * 60_000;
    for (let i = 0; i < ALERT_AFTER; i++) alert('x');
    expect(sent.length).toBe(2);
  });

  it('notices that the game has stopped moving', async () => {
    let tick = 0, stalled = 0;
    const moving = setInterval(() => tick++, 20);
    const stop = watchdog(() => tick, () => stalled++, 400, 60_000);
    await new Promise((r) => setTimeout(r, 900));
    expect(stalled).toBe(0);
    clearInterval(moving);
    await new Promise((r) => setTimeout(r, 1_200));
    expect(stalled).toBe(1);
    stop();
  });
});
