import type { FastifyInstance } from 'fastify';
import { tidyLine } from './daily.js';

/**
 * The broad kind of device, so a crawler can be told from a player on a phone. Never the whole
 * browser line: versions and models would help to pick one person out.
 */
export function deviceKind(agent: string | undefined): string {
  const ua = agent ?? '';
  if (!ua || /bot\b|bot\/|crawl|spider|headless|externalhit|preview|lighthouse|curl|check/i.test(ua)) return 'automated';
  const device = /iPhone|iPod/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows|Macintosh|Linux|CrOS/.test(ua) ? 'computer' : 'other';
  // a browser inside another app often has less to draw with
  return /FBAN|FBAV|Instagram|; wv\)|Discord|TikTok|Snapchat/i.test(ua) ? `${device}, inside an app` : device;
}

/** A player's browser saying the game broke in it. No sign-in: it may have broken before that. */
export function registerCrashRoutes(app: FastifyInstance, record: (detail: string) => void) {
  app.post('/client-errors', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } }, bodyLimit: 2048 }, async (req, reply) => {
    const b = (req.body ?? {}) as { message?: unknown; where?: unknown };
    const message = typeof b.message === 'string' ? tidyLine(b.message) : '';
    const at = typeof b.where === 'string' && b.where ? ` @ ${tidyLine(b.where, 60)}` : '';
    if (message) record(`${message}${at} [${deviceKind(req.headers['user-agent'])}]`);
    return reply.status(204).send();
  });
}
