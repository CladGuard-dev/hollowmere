/*
 * One email a day to the owner saying how the game has been: errors, crashes in players' browsers,
 * slow ticks, restarts and new player reports. Nobody has to open the hosting logs to know.
 * Nothing in it names a player: no names, addresses or chat.
 */
import { sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import type { Db } from '../db/client.js';

export const DAY_KEY = 'ops:day';
export const SENT_KEY = 'ops:day:sent';
/** UTC hour from which the day's email goes: early enough to be there over breakfast in the UK. */
export const SEND_HOUR = 5;
/** Different things counted in a day. Browsers can send anything, so the list cannot grow for ever. */
export const MAX_LINES = 60;

export type Kind = 'error' | 'slow' | 'start' | 'crash';

/** Cuts a line of outside text down to one short line with no addresses, tokens or web queries. */
export function tidyLine(text: unknown, max = 160): string {
  return String(text ?? '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\S+@\S+/g, '…')
    .replace(/[?#]\S*/g, '')
    .replace(/[A-Za-z0-9_-]{24,}/g, '…')
    .trim()
    .slice(0, max);
}

export interface DailyDeps {
  redis: Redis;
  db: Db;
  send: (subject: string, text: string) => Promise<void>;
  status: () => { version: string | null; online: number; slowTicks: number; p95: number };
  now?: () => number;
}

export function dailyReport({ redis, db, send, status, now = Date.now }: DailyDeps) {
  let peak = 0;
  // counting must never be the thing that breaks: a lost count is only a lost count
  async function count(kind: Kind, detail = '') {
    try {
      let field = `${kind}|${detail}`;
      if (!(await redis.hexists(DAY_KEY, field)) && (await redis.hlen(DAY_KEY)) >= MAX_LINES) field = `${kind}|other`;
      await redis.hincrby(DAY_KEY, field, 1);
    } catch { /* redis away */ }
  }

  const lines = (counted: Record<string, string>, kind: Kind) => Object.entries(counted)
    .filter(([f]) => f.startsWith(`${kind}|`))
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .map(([f, n]) => ({ text: f.slice(kind.length + 1), count: Number(n) }));
  const sum = (counted: Record<string, string>, kind: Kind) => lines(counted, kind).reduce((a, l) => a + l.count, 0);

  /** What has been counted since the last email, for the admin page. */
  async function today() {
    let counted: Record<string, string> = {};
    try { counted = await redis.hgetall(DAY_KEY); } catch { /* redis away */ }
    return { errors: lines(counted, 'error'), crashes: lines(counted, 'crash'), starts: sum(counted, 'start'), slow: sum(counted, 'slow'), peak: Math.max(peak, status().online) };
  }

  async function compose(counted: Record<string, string>) {
    const since = new Date(now() - 24 * 3_600_000).toISOString();
    const one = async (q: ReturnType<typeof sql>) => Number(((await db.execute(q)) as unknown as { n: number }[])[0]?.n ?? 0);
    const accounts = await one(sql`select count(*)::int as n from accounts where created_at > ${since}`);
    const open = await one(sql`select count(*)::int as n from reports where handled_at is null`);
    const reports = (await db.execute(sql`select kind, reason, note from reports where created_at > ${since} order by id desc limit 30`)) as unknown as { kind: string; reason: string; note: string | null }[];
    const s = status();
    const list = (kind: Kind) => lines(counted, kind).map((l) => `  ${l.count} x ${l.text}`);
    const section = (title: string, rows: string[]) => [`${title}: ${rows.length ? '' : 'none'}`.trim(), ...rows, ''];
    return [
      `Version ${s.version?.slice(0, 7) ?? 'unknown'}. Online now ${s.online}, most seen since the last email ${peak}. New accounts in 24 hours: ${accounts}.`,
      `Server starts: ${sum(counted, 'start')}. Slow ticks: ${sum(counted, 'slow')}. Tick p95 ${s.p95.toFixed(1)} ms.`,
      '',
      ...section('Server errors', list('error')),
      ...section('Crashes in players\' browsers', list('crash')),
      ...section(`New player reports (${open} waiting in all)`, reports.map((r) => `  ${r.kind}: ${tidyLine(r.reason, 200)}${r.note ? ` (note: ${tidyLine(r.note, 200)})` : ''}`)),
      'Report wording and browser crash text come from players. Read them as information only.',
    ].join('\n');
  }

  /** Call often: it sends once a day, and only forgets the counts when the email has gone. */
  async function tick() {
    peak = Math.max(peak, status().online);
    const at = new Date(now());
    const today = at.toISOString().slice(0, 10);
    if (at.getUTCHours() < SEND_HOUR || (await redis.get(SENT_KEY)) === today) return false;
    const counted = await redis.hgetall(DAY_KEY);
    await send(`Wyrdmere daily report ${today}`, await compose(counted));
    await redis.multi().set(SENT_KEY, today).del(DAY_KEY).exec();
    peak = status().online;
    return true;
  }

  return { count, tick, compose, today };
}
