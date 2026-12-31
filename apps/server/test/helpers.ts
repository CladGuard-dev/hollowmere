import { SMTPServer } from 'smtp-server';
import type { AddressInfo } from 'node:net';
import { Redis } from 'ioredis';
import { loadConfig } from '../src/config.js';
import { buildApp } from '../src/app.js';

export interface Mail { to: string; body: string }

/** A real SMTP server on a random local port that keeps every message it receives. */
export async function startSmtp() {
  const inbox: Mail[] = [];
  const server = new SMTPServer({
    authOptional: true,
    disabledCommands: ['STARTTLS'],
    onData(stream, session, cb) {
      let body = '';
      stream.on('data', (c: Buffer) => (body += c.toString()));
      stream.on('end', () => {
        inbox.push({ to: session.envelope.rcptTo.map((r) => r.address).join(','), body });
        cb();
      });
    },
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.server.address() as AddressInfo).port;
  return { inbox, url: `smtp://127.0.0.1:${port}`, close: () => new Promise<void>((r) => server.close(() => r())) };
}

export function tokenFrom(mail: Mail | undefined) {
  const decoded = mail?.body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
  const m = decoded?.match(/token=([A-Za-z0-9_-]{20,})/);
  if (!m) throw new Error('no token in email');
  return m[1]!;
}

export async function makeApp(smtpUrl: string, overrides: Record<string, string> = {}) {
  const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379';
  const r = new Redis(redisUrl);
  await r.flushdb();
  r.disconnect();
  const cfg = loadConfig({
    NODE_ENV: 'test',
    PUBLIC_ORIGIN: 'http://localhost:5173',
    DATABASE_URL: process.env.DATABASE_URL!,
    REDIS_URL: redisUrl,
    JWT_SECRET: 'test-secret-that-is-definitely-long-enough-123',
    SMTP_URL: smtpUrl,
    ...overrides,
  });
  return buildApp(cfg);
}

let n = 0;
/* Names are built from this, and a name must pass the language filter. Letters and digits from the clock can
   spell a refused word (digits read as letters too), so it is written in consonants that cannot. */
const SAFE = 'bdghjlmqvwxz';
const safe = (v: number, width = 1): string => (v < SAFE.length && width <= 1 ? SAFE[v]! : safe(Math.floor(v / SAFE.length), width - 1) + SAFE[v % SAFE.length]!);
export const uniq = () => `${safe(Date.now() % SAFE.length ** 5, 5)}${safe(n++)}`;
