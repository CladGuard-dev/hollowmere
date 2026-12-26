// My account, once signed in: the character, email, password, devices and data. The server's side is
// apps/server/src/account, and it decides everything; this only shows it and asks.
import { $, api, logOut, problem, session, setSession, when } from './api.js';

interface Overview {
  email: string; name: string; role: string; joined: string;
  character: { name: string; mode: string; lastSaved: string; totalLevel: number; best: { skill: string; level: number }[] } | null;
  sessions: { id: string; device: string; ip: string | null; since: string; lastUsed: string; current: boolean }[];
}

const RANK: Record<string, string> = { player: 'Adventurer', moderator: 'Moderator', admin: 'Administrator' };
const MODE: Record<string, string> = { wayfarer: 'Wayfarer', lone_hearth: 'Lone Hearth', emberbound: 'Emberbound' };
const field = (id: string) => $<HTMLInputElement>(id);
const day = (ts: string) => new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};

function say(at: HTMLElement, text: string, kind: 'bad' | 'good' | '' = 'bad') {
  const n = at.matches('.note') ? at : at.querySelector<HTMLElement>('.note')!;
  n.classList.remove('bad', 'good');
  if (kind) n.classList.add(kind);
  n.textContent = text;
}

/** One press at a time, saying what the server said if it refused. */
async function once(button: HTMLButtonElement, at: HTMLElement, run: () => Promise<void>) {
  if (button.disabled) return;
  button.disabled = true;
  say(at, 'One moment…', '');
  try { await run(); }
  catch (err) { say(at, problem(err)); }
  button.disabled = false;
}
function form(id: string, run: (f: HTMLFormElement) => Promise<void>) {
  const f = $<HTMLFormElement>(id);
  f.onsubmit = (e) => { e.preventDefault(); void once(f.querySelector<HTMLButtonElement>('[type=submit]')!, f, () => run(f)); };
}

/** Empties every box that held a password or an address, and forgets who was shown. */
function clear() {
  document.querySelectorAll<HTMLInputElement>('#member input').forEach((i) => { i.value = ''; });
  for (const id of ['myname', 'd-mail', 'd-role', 'd-mode', 'd-total', 'd-joined', 'd-seen']) $(id).textContent = '';
  $('d-best').replaceChildren(); $('devices').replaceChildren();
  document.querySelectorAll<HTMLElement>('#member .note').forEach((n) => { n.textContent = ''; });
}

let shownFor = '';
async function load() {
  if (!session.access) { shownFor = ''; clear(); return; }
  if (shownFor !== session.name) clear();
  shownFor = session.name;
  $('myname').textContent = session.name;
  $('d-role').textContent = RANK[session.role] ?? session.role;
  try {
    const me = await api<Overview>('GET', '/auth/account');
    say($('loadnote'), '', '');
    $('myname').textContent = me.character?.name ?? me.name;
    $('d-mail').textContent = me.email; field('p-user').value = me.email;
    $('d-mode').textContent = me.character ? MODE[me.character.mode] ?? me.character.mode : 'No character';
    $('d-total').textContent = String(me.character?.totalLevel ?? 0);
    $('d-joined').textContent = day(me.joined);
    $('d-seen').textContent = me.character ? when(me.character.lastSaved) : 'Never';
    $('d-best').replaceChildren(...(me.character?.best ?? []).map((s) => el('li', {}, el('span', { textContent: s.skill }), el('b', { textContent: String(s.level) }))));
    devices(me.sessions);
  } catch (err) {
    say($('loadnote'), problem(err));
  }
}

function devices(list: Overview['sessions']) {
  $('devices').replaceChildren(...list.map((s) => {
    const about = el('div', {}, el('b', { textContent: s.device }), el('span', { className: 'dim', textContent: `Last used ${when(s.lastUsed)} · signed in ${when(s.since)}${s.ip ? ` · ${s.ip}` : ''}` }));
    if (s.current) return el('li', {}, about, el('span', { className: 'here', textContent: 'This device' }));
    const out = el('button', { type: 'button', className: 'btn small', textContent: 'Sign out' });
    out.onclick = () => void end(out, { id: s.id }, 'That device is signed out.');
    return el('li', {}, about, out);
  }));
  $('end-others').hidden = list.filter((s) => !s.current).length === 0;
}

function end(button: HTMLButtonElement, which: { id: string } | { all: 'others' | 'everywhere' }, done: string) {
  return once(button, $('devnote'), async () => {
    const r = await api<{ accessToken: string | null }>('POST', '/auth/account/sessions/end', which);
    say($('devnote'), done, 'good');
    if (r.accessToken) setSession(r.accessToken);
    else { setSession(null); location.hash = 'signin'; }
  });
}

/* ----- links that arrived by email: /account#email=… and /account#delete=… ----- */
const asked = () => /^#(email|delete)=([\w.-]+)$/.exec(location.hash);
const ASK = {
  email: { title: 'Confirm your new email', text: 'Press the button to move your Wyrdmere account to the address this link was sent to.', go: 'Use this email', path: '/auth/account/confirm-email' },
  delete: { title: 'Delete your account', text: 'This removes your character, everything it owns and your email address. It cannot be undone.', go: 'Delete for good', path: '/auth/account/confirm-delete' },
} as const;
let showing = '';
function confirming() {
  const m = asked();
  if (!m) { showing = ''; return false; }
  if (showing === m[0]) return true;
  showing = m[0];
  const a = ASK[m[1] as keyof typeof ASK];
  $('confirmtitle').textContent = a.title; $('confirmtext').textContent = a.text;
  const go = $<HTMLButtonElement>('confirmgo');
  go.textContent = a.go; go.hidden = false; go.disabled = false;
  go.classList.toggle('gold', m[1] === 'email');
  say($('confirm'), '', '');
  go.onclick = () => void once(go, $('confirm'), async () => {
    const r = await api<{ message: string }>('POST', a.path, { token: m[2] });
    say($('confirm'), r.message, 'good');
    go.hidden = true;
    if (m[1] === 'delete') { await logOut(); $('confirmback').textContent = 'Close'; } else await load();
  });
  return true;
}

function start(changed: () => void) {
  form('f-email', async (f) => {
    const r = await api<{ message: string }>('POST', '/auth/account/email', { email: field('em-new').value, password: field('em-pass').value });
    f.reset();
    say(f, r.message, 'good');
  });
  form('f-pass', async (f) => {
    if (field('p-new').value !== field('p-new2').value) return say(f, 'The two new passwords are not the same.');
    const r = await api<{ accessToken: string; message: string }>('POST', '/auth/account/password', { current: field('p-old').value, password: field('p-new').value });
    for (const id of ['p-old', 'p-new', 'p-new2']) field(id).value = '';
    setSession(r.accessToken);
    say(f, r.message, 'good');
  });
  $('forgot-mine').onclick = () => {
    const b = $<HTMLButtonElement>('forgot-mine');
    void once(b, $('f-pass'), async () => say($('f-pass'), (await api<{ message: string }>('POST', '/auth/request-reset', { email: field('p-user').value })).message, 'good'));
  };
  form('f-export', async (f) => {
    const data = await api<unknown>('POST', '/auth/account/export', { password: field('x-pass').value });
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = el('a', { href: url, download: 'wyrdmere-my-data.json' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    f.reset();
    say(f, 'Your file is downloading.', 'good');
  });
  form('f-delete', async (f) => {
    const r = await api<{ message: string }>('POST', '/auth/account/delete', { password: field('k-pass').value });
    f.reset();
    say(f, r.message, 'good');
  });
  $('end-others').onclick = () => void end($<HTMLButtonElement>('end-others'), { all: 'others' }, 'Your other devices are signed out.');
  $('end-all').onclick = () => void end($<HTMLButtonElement>('end-all'), { all: 'everywhere' }, 'Signed out everywhere.');
  addEventListener('hashchange', changed);
}

export const account = { start, load, confirming };
