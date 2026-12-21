// Hollowmere landing page: server status, live highscores and the forum.
// The forum uses the game account — the same /auth login and access token
// as the game client — so players post under their character name.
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
    el.innerHTML = `<form id="flogin"><input class="ftext" id="femail" type="email" placeholder="Game account email" autocomplete="email" required><input class="ftext" id="fpass" type="password" placeholder="Password" autocomplete="current-password" required><button class="sel" type="submit">Log in to post</button><span class="fnote" id="fnote2"></span></form>`;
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
async function fpost(path: string, body: unknown) {
  const r = await fetch(base + '/forum' + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(access ? { authorization: `Bearer ${access}` } : {}) }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({})) as { message?: string };
  if (!r.ok) throw new Error(d.message ?? 'Forum request failed');
  return d as never;
}
const postBox = (label: string) => access
  ? `<textarea class="ftext" id="ftext" maxlength="2000" placeholder="Write as ${esc(myName)}…"></textarea><div style="display:flex;gap:8px;align-items:center"><button class="sel" id="fpost">${label}</button><span class="fnote" id="fnote"></span></div>`
  : `<p class="fnote">You are reading as a guest — log in above with your game account to post.</p>`;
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
    const d = await fget('/threads?board=' + encodeURIComponent(board.id)) as { threads: { id: number; title: string; author: string; posts: number; lastAt: string }[] };
    const canStart = !board.staffPost || myRole === 'admin' || myRole === 'moderator';
    b.innerHTML = `<div class="fhead"><h3>${esc(board.name)}</h3><button id="fback">← All boards</button></div>`
      + (access && canStart ? `<input class="ftext" id="ftitle2" maxlength="80" placeholder="New thread title…" style="width:100%">${postBox('Start thread')}` : board.staffPost ? '<p class="fnote">Announcements are posted by the Hollowmere team. You can still reply to them.</p>' : postBox('Start thread'))
      + (d.threads.length ? d.threads.map((t) => `<button class="frow" data-t="${t.id}"><span class="ft">${esc(t.title)}</span><span class="fm">by ${esc(t.author)} · ${t.posts} post${t.posts === 1 ? '' : 's'} · last ${fwhen(t.lastAt)}</span></button>`).join('') : '<p class="fnote">No threads yet. Start the first one.</p>');
    $('fback').onclick = () => forumBoards();
    b.querySelectorAll('[data-t]').forEach((el) => { (el as HTMLElement).onclick = () => forumThread(Number((el as HTMLElement).dataset.t), board); });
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
async function forumThread(id: number, board: Board) {
  const b = $('fbody');
  b.innerHTML = '<p class="mut">Loading…</p>';
  try {
    const d = await fget('/threads/' + id) as { thread: { title: string }; posts: { author: string; body: string; at: string }[] };
    b.innerHTML = `<div class="fhead"><h3>${esc(d.thread.title)}</h3><button id="fback">← ${esc(board.name)}</button></div>`
      + d.posts.map((p) => `<div class="fpost"><div class="fh"><b>${esc(p.author)}</b><span>${fwhen(p.at)}</span></div><p>${esc(p.body)}</p></div>`).join('')
      + postBox('Reply');
    $('fback').onclick = () => forumThreads(board);
    const pb = $('fpost');
    if (pb) pb.onclick = async () => {
      const note = $('fnote');
      try { await fpost(`/threads/${id}/posts`, { body: ($('ftext') as HTMLTextAreaElement).value }); forumThread(id, board); }
      catch (e) { note.textContent = (e as Error).message; note.classList.add('bad'); }
    };
  } catch (e) { b.innerHTML = `<p class="fnote bad">${esc((e as Error).message)}</p>`; }
}
forumBoards();
