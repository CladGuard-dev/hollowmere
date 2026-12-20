import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import websocket from '@fastify/websocket';
import { Redis } from 'ioredis';
import { sql } from 'drizzle-orm';
import { loadGameData } from '@hollowmere/game-data';
import type { Config } from './config.js';
import { createDb } from './db/client.js';
import { createMailer } from './lib/mailer.js';
import { createTokenService } from './auth/tokens.js';
import { createAuthService } from './auth/service.js';
import { registerAuthRoutes } from './auth/routes.js';
import { registerGateway } from './ws/gateway.js';

export const SPAWN = { x: 129, y: 96 };

export async function buildApp(cfg: Config) {
  const gameData = loadGameData();
  const app = Fastify({ logger: cfg.NODE_ENV === 'test' ? false : { level: 'info' }, trustProxy: true, bodyLimit: 16 * 1024 });
  const { db, close: closeDb } = createDb(cfg.DATABASE_URL);
  const redis = new Redis(cfg.REDIS_URL, { maxRetriesPerRequest: 2, enableOfflineQueue: false, lazyConnect: true });
  await redis.connect();
  const mailer = createMailer(cfg.SMTP_URL, cfg.MAIL_FROM);
  const tokens = createTokenService(cfg.JWT_SECRET, cfg.ACCESS_TOKEN_TTL_S);
  const auth = createAuthService({ db, mailer, tokens, publicOrigin: cfg.PUBLIC_ORIGIN, refreshTtlS: cfg.REFRESH_TOKEN_TTL_S, spawn: SPAWN });

  await app.register(helmet, { contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } } });
  await app.register(cors, { origin: [cfg.PUBLIC_ORIGIN], credentials: true, methods: ['GET', 'POST'] });
  await app.register(cookie);
  await app.register(rateLimit, { global: true, max: 120, timeWindow: '1 minute', redis, nameSpace: 'hm:rl:' });
  await app.register(websocket, { options: { maxPayload: 4096 } });

  let tick = 0;
  registerAuthRoutes(app, auth, { secureCookies: cfg.NODE_ENV === 'production', loginLimit: cfg.LOGIN_RATE_LIMIT });
  const gateway = registerGateway(app, tokens, () => tick);

  app.get('/healthz', async (_req, reply) => {
    const checks = { db: false, redis: false };
    try { await db.execute(sql`select 1`); checks.db = true; } catch {}
    try { checks.redis = (await redis.ping()) === 'PONG'; } catch {}
    const ok = checks.db && checks.redis;
    return reply.status(ok ? 200 : 503).send({ ok, ...checks, items: gameData.items.length, online: gateway.online.size });
  });

  app.addHook('onClose', async () => {
    for (const s of gateway.online.values()) s.close(1001, 'server_shutdown');
    mailer.close();
    redis.disconnect();
    await closeDb();
  });

  return { app, db, redis, setTick: (n: number) => { tick = n; } };
}
