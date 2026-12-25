/*
 * Moderating from the admin page: warnings, mutes, names, taking items back, moving people, chat rules,
 * the forum and the record of it all. Staff may only act on accounts ranked below their own.
 */
import type { FastifyInstance } from 'fastify';
import { and, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { GameData } from '@hollowmere/game-data';
import { DisplayName, isReservedName } from '@hollowmere/shared';
import type { AccessCheck } from '../auth/access.js';
import { AuthError } from '../auth/service.js';
import type { Db } from '../db/client.js';
import { accounts, auditLog, characters, exchangeListings, forumPosts, forumThreads } from '../db/schema.js';
import type { GameEngine } from '../engine/engine.js';
import type { Gameplay } from '../engine/gameplay.js';
import type { ItemService } from '../items/service.js';
import * as L from '../items/logic.js';
import { audit } from '../lib/audit.js';
import { STAFF_ACTIONS, describe, type LogData } from './history.js';
import type { Moderation } from './moderation.js';
import type { Role } from './service.js';

const RANK: Record<string, number> = { player: 0, moderator: 1, admin: 2 };
const LOG_PAGE = 50;

export interface ModerationDeps {
  db: Db;
  engine: GameEngine;
  gameplay: Gameplay;
  items: ItemService;
  game: GameData;
  access: AccessCheck;
  guard: (req: { headers: Record<string, unknown> }, min: Role) => Promise<number>;
  moderation: Moderation;
}

export function registerModerationRoutes(app: FastifyInstance, { db, engine, gameplay, items, game, access, guard, moderation }: ModerationDeps) {
  const viewer = async (req: { headers: Record<string, unknown> }, min: Role = 'moderator') => {
    const id = await guard(req, min);
    return { id, role: (await access(id))!.role as Role };
  };
  const body = <T extends z.ZodTypeAny>(schema: T, b: unknown): z.infer<T> => {
    const r = schema.safeParse(b);
    if (!r.success) throw new AuthError(400, 'invalid_input', r.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '));
    return r.data;
  };
  const accountId = z.number().int().positive().max(2_147_483_647);
  const mustAccount = async (id: number) => {
    const account = await db.query.accounts.findFirst({ where: eq(accounts.id, id) });
    if (!account) throw new AuthError(404, 'no_account', 'No such account.');
    return account;
  };
  /** The person being acted on, who must rank below whoever is asking. */
  const target = async (me: { id: number; role: Role }, id: number) => {
    const account = await mustAccount(id);
    if (id === me.id) throw new AuthError(403, 'forbidden', 'You cannot do that to yourself.');
    if (RANK[account.role]! >= RANK[me.role]!) throw new AuthError(403, 'forbidden', 'You can only do that to someone ranked below you.');
    return account;
  };
  const log = (actor: number, action: string, id: number | undefined, data: LogData) => audit(db, action, { actor, data, ...(id === undefined ? {} : { target: String(id) }) });
  /** Said now to someone playing, or kept for when they next join. */
  const tell = async (id: number, text: string) => {
    const p = engine.players.get(id);
    if (p) p.send({ t: 'msg', text, kind: 'bad' });
    else await moderation.leaveNotice(id, text);
    return !!p;
  };

  app.post('/admin/warn', async (req) => {
    const me = await viewer(req);
    const b = body(z.object({ accountId, text: z.string().trim().min(1).max(200) }), req.body);
    const them = await target(me, b.accountId);
    const seen = await tell(them.id, `A warning from the Wyrdmere team: ${b.text}`);
    await log(me.id, 'staff.warn', them.id, { name: them.displayName, text: b.text });
    return { ok: true, seen };
  });

  app.post('/admin/mute', async (req) => {
    const me = await viewer(req);
    const b = body(z.object({ accountId, hours: z.number().int().min(0).max(24 * 365) }), req.body);
    const them = await target(me, b.accountId);
    const until = b.hours ? new Date(Date.now() + b.hours * 3_600_000) : null;
    await moderation.mute(them.id, until);
    engine.players.get(them.id)?.send({ t: 'msg', text: moderation.textRefusal(them.id, '') ?? 'You can chat again.', kind: until ? 'bad' : 'good' });
    await log(me.id, until ? 'staff.mute' : 'staff.unmute', them.id, { name: them.displayName, ...(until ? { hours: b.hours } : {}) });
    return { ok: true, mutedUntil: until };
  });

  app.post('/admin/rename', async (req) => {
    const me = await viewer(req);
    const b = body(z.object({ accountId, name: DisplayName }), req.body);
    const them = await target(me, b.accountId);
    if (isReservedName(b.name) || moderation.nameRefused(b.name)) throw new AuthError(409, 'name_taken', 'That name is not available.');
    await db.transaction(async (tx) => {
      // compared as names look, as at registration
      const looks = (v: unknown) => sql`translate(lower(${v}), '01i5 _-.', 'olls')`;
      const taken = await tx.select({ id: accounts.id }).from(accounts).where(and(sql`${looks(accounts.displayName)} = ${looks(sql`${b.name}::text`)}`, sql`${accounts.id} <> ${them.id}`)).limit(1);
      if (taken.length) throw new AuthError(409, 'name_taken', 'That name is taken.');
      await tx.update(accounts).set({ displayName: b.name, updatedAt: new Date() }).where(eq(accounts.id, them.id));
      const [ch] = await tx.update(characters).set({ name: b.name }).where(eq(characters.accountId, them.id)).returning({ id: characters.id });
      // a name worth changing is worth changing everywhere it was copied to
      await tx.update(forumThreads).set({ authorName: b.name }).where(eq(forumThreads.authorId, them.id));
      await tx.update(forumPosts).set({ authorName: b.name }).where(eq(forumPosts.authorId, them.id));
      if (ch) await tx.update(exchangeListings).set({ sellerName: b.name }).where(eq(exchangeListings.sellerId, ch.id));
      // and nobody else may take the old one
      await audit(tx, 'account.name_held', { data: { name: them.displayName } });
    });
    await moderation.leaveNotice(them.id, `The Wyrdmere team changed your character's name to ${b.name}.`);
    engine.disconnect?.(them.id);
    await log(me.id, 'staff.rename', them.id, { from: them.displayName, to: b.name });
    return { ok: true };
  });

  app.post('/admin/take', async (req) => {
    const me = await viewer(req, 'admin');
    const b = body(z.object({ accountId, item: z.string().min(1).max(80), qty: z.number().int().min(1).max(2_000_000_000) }), req.body);
    const them = await mustAccount(b.accountId);
    const ch = await db.query.characters.findFirst({ where: eq(characters.accountId, them.id) });
    if (!ch) throw new AuthError(404, 'no_character', 'No such character.');
    const change = (c: L.Containers) => L.takeAnywhere(c, b.item, b.qty);
    try {
      const live = gameplay.staffItems(them.id, change, 'admin_take', `Staff took ${b.qty} × ${game.itemMap.get(b.item)?.name ?? b.item} from you.`);
      if (live) await live;
      else await items.mutate(ch.id, change, 'admin_take');
    } catch (err) {
      if (err instanceof L.ItemError) throw new AuthError(409, err.code, err.message);
      throw err;
    }
    await log(me.id, 'staff.take', them.id, { name: them.displayName, item: b.item, qty: b.qty });
    return { ok: true };
  });

  app.post('/admin/move', async (req) => {
    const me = await viewer(req);
    const b = body(z.object({ accountId, to: z.enum(['me', 'them', 'home']) }), req.body);
    // going to someone does nothing to them, so rank does not matter for that
    const them = b.to === 'them' ? await mustAccount(b.accountId) : await target(me, b.accountId);
    const mine = engine.players.get(me.id), theirs = engine.players.get(them.id);
    if (b.to !== 'home' && !mine) throw new AuthError(409, 'not_in_game', 'Open the game first, so there is somewhere for them to meet you.');
    if (b.to !== 'home' && !theirs) throw new AuthError(409, 'not_online', 'They are not online.');
    if (b.to === 'them') gameplay.staffMove(me.id, theirs!.x, theirs!.y);
    else if (b.to === 'me') gameplay.staffMove(them.id, mine!.x, mine!.y);
    else if (!gameplay.staffMove(them.id, engine.world.spawn.x, engine.world.spawn.y)) await db.update(characters).set({ x: engine.world.spawn.x, y: engine.world.spawn.y }).where(eq(characters.accountId, them.id));
    await log(me.id, 'staff.move', them.id, { name: them.displayName, to: b.to });
    return { ok: true };
  });

  app.get('/admin/chat', async (req) => {
    await viewer(req);
    return { lines: moderation.recent(), ...moderation.rules() };
  });

  app.post('/admin/chat/rules', async (req) => {
    const me = await viewer(req);
    const b = body(z.object({ words: z.array(z.string().trim().min(2).max(30)).max(200), slowSeconds: z.number().int().min(0).max(120) }), req.body);
    const rules = { words: [...new Set(b.words.map((w) => w.toLowerCase()))].sort(), slowSeconds: b.slowSeconds };
    await moderation.setRules(rules);
    await log(me.id, 'staff.chat_rules', undefined, rules);
    return { ok: true, ...rules };
  });

  app.get('/admin/threads', async (req) => {
    await viewer(req);
    return { threads: await db.select({ id: forumThreads.id, title: forumThreads.title, board: forumThreads.board, author: forumThreads.authorName, locked: forumThreads.locked, at: forumThreads.createdAt }).from(forumThreads).orderBy(desc(forumThreads.id)).limit(100) };
  });

  app.post('/admin/threads/lock', async (req) => {
    const me = await viewer(req);
    const b = body(z.object({ threadId: z.number().int().positive().max(2_147_483_647), locked: z.boolean() }), req.body);
    const [t] = await db.update(forumThreads).set({ locked: b.locked }).where(eq(forumThreads.id, b.threadId)).returning({ title: forumThreads.title });
    if (!t) throw new AuthError(404, 'no_thread', 'No such thread.');
    await log(me.id, 'staff.thread_lock', b.threadId, { title: t.title, locked: b.locked });
    return { ok: true };
  });

  /** Everything staff have done, newest first. The owner's alone. */
  app.get('/admin/log', async (req) => {
    await viewer(req, 'admin');
    const before = Number((req.query as { before?: unknown }).before ?? 0);
    const rows = await db.select({ id: auditLog.id, at: auditLog.at, action: auditLog.action, data: auditLog.data, target: auditLog.target, by: accounts.displayName }).from(auditLog)
      .leftJoin(accounts, eq(accounts.id, auditLog.actorAccountId))
      .where(and(inArray(auditLog.action, STAFF_ACTIONS), Number.isSafeInteger(before) && before > 0 ? lt(auditLog.id, before) : undefined))
      .orderBy(desc(auditLog.id)).limit(LOG_PAGE + 1);
    const page = rows.slice(0, LOG_PAGE);
    return {
      entries: page.map((r) => {
        const d = (r.data ?? {}) as LogData;
        return { id: r.id, at: r.at, by: r.by ?? 'staff', who: d.name ?? d.to ?? null, text: describe(game, r.action, d) };
      }),
      next: rows.length > LOG_PAGE ? page.at(-1)!.id : null,
    };
  });
}
