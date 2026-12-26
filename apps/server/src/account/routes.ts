import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { Email, Password } from '@hollowmere/shared';
import { AuthError } from '../auth/service.js';
import type { TokenService } from '../auth/tokens.js';
import type { AccessCheck } from '../auth/access.js';
import type { AccountService } from './service.js';

const Current = z.string().min(1).max(128);
const Token = z.object({ token: z.string().min(20).max(1000) });
const NewEmail = z.object({ password: Current, email: Email });
const NewPassword = z.object({ current: Current, password: Password });
const Prove = z.object({ password: Current });
const End = z.union([z.object({ id: z.string().uuid() }), z.object({ all: z.enum(['others', 'everywhere']) })]);

/**
 * Under /auth so that the sign-in cookie (path /auth) comes with them, which is how this device is told apart.
 * Register these after the auth routes, whose error handler they share.
 */
export function registerAccountRoutes(app: FastifyInstance, account: AccountService, tokens: TokenService, access: AccessCheck, opts: { secureCookies: boolean; limit: number; sameSite?: 'strict' | 'none'; clientIp: (req: FastifyRequest) => string }) {
  const parse = <T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> => {
    const r = schema.safeParse(body);
    if (!r.success) throw new AuthError(400, 'invalid_input', r.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '));
    return r.data;
  };
  const signedIn = async (req: FastifyRequest) => {
    const h = req.headers.authorization;
    const claims = h?.startsWith('Bearer ') ? await tokens.verifyAccess(h.slice(7)) : null;
    const now = claims ? await access(Number(claims.sub), claims.issuedAt) : null;
    if (!claims || !now || now.stale) throw new AuthError(401, 'invalid_session', 'Sign in again.');
    return Number(claims.sub);
  };
  const meta = (req: FastifyRequest) => ({ ip: opts.clientIp(req), userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined });
  const cookie = (req: FastifyRequest) => req.cookies.hm_refresh;
  const clear = (reply: FastifyReply) => reply.clearCookie('hm_refresh', { path: '/auth' });
  const strict = { config: { rateLimit: { max: opts.limit, timeWindow: '15 minutes' } } };

  app.get('/auth/account', async (req) => account.overview(await signedIn(req), cookie(req)));
  app.post('/auth/account/email', strict, async (req) => {
    const id = await signedIn(req), b = parse(NewEmail, req.body);
    await account.requestEmail(id, b.password, b.email, meta(req));
    return { ok: true, message: 'Check the new address for a link. Your email stays as it is until you open it.' };
  });
  app.post('/auth/account/confirm-email', strict, async (req) => {
    await account.confirmEmail(parse(Token, req.body).token);
    return { ok: true, message: 'Your email is changed. Sign in with the new one from now on.' };
  });
  app.post('/auth/account/password', strict, async (req, reply) => {
    const id = await signedIn(req), b = parse(NewPassword, req.body);
    const s = await account.changePassword(id, b.current, b.password, meta(req));
    reply.setCookie('hm_refresh', s.refreshToken, { httpOnly: true, secure: opts.secureCookies || opts.sameSite === 'none', sameSite: opts.sameSite ?? 'strict', path: '/auth', expires: s.refreshExpiresAt });
    return { accessToken: s.accessToken, message: 'Password changed. Your other devices are signed out.' };
  });
  app.post('/auth/account/sessions/end', strict, async (req, reply) => {
    const id = await signedIn(req);
    const r = await account.endSessions(id, parse(End, req.body), cookie(req));
    if (!r.accessToken) clear(reply);
    return r;
  });
  app.post('/auth/account/export', { config: { rateLimit: { max: 5, timeWindow: '1 hour' } } }, async (req) => {
    const id = await signedIn(req);
    return account.download(id, parse(Prove, req.body).password, meta(req));
  });
  app.post('/auth/account/delete', strict, async (req) => {
    const id = await signedIn(req);
    await account.requestDelete(id, parse(Prove, req.body).password, meta(req));
    return { ok: true, message: 'We have emailed you a link. Nothing is deleted until you open it and press the button.' };
  });
  app.post('/auth/account/confirm-delete', strict, async (req, reply) => {
    await account.confirmDelete(parse(Token, req.body).token);
    clear(reply);
    return { ok: true, message: 'Your account is deleted. Farewell.' };
  });
}
