import type { FastifyInstance } from 'fastify';
import type { TokenService } from '../auth/tokens.js';
import type { ReportsService } from './reports.js';

/** Reporting a player from the game's Report button. (A forum post has its own route beside the forum's.) */
export function registerReportRoutes(app: FastifyInstance, tokens: TokenService, reports: ReportsService) {
  app.post('/reports', async (req, reply) => {
    const fail = (status: number, message: string) => reply.status(status).send({ error: 'report', message });
    const h = req.headers.authorization;
    const claims = h?.startsWith('Bearer ') ? await tokens.verifyAccess(h.slice(7)) : null;
    if (!claims) return fail(401, 'Log in to send a report.');
    if (!claims.verified) return fail(403, 'Verify your email first.');
    const b = (req.body ?? {}) as { accountId?: unknown; name?: unknown; category?: unknown; note?: unknown };
    const target = typeof b.name === 'string' ? { name: b.name } : { accountId: Number(b.accountId) };
    // The button sends a one-tap reason; typed reasons are for /report. Anything else in the body,
    // such as quoted chat, is ignored: the evidence comes from the server's own record.
    const r = await reports.submit({ reporterId: Number(claims.sub), target, category: b.category ?? '', note: b.note });
    return r.ok ? reply.send({ ok: true }) : fail(r.status, r.message);
  });
}
