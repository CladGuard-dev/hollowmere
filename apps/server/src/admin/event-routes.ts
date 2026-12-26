/* The World tab of the admin page. The owner's alone: moderators do not run events. */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { GameData } from '@hollowmere/game-data';
import type { AccessCheck } from '../auth/access.js';
import { AuthError } from '../auth/service.js';
import type { Db } from '../db/client.js';
import type { GameEngine } from '../engine/engine.js';
import { EventAction, EventError, type WorldEvents } from '../engine/events.js';
import { audit } from '../lib/audit.js';
import type { Role } from './service.js';

export interface EventDeps {
  db: Db;
  game: GameData;
  engine: GameEngine;
  access: AccessCheck;
  guard: (req: { headers: Record<string, unknown> }, min: Role) => Promise<number>;
  events: WorldEvents;
}

export function registerEventRoutes(app: FastifyInstance, { db, game, engine, events, guard }: EventDeps) {
  const owner = (req: { headers: Record<string, unknown> }) => guard(req, 'admin');
  const body = <T extends z.ZodTypeAny>(schema: T, b: unknown): z.infer<T> => {
    const r = schema.safeParse(b);
    if (!r.success) throw new AuthError(400, 'invalid_input', r.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '));
    return r.data;
  };
  const tried = async <T>(work: () => Promise<T>) => {
    try {
      return await work();
    } catch (err) {
      if (err instanceof EventError) throw new AuthError(409, 'event_refused', err.message);
      throw err;
    }
  };

  app.get('/admin/world', async (req) => {
    await owner(req);
    return {
      ...events.status(),
      places: engine.world.data.settlements.map((s) => s.name),
      monsters: game.npcs.map((n) => ({ key: n.key, name: n.name, level: n.combatLevel })).sort((a, b) => a.level - b.level),
      online: [...engine.players.values()].map((p) => ({ id: p.id, name: p.name })),
    };
  });

  app.post('/admin/world', async (req) => {
    const me = await owner(req);
    const b = body(z.object({ action: EventAction, say: z.string().trim().max(200).optional(), at: z.number().int().positive().optional() }), req.body);
    const say = b.say || undefined;
    if (b.at) {
      const player = engine.players.get(me);
      await tried(() => events.book(b.at!, b.action, player?.name ?? 'the owner', say));
      await audit(db, 'staff.event', { actor: me, data: { text: `booked ${b.action.do} for ${new Date(b.at).toISOString().slice(0, 16).replace('T', ' ')} UTC` } });
      return { ok: true, done: 'Booked.' };
    }
    const done = await tried(() => events.run(b.action, me, say));
    await audit(db, 'staff.event', { actor: me, data: { text: done } });
    return { ok: true, done };
  });

  app.post('/admin/world/cancel', async (req) => {
    const me = await owner(req);
    const b = body(z.object({ id: z.number().int().positive() }), req.body);
    await tried(() => events.cancel(b.id));
    await audit(db, 'staff.event', { actor: me, data: { text: 'cancelled a booking' } });
    return { ok: true };
  });

  app.post('/admin/world/login-message', async (req) => {
    const me = await owner(req);
    const b = body(z.object({ text: z.string().trim().max(200) }), req.body);
    await events.setLoginMessage(b.text);
    await audit(db, 'staff.login_message', { actor: me, data: { text: b.text } });
    return { ok: true };
  });
}
