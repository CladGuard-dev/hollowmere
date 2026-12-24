import type { FastifyInstance } from 'fastify';
import { tidyLine } from './daily.js';

/** A player's browser saying the game broke in it. No sign-in: it may have broken before that. */
export function registerCrashRoutes(app: FastifyInstance, record: (detail: string) => void) {
  app.post('/client-errors', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } }, bodyLimit: 2048 }, async (req, reply) => {
    const b = (req.body ?? {}) as { message?: unknown; where?: unknown };
    const message = typeof b.message === 'string' ? tidyLine(b.message) : '';
    if (message) record(typeof b.where === 'string' && b.where ? `${message} @ ${tidyLine(b.where, 60)}` : message);
    return reply.status(204).send();
  });
}
