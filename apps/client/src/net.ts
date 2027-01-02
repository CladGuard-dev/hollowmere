import { PROTOCOL_VERSION, ServerPacket, type ClientPacket, type Look } from '@hollowmere/shared';
import type { LootFilter } from '@hollowmere/shared';

type Tick = Extract<ServerPacket, { t: 'tick' }>;
type Welcome = Extract<ServerPacket, { t: 'welcome' }>;
export interface NetHandlers {
  welcome(w: Welcome): void;
  tick(t: Tick): void;
  chat(from: string, channel: string, text: string, staff?: string): void;
  staff(id: number, role: string | null): void;
  error(code: string, message: string): void;
  closed(reason: string): void;
  /** Item, skill, bank, ground and object updates. */
  game?(p: ServerPacket): void;
}

const base = (import.meta.env.VITE_SERVER_URL as string | undefined) ?? '';
let access: string | null = null;
let ws: WebSocket | null = null;
let seq = 0;
let handlers: NetHandlers | null = null;
let retry = 0;
let wantOnline = false;

/** The connection is tried this often, and given up only after this long with nothing at all from the server. */
const PING_MS = 5_000;
const SILENCE_MS = 15_000;
/** Set by the open socket: asks the server for a sign of life now, allowing it this long to answer. */
let probe: ((grace: number) => void) | null = null;
/* a phone that has been asleep, or has changed network, may hold a connection that is already dead */
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') probe?.(10_000); });
  globalThis.addEventListener('online', () => probe?.(10_000));
}

async function api<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const r = await fetch(base + path, { method: 'POST', credentials: 'include', headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : null, ...(signal ? { signal } : {}) });
  const data = (await r.json().catch(() => ({}))) as T & { message?: string; error?: string };
  if (!r.ok) throw Object.assign(new Error(data.message ?? 'Request failed'), { code: data.error ?? 'error', status: r.status });
  return data;
}

/** One refresh at a time: each one replaces the cookie, and a second using the old one would end the session. */
let refreshing: Promise<void> | null = null;
function refresh() {
  /* a weak signal can leave a request hanging for minutes, and reconnecting waits on this one */
  return (refreshing ??= api<{ accessToken: string }>('/auth/refresh', undefined, AbortSignal.timeout?.(20_000)).then((r) => { access = r.accessToken; }).finally(() => { refreshing = null; }));
}

/** A signed request. The access token is short-lived, so a refused one is renewed once. */
async function authed<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const go = () => fetch(base + path, { method, headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(access ? { authorization: `Bearer ${access}` } : {}) }, body: body === undefined ? null : JSON.stringify(body) });
  let r = await go();
  if (r.status === 401 && access) {
    await refresh().catch(() => {});
    r = await go();
  }
  const d = (await r.json().catch(() => ({}))) as T & { message?: string };
  if (!r.ok) throw Object.assign(new Error(r.status === 429 && !d.message ? 'Too many requests. Wait a moment.' : d.message ?? 'Request failed'), { status: r.status });
  return d;
}

function send(p: ClientPacket) {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(p));
}

function open() {
  if (!access || !handlers) return;
  const url = (base || location.origin).replace(/^http/, 'ws') + '/ws';
  const sock = new WebSocket(url);
  ws = sock;
  // A dead connection does not say so: the socket stays "open" and simply goes quiet.
  let heard = Date.now(), ran = heard;
  const beat = setInterval(() => {
    const now = Date.now();
    // Timers are held back while the screen is off, so a long gap says nothing about the connection.
    if (now - ran > 2 * PING_MS) heard = now - (SILENCE_MS - 10_000);
    ran = now;
    if (ws !== sock) return clearInterval(beat);
    if (sock.readyState === WebSocket.OPEN) NET.ping();
    if (now - heard < SILENCE_MS) return;
    // Closing a dead socket can take minutes to be reported, so do not wait for it.
    clearInterval(beat);
    const lost = sock.onclose;
    sock.onclose = sock.onmessage = null;
    sock.close();
    lost?.call(sock, { code: 1006 } as CloseEvent);
  }, PING_MS);
  probe = (grace) => { if (ws !== sock || sock.readyState !== WebSocket.OPEN) return; heard = Date.now() - (SILENCE_MS - grace); NET.ping(); };
  sock.onopen = () => sock.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token: access }));
  sock.onmessage = (ev) => {
    heard = Date.now();
    let json: unknown;
    try { json = JSON.parse(String(ev.data)); } catch { return; }
    const r = ServerPacket.safeParse(json);
    if (!r.success || !handlers) return;
    const p = r.data;
    if (p.t === 'welcome') { retry = 0; NET.online = true; handlers.welcome(p); }
    else if (p.t === 'tick') handlers.tick(p);
    else if (p.t === 'chat') handlers.chat(p.from, p.channel, p.text, p.staff);
    else if (p.t === 'staff') handlers.staff(p.id, p.role);
    else if (p.t === 'error') handlers.error(p.code, p.message);
    else if (handlers.game && p.t !== 'pong') handlers.game(p);
    if (p.t === 'kick') {
      // Neither of these should come straight back: another device has the character, or staff sent it away.
      wantOnline = p.reason !== 'logged_in_elsewhere' && p.reason !== 'kicked_by_staff';
      // Nothing more is coming on this socket; letting its close run too would report the same thing twice.
      // Anything else closes the socket and is tried again, so there is nothing to report yet.
      if (!wantOnline && ws === sock) { ws = null; NET.online = false; sock.close(); handlers.closed(p.reason); }
    }
  };
  sock.onclose = async (ev) => {
    if (ws !== sock) return;
    NET.online = false;
    if (!wantOnline || ev.code === 4001) return handlers?.closed(ev.code === 4001 ? 'logged_in_elsewhere' : 'closed');
    // Reconnect with a fresh access token, backing off up to 10 s.
    handlers?.closed('reconnecting');
    for (;;) {
      await new Promise((r) => setTimeout(r, Math.min(10_000, 500 * 2 ** retry++)));
      if (!wantOnline || ws !== sock) return;
      try { await refresh(); break; }
      catch (e) {
        // Only a refused session ends it. A server that is down or restarting is worth waiting for.
        const status = (e as { status?: number }).status;
        if (status === 401 || status === 403) { wantOnline = false; return handlers?.closed('session_expired'); }
      }
    }
    if (wantOnline && ws === sock) open();
  };
}

export const NET = {
  online: false,
  async register(email: string, password: string, displayName: string, mode: 'wayfarer' | 'lone_hearth' | 'emberbound' = 'wayfarer', over13 = false) { return api<{ message: string }>('/auth/register', { email, password, displayName, mode, over13 }); },
  async verify(token: string) { return api('/auth/verify-email', { token }); },
  async requestReset(email: string) { return api<{ message: string }>('/auth/request-reset', { email }); },
  async resetPassword(token: string, password: string) { return api('/auth/reset-password', { token, password }); },
  async resend(email: string) { return api('/auth/resend-verification', { email }); },
  async login(email: string, password: string) { access = (await api<{ accessToken: string }>('/auth/login', { email, password })).accessToken; },
  /** Resumes a session from the refresh cookie, if there is one. */
  async resume() { try { await refresh(); return true; } catch { return false; } },
  async logout() { wantOnline = false; ws?.close(); NET.online = false; await api('/auth/logout').catch(() => {}); access = null; },
  hasSession() { return access != null; },
  /** Whether the game server answers, for the start screen. */
  async up() { try { return !!(await (await fetch(base + '/healthz')).json() as { ok?: boolean }).ok; } catch { return false; } },
  /** The brokers' recorded prices for one item (the public record the website charts). */
  async priceHistory(item: string, days: number) {
    const r = await fetch(`${base}/market/${encodeURIComponent(item)}/history?days=${days}`);
    const d = (await r.json().catch(() => ({}))) as { message?: string };
    if (!r.ok) throw new Error(r.status === 429 ? 'Too many requests. Wait a moment.' : d.message ?? 'The price record cannot be reached just now.');
    return d as never;
  },
  async highscores() { const r = await fetch(base + '/highscores'); if (!r.ok) throw new Error('Could not load the highscores.'); return r.json(); },
  async forumGet(path: string) { const r = await fetch(base + '/forum' + path); const d = (await r.json().catch(() => ({}))) as { message?: string }; if (!r.ok) throw new Error(d.message ?? 'Forum request failed'); return d as never; },
  async forumPost(path: string, body: unknown) { return authed('POST', '/forum' + path, body) as Promise<never>; },
  authed(method: 'GET' | 'POST', path: string, body?: unknown) { return authed(method, path, body) as Promise<never>; },
  connect(h: NetHandlers) { handlers = h; wantOnline = true; open(); },
  /** Drops the socket and hears nothing more from it, without logging out; connect() starts again. */
  pause() { wantOnline = false; const sock = ws; ws = null; NET.online = false; if (sock) { sock.onmessage = null; sock.close(); } },
  move(x: number, y: number, run: boolean) { send({ t: 'move', seq: ++seq, to: { x, y }, run }); },
  chat(text: string, channel: 'local' | 'global' = 'local') { if (text.trim()) send({ t: 'chat', seq: ++seq, channel, text: text.slice(0, 120) }); },
  appearance(look: Look) { send({ t: 'appearance', seq: ++seq, look }); },
  ping() { send({ t: 'ping', seq: ++seq }); },
  living(a: 'board' | 'deliver' | 'ride', to?: string) { send({ t: 'living', seq: ++seq, a, ...(to ? { to } : {}) }); },
  care(a: 'repair' | 'tend', item?: string, tile?: number) { send({ t: 'care', seq: ++seq, a, ...(item ? { item } : {}), ...(tile === undefined ? {} : { tile }) }); },
  interact(objectId: number) { send({ t: 'interact', seq: ++seq, objectId, option: 0 }); },
  item(slot: number, action: 'eat' | 'equip' | 'drop' | 'light') { send({ t: 'item', seq: ++seq, slot, action }); },
  teleport(to: string) { send({ t: 'teleport', seq: ++seq, to }); },
  unequip(slot: number) { send({ t: 'unequip', seq: ++seq, slot }); },
  bank(action: 'open' | 'deposit' | 'withdraw' | 'deposit_all', slot?: number, qty?: number | 'all') { send({ t: 'bank', seq: ++seq, action, ...(slot === undefined ? {} : { slot }), ...(qty === undefined ? {} : { qty }) }); },
  /** Loadouts and settings: only to be sent once the server has sent `belt`, which says it knows these. */
  renown(action: 'home' | 'lamp') { send({ t: 'renown', seq: ++seq, action }); },
  preset(action: 'save' | 'swap' | 'rename' | 'delete', slot: number, name?: string) { send({ t: 'preset', seq: ++seq, action, slot, ...(name === undefined ? {} : { name: name.slice(0, 60) }) }); },
  prefs(change: { quickbar?: boolean; filter?: LootFilter }) { send({ t: 'prefs', seq: ++seq, ...change }); },
  revel(action: 'give' | 'lever' | 'burst' | 'gift', opts: { item?: string; qty?: number | 'all'; id?: number } = {}) { send({ t: 'revel', seq: ++seq, action, ...(opts.item === undefined ? {} : { item: opts.item }), ...(opts.qty === undefined ? {} : { qty: opts.qty }), ...(opts.id === undefined ? {} : { id: opts.id }) }); },
  cracker(action: 'request' | 'accept' | 'decline', target: number, key?: 'revel_cracker' | 'yule_cracker') { send({ t: 'cracker', seq: ++seq, action, target, ...(key ? { key } : {}) }); },
  fair(action: 'tap' | 'buy' | 'use' | 'throw' | 'lamp', opts: { key?: string; target?: number } = {}) { send({ t: 'fair', seq: ++seq, action, ...opts }); },
  magic(action: 'spell' | 'cast' | 'use' | 'unsocket', opts: { key?: string; slot?: number; target?: number } = {}) { send({ t: 'magic', seq: ++seq, action, ...opts }); },
  pickup(groundId: number) { send({ t: 'pickup', seq: ++seq, groundId }); },
  make(recipe: string) { send({ t: 'make', seq: ++seq, recipe }); },
  shop(action: 'open' | 'buy' | 'sell' | 'give' | 'hone', opts: { shop?: string; item?: string; slot?: number; qty?: number; coins?: number } = {}) { send({ t: 'shop', seq: ++seq, action, ...(opts.coins === undefined ? {} : { coins: opts.coins }), ...(opts.shop === undefined ? {} : { shop: opts.shop }), ...(opts.item === undefined ? {} : { item: opts.item }), ...(opts.slot === undefined ? {} : { slot: opts.slot }), ...(opts.qty === undefined ? {} : { qty: opts.qty }) }); },
  market(action: 'list' | 'buy' | 'cancel' | 'collect', opts: { id?: number; slot?: number; qty?: number; price?: number } = {}) { send({ t: 'market', seq: ++seq, action, ...(opts.id === undefined ? {} : { id: opts.id }), ...(opts.slot === undefined ? {} : { slot: opts.slot }), ...(opts.qty === undefined ? {} : { qty: opts.qty }), ...(opts.price === undefined ? {} : { price: opts.price }) }); },
  trade(action: 'request' | 'accept' | 'decline' | 'offer' | 'remove' | 'confirm' | 'cancel', opts: { target?: number; slot?: number; qty?: number; index?: number; rev?: number } = {}) { send({ t: 'trade', seq: ++seq, action, ...(opts.target === undefined ? {} : { target: opts.target }), ...(opts.slot === undefined ? {} : { slot: opts.slot }), ...(opts.qty === undefined ? {} : { qty: opts.qty }), ...(opts.index === undefined ? {} : { index: opts.index }), ...(opts.rev === undefined ? {} : { rev: opts.rev }) }); },
  plant(objectId: number, seed: string) { send({ t: 'plant', seq: ++seq, objectId, seed }); },
  talk(npc: string, home?: string) { send({ t: 'talk', seq: ++seq, npc, ...(home ? { home } : {}) }); },
  beast(act: Extract<ClientPacket, { t: 'beast' }>['act'], opts: { id?: number; target?: number; slot?: number } = {}) { send({ t: 'beast', seq: ++seq, act, ...opts }); },
  /** Where to go to pay, or with no product, to manage the monthly payment. */
  async charterPay(product?: string) { return (await api<{ url: string }>(product ? '/charter/checkout' : '/charter/portal', product ? { product } : {})).url; },
  writ(action: 'redeem' | 'gift' | 'craft', slot: number, to?: string) { send({ t: 'writ', seq: ++seq, action, slot, ...(to ? { to } : {}) }); },
  warden(act: 'open' | 'take' | 'cancel' | 'skip' | 'block' | 'unblock', master?: string, key?: string) { send({ t: 'warden', seq: ++seq, act, ...(master ? { master } : {}), ...(key ? { key } : {}) }); },
  tale() { send({ t: 'tale', seq: ++seq }); },
  errands(hand?: number, day?: number) { send({ t: 'errands', seq: ++seq, ...(hand === undefined ? {} : { hand, day }) }); },
  emote(id?: string) { send({ t: 'emote', seq: ++seq, ...(id ? { id } : {}) }); },
  crier(quiet: boolean) { send({ t: 'crier', seq: ++seq, quiet }); },
  deed(id?: string) { send({ t: 'deed', seq: ++seq, ...(id ? { id } : {}) }); },
  inn(action: 'rest' | 'minnow' | 'pike' | 'hearthstone' | 'tome') { send({ t: 'inn', seq: ++seq, action }); },
  taskswap(slot: number) { send({ t: 'taskswap', seq: ++seq, slot }); },
  /** A word with a wanderer. */
  social(a: 'open' | 'add' | 'remove' | 'ward' | 'unward' | 'send' | 'read' | 'set', o: { id?: number; name?: string; text?: string; privacy?: 'ON' | 'KIN_ONLY' | 'VEILED'; splitChat?: boolean; shareLocation?: boolean } = {}) { send({ t: 'social', seq: ++seq, a, ...o }); },
  wanderer(target: number) { send({ t: 'wanderer', seq: ++seq, target }); },
  /** Marshal Cael's camp, and what is done over the water. */
  convoy(a: Extract<ClientPacket, { t: 'cvy' }>['a'], arg?: string) { send({ t: 'cvy', seq: ++seq, a, ...(arg ? { arg } : {}) }); },
  bones(a: Extract<ClientPacket, { t: 'bones' }>['a'], opts: { arg?: string; n?: number; f?: number } = {}) { send({ t: 'bones', seq: ++seq, a, ...opts }); },
  crucible(a: Extract<ClientPacket, { t: 'cru' }>['a'], opts: { arg?: string; n?: number } = {}) { send({ t: 'cru', seq: ++seq, a, ...opts }); },
  /** Sexton Morrow's plot, and what is done in the chapel. */
  longNight(a: Extract<ClientPacket, { t: 'vigil' }>['a'], opts: { arg?: string; n?: number } = {}) { send({ t: 'vigil', seq: ++seq, a, ...opts }); },
  vault(a: Extract<ClientPacket, { t: 'vlt' }>['a'], opts: { arg?: string; n?: number } = {}) { send({ t: 'vlt', seq: ++seq, a, ...opts }); },
  /** Gallows Run: Hob Crane's board, a ride, and the reins. */
  gallows(a: Extract<ClientPacket, { t: 'gal' }>['a'], opts: Partial<Pick<Extract<ClientPacket, { t: 'gal' }>, 'n' | 'r' | 'j' | 'trail' | 'chase'>> = {}) { send({ t: 'gal', seq: ++seq, a, ...opts }); },
  /** The Forge War: the muster, and what is done on its island. */
  forge(a: Extract<ClientPacket, { t: 'fw' }>['a'], opts: { arg?: string; n?: number } = {}) { send({ t: 'fw', seq: ++seq, a, ...opts }); },
  bastion(a: Extract<ClientPacket, { t: 'bst' }>['a'], what?: string) { send({ t: 'bst', seq: ++seq, a, ...(what ? { what } : {}) }); },
  warband(a: Extract<ClientPacket, { t: 'wb' }>['a'], opts: { n?: number; kinds?: Extract<ClientPacket, { t: 'wb' }>['kinds'] } = {}) { send({ t: 'wb', seq: ++seq, a, ...opts }); },
  attack(npcId: number) { send({ t: 'attack', seq: ++seq, npcId }); },
  deepwild(set: { grip?: boolean; oath?: boolean }) { send({ t: 'dwset', seq: ++seq, ...set }); },
  claim(site: string) { send({ t: 'ctl', seq: ++seq, a: 'claim', site }); },
  commander(a: Extract<ClientPacket, { t: 'cmd' }>['a'], opts: { role?: 'commander' | 'fighter'; ping?: 'attack' | 'defend' | 'loot' | 'retreat'; x?: number; y?: number } = {}) { send({ t: 'cmd', seq: ++seq, a, ...opts }); },
  special() { send({ t: 'special', seq: ++seq }); },
  style(style: 'attack' | 'strength' | 'defence') { send({ t: 'style', seq: ++seq, style }); },
};
(globalThis as unknown as { HOLLOWMERE_NET: typeof NET }).HOLLOWMERE_NET = NET;
