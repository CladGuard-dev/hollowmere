import { isIP } from 'node:net';
import type { FastifyRequest } from 'fastify';

/**
 * The address to rate limit on. Fly's proxy sets Fly-Client-IP itself and overwrites
 * whatever the client sent, so it is the only header believed, and only in production.
 * X-Forwarded-For is never trusted: any client can write one.
 */
export function clientIp(req: FastifyRequest, production: boolean): string {
  const fly = production ? req.headers['fly-client-ip'] : undefined;
  return typeof fly === 'string' && isIP(fly) ? fly : req.ip;
}
