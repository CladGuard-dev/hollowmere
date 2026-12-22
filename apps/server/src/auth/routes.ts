import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { LoginBody, RegisterBody, RequestResetBody, ResetPasswordBody, VerifyEmailBody, Email } from '@hollowmere/shared';
import { AuthError, type AuthService, type Issued } from './service.js';

const COOKIE = 'hm_refresh';

export function registerAuthRoutes(app: FastifyInstance, auth: AuthService, opts: { secureCookies: boolean; loginLimit: number; sameSite?: 'strict' | 'none'; clientIp: (req: FastifyRequest) => string }) {
  const parse = <T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> => {
    const r = schema.safeParse(body);
    if (!r.success) throw new AuthError(400, 'invalid_input', r.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '));
    return r.data;
  };
  const meta = (req: FastifyRequest) => ({ ip: opts.clientIp(req), userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined });
  const setSession = (reply: FastifyReply, s: Issued) => {
    reply.setCookie(COOKIE, s.refreshToken, { httpOnly: true, secure: opts.secureCookies || opts.sameSite === 'none', sameSite: opts.sameSite ?? 'strict', path: '/auth', expires: s.refreshExpiresAt });
    return { accessToken: s.accessToken };
  };
  const strict = { config: { rateLimit: { max: opts.loginLimit, timeWindow: '15 minutes' } } };

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof AuthError) return reply.status(err.status).send({ error: err.code, message: err.message });
    if ((err as { statusCode?: number }).statusCode === 429) return reply.status(429).send({ error: 'rate_limited', message: 'Too many requests. Slow down.' });
    app.log.error(err);
    return reply.status(500).send({ error: 'server_error', message: 'Something went wrong.' });
  });

  app.post('/auth/register', strict, async (req, reply) => {
    const body = parse(RegisterBody, req.body);
    const { mailed } = await auth.register(body, meta(req));
    return reply.status(201).send({ ok: true, message: mailed ? 'Check your email to confirm your account.' : 'Your account is made, but we could not send the confirmation email. Use "resend" in a few minutes.' });
  });
  app.post('/auth/verify-email', strict, async (req) => {
    await auth.verifyEmail(parse(VerifyEmailBody, req.body).token);
    return { ok: true };
  });
  app.post('/auth/resend-verification', strict, async (req) => {
    await auth.resendVerification(parse(z.object({ email: Email }), req.body).email);
    return { ok: true };
  });
  app.post('/auth/login', strict, async (req, reply) => setSession(reply, await auth.login(parse(LoginBody, req.body), meta(req))));
  app.post('/auth/refresh', async (req, reply) => {
    const token = req.cookies[COOKIE];
    if (!token) throw new AuthError(401, 'invalid_session', 'Not logged in.');
    return setSession(reply, await auth.refresh(token, meta(req)));
  });
  app.post('/auth/logout', async (req, reply) => {
    const token = req.cookies[COOKIE];
    if (token) await auth.logout(token);
    reply.clearCookie(COOKIE, { path: '/auth' });
    return { ok: true };
  });
  app.post('/auth/request-reset', strict, async (req) => {
    await auth.requestReset(parse(RequestResetBody, req.body).email);
    return { ok: true, message: 'If that email is registered, a reset link is on its way.' };
  });
  app.post('/auth/reset-password', strict, async (req) => {
    const b = parse(ResetPasswordBody, req.body);
    await auth.resetPassword(b.token, b.password);
    return { ok: true };
  });
}
