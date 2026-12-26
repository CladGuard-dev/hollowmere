import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { TokenService } from '../auth/tokens.js';
import { PaymentError, signedByStripe, type Payments } from '../engine/payments.js';

const From = z.enum(['game', 'site']).default('game');
const Buy = z.object({ product: z.enum(['charter', 'writ30', 'writ14']), from: From });
const Manage = z.object({ from: From });

/** Paying for the Charter: signed-in players start a payment, and Stripe tells us, signed, what was paid. */
export async function registerCharterRoutes(app: FastifyInstance, tokens: TokenService, payments: Payments, webhookSecret: string) {
  const accountOf = async (req: FastifyRequest) => {
    const h = req.headers.authorization;
    const claims = h?.startsWith('Bearer ') ? await tokens.verifyAccess(h.slice(7)) : null;
    if (!claims) throw new PaymentError(401, 'Sign in first.');
    return Number(claims.sub);
  };
  await app.register(async (scope) => {
    scope.setErrorHandler((err, req, reply) => {
      if (err instanceof PaymentError) return reply.status(err.status).send({ error: 'charter', message: err.message });
      req.log.error({ err }, 'charter payment failed');
      return reply.status((err as { statusCode?: number }).statusCode ?? 500).send({ error: 'charter', message: 'That did not go through. Nothing was taken here.' });
    });
    scope.post('/charter/checkout', { config: { rateLimit: { max: 10, timeWindow: '10 minutes' } } }, async (req) => {
      const account = await accountOf(req), body = Buy.safeParse(req.body);
      if (!body.success) throw new PaymentError(400, 'Nothing by that name is for sale.');
      return { url: await payments.checkout(account, body.data.product, body.data.from) };
    });
    scope.post('/charter/portal', { config: { rateLimit: { max: 10, timeWindow: '10 minutes' } } }, async (req) => {
      const account = await accountOf(req), body = Manage.safeParse(req.body ?? {});
      return { url: await payments.portal(account, body.success ? body.data.from : 'game') };
    });
    scope.get('/charter/me', { config: { rateLimit: { max: 60, timeWindow: '10 minutes' } } }, async (req) => payments.status(await accountOf(req)));

    // the signature is over the bytes as sent, so this one route reads them untouched
    await scope.register(async (raw) => {
      raw.removeAllContentTypeParsers();
      raw.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => done(null, body));
      raw.post('/charter/stripe', { bodyLimit: 256 * 1024, config: { rateLimit: false } }, async (req) => {
        const body = String(req.body ?? '');
        if (!signedByStripe(body, String(req.headers['stripe-signature'] ?? ''), webhookSecret)) throw new PaymentError(400, 'Not signed by Stripe.');
        const event = JSON.parse(body) as { type: string; livemode?: boolean; data: { object: Record<string, unknown> } };
        if (event.livemode) throw new PaymentError(400, 'Live payments are not switched on.');
        await payments.event(event.type, event.data.object);
        return { received: true };
      });
    });
  });
}

/** While the Charter is free (config CHARTER=free) the website is told so, and every way of paying is refused. */
export async function registerFreeCharterRoutes(app: FastifyInstance, tokens: TokenService) {
  const signedIn = async (req: FastifyRequest) => {
    const h = req.headers.authorization;
    return !!(h?.startsWith('Bearer ') && (await tokens.verifyAccess(h.slice(7))));
  };
  const limit = { config: { rateLimit: { max: 60, timeWindow: '10 minutes' } } };
  app.get('/charter/me', limit, async (req, reply) => ((await signedIn(req)) ? { free: true } : reply.status(401).send({ error: 'charter', message: 'Sign in first.' })));
  for (const path of ['/charter/checkout', '/charter/portal']) {
    app.post(path, limit, async (_req, reply) => reply.status(403).send({ error: 'charter', message: 'Membership is free for everyone at the moment. There is nothing to pay for.' }));
  }
}
