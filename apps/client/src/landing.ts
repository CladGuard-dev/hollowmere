// Wyrdmere landing page: server status, live highscores and the forum.
// The forum uses the game account — the same /auth login and access token
// as the game client — so players post under their character name.
import { openReport } from './report-ui.js';
const base = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_SERVER_URL ?? '';
const $ = (i: string) => document.getElementById(i)!;
const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const fwhen = (ts: string) => { const d = new Date(ts); return d.toLocaleDateString([], { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };

/* server status */
fetch(base + '/healthz').then((r) => r.json()).then((d) => {
  $('srv').innerHTML = `Server status: <b class="${d.ok ? 'on' : ''}">${d.ok ? 'Online' : 'Offline'}</b>${d.online ? ` · ${d.online} playing now` : ''}`;
}).catch(() => { $('srv').textContent = 'Server status: unknown'; });

/* install prompt */
let installEvt: { prompt: () => void } | null = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e as never; ($('install') as HTMLButtonElement).hidden = false; });
$('install').onclick = () => { if (installEvt) { installEvt.prompt(); installEvt = null; ($('install') as HTMLButtonElement).hidden = true; } };

/* highscores */
(async () => {
  try {
    const d = await (await fetch(base + '/highscores')).json() as { overall: { name: string; level: number }[]; skills: { id: string; name: string; top: { name: string; level: number }[] }[] };
    const card = (name: string, rows: { name: string; level: number }[]) =>
      `<div class="hscard"><h3>${esc(name)}</h3>${rows.length ? rows.map((r, i) => `<div><span>${i + 1}. ${esc(r.name)}</span><b>${r.level}</b></div>`).join('') : '<div><span class="mut">No scores yet</span></div>'}</div>`;
    $('hs').innerHTML = `<div class="hsgrid">${card('Overall', d.overall)}${d.skills.map((s) => card(s.name, s.top)).join('')}</div>`;
  } catch { $('hs').innerHTML = '<p class="mut">Could not load the highscores just now.</p>'; }
})();

/* session */
let access: string | null = null;
let myName = '';
let myRole = 'player';
function jwtClaims(t: string) {
  try {
    const part = t.split('.')[1];
    if (!part) return { name: '', role: 'player' };
    const p = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) as { name?: string; role?: string };
    return { name: String(p.name ?? ''), role: String(p.role ?? 'player') };
  } catch { return { name: '', role: 'player' }; }
}
function setSession(t: string | null) {
  access = t;
  if (t) { const c = jwtClaims(t); myName = c.name; myRole = c.role; } else { myName = ''; myRole = 'player'; }
  renderUser();
}
function renderUser() {
  const el = $('fuser');
  if (access) {
    el.innerHTML = `<p class="fnote">Posting as <b style="color:var(--teal)">${esc(myName)}</b> · <button class="lnk" id="flogout">Log out</button></p>`;
    $('flogout').onclick = async () => { await fetch(base + '/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {}); setSession(null); forumBoards(); };
  } else {
    el.innerHTML = `<form id="flogin"><input class="ftext" id="femail" type="email" aria-label="Game account email" placeholder="Game account email" autocomplete="email" required><input class="ftext" id="fpass" type="password" aria-label="Password" placeholder="Password" autocomplete="current-password" required><button class="sel" type="submit">Log in to post</button><span class="fnote" id="fnote2" role="status"></span></form>`;
    ($('flogin') as HTMLFormElement).onsubmit = async (e) => {
      e.preventDefault();
      const note = $('fnote2');
      try {
        const r = await fetch(base + '/auth/login', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: ($('femail') as HTMLInputElement).value, password: ($('fpass') as HTMLInputElement).value }) });
        const d = await r.json().catch(() => ({})) as { accessToken?: string; message?: string };
        if (!r.ok || !d.accessToken) throw new Error(d.message ?? 'Login failed');
        setSession(d.accessToken);
        forumBoards();
      } catch (err) { note.textContent = (err as Error).message; note.classList.add('bad'); }
    };
  }
}
(async () => {
  try {
    const r = await fetch(base + '/auth/refresh', { method: 'POST', credentials: 'include' });
    if (r.ok) { const d = await r.json() as { accessToken?: string }; if (d.accessToken) { setSession(d.accessToken); return; } }
  } catch { /* stay a guest */ }
  setSession(null);
})();

/* forum */
async function fget(path: string) {
  const r = await fetch(base + '/forum' + path);
  const d = await r.json().catch(() => ({})) as { message?: string };
  if (!r.ok) throw new Error(d.message ?? 'Forum request failed');
  return d as never;
}
/** Reports a post from the website, renewing the short-lived token once if it has run out. */
async function freport(post: number, body: unknown) {
  try { return await fpost(`/posts/${post}/report`, body); }
  catch (e) {
    if ((e as { status?: number }).status !== 401) throw e;
    const r = await fetch(base + '/auth/refresh', { method: 'POST', credentials: 'include' });
    const d = await r.json().catch(() => ({})) as { accessToken?: string };
    if (!d.accessToken) throw e;
    access = d.accessToken;
    return await fpost(`/posts/${post}/report`, body);
  }
}
async function fpost(path: string, body: unknown) {
  const r = await fetch(base + '/forum' + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(access ? { authorization: `Bearer ${access}` } : {}) }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({})) as { message?: string };
  if (!r.ok) throw Object.assign(new Error(d.message ?? 'Forum request failed'), { status: r.status });
  return d as never;
}
const postBox = (label: string) => access
  ? `<textarea class="ftext" id="ftext" aria-label="Your post" maxlength="2000" placeholder="Write as ${esc(myName)}…"></textarea><div style="display:flex;gap:8px;align-items:center"><button class="sel" id="fpost">${label}</button><span class="fnote" id="fnote" role="status"></span></div>`
  : `<p class="fnote">You are reading as a guest — log in above with your game account to post.</p>`;
/* Long lists come a screenful at a time. A server that pages says `more`; one that
   does not sends the whole (capped) list, which is then revealed from memory. */
const THREADS_PAGE = 15;
const POSTS_PAGE = 20;
function showMore<T>(list: HTMLElement, rows: T[], more: boolean, size: number, row: (x: T) => string, next: (last: T) => Promise<{ rows: T[]; more?: boolean }>, all = false) {
  const btn = document.createElement('button');
  let shown = 0;
  const show = (n: number) => {
    list.insertAdjacentHTML('beforeend', rows.slice(shown, shown + n).map(row).join(''));
    shown = Math.min(rows.length, shown + n);
    btn.textContent = 'Show more';
    btn.hidden = shown >= rows.length && !more;
  };
  btn.onclick = async () => {
    btn.disabled = true;
    try {
      if (more && rows.length - shown < size) {
        const p = await next(rows[rows.length - 1]!);
        rows.push(...p.rows);
        more = !!p.more && p.rows.length > 0;
      }
      show(size);
    } catch { btn.textContent = 'Could not load more. Try again'; }
    btn.disabled = false;
  };
  list.after(btn);
  show(all ? rows.length : size);
}
const stack = 'display:flex;flex-direction:column;gap:7px';
type Thread = { id: number; title: string; author: string; posts: number; lastAt: string };
type Post = { id: number; author: string; body: string; at: string };
type Board = { id: string; name: string; desc: string; staffPost?: boolean; threads: number; latest: { title: string; authorName: string } | null };
async function forumBoards() {
  const b = $('fbody');
  b.innerHTML = '<p class="mut">Loading…</p>';
  try {
    const d = await fget('/boards') as { boards: Board[] };
    b.innerHTML = d.boards.map((x) => `<button class="frow" data-b="${x.id}"><span class="ft">${esc(x.name)}</span><span>${esc(x.desc)}</span><span class="fm">${x.threads} thread${x.threads === 1 ? '' : 's'}${x.latest ? ` · latest “${esc(x.latest.title)}” by ${esc(x.latest.authorName)}` : ''}</span></button>`).join('');
    b.querySelectorAll('[data-b]').forEach((el) => { (el as HTMLElement).onclick = () => forumThreads(d.boards.find((x) => x.id === (el as HTMLElement).dataset.b)!); });
  } catch (e) { b.innerHTML = `<p class="fnote bad">${esc((e as Error).message)}</p>`; }
}
async function forumThreads(board: Board) {
  const b = $('fbody');
  b.innerHTML = '<p class="mut">Loading…</p>';
  try {
    const url = `/threads?board=${encodeURIComponent(board.id)}&limit=${THREADS_PAGE}`;
    const d = await fget(url) as { threads: Thread[]; more?: boolean };
    const canStart = !board.staffPost || myRole === 'admin' || myRole === 'moderator';
    b.innerHTML = `<div class="fhead"><h3>${esc(board.name)}</h3><button id="fback">← All boards</button></div>`
      + (access && canStart ? `<input class="ftext" id="ftitle2" aria-label="New thread title" maxlength="80" placeholder="New thread title…" style="width:100%">${postBox('Start thread')}` : board.staffPost ? '<p class="fnote">Announcements are posted by the Wyrdmere team. You can still reply to them.</p>' : postBox('Start thread'))
      + (d.threads.length ? `<div id="flist" style="${stack}"></div>` : '<p class="fnote">No threads yet. Start the first one.</p>');
    $('fback').onclick = () => forumBoards();
    if (d.threads.length) {
      const list = $('flist');
      list.onclick = (e) => { const el = (e.target as HTMLElement).closest<HTMLElement>('[data-t]'); if (el) forumThread(Number(el.dataset.t), board); };
      showMore(list, d.threads, !!d.more, THREADS_PAGE,
        (t) => `<button class="frow" data-t="${t.id}"><span class="ft">${esc(t.title)}</span><span class="fm">by ${esc(t.author)} · ${t.posts} post${t.posts === 1 ? '' : 's'} · last ${fwhen(t.lastAt)}</span></button>`,
        async (last) => { const p = await fget(`${url}&before=${last.id}`) as { threads: Thread[]; more?: boolean }; return { rows: p.threads, more: p.more }; });
    }
    const pb = $('fpost');
    if (pb) pb.onclick = async () => {
      const note = $('fnote');
      try {
        const r = await fpost('/threads', { board: board.id, title: ($('ftitle2') as HTMLInputElement).value, body: ($('ftext') as HTMLTextAreaElement).value }) as { id: number };
        forumThread(r.id, board);
      } catch (e) { note.textContent = (e as Error).message; note.classList.add('bad'); }
    };
  } catch (e) { b.innerHTML = `<p class="fnote bad">${esc((e as Error).message)}</p>`; }
}
/** `toEnd` follows every page, so that a reply just posted is on screen. */
async function forumThread(id: number, board: Board, toEnd = false) {
  const b = $('fbody');
  b.innerHTML = '<p class="mut">Loading…</p>';
  try {
    type Page = { thread: { title: string }; posts: Post[]; more?: boolean };
    const url = `/threads/${id}?limit=${toEnd ? 200 : POSTS_PAGE}`;
    const after = async (last: Post) => { const p = await fget(`${url}&after=${last.id}`) as Page; return { rows: p.posts, more: p.more }; };
    const d = await fget(url) as Page;
    while (toEnd && d.more && d.posts.length) {
      const p = await after(d.posts[d.posts.length - 1]!);
      d.posts.push(...p.rows);
      d.more = !!p.more && p.rows.length > 0;
    }
    b.innerHTML = `<div class="fhead"><h3>${esc(d.thread.title)}</h3><button id="fback">← ${esc(board.name)}</button></div>`
      + `<div id="flist" style="${stack}"></div>`
      + postBox('Reply');
    showMore($('flist'), d.posts, !!d.more, POSTS_PAGE,
      (p) => `<div class="fpost"><div class="fh"><b>${esc(p.author)}</b><span>${fwhen(p.at)}</span></div><p>${esc(p.body)}</p>${access && p.author.toLowerCase() !== myName.toLowerCase() ? `<div class="fa"><button type="button" class="freport" data-report="${p.id}" data-by="${esc(p.author)}" aria-label="Report this post by ${esc(p.author)}">Report</button></div>` : ''}</div>`,
      after, toEnd);
    $('flist').onclick = (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-report]');
      if (el) openReport({ title: `Report a post by ${el.dataset.by}`, send: (body) => freport(Number(el.dataset.report), body) });
    };
    if (toEnd) $('flist').lastElementChild?.scrollIntoView({ block: 'nearest' });
    $('fback').onclick = () => forumThreads(board);
    const pb = $('fpost');
    if (pb) pb.onclick = async () => {
      const note = $('fnote');
      try { await fpost(`/threads/${id}/posts`, { body: ($('ftext') as HTMLTextAreaElement).value }); forumThread(id, board, true); }
      catch (e) { note.textContent = (e as Error).message; note.classList.add('bad'); }
    };
  } catch (e) { b.innerHTML = `<p class="fnote bad">${esc((e as Error).message)}</p>`; }
}
forumBoards();
