/*
 * The admin page, /admin. One screen at a time on a phone: Today, Players (and one player), Reports, More.
 * Nothing here is trusted: the server asks who you are, and what your rank allows, on every request.
 */
import { openStaffReports } from '../staff-reports.js';
import { $, api, esc, host, logOut, problem, ready, session, setSession, when } from './api.js';
import { toolsFor } from './admin-tools.js';

interface Line { text: string; count: number }
interface Overview { role: string; db: boolean; redis: boolean; version: string | null; online: number; wanderers?: number; peak: number; newAccounts: number; openReports: number; slowTicks: number; tickP95: number; errors?: Line[]; crashes?: Line[]; restarts?: number; lookalikes?: { accountId: number; name: string }[] }
interface Row { accountId: number; name: string; role: string; online: boolean; level: number | null; where: string | null; lastSeen: string | null; bannedUntil: string | null }
interface Player extends Row { email?: string; joined: string; verified: boolean; mode: string | null; canAct: boolean; reports: number; skills: Record<string, number>; mutedUntil: string | null; frozen: boolean; history: { at: string; by: string; text: string; undo?: { id: number } }[] }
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

/* Names taken before the rule that pass for staff. Listed only: nobody is renamed from here. */
const lookalikes = (l: NonNullable<Overview['lookalikes']>) => (l.length ? `<h3>Names that look like staff</h3><ul>${l.map((a) => `<li>${esc(a.name)}</li>`).join('')}</ul>` : '');
function todayNumbers(o: Overview) {
  const up = o.db && o.redis;
  const state = [!o.db ? 'Database not answering' : '', !o.redis ? 'Redis not answering' : '', o.slowTicks ? `${o.slowTicks} slow ticks` : 'no slow ticks', o.version ? `version ${o.version.slice(0, 7)}` : ''].filter(Boolean).join(' · ');
  return `<h3>Needs you</h3>${card('Player reports', o.openReports ? 'Waiting for you' : 'Nothing waiting', o.openReports, o.openReports ? 'alert' : '', '#reports')}
    ${o.crashes ? lines('Game crashes', 'In players\' browsers, since the last daily email', o.crashes) : ''}
    ${o.errors ? lines('Server errors', 'Since the last daily email', o.errors) : ''}
    <h3>The game</h3>${card(up ? 'Server healthy' : 'Server trouble', state, up ? '✓' : '!', up ? 'good' : 'alert')}
    ${card('Online now', `Most since the last email: ${o.peak}`, o.online, '', '#players')}
    ${card('Wanderers out', 'Characters of the game, never counted as players', o.wanderers ?? 0)}
    ${card('New accounts', 'Last 24 hours', o.newAccounts)}${lookalikes(o.lookalikes ?? [])}`;
}

async function today(mine: number) {
  const o = await get<Overview>('/admin/overview');
  if (mine !== screen) return;
  role = o.role;
  badge(o.openReports);
  main.innerHTML = `<h1>Today</h1><div id="numbers">${todayNumbers(o)}</div>
    <h3>Quick actions</h3><div class="grid"><button id="say" class="gold">Announce</button><a class="btn" href="#players">Find a player</a>${role === 'admin' ? '<button id="restart" class="wide">Restart warning…</button>' : ''}</div><div id="form" class="form"></div>
    <div id="watch"></div>`;
  if (role === 'admin') { restartWarning(); void windfalls(mine); }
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
/** A countdown everyone playing hears before an update goes live. It does not restart anything itself. */
function restartWarning() {
  $('restart').onclick = async () => {
    const { ends } = await get<{ ends: number | null }>('/admin/countdown');
    const left = ends ? Math.ceil((ends - Date.now()) / 60_000) : 0;
    $('form').innerHTML = `<p class="dim">${ends ? `A warning is running: about ${left} minute${left === 1 ? '' : 's'} left.` : 'Warns everyone playing as the time runs down. It does not restart the game itself.'}</p>
      <label for="mins">Minutes until the restart</label><select id="mins"><option>1</option><option>2</option><option selected>5</option><option>10</option><option>15</option></select>
      <button id="count" class="gold wide">Start the countdown</button>${ends ? '<button id="calloff" class="wide">Call it off</button>' : ''}`;
    twice($<HTMLButtonElement>('count'), 'Tap again to warn everyone', async () => {
      await send('/admin/countdown', { minutes: Number($<HTMLSelectElement>('mins').value) });
      $('form').innerHTML = '';
      toast('Countdown started.');
    });
    const off = document.getElementById('calloff') as HTMLButtonElement | null;
    if (off) twice(off, 'Tap again to call it off', async () => { await send('/admin/countdown/cancel', {}); $('form').innerHTML = ''; toast('Called off.'); });
  };
}

/** Who has come into a lot in the last day. */
async function windfalls(mine: number) {
  const d = await get<{ alerts: { accountId: number; name: string; gained: number; fromPlayers: number; top: { name: string; qty: number }[] }[] }>('/admin/alerts');
  const el = document.getElementById('watch');
  if (mine !== screen || !el || !d.alerts.length) return;
  const n = (v: number) => v.toLocaleString('en-GB');
  el.innerHTML = `<h3>Worth a look</h3>${d.alerts.map((a) => `<a class="said" href="#history-${a.accountId}"><span class="sub">Last 24 hours · about ${n(a.gained)} coins' worth gained${a.fromPlayers ? `, ${n(a.fromPlayers)} from other players` : ''}</span><b>${esc(a.name)}</b><span>${esc(a.top.map((t) => `${n(t.qty)} × ${t.name}`).join(', '))}</span></a>`).join('')}`;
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
  const talk = !p.canAct ? '' : `<h3>Moderate</h3><div class="grid">
    <button id="warn">Warn…</button>${p.mutedUntil ? '<button id="unmute">Unmute</button>' : '<button id="mute">Mute…</button>'}
    <button id="rename">Change name…</button>${admin && p.role !== 'admin' ? `<button id="role">${p.role === 'moderator' ? 'Remove as moderator' : 'Make moderator'}</button>` : ''}</div>`;
  const move = !p.canAct ? (p.online ? '<h3>Move</h3><div class="grid"><button id="goto" class="wide">Go to them</button></div>' : '')
    : `<h3>Move</h3><div class="grid">${p.online ? '<button id="bring">Bring to me</button><button id="goto">Go to them</button>' : ''}<button id="home" class="wide">Send home (unstick)</button></div>`;
  const remove = !p.canAct ? '' : `<h3>Remove</h3><div class="grid">
    ${admin ? `<button id="freeze">${p.frozen ? 'Unfreeze' : 'Freeze trading'}</button>` : ''}${p.online ? '<button id="kick">Kick</button>' : ''}${p.bannedUntil ? '<button id="unban">Unban</button>' : '<button id="ban" class="red">Ban…</button>'}</div>`;
  el.innerHTML = `<a class="back" href="#players">‹ Players</a><h2>${esc(p.name)}</h2>
    <p class="sub">${esc(facts)}</p>${p.email ? `<p class="sub">${esc(p.email)}</p>` : ''}
    ${p.bannedUntil ? `<p class="err">Banned until ${esc(when(p.bannedUntil))}</p>` : ''}
    ${p.mutedUntil ? `<p class="err">Muted until ${esc(when(p.mutedUntil))}</p>` : ''}
    ${p.frozen ? '<p class="err">Frozen: they cannot trade, list, buy or drop.</p>' : ''}
    <div id="form" class="form"></div>
    ${talk}
    ${move}
    ${remove}
    ${admin ? `<h3>Their things</h3><div class="grid">${toolsFor(role, 'player').map((t) => `<a class="btn" href="#${t.id}-${id}">${esc(t.label)}</a>`).join('')}<button id="give">Give item…</button><button id="level">Set level…</button></div>` : ''}
    <h3>History</h3>${p.history.length ? p.history.map((h, i) => card(h.text, `${when(h.at)}, by ${h.by}`) + (h.undo && admin ? `<button class="undo" data-undo="${i}">Give back</button>` : '')).join('') : '<p class="dim">Nothing yet.</p>'}`;

  /** Says what happened and draws the player again. */
  const done = async (text: string) => { toast(text); if (mine === screen) await Promise.all([one(mine, id), list()]); };
  const button = (bid: string) => document.getElementById(bid) as HTMLButtonElement | null;
  const form = $('form');

  /** A form opens above the buttons, so bring it into view. */
  const ask = (html: string) => { form.innerHTML = html; form.scrollIntoView({ block: 'nearest' }); };

  const warn = button('warn');
  if (warn) warn.onclick = () => {
    ask(`<label for="words">Private warning to ${esc(p.name)}</label><textarea id="words" rows="3" maxlength="200"></textarea><button id="sendwarn" class="gold">Send warning</button>`);
    twice($<HTMLButtonElement>('sendwarn'), 'Tap again to send', async () => {
      const text = $<HTMLTextAreaElement>('words').value.trim();
      if (!text) return toast('Type the warning first.', true);
      const r = await send<{ seen: boolean }>('/admin/warn', { accountId: id, text });
      await done(r.seen ? `${p.name} has seen your warning.` : `${p.name} will see it when they next play.`);
    });
  };
  const mute = button('mute');
  if (mute) mute.onclick = () => {
    ask(`<p class="dim">Muted players can play, but cannot chat or post.</p><div class="grid">${[['1 hour', 1], ['1 day', 24], ['7 days', 168], ['30 days', 720]].map(([label, hours]) => `<button data-hours="${hours}">Mute ${label}</button>`).join('')}</div>`);
    form.querySelectorAll<HTMLButtonElement>('[data-hours]').forEach((b) => twice(b, 'Tap again to mute', async () => {
      await send('/admin/mute', { accountId: id, hours: Number(b.dataset.hours) });
      await done(`${p.name} is muted.`);
    }));
  };
  const unmute = button('unmute');
  if (unmute) twice(unmute, 'Tap again to unmute', async () => { await send('/admin/mute', { accountId: id, hours: 0 }); await done(`${p.name} can chat again.`); });
  const rename = button('rename');
  if (rename) rename.onclick = () => {
    ask(`<label for="newname">New name (3 to 12 letters or numbers)</label><input id="newname" maxlength="12" autocapitalize="none" spellcheck="false"><p class="dim">They are signed out of the game and told why when they come back.</p><button id="setname" class="gold">Change name</button>`);
    twice($<HTMLButtonElement>('setname'), 'Tap again to change it', async () => {
      const to = $<HTMLInputElement>('newname').value.trim();
      if (to.length < 3) return toast('Type the new name first.', true);
      await send('/admin/rename', { accountId: id, name: to });
      await done(`${p.name} is now ${to}.`);
    });
  };
  const rank = button('role');
  if (rank) twice(rank, 'Tap again to confirm', async () => {
    const to = p.role === 'moderator' ? 'player' : 'moderator';
    await send('/admin/role', { accountId: id, role: to });
    await done(to === 'moderator' ? `${p.name} is now a moderator.` : `${p.name} is no longer a moderator.`);
  });

  const moveTo = async (to: 'me' | 'them' | 'home', said: string) => { await send('/admin/move', { accountId: id, to }); await done(said); if (to === 'them') host?.close(); };
  const act = (bid: string, to: 'me' | 'them' | 'home', said: string) => {
    const b = button(bid);
    if (b) twice(b, 'Tap again to move', () => moveTo(to, said));
  };
  act('bring', 'me', `${p.name} is beside you.`);
  act('goto', 'them', `You are beside ${p.name}.`);
  act('home', 'home', `${p.name} was sent home.`);

  el.querySelectorAll<HTMLButtonElement>('[data-undo]').forEach((b) => {
    const entry = p.history[Number(b.dataset.undo)]!.undo!.id;
    twice(b, 'Tap again to give it back', async () => { await send('/admin/undo', { entry }); await done('Given back.'); });
  });

  const freeze = button('freeze');
  if (freeze) twice(freeze, p.frozen ? 'Tap again to unfreeze' : 'Tap again to freeze', async () => { await send('/admin/freeze', { accountId: id, frozen: !p.frozen }); await done(p.frozen ? `${p.name} can trade again.` : `${p.name} is frozen.`); });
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

/* ---------- One player's things, and their quests. The owner's alone ---------- */
interface Stack { slot: number; item: string; qty: number; name: string }
type Stores = Record<'inventory' | 'bank' | 'equipment' | 'mount', Stack[]>;
const back = (id: number, name: string) => `<a class="back" href="#player-${id}">‹ ${esc(name)}</a>`;

async function bags(mine: number, id: number) {
  const [p, d] = await Promise.all([get<Player>(`/admin/players/${id}`), get<Stores>(`/admin/players/${id}/stores`)]);
  if (mine !== screen) return;
  const places = [['inventory', 'Pack'], ['equipment', 'Wearing'], ['bank', 'Bank'], ['mount', 'Saddlebags']] as const;
  main.innerHTML = `${back(id, p.name)}<h1>Bag and bank</h1><p class="dim">${esc(p.name)} · ${p.online ? 'online' : 'offline'}. Tap a thing to take it away. Anything offered in a trade, listed on the Exchange or lying on the ground is not shown.</p>
    <input id="q" type="search" aria-label="Search their things" placeholder="Search their things">
    <div id="stores"></div>`;
  const draw = () => {
    const q = $<HTMLInputElement>('q').value.trim().toLowerCase();
    $('stores').innerHTML = places.map(([key, title]) => {
      const list = d[key].filter((s) => s.name.toLowerCase().includes(q));
      if (key === 'mount' && !d.mount.length) return '';
      return `<h3>${title} (${d[key].length})</h3>${list.length ? list.map((s) => `<div class="thread"><button class="stack" data-place="${key}" data-slot="${s.slot}"><b>${esc(s.name)}</b><span>× ${s.qty.toLocaleString('en-GB')}</span></button><div class="form"></div></div>`).join('') : `<p class="dim">${d[key].length ? 'Nothing by that name here.' : 'Empty.'}</p>`}`;
    }).join('');
    $('stores').querySelectorAll<HTMLButtonElement>('.stack').forEach((b) => {
      b.onclick = () => {
        const place = b.dataset.place as keyof Stores, s = d[place].find((x) => x.slot === Number(b.dataset.slot))!, form = b.nextElementSibling as HTMLElement;
        if (form.innerHTML) { form.innerHTML = ''; return; }
        $('stores').querySelectorAll('.form').forEach((f) => { f.innerHTML = ''; });
        form.innerHTML = `<label for="qty">How many to take? They have ${s.qty}.</label><input id="qty" type="number" inputmode="numeric" min="1" max="${s.qty}" value="${s.qty}"><button id="seize" class="red wide">Take from them…</button>`;
        twice($<HTMLButtonElement>('seize'), 'Tap again to take it', async () => {
          const qty = Number($<HTMLInputElement>('qty').value);
          if (!Number.isInteger(qty) || qty < 1 || qty > s.qty) return toast(`Type a number from 1 to ${s.qty}.`, true);
          try {
            await send('/admin/stores/take', { accountId: id, container: place, slot: s.slot, item: s.item, qty });
            toast(`Took ${qty} × ${s.name}.`);
          } finally {
            if (mine === screen) { const y = scrollY; await bags(mine, id); scrollTo(0, y); }
          }
        });
      };
    });
  };
  $<HTMLInputElement>('q').oninput = draw;
  draw();
}

interface Line { at: string; name: string; qty: number; gain: boolean; reason: string; theirs: boolean; other: { id: number; name: string } | null }
/** How a line reads, by whether the thing came or went. [came, went] */
const HOW: Record<string, [string, string]> = {
  trade: ['Received in a trade', 'Traded away'], trade_offer: ['Back from a trade offer', 'Offered in a trade'], trade_return: ['Back from a cancelled trade', 'Returned'],
  exchange_buy: ['Bought on the Exchange', 'Paid on the Exchange'], exchange_list: ['Came back from listing', 'Listed on the Exchange'], exchange_cancel: ['Took back a listing', 'Took back a listing'], exchange_takings: ['Collected Exchange takings', 'Collected Exchange takings'],
  shop_sell: ['Paid by a shop', 'Sold to a shop'], pickup: ['Picked up', 'Picked up'], drop: ['Dropped', 'Dropped'], fallen: ['Fell', 'Lost on death'], work: ['Gathered or made', 'Used up in work'],
  admin_give: ['Given by staff', 'Taken by staff'], admin_grant: ['Given by staff', 'Taken by staff'], admin_take: ['Given by staff', 'Taken by staff'],
};

/** Where their things came from and went, and who was on the other side. */
async function history(mine: number, id: number) {
  const p = await get<Player>(`/admin/players/${id}`);
  if (mine !== screen) return;
  main.innerHTML = `${back(id, p.name)}<h1>Item and trade history</h1><p class="dim">${esc(p.name)}. Changes are gathered by the hour and kept 90 days. Recording starts when this goes live, so nothing from before then is here.</p>
    <input id="q" type="search" aria-label="Search by item" placeholder="Search by item, such as coins">
    <div id="lines"></div><button id="older" class="wide" hidden>Older</button>`;
  let older: string | null = null, asked = 0;
  const load = async (more: boolean) => {
    const n = ++asked, q = $<HTMLInputElement>('q').value.trim();
    const d = await get<{ lines: Line[]; older: string | null }>(`/admin/players/${id}/history?${new URLSearchParams({ ...(q ? { item: q } : {}), ...(more && older ? { before: older } : {}) })}`);
    if (mine !== screen || n !== asked) return;
    older = d.older;
    const html = d.lines.map((l) => {
      const how = HOW[l.reason]?.[l.gain ? 0 : 1] ?? (l.gain ? 'Gained' : 'Used or lost');
      // a line of another player's, shown here because this one was on the other side of it
      const what = l.theirs ? `<a href="#player-${l.other?.id ?? 0}">${esc(l.other?.name ?? 'Someone')}</a> ${l.gain ? 'got' : 'gave up'} ${l.qty.toLocaleString('en-GB')} × ${esc(l.name)}` : `${l.gain ? '+' : '−'}${l.qty.toLocaleString('en-GB')} × ${esc(l.name)}`;
      const who = l.theirs ? `${esc(how)}, with ${esc(p.name)} on the other side` : `${esc(how)}${l.other ? ` · other player: <a href="#player-${l.other.id}">${esc(l.other.name)}</a>` : ''}`;
      return `<div class="thread"><b>${what}</b><p class="dim">${who} · ${esc(when(l.at))}</p></div>`;
    }).join('');
    if (more) $('lines').insertAdjacentHTML('beforeend', html);
    else $('lines').innerHTML = html || `<p class="dim">${q ? 'Nothing by that name.' : 'Nothing recorded yet.'}</p>`;
    $('older').hidden = !older;
  };
  let wait = 0;
  $<HTMLInputElement>('q').oninput = () => { clearTimeout(wait); wait = window.setTimeout(() => void load(false).catch((e: unknown) => toast(problem(e), true)), 300); };
  $('older').onclick = () => void load(true).catch((e: unknown) => toast(problem(e), true));
  await load(false);
}

interface Lost { item: string; name: string; then: number; now: number; missing: number; went: { reason: string; qty: number; other: string | null }[] }

/** What they had on an earlier day and no longer have, to put back one thing at a time. */
async function restore(mine: number, id: number) {
  const [p, d] = await Promise.all([get<Player>(`/admin/players/${id}`), get<{ days: { day: string; at: string }[] }>(`/admin/players/${id}/backups`)]);
  if (mine !== screen) return;
  main.innerHTML = `${back(id, p.name)}<h1>Put things back</h1><p class="dim">${esc(p.name)}. A copy of their things is taken each day and kept for a week. Nothing is overwritten: you give back only what you choose. Skill levels and quests are not part of this.</p>
    ${d.days.length ? `<label for="day">Compare with</label><select id="day">${d.days.map((x) => `<option value="${x.day}">${esc(when(x.at))}</option>`).join('')}</select><div id="lost"></div>` : '<p class="dim">No copy yet. The first is taken within an hour of this going live.</p>'}`;
  if (!d.days.length) return;
  const show = async () => {
    const day = $<HTMLSelectElement>('day').value;
    const c = await get<{ lost: Lost[] }>(`/admin/players/${id}/backups/${day}`);
    if (mine !== screen || day !== $<HTMLSelectElement>('day').value) return;
    const n = (v: number) => v.toLocaleString('en-GB');
    $('lost').innerHTML = c.lost.map((l, i) => {
      const went = l.went.map((w) => `${n(w.qty)} ${(HOW[w.reason]?.[1] ?? 'used or lost').toLowerCase()}${w.other ? ` (${w.other})` : ''}`).join(', ');
      // anything another player may now be holding would exist twice once it is given back
      const copies = l.went.some((w) => w.other || ['drop', 'exchange_list', 'trade_offer', 'shop_sell'].includes(w.reason));
      return `<div class="thread"><b>${esc(l.name)} × ${n(l.missing)}</b><p class="dim">Had ${n(l.then)}, has ${n(l.now)}. ${went ? `Since then: ${esc(went)}.` : 'The history does not say where it went.'}</p>
        ${copies ? '<p class="err">They gave, sold or dropped some of this. Giving it back may make a second copy.</p>' : ''}<button class="wide" data-back="${i}">Give back ${n(l.missing)}</button></div>`;
    }).join('') || '<p class="dim">They have everything they had then.</p>';
    $('lost').querySelectorAll<HTMLButtonElement>('[data-back]').forEach((b) => {
      const l = c.lost[Number(b.dataset.back)]!;
      twice(b, 'Tap again to give it back', async () => {
        try {
          await send('/admin/restore', { accountId: id, day, item: l.item, qty: l.missing });
          toast(`Gave back ${l.missing} × ${l.name}.`);
        } finally {
          if (mine === screen) await show();
        }
      });
    });
  };
  $<HTMLSelectElement>('day').onchange = () => void show().catch((e: unknown) => toast(problem(e), true));
  await show();
}

interface Quest { id: string; name: string; tier: string; renown: number; done: boolean; started: boolean; step: number; of: number; byStaff: boolean }
interface Quests { renown: number; fromQuests: number; story: { id: string; name: string; done: boolean; step: number; of: number } | null; deeds: Quest[] }

async function quests(mine: number, id: number) {
  const [p, d] = await Promise.all([get<Player>(`/admin/players/${id}`), get<Quests>(`/admin/players/${id}/quests`)]);
  if (mine !== screen) return;
  const extra = d.renown - d.fromQuests;
  main.innerHTML = `${back(id, p.name)}<h1>Quests and Renown</h1>
    ${card('Renown', `${d.fromQuests} from quests${extra ? `, ${extra > 0 ? '+' : ''}${extra} by staff` : ''}`, d.renown)}
    <label for="points">How much Renown to add or take</label><input id="points" type="number" inputmode="numeric" min="1" max="999" value="1">
    <div class="grid"><button id="more-renown">Add</button><button id="less-renown">Take away</button></div>
    <h3>Quests</h3><p class="dim">Ticking pays no XP, coins or items. Unticking your tick puts them back where they were. Unticking a quest they finished starts it over, without paying its reward again.</p>
    <input id="q" type="search" aria-label="Search quests" placeholder="Search quests">
    <select id="which" aria-label="Which quests to show"><option value="all">All quests</option><option value="done">Complete</option><option value="doing">Started</option><option value="new">Not started</option></select>
    <div id="quests"></div>`;
  const redraw = async () => { if (mine !== screen) return; const q = $<HTMLInputElement>('q').value, w = $<HTMLSelectElement>('which').value, y = scrollY; await quests(mine, id); if (mine !== screen) return; $<HTMLInputElement>('q').value = q; $<HTMLSelectElement>('which').value = w; $<HTMLInputElement>('q').dispatchEvent(new Event('input')); scrollTo(0, y); };
  for (const [bid, sign, ask] of [['more-renown', 1, 'Tap again to add'], ['less-renown', -1, 'Tap again to take it']] as const) {
    twice($<HTMLButtonElement>(bid), ask, async () => {
      const n = Number($<HTMLInputElement>('points').value);
      if (!Number.isInteger(n) || n < 1 || n > 999) return toast('Type a number from 1 to 999.', true);
      const r = await send<{ from: number; to: number }>('/admin/renown', { accountId: id, change: sign * n });
      toast(`Renown ${r.from} → ${r.to}.`);
      await redraw();
    });
  }
  const all = [
    ...(d.story ? [{ id: d.story.id, name: d.story.name, done: d.story.done, state: d.story.done ? 'done' : 'doing', sub: `Main story · ${d.story.done ? 'complete' : `on step ${d.story.step + 1} of ${d.story.of}`}` }] : []),
    ...d.deeds.map((x) => ({ id: x.id, name: x.name, done: x.done, state: x.done ? 'done' : x.started ? 'doing' : 'new', sub: `${x.tier} · ${x.renown} Renown · ${x.done ? (x.byStaff ? 'ticked by staff' : 'complete') : x.started ? `on step ${x.step + 1} of ${x.of}` : 'not started'}` })),
  ];
  const draw = () => {
    const q = $<HTMLInputElement>('q').value.trim().toLowerCase(), which = $<HTMLSelectElement>('which').value;
    const list = all.filter((x) => (which === 'all' || x.state === which) && x.name.toLowerCase().includes(q));
    $('quests').innerHTML = list.map((x) => `<div class="thread quest"><b>${x.done ? '✓ ' : ''}${esc(x.name)}</b><p class="sub">${esc(x.sub)}</p><button data-quest="${x.id}" class="wide">${x.done ? 'Mark not complete' : 'Mark complete'}</button></div>`).join('') || '<p class="dim">None.</p>';
    $('quests').querySelectorAll<HTMLButtonElement>('[data-quest]').forEach((b) => {
      const x = all.find((y) => y.id === b.dataset.quest)!;
      twice(b, `Tap again: ${x.done ? 'not complete' : 'complete'}`, async () => {
        await send('/admin/quests/set', { accountId: id, quest: x.id, done: !x.done });
        toast(`${x.name}: ${x.done ? 'not complete' : 'complete'}.`);
        await redraw();
      });
    });
  };
  $<HTMLInputElement>('q').oninput = draw;
  $<HTMLSelectElement>('which').onchange = draw;
  draw();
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

/* ---------- Chat: what was said lately, and the rules for it ---------- */
interface Said { id: number; at: number; accountId: number; name: string; channel: string; text: string }
interface Chat { lines: Said[]; words: string[]; slowSeconds: number }
const clock = (at: number) => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const saidRows = (list: Said[]) => (list.length
  ? [...list].reverse().map((l) => `<a class="said" href="#player-${l.accountId}"><span class="sub">${clock(l.at)} · ${l.channel === 'global' ? 'everyone' : 'nearby'}</span><b>${esc(l.name)}</b><span>${esc(l.text)}</span></a>`).join('')
  : '<p class="dim">Nothing said in the last 15 minutes.</p>');

async function chat(mine: number) {
  const d = await get<Chat>('/admin/chat');
  if (mine !== screen) return;
  const speeds = [[0, 'Off'], [5, 'One line every 5 seconds'], [10, 'Every 10 seconds'], [30, 'Every 30 seconds'], [60, 'Once a minute']] as const;
  main.innerHTML = `<h1>Chat</h1><p class="dim">The last 15 minutes, newest first. Tap a line to warn, mute or ban whoever said it.</p>
    <h3>Rules</h3><label for="slow">Slow mode (players only)</label><select id="slow">${speeds.map(([n, label]) => `<option value="${n}"${n === d.slowSeconds ? ' selected' : ''}>${label}</option>`).join('')}</select>
    <button id="wordsbtn">Blocked words (${d.words.length})…</button><div id="form" class="form"></div>
    <h3>Said</h3><div id="said">${saidRows(d.lines)}</div>`;
  let words = d.words;
  const save = async (slowSeconds: number) => {
    const r = await send<{ words: string[] }>('/admin/chat/rules', { words, slowSeconds });
    words = r.words;
    $('wordsbtn').textContent = `Blocked words (${words.length})…`;
  };
  const slow = $<HTMLSelectElement>('slow');
  slow.onchange = () => void save(Number(slow.value)).then(() => toast('Saved.'), (e: unknown) => toast(problem(e), true));
  $('wordsbtn').onclick = () => {
    $('form').innerHTML = `<label for="list">One word or phrase on each line</label><textarea id="list" rows="6" autocapitalize="none" spellcheck="false">${esc(words.join('\n'))}</textarea><button id="keep" class="gold">Save</button>`;
    $('keep').onclick = () => {
      const next = $<HTMLTextAreaElement>('list').value.split('\n').map((w) => w.trim()).filter(Boolean);
      if (next.some((w) => w.length < 2 || w.length > 30) || next.length > 200) return toast('Each needs 2 to 30 characters, 200 at most.', true);
      const before = words;
      words = next;
      void save(Number(slow.value)).then(() => { $('form').innerHTML = ''; toast('Saved.'); }, (e: unknown) => { words = before; toast(problem(e), true); });
    };
  };
}
/** New lines arrive while the chat is on screen. */
setInterval(async () => {
  if (document.hidden || !session.access || location.hash !== '#chat' || !document.getElementById('said')) return;
  try {
    const d = await get<Chat>('/admin/chat');
    const el = document.getElementById('said');
    if (el) el.innerHTML = saidRows(d.lines);
  } catch { /* the next one will do */ }
}, 4_000);

/* ---------- Forum threads ---------- */
interface Thread { id: number; title: string; board: string; author: string; locked: boolean; at: string }

async function threads(mine: number) {
  const d = await get<{ threads: Thread[] }>('/admin/threads');
  if (mine !== screen) return;
  main.innerHTML = `<a class="back" href="#more">‹ More</a><h1>Forum threads</h1><p class="dim">The 100 newest. Locked threads take no new replies from players.</p>${d.threads.map((t) => `<div class="thread">
    <a href="/forum#thread-${t.id}" target="_blank" rel="noopener"><b>${esc(t.title)}</b><span class="sub">${esc(`${t.author} · ${when(t.at)}${t.locked ? ' · locked' : ''}`)}</span></a>
    <div class="grid"><button data-lock="${t.id}">${t.locked ? 'Unlock' : 'Lock'}</button><button class="red" data-del="${t.id}">Delete</button></div></div>`).join('') || '<p class="dim">No threads yet.</p>'}`;
  const redraw = async (said: string) => { toast(said); if (mine === screen) await threads(mine); };
  main.querySelectorAll<HTMLButtonElement>('[data-lock]').forEach((b) => {
    const t = d.threads.find((x) => x.id === Number(b.dataset.lock))!;
    b.onclick = () => void send('/admin/threads/lock', { threadId: t.id, locked: !t.locked }).then(() => redraw(t.locked ? 'Unlocked.' : 'Locked.'), (e: unknown) => toast(problem(e), true));
  });
  main.querySelectorAll<HTMLButtonElement>('[data-del]').forEach((b) => twice(b, 'Tap again to delete', async () => { await send(`/admin/forum/threads/${b.dataset.del}/delete`, {}); await redraw('Deleted.'); }));
}

/* ---------- Staff log ---------- */
interface Entry { id: number; at: string; by: string; who: string | null; text: string }

async function staffLog(mine: number) {
  main.innerHTML = '<a class="back" href="#more">‹ More</a><h1>Staff log</h1><div id="entries"></div><button id="older" hidden>Older</button>';
  const page = async (before: number | null) => {
    const d = await get<{ entries: Entry[]; next: number | null }>(`/admin/log${before ? `?before=${before}` : ''}`);
    if (mine !== screen) return;
    $('entries').insertAdjacentHTML('beforeend', d.entries.map((e) => card(e.who ? `${e.who}: ${e.text}` : e.text, `${when(e.at)}, by ${e.by}`)).join('') || (before ? '' : '<p class="dim">Nothing yet.</p>'));
    $('older').hidden = !d.next;
    $('older').onclick = () => void page(d.next).catch((e: unknown) => toast(problem(e), true));
  };
  await page(null);
}

/* ---------- New players: how far each one got ---------- */
interface Newcomer extends Pick<Row, 'accountId' | 'name' | 'online' | 'level' | 'where' | 'lastSeen'> { joined: string; confirmed: string | null; in: string | null; steps: (string | null)[]; left: string | null }
interface Newcomers { steps: string[]; players: Newcomer[] }
let sinceHours = 24;
/** Which players' times are open, kept across a refresh. */
const unfolded = new Set<number>();

const timeOfDay = (ts: string) => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
/** How long one thing took after another. */
const took = (from: string, to: string) => {
  const s = Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 1000));
  return s < 60 ? `${s} sec` : s < 3600 ? `${Math.round(s / 60)} min` : s < 86_400 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : `${Math.round(s / 86_400)} days`;
};
/** The first thing they have not done, as an index into the list the summary is made from. */
function stoppedAt(p: Newcomer, steps: string[]) {
  if (p.left) return { at: -1, text: 'Left the starting yard' };
  if (!p.confirmed) return { at: 0, text: 'Has not confirmed their email' };
  if (!p.in) return { at: 1, text: 'Confirmed, but has not come into the game' };
  // the furthest step finished, so that one lost mark does not send them back to the start
  const next = p.steps.reduce((a, t, i) => (t ? i + 1 : a), 0);
  return next >= steps.length ? { at: steps.length + 2, text: 'Finished the yard, not through the gate' } : { at: next + 2, text: `Step ${next + 1} of ${steps.length}: ${steps[next]}` };
}
/** Every time we have for them, each with how long it took after the one before. */
function timeline(p: Newcomer, steps: string[]) {
  const rows: [string, string | null][] = [['Signed up', p.joined], ['Confirmed email', p.confirmed], ['Came into the game', p.in],
    ...steps.map((s, i): [string, string | null] => [`${i + 1}. ${s}`, p.steps[i] ?? null]), ['Left the yard', p.left]];
  let before: string | null = null;
  return rows.map(([label, at]) => {
    const gap = at && before ? took(before, at) : '';
    if (at) before = at;
    return `<li class="${at ? '' : 'not'}"><span>${esc(label)}</span><span class="t">${at ? esc(timeOfDay(at)) : '—'}${gap ? `<small>+${esc(gap)}</small>` : ''}</span></li>`;
  }).join('');
}

async function newPlayers(mine: number) {
  const d = await get<Newcomers>(`/admin/newplayers?hours=${sinceHours}`);
  if (mine !== screen) return;
  const all = d.players, count = (f: (p: Newcomer) => unknown) => all.filter(f).length;
  const stops = new Map<number, { text: string; names: string[] }>();
  for (const p of all) {
    const s = stoppedAt(p, d.steps);
    if (s.at < 0) continue;
    const row = stops.get(s.at) ?? { text: s.text, names: [] };
    row.names.push(p.name);
    stops.set(s.at, row);
  }
  const worst = [...stops.entries()].sort((a, b) => b[1].names.length - a[1].names.length || a[0] - b[0]).map(([, v]) => v);
  const funnel: [string, number][] = [['Signed up', all.length], ['Confirmed email', count((p) => p.confirmed)], ['Came into the game', count((p) => p.in)],
    ['Finished the yard', count((p) => p.left || p.steps[d.steps.length - 1])], ['Left the yard', count((p) => p.left)]];
  const person = (p: Newcomer) => {
    const s = stoppedAt(p, d.steps);
    const now = p.online ? `Playing now · ${p.where ?? ''}` : p.lastSeen ? `Last seen ${when(p.lastSeen)}` : `Signed up ${when(p.joined)}`;
    return `<details class="new ${s.at < 0 ? 'good' : ''}" data-id="${p.accountId}"${unfolded.has(p.accountId) ? ' open' : ''}><summary><b>${esc(p.name)}</b><span class="sub">${esc(s.text)}</span><span class="sub">${esc(now)}${p.level ? ` · combat level ${p.level}` : ''}</span></summary>
      <ul class="times">${timeline(p, d.steps)}</ul><a class="btn" href="#player-${p.accountId}">Open ${esc(p.name)}</a></details>`;
  };
  main.innerHTML = `<a class="back" href="#more">‹ More</a><h1>New players</h1>
    <label for="since">Who signed up in</label><select id="since">${([[3, 'The last 3 hours'], [24, 'The last day'], [168, 'The last week'], [720, 'The last 30 days']] as const).map(([h, t]) => `<option value="${h}"${h === sinceHours ? ' selected' : ''}>${t}</option>`).join('')}</select>
    <button id="fresh">Refresh</button>
    ${all.length ? `<h3>How far they got</h3><ul class="times funnel">${funnel.map(([t, n]) => `<li><span>${t}</span><span class="t">${n}</span></li>`).join('')}</ul>
    <h3>Where the others are</h3>${worst.length ? worst.map((w) => card(w.text, w.names.join(', '), w.names.length, w.names.length >= 3 ? 'alert' : '')).join('') : '<p class="dim">Everyone has left the yard.</p>'}
    <h3>Each player</h3><p class="dim">Tap a name for their times.</p>${all.map(person).join('')}` : '<p class="dim">No one has signed up in that time.</p>'}`;
  const again = () => void route();
  $<HTMLSelectElement>('since').onchange = (e) => { sinceHours = Number((e.target as HTMLSelectElement).value); again(); };
  $('fresh').onclick = again;
  main.querySelectorAll<HTMLDetailsElement>('details.new').forEach((el) => (el.ontoggle = () => { if (el.open) unfolded.add(Number(el.dataset.id)); else unfolded.delete(Number(el.dataset.id)); }));
}

/* ---------- Today's errands ---------- */
async function errands(mine: number) {
  const d = await get<{ errands: { home: string; item: string; story: string; ai: boolean }[] }>('/admin/errands');
  if (mine !== screen) return;
  main.innerHTML = `<a class="back" href="#more">‹ More</a><h1>Today's day work</h1><p class="dim">The same for every player. New ones at midnight UTC.</p>${d.errands.map((e) => `<div class="thread"><b>${esc(e.item)} for ${esc(e.home)}</b><p>${esc(e.story)}</p><p class="dim">${e.ai ? 'Written by AI' : 'Pre-written'}</p></div>`).join('')}`;
}

/* ---------- World: weather, monsters and events. The owner's alone ---------- */
interface World {
  weather: string; weatherUntil: number; sky: string; skyUntil: number; xpUntil: number; dropsUntil: number; fair: string; fairOpen: boolean; motd: string; summoned: number; revel: string;
  ember: { isActive: boolean; currentPhase: 'off' | 'waiting' | 'active' } | null;
  booked: { id: number; at: number; action: Record<string, unknown> & { do: string }; say?: string }[];
  places: string[]; monsters: { key: string; name: string; level: number }[]; online: { id: number; name: string }[];
}
const WEATHER: [string, string][] = [['clear', 'Clear'], ['rain', 'Rain'], ['storm', 'Storm'], ['fog', 'Fog'], ['snow', 'Snow'], ['bloodmoon', 'Blood moon']];
const DURATIONS: [number, string][] = [[10, '10 minutes'], [30, '30 minutes'], [60, '1 hour'], [180, '3 hours'], [1440, '24 hours']];
const options = (list: readonly (readonly [string | number, string])[], chosen?: string | number) => list.map(([v, label]) => `<option value="${esc(v)}"${v === chosen ? ' selected' : ''}>${esc(label)}</option>`).join('');

async function world(mine: number) {
  const d = await get<World>('/admin/world');
  if (mine !== screen) return;
  const name = (key: string) => d.monsters.find((m) => m.key === key)?.name ?? key;
  const describe = (a: World['booked'][number]['action']) => {
    if (a.do === 'weather') return `Weather: ${WEATHER.find(([k]) => k === a.kind)?.[1]} for ${a.minutes} min`;
    if (a.do === 'sky') return `${a.kind === 'day' ? 'Day' : a.kind === 'night' ? 'Night' : 'Normal sky'} for ${a.minutes} min`;
    if (a.do === 'boost') return `Double ${a.kind === 'xp' ? 'XP' : 'drops'} for ${a.minutes} min`;
    if (a.do === 'spawn') return `${a.count} × ${name(String(a.monster))} in ${a.place}`;
    if (a.do === 'revel') return 'Revel Hall party';
    if (a.do === 'ember') return `Ember Hour ${a.on ? 'on' : 'off'}`;
    if (a.do === 'fair') return `Fair: ${a.mode}`;
    return a.do === 'say' ? `Announce: ${a.text}` : 'Clear summoned monsters';
  };
  const until = (t: number) => (t ? `until ${when(new Date(t).toISOString())}` : '');
  const now = [d.weather !== 'clear' ? `${WEATHER.find(([k]) => k === d.weather)?.[1]} ${until(d.weatherUntil)}` : '', d.sky !== 'auto' ? `${d.sky === 'day' ? 'Day' : 'Night'} held ${until(d.skyUntil)}` : '', d.xpUntil ? `Double XP ${until(d.xpUntil)}` : '', d.dropsUntil ? `Double drops ${until(d.dropsUntil)}` : '', d.summoned ? `${d.summoned} summoned monsters about` : '', d.revel !== 'idle' ? 'Revel party under way' : ''].filter(Boolean);
  main.innerHTML = `<h1>World</h1><h3>Happening now</h3>${now.length ? now.map((t) => card(t, '')).join('') : '<p class="dim">Nothing switched on. The world is as normal.</p>'}
    <h3>When</h3><label for="at">Leave empty to do it now, or pick a time to book it</label><input id="at" type="datetime-local">
    <label for="tell">Announce it with (optional)</label><input id="tell" maxlength="200" placeholder="e.g. The hearths gutter.">
    <label for="long">How long it lasts</label><select id="long">${options(DURATIONS, 30)}</select>
    <h3>Weather</h3><div class="grid three">${WEATHER.map(([k, label]) => `<button data-weather="${k}"${k === d.weather ? ' class="gold"' : ''}>${label}</button>`).join('')}</div>
    <h3>Sky</h3><div class="grid three">${[['day', 'Day'], ['night', 'Night'], ['auto', 'Normal']].map(([k, label]) => `<button data-sky="${k}"${k === d.sky ? ' class="gold"' : ''}>${label}</button>`).join('')}</div>
    <h3>Bonuses</h3><div class="grid"><button data-boost="xp">${d.xpUntil ? 'Stop double XP' : 'Double XP'}</button><button data-boost="drops">${d.dropsUntil ? 'Stop double drops' : 'Double drops'}</button></div>
    ${d.ember ? `<h3>The Ember Hour</h3><p class="dim">${d.ember.currentPhase === 'off' ? 'Switched off.' : d.ember.isActive ? 'Running now, until 8pm UK time.' : 'On. It runs from 4pm to 8pm UK time every day.'}</p><div class="grid"><button id="ember">${d.ember.currentPhase === 'off' ? 'Switch it on' : 'Switch it off'}</button></div>` : ''}
    <h3>Monsters</h3><label for="monster">Which</label><select id="monster">${options(d.monsters.map((m) => [m.key, `${m.name} (level ${m.level})`] as const))}</select>
    <label for="place">Where</label><select id="place">${options([...d.places.map((p) => [p, `In ${p}`] as const), ['me', 'Where I am standing'], ...d.online.map((p) => [`p${p.id}`, `Beside ${p.name}`] as const)])}</select>
    <label for="count">How many (up to 20)</label><input id="count" type="number" inputmode="numeric" min="1" max="20" value="3">
    <label class="tick"><input id="drops" type="checkbox"> They drop loot</label><label class="tick"><input id="hostile" type="checkbox"> They attack players on sight</label>
    <p class="dim">They leave after the time above, one hour at most.</p>
    <div class="grid"><button id="spawn" class="red">Summon</button><button id="clear">Remove all</button></div>
    <h3>Events</h3><div class="grid"><button id="revel">Start Revel party</button><button id="shout">Announce only</button></div>
    <label for="fair">Christmas fair (now ${d.fairOpen ? 'open' : 'shut'})</label><select id="fair">${options([['dates', 'Follows its dates'], ['open', 'Open'], ['shut', 'Shut']], d.fair)}</select>
    <h3>Booked</h3>${d.booked.map((b) => card(describe(b.action), when(new Date(b.at).toISOString())) + `<button class="undo" data-cancel="${b.id}">Cancel this</button>`).join('') || '<p class="dim">Nothing booked.</p>'}
    <h3>Login message</h3><label for="motd">Every player sees this when they sign in. Empty for none.</label><textarea id="motd" rows="2" maxlength="200">${esc(d.motd)}</textarea><button id="keepmotd">Save message</button>`;

  const value = (id: string) => $<HTMLInputElement>(id).value;
  const minutes = () => Number(value('long'));
  const go = async (action: Record<string, unknown>) => {
    const at = value('at') ? new Date(value('at')).getTime() : undefined;
    const r = await send<{ done: string }>('/admin/world', { action, say: value('tell').trim() || undefined, at });
    toast(r.done);
    if (mine === screen) { const y = scrollY; await world(mine); scrollTo(0, y); }
  };
  const tap = (el: HTMLButtonElement, action: () => Record<string, unknown> | null) => twice(el, 'Tap again', async () => { const a = action(); if (a) await go(a); });
  main.querySelectorAll<HTMLButtonElement>('[data-weather]').forEach((b) => tap(b, () => ({ do: 'weather', kind: b.dataset.weather, minutes: minutes() })));
  main.querySelectorAll<HTMLButtonElement>('[data-sky]').forEach((b) => tap(b, () => ({ do: 'sky', kind: b.dataset.sky, minutes: minutes() })));
  main.querySelectorAll<HTMLButtonElement>('[data-boost]').forEach((b) => tap(b, () => ({ do: 'boost', kind: b.dataset.boost, minutes: b.textContent!.startsWith('Stop') || (b.dataset.boost === 'xp' ? d.xpUntil : d.dropsUntil) ? 0 : minutes() })));
  tap($<HTMLButtonElement>('spawn'), () => {
    const count = Number(value('count')), place = value('place');
    if (!Number.isInteger(count) || count < 1 || count > 20) { toast('Pick 1 to 20.', true); return null; }
    return { do: 'spawn', monster: value('monster'), count, minutes: Math.min(60, minutes()), drops: $<HTMLInputElement>('drops').checked, hostile: $<HTMLInputElement>('hostile').checked, place: /^p\d+$/.test(place) ? Number(place.slice(1)) : place };
  });
  tap($<HTMLButtonElement>('clear'), () => ({ do: 'clear' }));
  if (d.ember) tap($<HTMLButtonElement>('ember'), () => ({ do: 'ember', on: d.ember!.currentPhase === 'off' }));
  tap($<HTMLButtonElement>('revel'), () => ({ do: 'revel' }));
  tap($<HTMLButtonElement>('shout'), () => {
    const text = value('tell').trim();
    if (!text) { toast('Type the announcement in "Announce it with" first.', true); return null; }
    $<HTMLInputElement>('tell').value = '';
    return { do: 'say', text };
  });
  $<HTMLSelectElement>('fair').onchange = () => void go({ do: 'fair', mode: value('fair') }).catch((e: unknown) => toast(problem(e), true));
  main.querySelectorAll<HTMLButtonElement>('[data-cancel]').forEach((b) => twice(b, 'Tap again to cancel it', async () => { await send('/admin/world/cancel', { id: Number(b.dataset.cancel) }); toast('Cancelled.'); if (mine === screen) await world(mine); }));
  $('keepmotd').onclick = () => void send('/admin/world/login-message', { text: $<HTMLTextAreaElement>('motd').value }).then(() => toast('Saved.'), (e: unknown) => toast(problem(e), true));
}

/* ---------- More ---------- */
function more() {
  main.innerHTML = `<h1>More</h1><p class="sub">Signed in as ${esc(session.name)} (${esc(role)}).</p>
    <h3>The world</h3>${card('Today\'s day work', 'Read what players are told', '›', '', '#errands')}
    <h3>Moderate</h3>${card('Forum threads', 'Lock or delete', '›', '', '#threads')}${role === 'admin' ? card('Staff log', 'Everything staff have done', '›', '', '#log') : ''}
    ${role === 'admin' ? `<h3>Testing</h3>${card('New players', 'Where each one got to, and when', '›', '', '#newplayers')}` : ''}
    ${host ? '' : `<h3>Go to</h3>${card('Play the game', 'This page is also in the game, in the Settings tab', '›', '', '/play')}${card('Forum', 'Read, post and report', '›', '', '/forum')}${card('Server status', 'What players see', '›', '', '/status')}
    <h3>On your phone</h3><p class="dim">Use your browser's "Add to Home Screen" to open this page like an app.</p>
    <h3>Account</h3><button id="out">Log out</button>`}`;
  const out = document.getElementById('out');
  if (out) out.onclick = () => void signOut();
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
    $('worldtab').hidden = role !== 'admin';
    const at = tab === 'player' || tab === 'things' || tab === 'quests' || tab === 'history' || tab === 'restore' ? 'players' : tab;
    const lit = at === 'threads' || at === 'log' || at === 'errands' || at === 'newplayers' ? 'more' : at;
    document.querySelectorAll('#tabs a').forEach((a) => (a.getAttribute('href') === `#${lit}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    if (at !== 'players') main.className = '';
    if (tab === 'things' && role === 'admin') { main.className = ''; await bags(mine, Number(id ?? 0)); }
    else if (tab === 'quests' && role === 'admin') { main.className = ''; await quests(mine, Number(id ?? 0)); }
    else if (tab === 'history' && role === 'admin') { main.className = ''; await history(mine, Number(id ?? 0)); }
    else if (tab === 'restore' && role === 'admin') { main.className = ''; await restore(mine, Number(id ?? 0)); }
    else if (at === 'players') await players(mine, Number(id ?? 0));
    else if (at === 'chat') await chat(mine);
    else if (at === 'world' && role === 'admin') await world(mine);
    else if (at === 'reports') showReports();
    else if (at === 'threads') await threads(mine);
    else if (at === 'log') await staffLog(mine);
    else if (at === 'errands') await errands(mine);
    else if (tab === 'newplayers' && role === 'admin') await newPlayers(mine);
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
if (host) addEventListener('keydown', (e) => { if (e.key === 'Escape') host?.close(); });
void ready.then(route);
