import Fastify, { type FastifyRequest } from 'fastify';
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
import { World } from '@hollowmere/world';
import { GameEngine } from './engine/engine.js';
import { createPersistence } from './engine/persistence.js';
import { Gameplay } from './engine/gameplay.js';
import { createProgressService } from './engine/progress.js';
import { createFarmingService } from './engine/farming.js';
import { createQuestService } from './engine/quests.js';
import { createListingsService } from './engine/listings.js';
import { createAdminService } from './admin/service.js';
import { registerAdminRoutes } from './admin/routes.js';
import { registerForumRoutes } from './forum/routes.js';
import { createItemService } from './items/service.js';
import { createAccessCheck } from './auth/access.js';
import { createReportsService } from './forum/reports.js';
import { clientIp } from './lib/client-ip.js';

export const WORLD_SEED = 20261220;

export async function buildApp(cfg: Config) {
  const gameData = loadGameData();
  const world = new World();
  const app = Fastify({ logger: cfg.NODE_ENV === 'test' ? false : { level: 'info' }, trustProxy: false, bodyLimit: 16 * 1024 });
  const { db, close: closeDb } = createDb(cfg.DATABASE_URL);
  const redis = new Redis(cfg.REDIS_URL, { maxRetriesPerRequest: 2, enableOfflineQueue: false, lazyConnect: true });
  await redis.connect();
  const mailer = createMailer(cfg.SMTP_URL, cfg.MAIL_FROM);
  const tokens = createTokenService(cfg.JWT_SECRET, cfg.ACCESS_TOKEN_TTL_S);
  const auth = createAuthService({ db, mailer, tokens, publicOrigin: cfg.PUBLIC_ORIGIN, refreshTtlS: cfg.REFRESH_TOKEN_TTL_S, spawn: world.spawn, onMailError: (err, accountId) => app.log.error({ err, accountId }, 'could not send mail') });

  await app.register(helmet, { contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } } });
  await app.register(cors, { origin: [cfg.PUBLIC_ORIGIN], credentials: true, methods: ['GET', 'POST'] });
  await app.register(cookie);
  const ipOf = (req: FastifyRequest) => clientIp(req, cfg.NODE_ENV === 'production');
  await app.register(rateLimit, { keyGenerator: ipOf, global: true, max: 120, timeWindow: '1 minute', redis, nameSpace: 'hm:rl:' });
  await app.register(websocket, { options: { maxPayload: 4096 } });

  const store = createPersistence(db);
  const engine = new GameEngine(world, store, app.log);
  const items = createItemService(db, gameData);
  const reports = createReportsService(db);
  const access = createAccessCheck(db);
  const gameplay = new Gameplay(engine, items, gameData, Math.random, store, createProgressService(db), createFarmingService(db), createQuestService(db), createListingsService(db), reports);
  engine.hooks = gameplay;
  registerAuthRoutes(app, auth, { secureCookies: cfg.NODE_ENV === 'production', loginLimit: cfg.LOGIN_RATE_LIMIT, sameSite: cfg.COOKIE_SAMESITE, clientIp: ipOf });
  const gateway = registerGateway(app, tokens, engine, store, WORLD_SEED, gameplay, access);
  registerAdminRoutes(app, tokens, access, createAdminService(db, items, gameData), reports, (accountId, role) => {
    // A role change reaches a player who is already in the world.
    const d = gameplay.data.get(accountId);
    if (d) d.role = role;
  }, (accountId) => {
    const s = gateway.online.get(accountId);
    if (s) {
      try { s.send(JSON.stringify({ t: 'kick', reason: 'banned' })); } catch { /* socket already going away */ }
      s.close(4003, 'banned');
    }
  });

  registerForumRoutes(app, db, tokens, gameData.skills, access, reports);
  app.get('/healthz', async (_req, reply) => {
    const checks = { db: false, redis: false };
    try { await db.execute(sql`select 1`); checks.db = true; } catch {}
    try { checks.redis = (await redis.ping()) === 'PONG'; } catch {}
    const ok = checks.db && checks.redis;
    return reply.status(ok ? 200 : 503).send({ ok, ...checks, items: gameData.items.length, online: gateway.online.size, tick: engine.stats() });
  });

  app.addHook('onClose', async () => {
    for (const s of gateway.online.values()) s.close(1001, 'server_shutdown');
    await engine.stop();
    mailer.close();
    redis.disconnect();
    await closeDb();
  });

  return { app, db, redis, engine, world, gameplay, items, gameData };
}
