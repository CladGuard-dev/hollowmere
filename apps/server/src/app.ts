import Fastify, { type FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import websocket from '@fastify/websocket';
import { Redis } from 'ioredis';
import { eq, inArray, sql } from 'drizzle-orm';
import { WANDERERS, isPatron, staffRole } from '@hollowmere/shared';
import { accounts } from './db/schema.js';
import { Wanderers } from './wanderers/wanderers.js';
import { loadGameData, standingRule } from '@hollowmere/game-data';
import type { Config } from './config.js';
import { createDb } from './db/client.js';
import { createMailer } from './lib/mailer.js';
import { createTokenService } from './auth/tokens.js';
import { createAuthService } from './auth/service.js';
import { registerAuthRoutes } from './auth/routes.js';
import { registerGateway } from './ws/gateway.js';
import { World, courtyardOf, inCourtyard } from '@hollowmere/world';
import { GameEngine } from './engine/engine.js';
import { createPersistence } from './engine/persistence.js';
import { Gameplay } from './engine/gameplay.js';
import { Convoy } from './convoy/convoy.js';
import { Crucible } from './crucible/crucible.js';
import { Commander } from './crucible/commander.js';
import { createCrucibleStore } from './crucible/store.js';
import { LongNight } from './longnight/longnight.js';
import { DrownedVault } from './vault/vault.js';
import { GallowsRun } from './gallows/gallows.js';
import { createGallowsStore } from './gallows/store.js';
import { LiarsBones } from './liarsbones/liarsbones.js';
import { ForgeWar } from './forgewar/forgewar.js';
import { SafeKeeping } from './minigame/safekeeping.js';
import { Control } from './control/control.js';
import { createControlStore } from './control/store.js';
import { Bastion } from './bastion/bastion.js';
import { Revel } from './engine/revel.js';
import { Sanctum } from './engine/sanctum.js';
import { Finale } from './engine/finale.js';
import { Tales } from './engine/tales.js';
import { createTaleStore } from './engine/taleStore.js';
import { createWriter } from './ai/writer.js';
import { News } from './engine/news.js';
import { createNewsStore } from './engine/newsStore.js';
import { Errands } from './engine/errands.js';
import { createErrandStore } from './engine/errandStore.js';
import { createRevelStore } from './engine/revelStore.js';
import { Fair } from './engine/fair.js';
import { createFairStore } from './engine/fairStore.js';
import { createWardenStore } from './engine/wardenStore.js';
import { Wardenry } from './engine/wardenry.js';
import { Magic } from './engine/magic.js';
import { Beasts } from './engine/beasts.js';
import { createBeastStore } from './engine/beastStore.js';
import { createMagicStore } from './engine/magicStore.js';
import { createProgressService } from './engine/progress.js';
import { createFarmingService } from './engine/farming.js';
import { createQuestService } from './engine/quests.js';
import { createStandingService, openGate } from './engine/standing.js';
import { createCharterService, createFreeCharter, openCharter, createPreviewCharter } from './engine/charter.js';
import { Writs } from './engine/writs.js';
import { Payments } from './engine/payments.js';
import { registerCharterRoutes, registerFreeCharterRoutes } from './site/charter-routes.js';
import { createDeedService } from './engine/deeds.js';
import { createFirstSteps } from './engine/firstSteps.js';
import { createListingsService } from './engine/listings.js';
import { createPrefsService } from './engine/prefs.js';
import { createAdminService } from './admin/service.js';
import { registerAdminRoutes, staffGuard } from './admin/routes.js';
import { registerAdminPageRoutes } from './admin/page.js';
import { createModeration } from './admin/moderation.js';
import { registerEventRoutes } from './admin/event-routes.js';
import { WorldEvents } from './engine/events.js';
import { KindledWatchScheduler } from './engine/ember.js';
import { createEventStore } from './engine/eventStore.js';
import { registerModerationRoutes } from './admin/moderation-routes.js';
import { registerPlayerToolRoutes } from './admin/player-routes.js';
import { registerSafetyRoutes } from './admin/safety-routes.js';
import { registerForumRoutes } from './forum/routes.js';
import { registerScoreRoutes } from './site/scores.js';
import { registerMarketRoutes } from './site/market-routes.js';
import { createPriceHistory } from './site/price-history.js';
import { createTradeLog } from './engine/trades.js';
import { createWorldStore } from './engine/worldStore.js';
import { rateStore } from './ops/rate-store.js';
import { safeError } from './ops/safe-log.js';
import { errorAlerts } from './ops/alerts.js';
import { CLEAN_EVERY_MS, cleanUp } from './ops/cleanup.js';
import { SNAPSHOT_EVERY_MS, takeSnapshots } from './ops/snapshots.js';
import { createItemService } from './items/service.js';
import { createAccessCheck } from './auth/access.js';
import { createAccountService } from './account/service.js';
import { registerAccountRoutes } from './account/routes.js';
import { createReportsService } from './forum/reports.js';
import { Social } from './social/social.js';
import { createSocialStore } from './social/store.js';
import { createReportSorter } from './forum/report-sorter.js';
import { createChatLog } from './forum/chat-log.js';
import { registerReportRoutes } from './forum/report-routes.js';
import { audit } from './lib/audit.js';
import { createLootKeys } from './engine/lootKeyStore.js';
import { clientIp } from './lib/client-ip.js';
import { registerSupportRoutes } from './site/support.js';
import { registerCrashRoutes } from './ops/crash-routes.js';
import { dailyReport } from './ops/daily.js';

export const WORLD_SEED = 20261220;

export async function buildApp(cfg: Config) {
  const gameData = loadGameData();
  const world = new World();
  // Every error line also counts towards the alert email, once there is a mailer to send it with.
  let alert: ((message: string) => void) | undefined;
  // …and, with slow ticks, into the daily email
  let tally: ((level: number, message: string, err: unknown) => void) | undefined;
  const logger = {
    level: 'info',
    serializers: { err: safeError },
    hooks: {
      logMethod(this: unknown, args: unknown[], method: (...a: unknown[]) => void, level: number) {
        const message = String(args.find((a) => typeof a === 'string') ?? 'an error');
        if (level >= 50) alert?.(message);
        if (level >= 40) tally?.(level, message, (args[0] as { err?: unknown } | undefined)?.err ?? (args[0] instanceof Error ? args[0] : undefined));
        method.apply(this, args);
      },
    },
  };
  const app = Fastify({ logger: cfg.NODE_ENV === 'test' ? false : logger as object, trustProxy: false, bodyLimit: 16 * 1024 });
  const { db, close: closeDb } = createDb(cfg.DATABASE_URL);
  // Redis only holds rate-limit counters, so losing it must never take the game down. Commands fail
  // fast (and the limiter then counts in memory) while ioredis keeps reconnecting.
  const redis = new Redis(cfg.REDIS_URL, { maxRetriesPerRequest: 2, enableOfflineQueue: false, lazyConnect: true, commandTimeout: 1_000, connectTimeout: 5_000 });
  let redisLoggedAt = 0;
  redis.on('error', (err) => {
    if (Date.now() - redisLoggedAt < 30_000) return; // one line per outage burst, not one per retry
    redisLoggedAt = Date.now();
    app.log.error({ err }, 'redis error');
  });
  await redis.connect().catch((err) => app.log.error({ err }, 'redis unreachable at start'));
  const mailer = createMailer(cfg.SMTP_URL, cfg.MAIL_FROM);
  if (cfg.ALERT_EMAIL) alert = errorAlerts((subject, text) => mailer.send(cfg.ALERT_EMAIL!, subject, text));
  const tokens = createTokenService(cfg.JWT_SECRET, cfg.ACCESS_TOKEN_TTL_S);
  const auth = createAuthService({ db, mailer, tokens, publicOrigin: cfg.PUBLIC_ORIGIN, refreshTtlS: cfg.REFRESH_TOKEN_TTL_S, arrival: courtyardOf(world.data).spawn, nameRefused: (name) => moderation.nameRefused(name), onMailError: (err, accountId) => app.log.error({ err, accountId }, 'could not send mail'), onPasswordReset: (accountId) => {
    const s = gateway?.online.get(accountId);
    if (s) {
      try { s.send(JSON.stringify({ t: 'kick', reason: 'auth_failed' })); } catch { /* socket already going away */ }
      s.close(4000, 'auth_failed');
    }
  } });

  await app.register(helmet, { contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } } });
  await app.register(cors, { origin: [cfg.PUBLIC_ORIGIN, ...(cfg.EXTRA_ORIGINS ?? [])], credentials: true, methods: ['GET', 'POST'] });
  await app.register(cookie);
  // Added before the websocket plugin, so it runs before the plugin closes the sockets.
  let gateway: ReturnType<typeof registerGateway> | undefined;
  app.addHook('preClose', async () => {
    await gateway?.shutdown();
    // Sockets that never answer the close must not keep the process waiting.
    setTimeout(() => app.websocketServer.clients.forEach((s) => s.terminate()), 2_000).unref();
  });
  const ipOf = (req: FastifyRequest) => clientIp(req, cfg.NODE_ENV === 'production');
  await app.register(rateLimit, { keyGenerator: ipOf, global: true, max: 120, timeWindow: '1 minute', store: rateStore(redis) });
  await app.register(websocket, { options: { maxPayload: 4096 } });

  const store = createPersistence(db, { spawn: world.spawn, crops: gameData.cropMap, stuck: (x, y) => !world.passable(x, y) || inCourtyard(courtyardOf(world.data), x, y) });
  const engine = new GameEngine(world, store, app.log);
  const items = createItemService(db, gameData);
  const access = createAccessCheck(db);
  const chatLog = createChatLog();
  // a count of its own, so that a flood of reports cannot use up the day's pages, nor the other way round
  const sorter = cfg.ANTHROPIC_API_KEY ? createReportSorter(db, createWriter({ apiKey: cfg.ANTHROPIC_API_KEY, model: cfg.AI_MODEL, dailyCalls: cfg.AI_DAILY_CALLS, warn: (detail, message) => app.log.warn(detail, message) }), (detail, message) => app.log.warn(detail, message)) : null;
  const reports = createReportsService(db, access, chatLog, () => sorter?.nudge(), (from, to) => gameplay.social?.evidence(to, from) ?? []);
  // anything filed while the server was down, or before there was a key
  sorter?.nudge();
  app.addHook('onClose', async () => { await sorter?.close(); });
  const moderation = createModeration(db);
  // mutes and blocked words are worth having, not worth refusing to start over
  await moderation.load().catch((err: unknown) => app.log.error({ err }, 'mutes and chat rules unreadable'));
  // Before anyone joins: the day enough quests are in for the gate, everyone already playing is let past it.
  // A database that is not there yet must not stop the server starting, so it tries again until it has.
  let gateRetry: NodeJS.Timeout | undefined;
  const open = async () => {
    try {
      if (await openGate(db)) app.log.info('the Renown gate is open');
    } catch (err) {
      app.log.error({ err }, 'could not open the Renown gate yet');
      gateRetry = setTimeout(() => void open(), 30_000).unref();
    }
  };
  app.addHook('onClose', async () => clearTimeout(gateRetry));
  if (standingRule(gameData).open) await open();
  const gameplay = new Gameplay(engine, items, gameData, Math.random, store, createProgressService(db), createFarmingService(db), createQuestService(db), createListingsService(db), reports, (action, actor, target, data) => audit(db, action, { actor, data, ...(target === undefined ? {} : { target }) }), createPrefsService(db), createDeedService(db), createStandingService(db));
  gameplay.lootKeys = createLootKeys(db);
  gameplay.social = new Social(engine, gameplay, createSocialStore(db), moderation, (err, what) => app.log.error({ err }, what));
  engine.hooks = gameplay;
  gameplay.islandAccess = cfg.PALEHYTHE_ACCESS;
  // Nobody is let in before what they keep has been noted, so a failure here stops the start.
  let preview = false;
  if (cfg.CHARTER === 'free') {
    // Everyone holds the Charter. No Writs, no payments, and nothing noted, so switching to 'on' later starts clean.
    gameplay.charterFree = true;
    gameplay.charter = createFreeCharter();
  } else if (cfg.CHARTER !== 'off') {
    preview = cfg.CHARTER === 'staff';
    // the once-only note of what everyone has belongs to the real opening, never to a preview
    if (!preview && (await openCharter(db, gameData))) app.log.info('the Charter is open: what each account had is noted');
    gameplay.charterStaffOnly = preview;
    gameplay.charter = preview
      ? createPreviewCharter(createCharterService(db, gameData), async (id) => !!staffRole((await db.select({ role: accounts.role }).from(accounts).where(eq(accounts.id, id)))[0]?.role))
      : createCharterService(db);
    gameplay.writs = new Writs(gameplay, db, items, gameplay.charter);
    if (cfg.STRIPE_SECRET_KEY && cfg.STRIPE_WEBHOOK_SECRET) {
      gameplay.payments = new Payments({ secret: cfg.STRIPE_SECRET_KEY, webhookSecret: cfg.STRIPE_WEBHOOK_SECRET, origin: cfg.PUBLIC_ORIGIN, staffOnly: preview }, db, items, gameplay.charter, createListingsService(db), gameplay);
    }
  }
  const charter = gameplay.charter;
  if (charter) gameplay.membership = async (accountId) => isPatron(await charter.of(accountId));
  gameplay.tradeLog = createTradeLog(db);
  // a hint on a screen is not worth refusing to start over
  await gameplay.tradeLog.load().catch((err: unknown) => app.log.error({ err }, 'last trade prices unreadable'));
  const tidy = () => void cleanUp(db).catch((err: unknown) => app.log.error({ err }, 'the daily clean-up failed'));
  tidy();
  const tidying = setInterval(tidy, CLEAN_EVERY_MS).unref();
  app.addHook('onClose', async () => clearInterval(tidying));
  const copy = () => void takeSnapshots(db).catch((err: unknown) => app.log.error({ err }, 'the daily copy of items failed'));
  copy();
  const copying = setInterval(copy, SNAPSHOT_EVERY_MS).unref();
  app.addHook('onClose', async () => clearInterval(copying));
  gameplay.worldStore = createWorldStore(db);
  // like the trade prices: worth having, not worth refusing to start over
  await gameplay.restoreWorld().catch((err: unknown) => app.log.error({ err }, 'the saved world could not be read'));
  const brokerSave = setInterval(() => void gameplay.saveBrokers().catch((err: unknown) => app.log.error({ err }, 'brokers not saved')), 5 * 60_000).unref();
  app.addHook('onClose', async () => clearInterval(brokerSave));
  gameplay.revel = new Revel(engine, gameplay, items, gameData, createRevelStore(db));
  await gameplay.revel.start();
  gameplay.sanctum = new Sanctum(engine, gameplay);
  const crucible = new Crucible(engine, gameplay, gameData, createCrucibleStore(db), createProgressService(db), Math.random, (err, what) => app.log.error({ err }, what));
  await crucible.start();
  gameplay.minigames.add(crucible);
  const commander = new Commander(engine, gameplay, gameData, createCrucibleStore(db), createProgressService(db), Math.random, (err, what) => app.log.error({ err }, what));
  commander.taken = () => crucible.running;
  crucible.blocked = () => commander.busy;
  gameplay.minigames.add(commander);
  gameplay.minigames.add(new LongNight(engine, gameplay, gameData, createCrucibleStore(db), createProgressService(db), Math.random, (err, what) => app.log.error({ err }, what)));
  gameplay.minigames.add(new DrownedVault(engine, gameplay, gameData, createCrucibleStore(db), createProgressService(db), Math.random, (err, what) => app.log.error({ err }, what)));
  gameplay.minigames.add(new GallowsRun(engine, gameplay, createGallowsStore(db), createCrucibleStore(db), createProgressService(db), (err, what) => app.log.error({ err }, what)));
  gameplay.minigames.add(new Convoy(engine, gameplay, gameData, createCrucibleStore(db), createProgressService(db), Math.random, (err, what) => app.log.error({ err }, what)));
  gameplay.minigames.add(new LiarsBones(engine, gameplay, createProgressService(db)));
  gameplay.minigames.add(new ForgeWar(engine, gameplay, new SafeKeeping(engine, gameplay, createCrucibleStore(db)), createProgressService(db), Math.random, (err, what) => app.log.error({ err }, what)));
  gameplay.minigames.add(new Bastion(engine, gameplay, gameData, createCrucibleStore(db), Math.random, (err, what) => app.log.error({ err }, what)));
  engine.onQuit = (id) => gameplay.minigames.quit(id);
  gameplay.control = new Control(engine, gameplay, gameData, (a, b) => gameplay.social?.allies(a, b) ?? false, Math.random, createControlStore(db));
  await gameplay.control.start().catch((err: unknown) => app.log.error({ err }, 'control sites unreadable'));
  if (gameData.finale) gameplay.finale = new Finale(engine, gameplay, items, gameData);
  const writer = cfg.ANTHROPIC_API_KEY ? createWriter({ apiKey: cfg.ANTHROPIC_API_KEY, model: cfg.AI_MODEL, dailyCalls: cfg.AI_DAILY_CALLS, warn: (detail, message) => app.log.warn(detail, message) }) : null;
  const tales = new Tales(createTaleStore(db), gameData, writer, (detail, message) => app.log.warn(detail, message));
  gameplay.tales = tales;
  gameplay.firstSteps = createFirstSteps(db, (err) => app.log.error(err));
  const news = new News(engine, gameData, createNewsStore(db), createProgressService(db), (detail, message) => app.log.warn(detail, message));
  gameplay.news = news;
  const storyteller = cfg.ANTHROPIC_API_KEY ? createWriter({ apiKey: cfg.ANTHROPIC_API_KEY, model: cfg.AI_MODEL, dailyCalls: cfg.AI_DAILY_CALLS, warn: (detail, message) => app.log.warn(detail, message) }) : null;
  const errands = new Errands(gameplay, gameData, createErrandStore(db), storyteller, (text, facts) => tales.keepsTo(text, facts), (detail, message) => app.log.warn(detail, message));
  gameplay.errands = errands;
  // made ahead of the first visitor, so that the stories are written by the time anyone reads them
  const dawn = () => void errands.today().catch((err: unknown) => app.log.warn({ err }, 'the errands were not made'));
  dawn();
  const dawning = setInterval(dawn, 10 * 60_000).unref();
  gameplay.fair = new Fair(engine, gameplay, items, gameData, createFairStore(db));
  const events = new WorldEvents(engine, gameplay, gameData, createEventStore(db));
  gameplay.events = events;
  // weather is worth having, not worth refusing to start over
  await events.start().catch((err: unknown) => app.log.error({ err }, 'world events unreadable'));
  const eventClock = setInterval(() => void events.tick().catch((err: unknown) => app.log.error({ err }, 'world events tick failed')), 1000);
  eventClock.unref();
  app.addHook('onClose', async () => clearInterval(eventClock));
  if ((cfg.EMBER_HOUR ?? (cfg.NODE_ENV === 'production' ? 'on' : 'off')) === 'on') {
    const ember = new KindledWatchScheduler(engine, gameplay, async (id) => (await db.select({ at: accounts.createdAt }).from(accounts).where(eq(accounts.id, id)))[0]?.at.getTime() ?? null);
    gameplay.ember = ember;
    const emberClock = setInterval(() => void ember.tick().catch((err: unknown) => app.log.error({ err }, 'ember hour tick failed')), 1000);
    emberClock.unref();
    app.addHook('onClose', async () => clearInterval(emberClock));
  }
  gameplay.wardenry = new Wardenry(engine, gameplay, items, gameData, createWardenStore(db));
  gameplay.magic = new Magic(engine, gameplay, items, gameData, createMagicStore(db));
  gameplay.beasts = new Beasts(engine, gameplay, items, gameData, createBeastStore(db));
  const wanderersMax = cfg.WANDERERS_MAX ?? (cfg.NODE_ENV === 'production' ? 16 : 0);
  let wanderers: Wanderers | undefined;
  if (wanderersMax) {
    // An account made before the names were set aside keeps its name, and that wanderer stays at home.
    const names = WANDERERS.map((w) => w.username.toLowerCase());
    const benched = new Set<string>();
    await db.select({ name: accounts.displayName }).from(accounts).where(inArray(sql`lower(${accounts.displayName})`, names))
      .then((rows) => { for (const r of rows) benched.add(r.name.toLowerCase()); })
      .catch((err: unknown) => app.log.error({ err }, 'wanderer names not checked'));
    wanderers = new Wanderers(engine, world, { max: wanderersMax, nodes: gameData.nodes, usedUp: (tile) => gameplay.depleted.has(tile), benched });
    engine.ambient = wanderers;
  }
  registerAuthRoutes(app, auth, { secureCookies: cfg.NODE_ENV === 'production', loginLimit: cfg.LOGIN_RATE_LIMIT, sameSite: cfg.COOKIE_SAMESITE, clientIp: ipOf });
  gateway = registerGateway(app, tokens, engine, store, WORLD_SEED, gameplay, access, chatLog, { ipOf, perIp: cfg.WS_MAX_PER_IP, silentMs: cfg.WS_SILENT_MS }, moderation);
  const { online } = gateway;
  const account = createAccountService({ db, mailer, tokens, secret: cfg.JWT_SECRET, publicOrigin: cfg.PUBLIC_ORIGIN, refreshTtlS: cfg.REFRESH_TOKEN_TTL_S, eject: gateway.eject, beforeDelete: async (id) => { await gameplay.payments?.cancelFor(id); }, onMailError: (err, accountId) => app.log.error({ err, accountId }, 'could not send mail') });
  registerAccountRoutes(app, account, tokens, access, { secureCookies: cfg.NODE_ENV === 'production', limit: cfg.LOGIN_RATE_LIMIT, sameSite: cfg.COOKIE_SAMESITE, clientIp: ipOf });
  registerAdminRoutes(app, tokens, access, createAdminService(db, items, gameData), reports, (accountId, role) => {
    // A role change reaches a player who is already in the world.
    gameplay.setRole(accountId, role);
  }, (accountId) => {
    const s = online.get(accountId);
    if (s) {
      try { s.send(JSON.stringify({ t: 'kick', reason: 'banned' })); } catch { /* socket already going away */ }
      s.close(4003, 'banned');
    }
  }, { has: (id) => online.has(id), disconnect: (id) => engine.disconnect?.(id) });
  registerReportRoutes(app, tokens, reports);

  // counted whether or not there is anyone to email: the admin page reads the same counts
  const daily = dailyReport({
    redis, db,
    send: async (subject, text) => { if (cfg.ALERT_EMAIL) await mailer.send(cfg.ALERT_EMAIL, subject, text); },
    status: () => {
      const t = engine.stats();
      return { version: process.env.GIT_SHA ?? null, online: online.size, slowTicks: t.slow, p95: t.p95 };
    },
  });
  registerCrashRoutes(app, (detail) => void daily.count('crash', detail));
  {
    tally = (level, message, err) => {
      if (message === 'slow tick') return void daily.count('slow');
      if (level < 50) return;
      // the log line is our own wording; the error's type and code say which kind, without its values
      const e = err === undefined ? undefined : safeError(err);
      void daily.count('error', e ? `${message} (${e.type}${e.code ? ` ${e.code}` : ''})` : message);
    };
    void daily.count('start');
    let failedAt = 0;
    const report = setInterval(() => void daily.tick().catch((err: unknown) => {
      // once an hour, not once a minute, while mail or redis is down
      if (Date.now() - failedAt < 3_600_000) return;
      failedAt = Date.now();
      app.log.warn({ err }, 'the daily report was not sent');
    }), 60_000).unref();
    app.addHook('onClose', async () => clearInterval(report));
  }

  registerSupportRoutes(app, tokens, (subject, text, replyTo) => mailer.send(cfg.SUPPORT_EMAIL, subject, text, replyTo));
  registerForumRoutes(app, db, tokens, access, reports, (id, text) => moderation.textRefusal(id, text));
  app.get('/admin/errands', async (req) => {
    await staffGuard(tokens, access)(req, 'moderator');
    return { errands: (await errands.today()).map((r) => ({ home: r.home, item: gameData.itemMap.get(r.item)?.name ?? r.item, story: r.story, ai: r.ai })) };
  });
  registerModerationRoutes(app, { db, engine, gameplay, items, game: gameData, access, guard: staffGuard(tokens, access), moderation });
  registerPlayerToolRoutes(app, { db, gameplay, items, game: gameData, guard: staffGuard(tokens, access) });
  registerSafetyRoutes(app, { db, gameplay, game: gameData, guard: staffGuard(tokens, access) });
  registerEventRoutes(app, { db, game: gameData, engine, access, guard: staffGuard(tokens, access), events });
  if (gameplay.payments) await registerCharterRoutes(app, tokens, gameplay.payments, cfg.STRIPE_WEBHOOK_SECRET);
  else if (gameplay.charterFree || preview) await registerFreeCharterRoutes(app, tokens);
  registerScoreRoutes(app, db, gameData.skills);
  const history = createPriceHistory(db, gameplay.market, app.log);
  registerMarketRoutes(app, db, gameplay.market, gameData);
  async function health() {
    const checks = { db: false, redis: false };
    // a real table, so that an empty or wrong database does not look healthy
    try { await db.execute(sql`select 1 from accounts limit 1`); checks.db = true; } catch {}
    try { checks.redis = (await redis.ping()) === 'PONG'; } catch {}
    return checks;
  }
  registerAdminPageRoutes(app, { db, engine, gameplay, items, game: gameData, access, guard: staffGuard(tokens, access), health, today: () => daily.today() });
  // Liveness, for the platform's routing check: the process answers and the world is still ticking.
  // It deliberately ignores Postgres and Redis, because a brief blip in either must not take the
  // only machine out of rotation. Neither check is rate limited.
  app.get('/livez', { config: { rateLimit: false } }, async (_req, reply) => {
    const ok = engine.alive();
    return reply.status(ok ? 200 : 503).send({ ok });
  });
  app.get('/healthz', { config: { rateLimit: false } }, async (_req, reply) => {
    const checks = await health();
    const ok = checks.db && checks.redis;
    return reply.status(ok ? 200 : 503).send({ ok, ...checks, version: process.env.GIT_SHA ?? null, items: gameData.items.length, online: online.size, tick: engine.stats() });
  });

  app.addHook('onClose', async () => {
    history.stop();
    await engine.stop();
    await gameplay.social?.idle();
    await tales.close();
    clearInterval(dawning);
    await errands.close();
    await news.idle();
    mailer.close();
    redis.disconnect();
    await closeDb();
  });

  return { app, db, redis, engine, world, gameplay, items, gameData, history };
}
