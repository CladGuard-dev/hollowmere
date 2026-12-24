import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { AuthError } from '../auth/service.js';
import type { TokenService } from '../auth/tokens.js';
import type { AccessCheck } from '../auth/access.js';
import type { Reports } from '../forum/reports.js';
import type { AdminService, Role } from './service.js';

const RANK: Record<string, number> = { player: 0, moderator: 1, admin: 2 };

/** Who is asking, if they are staff of at least this rank now. */
export function staffGuard(tokens: TokenService, access: AccessCheck) {
  return async (req: { headers: Record<string, unknown> }, min: Role): Promise<number> => {
    const h = req.headers.authorization;
    const claims = typeof h === 'string' && h.startsWith('Bearer ') ? await tokens.verifyAccess(h.slice(7)) : null;
    if (!claims) throw new AuthError(401, 'invalid_session', 'Staff sign-in required.');
    const now = await access(Number(claims.sub));
    if (!now || now.banned) throw new AuthError(401, 'invalid_session', 'Staff sign-in required.');
    if ((RANK[now.role] ?? 0) < (RANK[min] ?? 0)) throw new AuthError(403, 'forbidden', 'Your role cannot do that.');
    return Number(claims.sub);
  };
}

/**
 * Staff HTTP API. Guarded by a normal access token; the role is read from the
 * database on every call, so a demotion or a ban takes effect at once.
 * Banning also kicks the player out of the world straight away.
 */
export function registerAdminRoutes(app: FastifyInstance, tokens: TokenService, access: AccessCheck, admin: AdminService, reports: Reports, onRole: (accountId: number, role: Role) => void, kick: (accountId: number) => void, world: { has(accountId: number): boolean; disconnect(accountId: number): void }) {
  const guard = staffGuard(tokens, access);
  const body = <T extends z.ZodTypeAny>(schema: T, b: unknown): z.infer<T> => {
    const r = schema.safeParse(b);
    if (!r.success) throw new AuthError(400, 'invalid_input', r.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '));
    return r.data;
  };

  app.get('/admin/accounts', async (req) => {
    await guard(req, 'moderator');
    const q = (req.query as { q?: string })?.q ?? '';
    return { accounts: await admin.search(String(q).slice(0, 80)) };
  });
  app.post('/admin/ban', async (req) => {
    const actor = await guard(req, 'moderator');
    const b = body(z.object({ accountId: z.number().int().positive(), hours: z.number().int().min(1).max(24 * 365 * 10), reason: z.string().max(200).optional() }), req.body);
    const until = await admin.ban(actor, b.accountId, b.hours, b.reason);
    kick(b.accountId);
    return { ok: true, bannedUntil: until };
  });
  app.post('/admin/unban', async (req) => {
    const actor = await guard(req, 'moderator');
    const b = body(z.object({ accountId: z.number().int().positive() }), req.body);
    await admin.unban(actor, b.accountId);
    return { ok: true };
  });
  app.post('/admin/role', async (req) => {
    const actor = await guard(req, 'admin');
    const b = body(z.object({ accountId: z.number().int().positive(), role: z.enum(['player', 'moderator', 'admin']) }), req.body);
    await admin.setRole(actor, b.accountId, b.role);
    onRole(b.accountId, b.role);
    return { ok: true };
  });
  const idParam = (req: { params: unknown }) => {
    const id = Number((req.params as { id: string }).id);
    if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647) throw new AuthError(400, 'invalid_input', 'Bad id.');
    return id;
  };
  app.post('/admin/forum/posts/:id/delete', async (req) => {
    const actor = await guard(req, 'moderator');
    await admin.deletePost(actor, idParam(req));
    return { ok: true };
  });
  app.post('/admin/forum/threads/:id/delete', async (req) => {
    const actor = await guard(req, 'moderator');
    await admin.deleteThread(actor, idParam(req));
    return { ok: true };
  });
  /** The staff member asking, with the role they hold now. */
  const staff = async (req: { headers: Record<string, unknown> }) => {
    const id = await guard(req, 'moderator');
    return { id, role: (await access(id))!.role };
  };
  app.get('/admin/reports', async (req) => {
    const viewer = await staff(req);
    const cursor = (req.query as { cursor?: unknown }).cursor;
    const page = await reports.list(viewer, typeof cursor === 'string' ? cursor : undefined);
    return { ...page, reports: page.reports.map((r) => ({ ...r, online: world.has(r.targetId) })), open: await reports.openCount(viewer) };
  });
  app.get('/admin/reports/count', async (req) => ({ open: await reports.openCount(await staff(req)) }));
  app.post('/admin/reports/:id/handle', async (req, reply) => {
    const r = await reports.handle(await staff(req), idParam(req));
    return r.ok ? { ok: true } : reply.status(r.status).send({ error: 'report', message: r.message });
  });
  app.post('/admin/kick', async (req) => {
    const actor = await guard(req, 'moderator');
    const b = body(z.object({ accountId: z.number().int().positive() }), req.body);
    await admin.kick(actor, b.accountId, world);
    return { ok: true };
  });
  app.post('/admin/grant', async (req) => {
    const actor = await guard(req, 'admin');
    const b = body(z.object({ characterId: z.number().int().positive(), item: z.string().min(1).max(80), qty: z.number().int().min(1).max(1_000_000) }), req.body);
    await admin.grant(actor, b.characterId, b.item, b.qty);
    return { ok: true };
  });
}
