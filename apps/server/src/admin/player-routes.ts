/*
 * The owner's view of one player's things and quests: what they carry, bank and wear, taking from it,
 * Renown, and ticking quests. Admin only, checked on every call; every change is logged in its own transaction.
 */
import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { GameData } from '@hollowmere/game-data';
import { AuthError } from '../auth/service.js';
import type { Db } from '../db/client.js';
import { accounts, characters } from '../db/schema.js';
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
