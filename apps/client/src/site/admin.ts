/*
 * The admin page, /admin. One screen at a time on a phone: Today, Players (and one player), Reports, More.
 * Nothing here is trusted: the server asks who you are, and what your rank allows, on every request.
 */
import { openStaffReports } from '../staff-reports.js';
import { $, api, esc, logOut, problem, ready, session, setSession, when } from './api.js';

interface Line { text: string; count: number }
interface Overview { role: string; db: boolean; redis: boolean; version: string | null; online: number; peak: number; newAccounts: number; openReports: number; slowTicks: number; tickP95: number; errors?: Line[]; crashes?: Line[]; restarts?: number }
interface Row { accountId: number; name: string; role: string; online: boolean; level: number | null; where: string | null; lastSeen: string | null; bannedUntil: string | null }
interface Player extends Row { email?: string; joined: string; verified: boolean; mode: string | null; canAct: boolean; reports: number; skills: Record<string, number>; history: { at: string; by: string; text: string }[] }
interface Names { items: { key: string; name: string }[]; skills: { id: string; name: string }[] }

const main = $('main');
const get = <T>(path: string) => api<T>('GET', path);
const send = <T = { ok: true }>(path: string, body: unknown) => api<T>('POST', path, body);
let role = 'player';
let names: Names | null = null;
/** Goes up with every screen, so that a slow answer for the last one is dropped. */
let screen = 0;

let toastTimer = 0;
function toast(text: string, bad = false) {
  const el = $('toast');
  el.textContent = text;
  el.className = bad ? 'bad' : '';
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { el.textContent = ''; }, 5000);
}
const badge = (n: number) => { $('badge').textContent = n ? String(n) : ''; };

/** Things that hurt take a second tap: the first turns the button red and says so. */
function twice(button: HTMLButtonElement, ask: string, run: () => Promise<void>) {
  const label = button.textContent ?? '';
  let timer = 0;
  const calm = () => { button.classList.remove('arm'); button.textContent = label; };
  button.onclick = async () => {
    if (!button.classList.contains('arm')) {
      button.classList.add('arm');
      button.textContent = ask;
      timer = window.setTimeout(calm, 4000);
      return;
    }
    clearTimeout(timer);
    calm();
    button.disabled = true;
    try { await run(); } catch (e) { toast(problem(e), true); }
    button.disabled = false;
  };
}

/* ---------- sign in ---------- */
function signIn(note = '') {
  $('tabs').hidden = true;
  main.className = '';
  main.innerHTML = `<h1>Wyrdmere admin</h1><form id="login" method="post">
    <label for="email">Email</label><input id="email" type="email" autocomplete="username" autocapitalize="none" spellcheck="false" required>
    <label for="pass">Password</label><input id="pass" type="password" autocomplete="current-password" maxlength="128" required>
    <button type="submit" class="gold">Sign in</button><p class="err" role="alert">${esc(note)}</p></form>`;
  $<HTMLFormElement>('login').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const d = await send<{ accessToken: string }>('/auth/login', { email: $<HTMLInputElement>('email').value, password: $<HTMLInputElement>('pass').value });
      setSession(d.accessToken);
      await route();
    } catch (err) { main.querySelector('.err')!.textContent = problem(err); }
  };
}
async function signOut(note = '') { await logOut(); role = 'player'; names = null; query = ''; badge(0); signIn(note); }

/* ---------- Today ---------- */
const card = (title: string, sub: string, n: string | number = '', kind = '', href = '') =>
  `<${href ? `a href="${href}"` : 'div'} class="card ${kind}"><span><b>${esc(title)}</b><span class="sub">${esc(sub)}</span></span><span class="n">${esc(n)}</span></${href ? 'a' : 'div'}>`;
const lines = (title: string, sub: string, list: Line[]) => {
  const n = list.reduce((a, l) => a + l.count, 0);
  return card(title, sub, n, n ? 'alert' : '') + (n ? `<pre class="lines">${list.map((l) => `${l.count} × ${esc(l.text)}`).join('\n')}</pre>` : '');
};

function todayNumbers(o: Overview) {
  const up = o.db && o.redis;
  const state = [!o.db ? 'Database not answering' : '', !o.redis ? 'Redis not answering' : '', o.slowTicks ? `${o.slowTicks} slow ticks` : 'no slow ticks', o.version ? `version ${o.version.slice(0, 7)}` : ''].filter(Boolean).join(' · ');
  return `<h3>Needs you</h3>${card('Player reports', o.openReports ? 'Waiting for you' : 'Nothing waiting', o.openReports, o.openReports ? 'alert' : '', '#reports')}
    ${o.crashes ? lines('Game crashes', 'In players\' browsers, since the last daily email', o.crashes) : ''}
    ${o.errors ? lines('Server errors', 'Since the last daily email', o.errors) : ''}
    <h3>The game</h3>${card(up ? 'Server healthy' : 'Server trouble', state, up ? '✓' : '!', up ? 'good' : 'alert')}
    ${card('Online now', `Most since the last email: ${o.peak}`, o.online, '', '#players')}
    ${card('New accounts', 'Last 24 hours', o.newAccounts)}`;
}

async function today(mine: number) {
  const o = await get<Overview>('/admin/overview');
  if (mine !== screen) return;
  role = o.role;
  badge(o.openReports);
  main.innerHTML = `<h1>Today</h1><div id="numbers">${todayNumbers(o)}</div>
    <h3>Quick actions</h3><div class="grid"><button id="say" class="gold">Announce</button><a class="btn" href="#players">Find a player</a></div><div id="form" class="form"></div>`;
  $('say').onclick = () => {
    $('form').innerHTML = `<label for="text">Message to everyone playing</label><textarea id="text" rows="3" maxlength="200"></textarea><button id="shout" class="gold">Send to everyone</button>`;
    const text = $<HTMLTextAreaElement>('text');
    text.focus();
    twice($<HTMLButtonElement>('shout'), 'Tap again to send', async () => {
      if (!text.value.trim()) return toast('Type the message first.', true);
      const r = await send<{ heard: number }>('/admin/announce', { text: text.value });
      $('form').innerHTML = '';
      toast(`Sent. ${r.heard} playing heard it.`);
    });
  };
}
/** Keeps the numbers fresh while they are on screen, without touching a half-typed announcement. */
async function refreshToday() {
  if (document.hidden || !session.access || location.hash.replace('#', '') > 'today' || !document.getElementById('numbers')) return;
  try {
    const o = await get<Overview>('/admin/overview');
    const el = document.getElementById('numbers');
    if (el) { el.innerHTML = todayNumbers(o); badge(o.openReports); }
  } catch { /* the next one will do */ }
}
setInterval(refreshToday, 30_000);
document.addEventListener('visibilitychange', refreshToday);

/* ---------- Players ---------- */
const ago = (ts: string | null) => (ts ? `Last seen ${when(ts)}` : 'Never played');
const rowCard = (r: Row) => card(r.name, [r.online ? `Combat level ${r.level} · ${r.where}` : ago(r.lastSeen), r.role !== 'player' ? r.role : '', r.bannedUntil ? `banned until ${when(r.bannedUntil)}` : ''].filter(Boolean).join(' · '), '›', r.bannedUntil ? 'alert' : '', `#player-${r.accountId}`);
let query = '';

async function players(mine: number, id: number) {
  // one page holds both, so picking a name keeps the list and the search as they were
  if (!main.querySelector('.list')) {
    main.innerHTML = `<section class="list"><h1>Players</h1><input id="q" type="search" aria-label="Search players" placeholder="${role === 'admin' ? 'Search name or email' : 'Search name'}" value="${esc(query)}"><div id="found"></div></section><section id="one"></section>`;
    let wait = 0;
    $<HTMLInputElement>('q').oninput = (e) => {
      query = (e.target as HTMLInputElement).value;
      clearTimeout(wait);
      wait = window.setTimeout(() => void list().catch((err: unknown) => toast(problem(err), true)), 300);
    };
  }
  main.className = id ? 'players open' : 'players';
  if (!id) $('one').innerHTML = '';
  await Promise.all([list(), id ? one(mine, id) : null]);
}

async function list() {
  const asked = query.trim();
  const d = await get<{ found?: Row[]; online?: Row[]; recent?: Row[] }>(`/admin/players${asked ? `?q=${encodeURIComponent(asked)}` : ''}`);
  const el = document.getElementById('found');
  if (!el || asked !== query.trim()) return;
  const group = (title: string, rows: Row[], none: string) => `<h3>${title}</h3>${rows.length ? rows.map(rowCard).join('') : `<p class="dim">${none}</p>`}`;
  el.innerHTML = d.found ? group('Found', d.found, 'No one by that name.') : group('Online now', d.online ?? [], 'No one is playing.') + group('Recently seen', d.recent ?? [], 'No one yet.');
}

async function one(mine: number, id: number) {
  const p = await get<Player>(`/admin/players/${id}`);
  if (mine !== screen) return;
  const el = $('one'), admin = role === 'admin';
  if (admin && !names) names = await get<Names>('/admin/items');
  if (mine !== screen) return;
  const facts = [p.online ? `Online now · combat level ${p.level} · ${p.where}` : `${ago(p.lastSeen)} · combat level ${p.level}`, `joined ${new Date(p.joined).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`, p.role !== 'player' ? p.role : '', p.verified ? '' : 'email not confirmed', `${p.reports} report${p.reports === 1 ? '' : 's'} about them`].filter(Boolean).join(' · ');
  const remove = !p.canAct ? '' : `<h3>Remove</h3><div class="grid">
    ${p.online ? '<button id="kick">Kick</button>' : ''}${p.bannedUntil ? '<button id="unban">Unban</button>' : '<button id="ban" class="red">Ban…</button>'}</div>`;
  el.innerHTML = `<a class="back" href="#players">‹ Players</a><h2>${esc(p.name)}</h2>
    <p class="sub">${esc(facts)}</p>${p.email ? `<p class="sub">${esc(p.email)}</p>` : ''}
    ${p.bannedUntil ? `<p class="err">Banned until ${esc(when(p.bannedUntil))}</p>` : ''}
    ${remove}
    ${admin ? '<h3>Help them</h3><div class="grid"><button id="give">Give item…</button><button id="level">Set level…</button></div>' : ''}
    <div id="form" class="form"></div>
    <h3>History</h3>${p.history.length ? p.history.map((h) => card(h.text, `${when(h.at)}, by ${h.by}`)).join('') : '<p class="dim">Nothing yet.</p>'}`;

  /** Says what happened and draws the player again. */
  const done = async (text: string) => { toast(text); if (mine === screen) await Promise.all([one(mine, id), list()]); };
  const button = (bid: string) => document.getElementById(bid) as HTMLButtonElement | null;
  const form = $('form');

  const kick = button('kick');
  if (kick) twice(kick, 'Tap again to kick', async () => { await send('/admin/kick', { accountId: id }); await done(`${p.name} was kicked.`); });
  const unban = button('unban');
  if (unban) twice(unban, 'Tap again to unban', async () => { await send('/admin/unban', { accountId: id }); await done(`${p.name} can log in again.`); });
  const ban = button('ban');
  if (ban) ban.onclick = () => {
    form.innerHTML = `<label for="why">Reason (only staff see it)</label><input id="why" maxlength="200">
      <div class="grid">${[['1 day', 24], ['7 days', 168], ['30 days', 720], ['1 year', 8760]].map(([label, hours]) => `<button class="red" data-hours="${hours}">Ban ${label}</button>`).join('')}</div>`;
    form.querySelectorAll<HTMLButtonElement>('[data-hours]').forEach((b) => twice(b, 'Tap again to ban', async () => {
      await send('/admin/ban', { accountId: id, hours: Number(b.dataset.hours), reason: $<HTMLInputElement>('why').value });
      await done(`${p.name} is banned.`);
    }));
  };

  const give = button('give');
  if (give) give.onclick = () => {
    form.innerHTML = `<label for="find">Which item?</label><input id="find" type="search" placeholder="Start typing, e.g. coins"><div id="picks" class="picks"></div>`;
    const find = $<HTMLInputElement>('find');
    const pick = (key: string, name: string) => {
      form.innerHTML = `<p><b>${esc(name)}</b></p><label for="qty">How many?</label><input id="qty" type="number" inputmode="numeric" min="1" max="1000000" value="1"><button id="hand" class="gold">Give</button>`;
      twice($<HTMLButtonElement>('hand'), 'Tap again to give', async () => {
        const qty = Number($<HTMLInputElement>('qty').value);
        if (!Number.isInteger(qty) || qty < 1) return toast('Type how many first.', true);
        await send('/admin/give', { accountId: id, item: key, qty });
        await done(`Gave ${qty} × ${name} to ${p.name}.`);
      });
    };
    find.oninput = () => {
      const q = find.value.trim().toLowerCase();
      const hits = q ? names!.items.filter((i) => i.name.toLowerCase().includes(q)) : [];
      // names that start with what was typed come first, or "coins" hides under longer names
      hits.sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q)));
      $('picks').innerHTML = hits.slice(0, 40).map((i) => `<button data-key="${esc(i.key)}">${esc(i.name)}</button>`).join('') + (hits.length > 40 ? '<p class="dim">Keep typing to narrow it down.</p>' : q && !hits.length ? '<p class="dim">No item by that name.</p>' : '');
      $('picks').querySelectorAll<HTMLButtonElement>('[data-key]').forEach((b) => { b.onclick = () => pick(b.dataset.key!, b.textContent!); });
    };
    find.focus();
  };

  const level = button('level');
  if (level) level.onclick = () => {
    form.innerHTML = `<label for="skill">Skill</label><select id="skill">${names!.skills.map((s) => `<option value="${esc(s.id)}">${esc(s.name)} (now ${p.skills[s.id]})</option>`).join('')}</select>
      <label for="lvl">New level (1 to 99)</label><input id="lvl" type="number" inputmode="numeric" min="1" max="99"><button id="set" class="gold">Set level</button>`;
    twice($<HTMLButtonElement>('set'), 'Tap again to set it', async () => {
      const to = Number($<HTMLInputElement>('lvl').value), skill = $<HTMLSelectElement>('skill');
      if (!Number.isInteger(to) || to < 1 || to > 99) return toast('Type a level from 1 to 99.', true);
      const r = await send<{ level: number }>('/admin/level', { accountId: id, skill: skill.value, level: to });
      await done(`${p.name}: ${names!.skills.find((s) => s.id === skill.value)!.name} is now ${r.level}.`);
    });
  };
}

/* ---------- Reports: the same list the game shows staff ---------- */
function showReports() {
  openStaffReports({
    dialog: (html, bind) => { main.innerHTML = `<div id="box">${html}</div>`; bind(); },
    api: (method, path, body) => api(method, path, body),
    myName: () => session.name,
    changed: badge,
    back: () => { location.hash = '#today'; },
    viewPost: (thread) => { window.open(`/forum#thread-${thread}`, '_blank', 'noopener'); },
  });
  main.querySelectorAll('#rback,[data-close]').forEach((b) => b.remove());
}

/* ---------- More ---------- */
function more() {
  main.innerHTML = `<h1>More</h1><p class="sub">Signed in as ${esc(session.name)} (${esc(role)}).</p>
    <h3>Go to</h3>${card('Play the game', 'The quick staff panel is under Admin', '›', '', '/play')}${card('Forum', 'Read, post and report', '›', '', '/forum')}${card('Server status', 'What players see', '›', '', '/status')}
    <h3>On your phone</h3><p class="dim">Use your browser's "Add to Home Screen" to open this page like an app.</p>
    <h3>Account</h3><button id="out">Log out</button>`;
  $('out').onclick = () => void signOut();
}

/* ---------- which screen ---------- */
async function route() {
  const mine = ++screen;
  if (!session.access) return signIn();
  const [, tab = 'today', id] = /^#([a-z]+)(?:-(\d+))?$/.exec(location.hash) ?? [];
  try {
    if (role === 'player') {
      // the first screen: the server says what this account may do
      const o = await get<Overview>('/admin/overview');
      if (mine !== screen) return;
      role = o.role;
      badge(o.openReports);
    }
    $('tabs').hidden = false;
    const at = tab === 'player' ? 'players' : tab;
    document.querySelectorAll('#tabs a').forEach((a) => (a.getAttribute('href') === `#${at}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    if (at !== 'players') main.className = '';
    if (at === 'players') await players(mine, Number(id ?? 0));
    else if (at === 'reports') showReports();
    else if (at === 'more') more();
    else await today(mine);
    scrollTo(0, 0);
  } catch (e) {
    if (mine !== screen) return;
    const status = (e as { status?: number }).status;
    if (status === 403 && role === 'player') return void signOut('This page is for staff only.');
    if (status === 401) return signIn('Please sign in again.');
    main.className = '';
    main.innerHTML = `<p class="err" role="alert">${esc(problem(e))}</p><button id="again">Try again</button>`;
    $('again').onclick = () => void route();
  }
}
addEventListener('hashchange', () => void route());
void ready.then(route);
