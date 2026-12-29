// What every website page shares: the server's address, the signed-in player and safe text.
// The website uses the game account: the same /auth login and refresh cookie as the game.
export const base = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_SERVER_URL ?? '';
export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
export const when = (ts: string) => { const d = new Date(ts); return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); };

export class ApiError extends Error { constructor(message: string, readonly status: number, readonly code?: string) { super(message); } }
export const session = { access: null as string | null, name: '', role: 'player' };
const watchers = new Set<() => void>();
/** Runs now and whenever someone signs in or out. */
export function onSession(fn: () => void) { watchers.add(fn); fn(); }
export function setSession(token: string | null) {
  session.access = token; session.name = ''; session.role = 'player';
  try {
    const part = token?.split('.')[1];
    if (part) {
      const bytes = Uint8Array.from(atob(part.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
      const p = JSON.parse(new TextDecoder().decode(bytes)) as { name?: string; role?: string };
      session.name = String(p.name ?? ''); session.role = String(p.role ?? 'player');
    }
  } catch { /* a token we cannot read still works for the server */ }
  for (const fn of watchers) fn();
}

/*
 * The game shows staff the admin page in a frame of its own, so that the two can never differ. Framed like that,
 * the page asks the game to make its requests: two copies renewing one sign-in would end it.
 */
export interface Host { api(method: 'GET' | 'POST', path: string, body?: unknown): Promise<unknown>; name(): string; close(): void }
function findHost(): Host | null {
  try { return typeof window !== 'undefined' && window.parent !== window ? (window.parent as unknown as { WYRDMERE_ADMIN?: Host }).WYRDMERE_ADMIN ?? null : null; }
  catch { return null; }
}
export const host = findHost();

async function once<T>(method: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch(base + path, { method, credentials: path.startsWith('/auth') ? 'include' : 'same-origin', headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(session.access ? { authorization: `Bearer ${session.access}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const d = await r.json().catch(() => ({})) as T & { message?: string; error?: string };
  if (!r.ok) throw new ApiError(d.message ?? 'Something went wrong. Please try again.', r.status, d.error);
  return d;
}
/* One renewal at a time: each replaces the cookie, and a second one sent with the old cookie would end the session. */
let renewing: Promise<boolean> | null = null;
function renew() {
  return (renewing ??= once<{ accessToken?: string }>('POST', '/auth/refresh').catch(() => ({} as { accessToken?: string }))
    .then((d) => { setSession(d.accessToken ?? null); return !!d.accessToken; })
    .finally(() => { renewing = null; }));
}
/** A request to the game server. A signed-in player's short-lived token is renewed once if it has run out. */
export async function api<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  if (host) return host.api(method, path, body).catch((e: unknown) => { const x = e as { message: string; status?: number; code?: string }; throw new ApiError(x.message, x.status ?? 0, x.code); }) as Promise<T>;
  try { return await once<T>(method, path, body); }
  catch (e) { if (!(e instanceof ApiError) || e.status !== 401 || !session.access || (path.startsWith('/auth') && !path.startsWith('/auth/account')) || !await renew()) throw e; return once<T>(method, path, body); }
}
/** Settles once we know whether this visitor is already signed in. */
export const ready = host ? (Object.assign(session, { access: 'game', name: host.name() }), Promise.resolve(true)) : renew();
export async function logOut() { await once('POST', '/auth/logout').catch(() => {}); setSession(null); }

export interface Health { ok: boolean; db: boolean; redis: boolean; online: number; items: number }
/** Null when the server cannot be reached at all. */
export const health: Promise<Health | null> = fetch(base + '/healthz').then((r) => r.json() as Promise<Health>).catch(() => null);
/** What to tell someone when a request fails: the server's own words, or that it could not be reached. */
export const problem = (e: unknown) => (e instanceof TypeError ? 'Could not reach the server. Check your connection and try again.' : (e as Error).message);
