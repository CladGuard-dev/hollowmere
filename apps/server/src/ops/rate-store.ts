/*
 * Where rate-limit counts are kept: Redis, and this process's own memory whenever Redis cannot answer,
 * so losing it never switches the limits off.
 */
import type { Redis } from 'ioredis';

type Done = (err: Error | null, res?: { current: number; ttl: number }) => void;
const SCRIPT = `local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) return {n, tonumber(ARGV[1])} end
return {n, redis.call('PTTL', KEYS[1])}`;
/** Far more than one hour of real visitors; past it the oldest windows are forgotten. */
const MAX_KEYS = 20_000;

export function rateStore(redis: Redis, prefix = 'hm:rl:') {
  const local = new Map<string, { n: number; until: number }>();
  const count = (key: string, window: number) => {
    const now = Date.now();
    let e = local.get(key);
    if (!e || e.until <= now) {
      local.delete(key);
      local.set(key, (e = { n: 0, until: now + window }));
      if (local.size > MAX_KEYS) local.delete(local.keys().next().value!);
    }
    e.n++;
    return { current: e.n, ttl: e.until - now };
  };
  return class Store {
    readonly prefix: string;
    constructor(options?: { prefix?: string }) {
      this.prefix = options?.prefix ?? prefix;
    }
    incr(key: string, done: Done, window = 60_000) {
      const k = this.prefix + key;
      redis.eval(SCRIPT, 1, k, window).then(
        (r) => { const [current, ttl] = r as [number, number]; done(null, { current, ttl }); },
        () => done(null, count(k, window)),
      );
    }
    child(options: unknown) {
      const route = options as { routeInfo?: { method?: unknown; url?: unknown } };
      return new Store({ prefix: `${this.prefix}${String(route.routeInfo?.method)}${String(route.routeInfo?.url)}-` });
    }
  };
}
