import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { Email } from '@hollowmere/shared';
import type { TokenService } from '../auth/tokens.js';

export const SUPPORT_TOPICS = { account: 'Account or sign-in', bug: 'Bug in the game', player: 'Another player', appeal: 'Ban appeal', other: 'Something else' } as const;
/** All senders together, per day, so that a flood cannot use up the mail allowance that sign-up emails need. */
export const SUPPORT_PER_DAY = 40;

const Body = z.object({
  topic: z.enum(Object.keys(SUPPORT_TOPICS) as [keyof typeof SUPPORT_TOPICS]),
  email: Email,
  character: z.string().trim().max(20).optional(),
  message: z.string().trim().min(10).max(3000),
  /** Hidden on the page. Only a program filling in every box puts anything here. */
  website: z.string().max(200).optional(),
});

/**
 * The website's help form. No sign-in needed (someone locked out or banned must be able to write), and nothing is
 * stored: the message goes to the support address as an email whose Reply goes to the sender. Nothing is ever sent to
 * the address typed in, so the form cannot be used to mail strangers.
 */
export function registerSupportRoutes(app: FastifyInstance, tokens: TokenService, send: (subject: string, text: string, replyTo: string) => Promise<void>, now = Date.now) {
  let day = 0, sent = 0;
  app.post('/support', { config: { rateLimit: { max: 3, timeWindow: '1 hour' } } }, async (req, reply) => {
    const fail = (status: number, message: string) => reply.status(status).send({ error: 'support', message });
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return fail(400, 'Check your email address, and write at least a sentence (up to 3000 characters).');
    const b = parsed.data;
    if (b.website) return { ok: true };
    const today = Math.floor(now() / 86_400_000);
    if (today !== day) { day = today; sent = 0; }
    if (sent >= SUPPORT_PER_DAY) return fail(503, 'The form is very busy today. Please email support@wyrdmere.co.uk instead.');
    sent++;
    const h = req.headers.authorization;
    const claims = h?.startsWith('Bearer ') ? await tokens.verifyAccess(h.slice(7)) : null;
    const character = b.character?.replace(/\s+/g, ' ');
    const text = [
      `Topic: ${SUPPORT_TOPICS[b.topic]}`,
      `From: ${b.email} (typed into the form, not checked)`,
      character ? `Character: ${character}` : null,
      claims ? `Signed in as account #${claims.sub}` : 'Not signed in',
      '',
      b.message,
    ].filter((l) => l !== null).join('\n');
    try {
      await send(`Wyrdmere help: ${SUPPORT_TOPICS[b.topic]}`, text, b.email);
    } catch (err) {
      sent--;
      app.log.error({ err }, 'a help request could not be mailed');
      return fail(502, 'We could not send your message. Please email support@wyrdmere.co.uk instead.');
    }
    return { ok: true };
  });
}
