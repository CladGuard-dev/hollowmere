/* The owner's guards: freezing an account while it is looked into, windfall warnings, and the restart warning. */
import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { GameData } from '@hollowmere/game-data';
import { AuthError } from '../auth/service.js';
import type { Db } from '../db/client.js';
import { accounts, characters } from '../db/schema.js';
import { createCountdown } from '../engine/countdown.js';
import type { Gameplay } from '../engine/gameplay.js';
import { audit } from '../lib/audit.js';
import { alerts } from './alerts.js';
import type { Role } from './service.js';

export const ALERT_EVERY_MS = 10 * 60_000;

export function registerSafetyRoutes(app: FastifyInstance, { db, gameplay, game, guard }: { db: Db; gameplay: Gameplay; game: GameData; guard: (req: { headers: Record<string, unknown> }, min: Role) => Promise<number> }) {
  const owner = (req: { headers: Record<string, unknown> }) => guard(req, 'admin');
  const body = <T extends z.ZodTypeAny>(schema: T, b: unknown): z.infer<T> => {
    const r = schema.safeParse(b);
    if (!r.success) throw new AuthError(400, 'invalid_input', r.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '));
    return r.data;
  };
  const countdown = createCountdown((text) => gameplay.announce(text));

  // owners who are playing are told once a day about each person
  const told = new Set<string>();
  const watch = async () => {
    const day = new Date().toISOString().slice(0, 10);
    for (const a of await alerts(db, game)) {
      const key = `${day}:${a.accountId}`;
      if (!told.has(key) && gameplay.tellOwners(`${a.name} has gained a lot in the last day. Look under Today in the staff panel.`)) told.add(key);
    }
  };
  const watching = setInterval(() => void watch().catch((err: unknown) => app.log.error({ err }, 'the windfall check failed')), ALERT_EVERY_MS).unref();
  app.addHook('onClose', async () => { clearInterval(watching); countdown.stop(); });

  app.post('/admin/freeze', async (req) => {
    const me = await owner(req);
    const b = body(z.object({ accountId: z.number().int().positive().max(2_147_483_647), frozen: z.boolean() }), req.body);
    const account = await db.query.accounts.findFirst({ where: eq(accounts.id, b.accountId) });
    if (!account) throw new AuthError(404, 'no_account', 'No such account.');
    if (account.role === 'admin') throw new AuthError(409, 'is_admin', 'An owner cannot be frozen.');
    await db.transaction(async (tx) => {
      const [done] = await tx.update(characters).set({ frozen: b.frozen }).where(eq(characters.accountId, account.id)).returning({ id: characters.id });
      if (!done) throw new AuthError(404, 'no_character', 'No such character.');
      await audit(tx, b.frozen ? 'staff.freeze' : 'staff.unfreeze', { actor: me, target: String(account.id), data: { name: account.displayName } });
    });
    gameplay.frozenChanged(account.id, b.frozen);
    return { ok: true };
  });

  app.get('/admin/alerts', async (req) => {
    await owner(req);
    return { alerts: await alerts(db, game) };
  });

  app.get('/admin/countdown', async (req) => {
    await owner(req);
    return { ends: countdown.ends() };
  });

  app.post('/admin/countdown', async (req) => {
    const me = await owner(req);
    const b = body(z.object({ minutes: z.number().int().min(1).max(30) }), req.body);
    countdown.start(b.minutes);
    await audit(db, 'staff.countdown', { actor: me, data: { text: `Restart warning, ${b.minutes} min` } });
    return { ok: true, ends: countdown.ends() };
  });

  app.post('/admin/countdown/cancel', async (req) => {
    const me = await owner(req);
    if (!countdown.cancel()) throw new AuthError(409, 'none', 'No restart warning is running.');
    await audit(db, 'staff.countdown', { actor: me, data: { text: 'Restart warning called off' } });
    return { ok: true };
  });
}
