// The forum. It uses the game account, so people post under their character name.
// Every view has an address (#board-general, #thread-12), so links can be shared and Back works.
import './shell.js';
import { badgeHTML } from '@hollowmere/shared/badges';
import { closeReport, openReport } from '../report-ui.js';
import { $, api, esc, logOut, onSession, problem, ready, session, setSession, when } from './api.js';

type Board = { id: string; name: string; desc: string; staffPost?: boolean; threads: number; latest: { id: number; title: string; authorName: string; staff?: string } | null };
type Thread = { id: number; title: string; author: string; staff?: string; posts: number; lastAt: string };
type Post = { id: number; author: string; staff?: string; body: string; at: string };
type ThreadPage = { thread: { title: string; board: string }; posts: Post[]; more?: boolean };

const get = <T>(path: string) => api<T>('GET', '/forum' + path);
const post = <T>(path: string, body: unknown) => api<T>('POST', '/forum' + path, body);
const boards = () => get<{ boards: Board[] }>('/boards').then((d) => d.boards);
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
/* half-written posts stay put while you look around (in memory only) */
const drafts = new Map<string, string>();

/* ---------- who is posting ---------- */
function renderUser() {
  const el = $('fuser');
  if (session.access) {
    el.innerHTML = `<p>Posting as <a href="/account"><b>${esc(session.name)}</b></a></p><button type="button" class="btn small" id="flogout">Log out</button>`;
    $('flogout').onclick = () => void logOut();
    return;
  }
  el.innerHTML = `<form id="flogin" method="post"><p class="lead">Reading as a guest. Log in with your game account to post.</p>
    <input id="femail" name="email" type="email" aria-label="Game account email" placeholder="Game account email" autocomplete="username" autocapitalize="none" spellcheck="false" required>
    <input id="fpass" name="password" type="password" aria-label="Password" placeholder="Password" autocomplete="current-password" maxlength="128" required>
    <button class="btn small" type="submit">Log in</button>
    <p class="links"><a href="/account#new">Create account</a><a href="/account#forgot">Forgot password?</a></p>
    <p class="note bad" id="fnote2" role="alert"></p></form>`;
  $<HTMLFormElement>('flogin').onsubmit = async (e) => {
    e.preventDefault();
    const note = $('fnote2');
    note.textContent = '';
    try {
      const d = await api<{ accessToken: string }>('POST', '/auth/login', { email: $<HTMLInputElement>('femail').value, password: $<HTMLInputElement>('fpass').value });
      setSession(d.accessToken);
    } catch (err) { note.textContent = problem(err); }
  };
}

/* ---------- pieces ---------- */
const crumbs = (...trail: [string, string][]) => {
  $('crumbs').innerHTML = trail.length ? trail.map(([href, name]) => `<a href="${esc(href)}">${esc(name)}</a>`).join('<span aria-hidden="true">›</span>') : '';
};
const heading = (text: string) => { $('ftitle').textContent = text; document.title = `${text === 'Forum' ? 'Forum' : `${text} · Forum`} · Wyrdmere`; };
const failed = (e: unknown) => { $('fbody').innerHTML = `<p class="note bad" role="alert">${esc(problem(e))}</p><p><button type="button" class="btn small" id="again">Try again</button></p>`; $('again').onclick = () => void route(); };

const writeBox = (label: string, title: boolean) => session.access
  ? `<form id="fwrite" class="sub write" method="post">${title ? '<label for="ftitle2">New thread</label><input id="ftitle2" maxlength="80" placeholder="Thread title" required>' : ''}
     <label for="ftext">${title ? 'First post' : 'Your reply'}</label><textarea id="ftext" maxlength="2000" rows="4" placeholder="Write as ${esc(session.name)}…" required></textarea>
     <div class="send"><button class="btn" id="fpost" type="submit">${label}</button><p class="note bad" id="fnote" role="alert"></p></div></form>`
  : '<p class="sub dim">Log in above to post.</p>';
function bindWrite(key: string, send: (title: string, body: string) => Promise<void>) {
  const form = document.getElementById('fwrite') as HTMLFormElement | null;
  if (!form) return;
  const title = form.querySelector<HTMLInputElement>('input'), body = form.querySelector('textarea')!, button = $<HTMLButtonElement>('fpost'), note = $('fnote');
  if (title) { title.value = drafts.get(key + ':title') ?? ''; title.oninput = () => drafts.set(key + ':title', title.value); }
  body.value = drafts.get(key) ?? ''; body.oninput = () => drafts.set(key, body.value);
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (button.disabled) return;
    button.disabled = true; note.textContent = '';
    const text = body.value;
    // forget the draft first: a successful post redraws the page
    drafts.delete(key); drafts.delete(key + ':title');
    try { await send(title?.value ?? '', text); }
    catch (err) { drafts.set(key, text); if (title) drafts.set(key + ':title', title.value); note.textContent = problem(err); }
    button.disabled = false;
  };
}

/* Long lists come a screenful at a time. A server that pages says `more`; one that
   does not sends the whole (capped) list, which is then revealed from memory. */
const THREADS_PAGE = 15;
const POSTS_PAGE = 20;
function showMore<T>(list: HTMLElement, rows: T[], more: boolean, size: number, row: (x: T) => string, next: (last: T) => Promise<{ rows: T[]; more?: boolean | undefined }>, all = false) {
  const btn = Object.assign(document.createElement('button'), { type: 'button', className: 'btn small more' });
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

/* ---------- views ---------- */
/* a slow answer for a page already left is thrown away */
let turn = 0;

async function boardsView(mine: number) {
  const all = await boards();
  if (mine !== turn) return;
  crumbs();
  heading('Forum');
  $('fbody').innerHTML = `<ul class="rows boards">${all.map((x) => `<li${x.staffPost ? ' class="staff"' : ''}><a href="#board-${esc(x.id)}"><span class="ft">${esc(x.name)}</span><span>${esc(x.desc)}</span></a>
    <p class="fm"><b>${count(x.threads, 'thread')}</b>${x.latest ? `<span>Latest, by ${badgeHTML(x.latest.staff)}${esc(x.latest.authorName)}</span><a href="#thread-${x.latest.id}">${esc(x.latest.title)}</a>` : '<span>Nothing posted yet</span>'}</p></li>`).join('')}</ul>`;
}

async function boardView(id: string, mine: number) {
  const url = `/threads?board=${encodeURIComponent(id)}&limit=${THREADS_PAGE}`;
  const [all, d] = await Promise.all([boards(), get<{ threads: Thread[]; more?: boolean }>(url)]);
  if (mine !== turn) return;
  const board = all.find((x) => x.id === id);
  crumbs(['#', 'All boards']);
  heading(board?.name ?? 'Board');
  const staff = session.role === 'admin' || session.role === 'moderator';
  const canStart = !board?.staffPost || staff;
  const closed = '<p class="sub dim">Announcements are posted by the Wyrdmere team. You can still reply to them.</p>';
  $('fbody').innerHTML = `<p class="dim">${esc(board?.desc ?? '')}</p>`
    + (d.threads.length ? '<ul class="rows" id="flist"></ul>' : `<p class="sub">No threads yet.${canStart ? ' Start the first one.' : ''}</p>`)
    + (canStart ? writeBox('Start thread', true) : closed);
  if (d.threads.length) {
    showMore($('flist'), d.threads, !!d.more, THREADS_PAGE,
      (t) => `<li><a href="#thread-${t.id}"><span class="ft">${esc(t.title)}</span><span>by ${badgeHTML(t.staff)}${esc(t.author)}</span></a><p class="fm"><b>${count(t.posts, 'post')}</b><span>Last ${when(t.lastAt)}</span></p></li>`,
      async (last) => { const p = await get<{ threads: Thread[]; more?: boolean }>(`${url}&before=${last.id}`); return { rows: p.threads, more: p.more }; });
  }
  bindWrite(`board-${id}`, async (title, body) => {
    const r = await post<{ id: number }>('/threads', { board: id, title, body });
    location.hash = `thread-${r.id}`;
  });
}

/** `toEnd` follows every page, so that a reply just posted is on screen. */
async function threadView(id: number, mine: number, toEnd: boolean) {
  const url = `/threads/${id}?limit=${toEnd ? 200 : POSTS_PAGE}`;
  const after = async (last: Post) => { const p = await get<ThreadPage>(`${url}&after=${last.id}`); return { rows: p.posts, more: p.more }; };
  const [all, d] = await Promise.all([boards(), get<ThreadPage>(url)]);
  while (toEnd && d.more && d.posts.length) {
    const p = await after(d.posts[d.posts.length - 1]!);
    d.posts.push(...p.rows);
    d.more = !!p.more && p.rows.length > 0;
  }
  if (mine !== turn) return;
  const board = all.find((x) => x.id === d.thread.board);
  crumbs(['#', 'All boards'], [`#board-${d.thread.board}`, board?.name ?? 'Board']);
  heading(d.thread.title);
  $('fbody').innerHTML = '<div id="flist" class="posts"></div>' + writeBox('Reply', false);
  const me = session.name.toLowerCase();
  showMore($('flist'), d.posts, !!d.more, POSTS_PAGE,
    (p) => `<article class="post"><header><b>${badgeHTML(p.staff)}${esc(p.author)}</b><time datetime="${esc(p.at)}">${when(p.at)}</time></header><div><p>${esc(p.body)}</p>${session.access && p.author.toLowerCase() !== me ? `<button type="button" class="report" data-report="${p.id}" data-by="${esc(p.author)}" aria-label="Report this post by ${esc(p.author)}">Report</button>` : ''}</div></article>`,
    after, toEnd);
  $('flist').onclick = (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-report]');
    if (el) openReport({ title: `Report a post by ${el.dataset.by}`, send: (body) => post(`/posts/${Number(el.dataset.report)}/report`, body) });
  };
  if (toEnd) $('flist').lastElementChild?.scrollIntoView({ block: 'nearest' });
  bindWrite(`thread-${id}`, async (_title, body) => {
    await post(`/threads/${id}/posts`, { body });
    await route(true);
  });
}

async function route(toEnd = false) {
  const mine = ++turn;
  const h = location.hash.slice(1);
  const thread = /^thread-(\d{1,9})$/.exec(h), board = /^board-([a-z-]{1,30})$/.exec(h);
  closeReport();
  $('fbody').setAttribute('aria-busy', 'true');
  try {
    if (thread) await threadView(Number(thread[1]), mine, toEnd);
    else if (board) await boardView(board[1]!, mine);
    else await boardsView(mine);
  } catch (e) {
    if (mine === turn) { crumbs(...(h ? [['#', 'All boards'] as [string, string]] : [])); heading('Forum'); failed(e); }
  }
  if (mine === turn) $('fbody').removeAttribute('aria-busy');
}

addEventListener('hashchange', async () => {
  if (location.hash === '#main') return; // the skip link
  await route();
  $('ftitle').focus({ preventScroll: true });
  if ($('ftitle').getBoundingClientRect().top < 0) $('ftitle').closest('.panel')!.scrollIntoView();
});

void ready.then(() => {
  // redraw when someone signs in or out, not every time the short-lived token is renewed
  let who: string | null | undefined;
  onSession(() => {
    const now = session.access ? session.name : null;
    if (now === who) return;
    who = now;
    renderUser();
    void route();
  });
});
