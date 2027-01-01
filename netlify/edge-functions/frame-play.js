/*
 * /play alone may be framed by the portals in ../embed-origins.js. netlify.toml forbids framing for the whole
 * site, and a second header rule for /play could only add to that, never loosen it, so the headers are
 * changed here. Every other page keeps netlify.toml's. If this function fails, /play is served as netlify.toml
 * has it: playable on our own site, framed by nobody else.
 */
import { EMBED_ORIGINS } from '../embed-origins.js';

/** netlify.toml's policy for the site, with the portals added to frame-ancestors (test/embed.test.js holds the two together). */
export const CSP = `script-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; frame-ancestors ${["'self'", ...EMBED_ORIGINS].join(' ')}; form-action 'self'`;

export default async (_request, context) => {
  const page = await context.next();
  const headers = new Headers(page.headers);
  // it can name only one site, or none: frame-ancestors is the control here
  headers.delete('X-Frame-Options');
  headers.set('Content-Security-Policy', CSP);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'same-origin');
  return new Response(page.body, { status: page.status, statusText: page.statusText, headers });
};

export const config = { path: ['/play', '/play/', '/play.html'], onError: 'bypass' };
