/*
 * The owner's view of one player's things and quests: what they carry, bank and wear, taking from it,
 * Renown, and ticking quests. Admin only, checked on every call; every change is logged in its own transaction.
 */
import type { FastifyInstance } from 'fastify';
import { and, desc, eq, gt, inArray, lt, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { GameData } from '@hollowmere/game-data';
import { AuthError } from '../auth/service.js';
import type { Db } from '../db/client.js';
import { accounts, auditLog, characters, characterSnapshots, itemHistory, itemSlots, tradeHeld, exchangeListings, exchangeAccounts } from '../db/schema.js';
import { writOf } from '@hollowmere/shared';
import type { Gameplay } from '../engine/gameplay.js';
import type { ItemService } from '../items/service.js';
import * as L from '../items/logic.js';
import { audit } from '../lib/audit.js';
import type { LogData } from './history.js';
import type { Role } from './service.js';

export interface PlayerToolDeps {
  db: Db;
  gameplay: Gameplay;
  items: ItemService;
  game: GameData;
  guard: (req: { headers: Record<string, unknown> }, min: Role) => Promise<number>;
}

const CONTAINERS = ['inventory', 'bank', 'equipment', 'mount'] as const;
const PLACE = { inventory: 'pack', bank: 'bank', equipment: 'worn gear', mount: 'saddlebags' } as const;

const HISTORY_PAGE = 100;

export function registerPlayerToolRoutes(app: FastifyInstance, { db, gameplay, items, game, guard }: PlayerToolDeps) {
  const owner = (req: { headers: Record<string, unknown> }) => guard(req, 'admin');
  const body = <T extends z.ZodTypeAny>(schema: T, b: unknown): z.infer<T> => {
    const r = schema.safeParse(b);
    if (!r.success) throw new AuthError(400, 'invalid_input', r.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '));
    return r.data;
  };
  const accountId = z.number().int().positive().max(2_147_483_647);
  const find = async (id: number) => {
    const account = await db.query.accounts.findFirst({ where: eq(accounts.id, id) });
    if (!account) throw new AuthError(404, 'no_account', 'No such account.');
    const character = await db.query.characters.findFirst({ where: eq(characters.accountId, id) });
    if (!character) throw new AuthError(404, 'no_character', 'No such character.');
    return { account, character };
  };
  const idOf = (req: { params: unknown }) => {
    const r = accountId.safeParse(Number((req.params as { id: string }).id));
    if (!r.success) throw new AuthError(400, 'invalid_input', 'Bad id.');
    return r.data;
  };
  /** A refusal from the game is something to read, not a fault. */
  const tried = async <T>(work: () => Promise<T>) => {
    try {
      return await work();
    } catch (err) {
      if (err instanceof L.ItemError) throw new AuthError(409, err.code, err.message);
      throw err;
    }
  };

  app.get('/admin/players/:id/stores', async (req) => {
    await owner(req);
    const { character } = await find(idOf(req));
    const held = await items.load(character.id);
    const list = (name: (typeof CONTAINERS)[number]) => held[name].flatMap((s, slot) => (s ? [{ slot, item: s.item, qty: s.qty, name: game.itemMap.get(s.item)?.name ?? s.item }] : []));
    return Object.fromEntries(CONTAINERS.map((c) => [c, list(c)]));
  });

  /* Their own gains and losses, and lines of other players where they were on the other side, newest first. */
  app.get('/admin/players/:id/history', async (req) => {
    await owner(req);
    const { account, character } = await find(idOf(req));
    const q = body(z.object({ before: z.coerce.date().optional(), item: z.string().trim().max(60).optional() }), req.query);
    const wanted = q.item ? [...game.itemMap.values()].filter((i) => i.name.toLowerCase().includes(q.item!.toLowerCase())).map((i) => i.key) : null;
    if (wanted && !wanted.length) return { lines: [], older: null };
    const rows = await db.select().from(itemHistory)
      .where(and(or(eq(itemHistory.characterId, character.id), eq(itemHistory.otherAccountId, account.id)), q.before && lt(itemHistory.at, q.before), wanted ? inArray(itemHistory.itemKey, wanted) : undefined))
      .orderBy(desc(itemHistory.at), desc(itemHistory.id)).limit(HISTORY_PAGE);
    const who = rows.length ? await db.select({ character: characters.id, account: accounts.id, name: accounts.displayName }).from(characters).innerJoin(accounts, eq(accounts.id, characters.accountId))
      .where(or(inArray(characters.id, rows.map((r) => r.characterId)), inArray(accounts.id, rows.map((r) => r.otherAccountId)))) : [];
    return {
      lines: rows.map((r) => {
        const theirs = r.characterId !== character.id;
        const other = theirs ? who.find((w) => w.character === r.characterId) : who.find((w) => w.account === r.otherAccountId);
        return { at: r.at, item: r.itemKey, name: game.itemMap.get(r.itemKey)?.name ?? r.itemKey, qty: Math.abs(r.delta), gain: r.gain, reason: r.reason, theirs, other: other ? { id: other.account, name: other.name } : null };
      }),
      older: rows.length === HISTORY_PAGE ? rows.at(-1)!.at : null,
    };
  });

  app.post('/admin/stores/take', async (req) => {
    const me = await owner(req);
    const b = body(z.object({ accountId, container: z.enum(CONTAINERS), slot: z.number().int().min(0).max(10_000), item: z.string().min(1).max(80), qty: z.number().int().min(1).max(2_000_000_000) }), req.body);
    const { account, character } = await find(b.accountId);
    const name = game.itemMap.get(b.item)?.name ?? b.item;
    let had = { before: 0, after: 0 };
    const change = (c: L.Containers) => { had = L.takeFromSlot(c, b.container, b.slot, b.item, b.qty); };
    const log = (tx: Parameters<Parameters<Db['transaction']>[0]>[0]) => audit(tx, 'staff.take', { actor: me, target: String(account.id), data: { name: account.displayName, item: b.item, qty: b.qty, place: PLACE[b.container], slot: b.slot, before: had.before, after: had.after } satisfies LogData & { slot: number } });
    await tried(async () => {
      const live = gameplay.staffItems(account.id, change, 'admin_take', `Staff took ${b.qty} × ${name} from your ${PLACE[b.container]}.`, log);
      if (live) await live;
      else await items.mutate(character.id, change, 'admin_take', log);
    });
    return { ok: true, ...had };
  });

  type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
  /** Everything that is theirs, wherever it is: slots, a trade offer, a listing on the Exchange. */
  const owned = async (on: Pick<Db, 'select'>, characterId: number) => {
    const rows = [
      ...await on.select({ item: itemSlots.itemKey, qty: itemSlots.qty }).from(itemSlots).where(eq(itemSlots.characterId, characterId)),
      ...await on.select({ item: tradeHeld.itemKey, qty: tradeHeld.qty }).from(tradeHeld).where(eq(tradeHeld.characterId, characterId)),
      ...await on.select({ item: exchangeListings.item, qty: exchangeListings.qty }).from(exchangeListings).where(eq(exchangeListings.sellerId, characterId)),
      // coins from sales they have not collected yet
      ...await on.select({ item: sql<string>`'coins'`, qty: exchangeAccounts.pending }).from(exchangeAccounts).where(eq(exchangeAccounts.characterId, characterId)),
    ];
    return sum(rows);
  };
  const sum = (rows: { item: string; qty: number }[]) => rows.reduce((m, r) => m.set(r.item, (m.get(r.item) ?? 0) + r.qty), new Map<string, number>());
  /** How much of each item has already been put back from one day's copy. */
  const restored = async (on: Pick<Db, 'select'>, accountId: number, day: string) => sum((await on.select({ data: auditLog.data }).from(auditLog)
    .where(and(eq(auditLog.action, 'staff.restore'), eq(auditLog.target, String(accountId)), sql`${auditLog.data}->>'day' = ${day}`))).map((r) => r.data as { item: string; qty: number }));
  const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
  const copyOf = async (characterId: number, on: string) => {
    const [copy] = await db.select().from(characterSnapshots).where(and(eq(characterSnapshots.characterId, characterId), eq(characterSnapshots.day, on)));
    if (!copy) throw new AuthError(404, 'no_copy', 'There is no copy from that day.');
    return copy;
  };

  app.get('/admin/players/:id/backups', async (req) => {
    await owner(req);
    const { character } = await find(idOf(req));
    return { days: await db.select({ day: characterSnapshots.day, at: characterSnapshots.at }).from(characterSnapshots).where(eq(characterSnapshots.characterId, character.id)).orderBy(desc(characterSnapshots.day)) };
  });

  /* What they had that day and have less of now, and where the history says it went. */
  app.get('/admin/players/:id/backups/:day', async (req) => {
    await owner(req);
    const { account, character } = await find(idOf(req));
    const on = body(day, (req.params as { day: string }).day);
    const copy = await copyOf(character.id, on);
    const [now, back] = [await owned(db, character.id), await restored(db, account.id, on)];
    const lost = [...sum(copy.items)].map(([item, then]) => ({ item, then, now: now.get(item) ?? 0, missing: Math.min(then - (now.get(item) ?? 0), then - (back.get(item) ?? 0)) }))
      .filter((l) => l.missing > 0 && !writOf(l.item));
    const went = lost.length ? await db.select().from(itemHistory)
      .where(and(eq(itemHistory.characterId, character.id), eq(itemHistory.gain, false), gt(itemHistory.at, copy.at), inArray(itemHistory.itemKey, lost.map((l) => l.item))))
      .orderBy(desc(itemHistory.at)).limit(500) : [];
    const names = went.length ? await db.select({ id: accounts.id, name: accounts.displayName }).from(accounts).where(inArray(accounts.id, went.map((w) => w.otherAccountId))) : [];
    return {
      at: copy.at,
      lost: lost.map((l) => ({ ...l, name: game.itemMap.get(l.item)?.name ?? l.item, went: went.filter((w) => w.itemKey === l.item).map((w) => ({ reason: w.reason, qty: -w.delta, other: names.find((n) => n.id === w.otherAccountId)?.name ?? null })) })),
    };
  });

  /** Gives items in a way that is checked against the log while their character is locked, so it cannot happen twice. */
  const giveBack = async (accountId: number, characterId: number, item: string, qty: number, checkAndLog: (tx: Tx) => Promise<void>) => {
    if (!game.itemMap.get(item)) throw new AuthError(400, 'no_item', 'No such item.');
    if (writOf(item)) throw new AuthError(409, 'no_writ', 'Writs and shards cannot be given out by staff.');
    const change = (c: L.Containers) => void L.addToInventory(game, c, item, qty);
    await tried(async () => {
      const live = gameplay.staffItems(accountId, change, 'admin_give', `Staff returned ${qty} × ${game.itemMap.get(item)!.name} to you.`, checkAndLog);
      if (live) await live;
      else await items.mutate(characterId, change, 'admin_give', checkAndLog);
    });
  };

  app.post('/admin/restore', async (req) => {
    const me = await owner(req);
    const b = body(z.object({ accountId, day, item: z.string().min(1).max(80), qty: z.number().int().min(1).max(2_000_000_000) }), req.body);
    const { account, character } = await find(b.accountId);
    const then = sum((await copyOf(character.id, b.day)).items).get(b.item) ?? 0;
    await giveBack(account.id, character.id, b.item, b.qty, async (tx) => {
      // after the items went in: they may now have no more than they had, and no more than that comes back in all
      const has = (await owned(tx, character.id)).get(b.item) ?? 0, back = (await restored(tx, account.id, b.day)).get(b.item) ?? 0;
      if (has > then || back + b.qty > then) throw new L.ItemError('too_many', 'That is more than they are missing.');
      await audit(tx, 'staff.restore', { actor: me, target: String(account.id), data: { name: account.displayName, item: b.item, qty: b.qty, day: b.day } });
    });
    return { ok: true };
  });

  /* Puts back exactly what one removal took, once. */
  app.post('/admin/undo', async (req) => {
    const me = await owner(req);
    const b = body(z.object({ entry: z.number().int().positive() }), req.body);
    const [was] = await db.select().from(auditLog).where(and(eq(auditLog.id, b.entry), eq(auditLog.action, 'staff.take')));
    if (!was) throw new AuthError(404, 'no_entry', 'There is nothing to undo there.');
    const d = was.data as { item: string; qty: number };
    const { account, character } = await find(Number(was.target));
    await giveBack(account.id, character.id, d.item, d.qty, async (tx) => {
      const [done] = await tx.select({ id: auditLog.id }).from(auditLog).where(or(
        and(eq(auditLog.action, 'staff.undo'), sql`(${auditLog.data}->>'entry')::bigint = ${b.entry}`),
        and(eq(auditLog.action, 'staff.restore'), eq(auditLog.target, was.target!), gt(auditLog.id, was.id), sql`${auditLog.data}->>'item' = ${d.item}`))).limit(1);
      if (done) throw new L.ItemError('undone', 'That has already been given back.');
      await audit(tx, 'staff.undo', { actor: me, target: String(account.id), data: { name: account.displayName, item: d.item, qty: d.qty, entry: b.entry } });
    });
    return { ok: true };
  });

  app.get('/admin/players/:id/quests', async (req) => {
    await owner(req);
    const { account, character } = await find(idOf(req));
    return gameplay.staffProgressView(account.id, character.id);
  });

  app.post('/admin/quests/set', async (req) => {
    const me = await owner(req);
    const b = body(z.object({ accountId, quest: z.string().min(1).max(10), done: z.boolean() }), req.body);
    const { account, character } = await find(b.accountId);
    const change = await tried(() => gameplay.staffQuest(account.id, character.id, b.quest, b.done, (tx, c) => audit(tx, 'staff.quest', { actor: me, target: String(account.id), data: { name: account.displayName, ...c } satisfies LogData })));
    return { ok: true, ...change };
  });

  app.post('/admin/renown', async (req) => {
    const me = await owner(req);
    const b = body(z.object({ accountId, change: z.number().int().min(-999).max(999).refine((n) => n !== 0, 'Say how much.') }), req.body);
    const { account, character } = await find(b.accountId);
    const change = await tried(() => gameplay.staffRenown(account.id, character.id, b.change, (tx, c) => audit(tx, 'staff.renown', { actor: me, target: String(account.id), data: { name: account.displayName, ...c } satisfies LogData })));
    return { ok: true, ...change };
  });
}
