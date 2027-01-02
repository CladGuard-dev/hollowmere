/*
 * What the admin page (/admin on the website) reads and does, beyond the moderation routes in routes.ts.
 * Every route asks for the role again. Moderators see players; emails, server faults and anything that
 * changes a character are the admin's alone.
 */
import type { FastifyInstance } from 'fastify';
import { and, count, desc, eq, gte, ilike, inArray, notInArray, or } from 'drizzle-orm';
import { z } from 'zod';
import { REAPER_SCYTHE, COURT_DEED, type GameData } from '@hollowmere/game-data';
import { writOf, levelForXp, xpForLevel } from '@hollowmere/shared';
import { courtyardOf, deepwildLevel, inCourtyard } from '@hollowmere/world';
import type { AccessCheck } from '../auth/access.js';
import { AuthError } from '../auth/service.js';
import type { Db } from '../db/client.js';
import { accounts, auditLog, characters, firstSteps, reports } from '../db/schema.js';
import type { GameEngine } from '../engine/engine.js';
import type { Gameplay } from '../engine/gameplay.js';
import type { ItemService } from '../items/service.js';
import * as L from '../items/logic.js';
import { audit } from '../lib/audit.js';
import { PERSON_ACTIONS, describe, type LogData } from './history.js';
import type { Role } from './service.js';
import { isReservedName } from '@hollowmere/shared';

const RANK: Record<string, number> = { player: 0, moderator: 1, admin: 2 };

interface Counted { text: string; count: number }
export interface AdminPageDeps {
  db: Db;
  engine: GameEngine;
  gameplay: Gameplay;
  items: ItemService;
  game: GameData;
  access: AccessCheck;
  guard: (req: { headers: Record<string, unknown> }, min: Role) => Promise<number>;
  health: () => Promise<{ db: boolean; redis: boolean }>;
  today: () => Promise<{ errors: Counted[]; crashes: Counted[]; starts: number; slow: number; peak: number }>;
}

export function registerAdminPageRoutes(app: FastifyInstance, { db, engine, gameplay, items, game, access, guard, health, today }: AdminPageDeps) {
  const viewer = async (req: { headers: Record<string, unknown> }, min: Role = 'moderator') => {
    const id = await guard(req, min);
    return { id, role: (await access(id))!.role as Role };
  };
  const body = <T extends z.ZodTypeAny>(schema: T, b: unknown): z.infer<T> => {
    const r = schema.safeParse(b);
    if (!r.success) throw new AuthError(400, 'invalid_input', r.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '));
    return r.data;
  };
  const banned = (until: Date | null) => (until && until.getTime() > Date.now() ? until : null);
  const where = (x: number, y: number) => inCourtyard(courtyardOf(engine.world.data), x, y) ? 'The starter courtyard' : engine.world.settlementAt(x, y)?.name ?? (deepwildLevel(engine.world, x, y) ? 'The Deepwild' : 'Out in the wilds');

  /** One line per kind of item, wherever it is. */
  const held = (c: L.Containers) => {
    const totals = new Map<string, number>();
    for (const s of [...c.inventory, ...c.bank, ...c.equipment]) if (s) totals.set(s.item, (totals.get(s.item) ?? 0) + s.qty);
    return [...totals].map(([key, qty]) => ({ key, name: game.itemMap.get(key)?.name ?? key, qty })).sort((a, b) => a.name.localeCompare(b.name));
  };
  const columns = { accountId: accounts.id, name: accounts.displayName, role: accounts.role, bannedUntil: accounts.bannedUntil, characterId: characters.id, x: characters.x, y: characters.y, lastSeen: characters.updatedAt };
  /** One line of the player list. Someone in the world is described from the world, not from their last save. */
  const line = (r: { accountId: number; name: string; role: string; bannedUntil: Date | null; lastSeen: Date | null }) => {
    const p = engine.players.get(r.accountId);
    return { accountId: r.accountId, name: r.name, role: r.role, online: !!p, level: p?.clevel ?? null, where: p ? where(p.x, p.y) : null, lastSeen: r.lastSeen, bannedUntil: banned(r.bannedUntil) };
  };
  const rows = () => db.select(columns).from(accounts).leftJoin(characters, eq(characters.accountId, accounts.id));

  app.get('/admin/overview', async (req) => {
    const me = await viewer(req);
    const [checks, counted] = await Promise.all([health(), today()]);
    const since = new Date(Date.now() - 24 * 3_600_000);
    const [fresh] = await db.select({ n: count() }).from(accounts).where(gte(accounts.createdAt, since));
    const waiting = await db.query.reports.findMany({ columns: { targetId: true }, where: (r, { isNull }) => isNull(r.handledAt) });
    const stats = engine.stats();
    const lookalikes = me.role === 'admin'
      ? (await db.select({ accountId: accounts.id, name: accounts.displayName }).from(accounts).where(eq(accounts.role, 'player'))).filter((a) => isReservedName(a.name))
      : undefined;
    return {
      ...(lookalikes ? { lookalikes } : {}),
      role: me.role, ...checks, version: process.env.GIT_SHA ?? null, online: engine.players.size, peak: counted.peak,
      wanderers: engine.ambient?.snapshot().activeAmbientSessions ?? 0,
      newAccounts: fresh?.n ?? 0, openReports: waiting.filter((r) => me.role === 'admin' || r.targetId !== me.id).length,
      slowTicks: counted.slow, tickP95: stats.p95,
      ...(me.role === 'admin' ? { errors: counted.errors, crashes: counted.crashes, restarts: counted.starts } : {}),
    };
  });

  app.get('/admin/players', async (req) => {
    const me = await viewer(req);
    const q = String((req.query as { q?: unknown }).q ?? '').replace(/[%_\\]/g, '').trim().slice(0, 80);
    if (q) {
      const like = `%${q}%`;
      const found = await rows().where(me.role === 'admin' ? or(ilike(accounts.displayName, like), ilike(accounts.email, like)) : ilike(accounts.displayName, like)).orderBy(accounts.displayName).limit(30);
      return { found: found.map(line) };
    }
    const ids = [...engine.players.keys()];
    const online = ids.length ? await rows().where(inArray(accounts.id, ids)).orderBy(accounts.displayName) : [];
    const recent = await rows().where(ids.length ? notInArray(accounts.id, ids) : undefined).orderBy(desc(characters.updatedAt)).limit(30);
    return { online: online.map(line), recent: recent.map(line) };
  });

  const idOf = (req: { params: unknown }) => {
    const id = Number((req.params as { id: string }).id);
    if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647) throw new AuthError(400, 'invalid_input', 'Bad id.');
    return id;
  };
  const find = async (accountId: number) => {
    const account = await db.query.accounts.findFirst({ where: eq(accounts.id, accountId) });
    if (!account) throw new AuthError(404, 'no_account', 'No such account.');
    const character = await db.query.characters.findFirst({ where: eq(characters.accountId, accountId) });
    return { account, character };
  };

  /* Who signed up lately and how far each got, for a test with real people. Times are the server's own. */
  app.get('/admin/newplayers', async (req) => {
    await viewer(req, 'admin');
    const hours = Math.min(2160, Math.max(1, Number((req.query as { hours?: unknown }).hours) || 24));
    const since = new Date(Date.now() - hours * 3_600_000);
    const found = await db.select({ ...columns, joined: accounts.createdAt, confirmed: accounts.emailVerifiedAt }).from(accounts)
      .leftJoin(characters, eq(characters.accountId, accounts.id))
      .where(and(gte(accounts.createdAt, since), eq(accounts.role, 'player'))).orderBy(desc(accounts.createdAt)).limit(200);
    const ids = found.flatMap((r) => (r.characterId === null ? [] : [r.characterId]));
    const marks = ids.length ? await db.select().from(firstSteps).where(inArray(firstSteps.characterId, ids)) : [];
    const at = new Map(marks.map((m) => [`${m.characterId} ${m.mark}`, m.at]));
    const steps = game.deedMap.get(COURT_DEED)!.steps.map((s) => s.text);
    return {
      steps,
      players: found.map((r) => {
        const mark = (m: string) => at.get(`${r.characterId} ${m}`) ?? null;
        const p = engine.players.get(r.accountId);
        return {
          accountId: r.accountId, name: r.name, joined: r.joined, confirmed: r.confirmed, in: mark('in'),
          steps: steps.map((_, i) => mark(`court_${i + 1}`)), left: mark('left'),
          online: !!p, level: p?.clevel ?? null, where: p ? where(p.x, p.y) : r.x === null || r.y === null ? null : where(r.x, r.y),
          lastSeen: mark('in') ? r.lastSeen : null,
        };
      }),
    };
  });

  app.get('/admin/players/:id', async (req) => {
    const me = await viewer(req);
    const { account, character } = await find(idOf(req));
    const p = engine.players.get(account.id);
    const xp = gameplay.data.get(account.id)?.xp ?? (character ? await items.xp(character.id) : {});
    const [reported] = await db.select({ n: count() }).from(reports).where(eq(reports.targetId, account.id));
    const log = await db.select({ id: auditLog.id, at: auditLog.at, action: auditLog.action, data: auditLog.data, by: accounts.displayName }).from(auditLog)
      .leftJoin(accounts, eq(accounts.id, auditLog.actorAccountId))
      .where(or(and(inArray(auditLog.action, PERSON_ACTIONS), eq(auditLog.target, String(account.id))), character ? and(eq(auditLog.action, 'admin.grant'), eq(auditLog.target, String(character.id))) : undefined))
      .orderBy(desc(auditLog.id)).limit(20);
    const undone = new Set(log.filter((h) => h.action === 'staff.undo').map((h) => (h.data as { entry: number }).entry));
    return {
      ...line({ accountId: account.id, name: account.displayName, role: account.role, bannedUntil: account.bannedUntil, lastSeen: character?.updatedAt ?? null }),
      // someone offline has no level or place from the world, so they come from the save
      level: p?.clevel ?? gameplay.combat.combatLevel(xp),
      where: p ? where(p.x, p.y) : character ? where(character.x, character.y) : null,
      joined: account.createdAt, verified: !!account.emailVerifiedAt, mode: character?.mode ?? null,
      ...(me.role === 'admin' ? { email: account.email } : {}),
      canAct: me.id !== account.id && RANK[account.role]! < RANK[me.role]!,
      reports: reported?.n ?? 0,
      skills: Object.fromEntries(game.skills.map((s) => [s.id, levelForXp(xp[s.id] ?? 0)])),
      history: log.map((h) => {
        const d = (h.data ?? {}) as LogData;
        // something taken can be given back from where it is written
        return { at: h.at, by: h.by ?? 'staff', text: describe(game, h.action, d), ...(h.action === 'staff.take' && !undone.has(h.id) ? { undo: { id: h.id, item: d.item, qty: d.qty } } : {}) };
      }),
      mutedUntil: banned(account.mutedUntil),
      frozen: character?.frozen ?? false,
      // what they have, for taking back
      ...(me.role === 'admin' && character ? { items: held(await items.load(character.id)) } : {}),
    };
  });

  /** The names for the give and set-level choices. */
  app.get('/admin/items', async (req) => {
    await viewer(req, 'admin');
    return { items: game.items.map((i) => ({ key: i.key, name: i.name })).sort((a, b) => a.name.localeCompare(b.name)), skills: game.skills.map((s) => ({ id: s.id, name: s.name })) };
  });

  app.post('/admin/give', async (req) => {
    const me = await viewer(req, 'admin');
    const b = body(z.object({ accountId: z.number().int().positive(), item: z.string().min(1).max(80), qty: z.number().int().min(1).max(1_000_000) }), req.body);
    if (!game.itemMap.get(b.item)) throw new AuthError(400, 'no_item', `No item called ${b.item}.`);
    if (writOf(b.item)) throw new AuthError(409, 'no_writ', 'Writs and shards cannot be given out by staff.');
    const { account, character } = await find(b.accountId);
    if (!character) throw new AuthError(404, 'no_character', 'No such character.');
    if (b.item === REAPER_SCYTHE && account.role !== 'admin') throw new AuthError(409, 'admin_only', 'Only an admin may carry the scythe.');
    try {
      const live = gameplay.staffGive(account.id, b.item, b.qty);
      if (live) await live;
      else await items.mutate(character.id, (c) => L.addToInventory(game, c, b.item, b.qty), 'admin_grant');
    } catch (err) {
      if (err instanceof L.ItemError) throw new AuthError(409, err.code, err.message);
      throw err;
    }
    await audit(db, 'staff.give', { actor: me.id, target: String(account.id), data: { name: account.displayName, item: b.item, qty: b.qty } });
    return { ok: true };
  });

  app.post('/admin/level', async (req) => {
    const me = await viewer(req, 'admin');
    const b = body(z.object({ accountId: z.number().int().positive(), skill: z.string().min(1).max(40), level: z.number().int().min(1).max(99) }), req.body);
    const skill = game.skills.find((s) => s.id === b.skill)?.id;
    if (!skill) throw new AuthError(400, 'no_skill', `No skill called ${b.skill}.`);
    const { account, character } = await find(b.accountId);
    if (!character) throw new AuthError(404, 'no_character', 'No such character.');
    let level = skill === 'hitpoints' ? Math.max(10, b.level) : b.level;
    const live = gameplay.staffSetLevel(account.id, skill, b.level);
    if (live) level = await live;
    else await items.setXp(character.id, skill, xpForLevel(level));
    await audit(db, 'staff.setlevel', { actor: me.id, target: String(account.id), data: { name: account.displayName, skill, level } });
    return { ok: true, level };
  });

  app.post('/admin/announce', async (req) => {
    const me = await viewer(req);
    const b = body(z.object({ text: z.string().trim().min(1).max(200) }), req.body);
    const heard = gameplay.announce(b.text);
    await audit(db, 'staff.announce', { actor: me.id, data: { text: b.text } });
    return { ok: true, heard };
  });
}
