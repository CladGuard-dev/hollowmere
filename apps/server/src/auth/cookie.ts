/*
 * The cookie that keeps a player signed in.
 *
 * On our own site it is `hm_refresh`, sent only by our own pages (SameSite=Strict unless COOKIE_SAMESITE says otherwise).
 * Inside a portal's frame (netlify/embed-origins.js) a browser never sends that one, so the framed game says so with a
 * header and gets a second cookie, `hm_frame`: kept apart for each site that frames us (Partitioned), and read only
 * when the header is there. A page elsewhere cannot send the header without our CORS rules agreeing, and a request
 * that sends it from any origin but ours is refused.
 */
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AuthError, type Issued } from './service.js';

export const FRAMED_HEADER = 'x-wyrdmere-framed';
export interface CookieOptions { secureCookies: boolean; sameSite?: 'strict' | 'none'; origins: string[] }

export function sessionCookie(opts: CookieOptions) {
  const framed = (req: FastifyRequest) => {
    if (req.headers[FRAMED_HEADER] !== '1') return false;
    // the framed game is still our own page, so a browser names our origin
    const { origin } = req.headers;
    if (origin !== undefined && !opts.origins.includes(origin)) throw new AuthError(403, 'bad_origin', 'Not allowed from this site.');
    return true;
  };
  const name = (inFrame: boolean) => (inFrame ? 'hm_frame' : 'hm_refresh');
  const attributes = (inFrame: boolean) => (inFrame
    ? { httpOnly: true, secure: true, sameSite: 'none' as const, partitioned: true, path: '/auth' }
    : { httpOnly: true, secure: opts.secureCookies || opts.sameSite === 'none', sameSite: opts.sameSite ?? ('strict' as const), path: '/auth' });
  return {
    read: (req: FastifyRequest) => req.cookies[name(framed(req))],
    set(req: FastifyRequest, reply: FastifyReply, s: Issued) {
      const inFrame = framed(req);
      reply.setCookie(name(inFrame), s.refreshToken, { ...attributes(inFrame), expires: s.refreshExpiresAt });
    },
    clear(req: FastifyRequest, reply: FastifyReply) {
      const inFrame = framed(req);
      reply.clearCookie(name(inFrame), attributes(inFrame));
    },
  };
}
