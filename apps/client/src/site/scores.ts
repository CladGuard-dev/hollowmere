import './shell.js';
import { badgeHTML } from '@hollowmere/shared/badges';
import { skillKey } from '@hollowmere/shared/skill-aliases';
import { $, api, ApiError, esc, onSession, ready, session } from './api.js';
import { skillIcon } from './skill-icons.js';

const GROUPS: { id: string; name: string; skills: string[] }[] = [
  { id: 'combat', name: 'Combat', skills: ['attack', 'strength', 'defence', 'hitpoints', 'ranged', 'magic', 'wardenry'] },
  { id: 'gathering', name: 'Gathering', skills: ['woodcutting', 'mining', 'fishing', 'farming'] },
  { id: 'artisan', name: 'Artisan', skills: ['cooking', 'firemaking', 'smithing', 'fletching', 'crafting', 'draughtcraft'] },
];
const SKILLS = ['overall', ...GROUPS.flatMap((g) => g.skills)];
const MODES: [string, string, string][] = [['all', 'All adventurers', 'Everyone together'], ['wayfarer', 'Wayfarer', 'The open road'], ['lone_hearth', 'Lone Hearth', 'Self-reliant'], ['emberbound', 'Emberbound', 'One life']];
const title = (id: string) => id[0]!.toUpperCase() + id.slice(1);
const modeName = (m: string) => MODES.find((x) => x[0] === m)?.[1] ?? m;
const n = (v: number) => v.toLocaleString('en-GB');

interface Row { rank: number; name: string; mode: string; combat: number; level: number; xp: number }
interface Table { skill: string; mode: string; page: number; size: number; total: number; rows: Row[]; found?: string | null }
interface Card { name: string; mode: string; combat: number; total: { level: number; xp: number; rank: number | null }; skills: { id: string; name: string; level: number; xp: number; rank: number | null }[] }

const state = { skill: 'overall', mode: 'all', page: 1, player: '', mark: '' };

function readAddress() {
  const q = new URLSearchParams(location.search), hash = skillKey(location.hash.slice(1));
  state.skill = SKILLS.includes(hash) ? hash : 'overall';
  state.mode = MODES.some((m) => m[0] === q.get('mode')) ? q.get('mode')! : 'all';
  state.page = Math.max(1, Math.min(100_000, Math.floor(Number(q.get('page'))) || 1));
  state.player = (q.get('player') ?? '').slice(0, 20);
}
function writeAddress(push = true) {
  const q = new URLSearchParams();
  if (state.player) q.set('player', state.player);
  if (state.mode !== 'all') q.set('mode', state.mode);
  if (state.page > 1) q.set('page', String(state.page));
  const to = `${location.pathname}${q.size ? `?${q}` : ''}${state.skill === 'overall' ? '' : `#${state.skill}`}`;
  if (to !== location.pathname + location.search + location.hash) history[push ? 'pushState' : 'replaceState'](null, '', to);
}

function controls() {
  const group = GROUPS.find((g) => g.skills.includes(state.skill))?.id ?? 'overall';
  $('groups').innerHTML = [['overall', 'Overall'], ...GROUPS.map((g) => [g.id, g.name])].map(([id, name]) => `<button type="button" class="tab" data-group="${id}" aria-pressed="${id === group}">${name}</button>`).join('');
  const button = (id: string) => `<button type="button" data-skill="${id}" aria-pressed="${id === state.skill}" title="${title(id)}" aria-label="${title(id)}">${skillIcon(id)}</button>`;
  $('skillbar').innerHTML = `<div class="set"><span aria-hidden="true">All</span><div>${button('overall')}</div></div>` + GROUPS.map((g) => `<div class="set ${g.id === group ? 'on' : ''}" role="group" aria-label="${g.name}"><span aria-hidden="true">${g.name}</span><div>${g.skills.map(button).join('')}</div></div>`).join('');
  $('modes').innerHTML = MODES.map(([id, name, about]) => `<button type="button" data-mode="${id}" aria-pressed="${id === state.mode}"><b>${name}</b><small>${about}</small></button>`).join('');
}

const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.900 6.500 7.100.7-5.300 4.700 1.500 7L12 17.300 5.800 21l1.500-7L2 9.200l7.100-.7z"/></svg>';
const medal = (rank: number) => (rank <= 3 ? `<i class="medal m${rank}">${STAR}</i>` : '');
const playerLink = (name: string) => `<a href="?player=${encodeURIComponent(name)}${state.skill === 'overall' ? '' : `#${state.skill}`}" data-player="${esc(name)}">${esc(name)}</a>`;

let asked = 0;
async function loadTable(find = '') {
  const mine = ++asked;
  const overall = state.skill === 'overall';
  $('title').textContent = `${title(state.skill)}${state.mode === 'all' ? '' : ` · ${modeName(state.mode)}`}`;
  const head = overall ? ['Total level', 'Total XP'] : ['Level', 'XP'];
  $('table').querySelector('thead')!.innerHTML = `<tr><th scope="col">Rank</th><th scope="col">Adventurer</th><th scope="col" class="c cb">Combat</th><th scope="col" class="r">${head[0]}</th><th scope="col" class="r">${head[1]}</th></tr>`;
  $('table').setAttribute('aria-busy', 'true');
  const body = $('table').querySelector('tbody')!;
  const empty = $('empty');
  try {
    const q = new URLSearchParams({ skill: state.skill, mode: state.mode, page: String(state.page), ...(find ? { find } : {}) });
    const t = await api<Table>('GET', `/highscores/table?${q}`);
    if (mine !== asked) return;
    state.page = t.page;
    if (find) { state.mark = t.found ?? ''; if (!t.found) $('findnote').textContent = `${find} is not ranked in this table yet.`; writeAddress(false); }
    body.innerHTML = t.rows.map((r) => `<tr class="${r.rank <= 3 ? `top t${r.rank}` : ''}${r.name === state.mark ? ' marked' : ''}">
      <td class="rk">${medal(r.rank)}<span class="num">${n(r.rank)}</span></td>
      <th scope="row">${playerLink(r.name)}<small>${r.mode === 'wayfarer' ? '' : `<em class="${r.mode}">${modeName(r.mode)}</em>`}<span class="cbs">Combat ${r.combat}</span></small></th>
      <td class="c cb num">${r.combat}</td><td class="r num">${n(r.level)}</td><td class="r num">${n(r.xp)}</td></tr>`).join('');
    empty.hidden = t.rows.length > 0;
    $('table').hidden = !t.rows.length;
    empty.innerHTML = t.total ? '<h3>Past the last page</h3><p>There is nobody this far down the list.</p>'
      : `<h3>No names carved here yet</h3><p>${state.mode === 'all' ? `Nobody has earned ${overall ? 'any experience' : `${title(state.skill)} experience`} yet.` : `No ${modeName(state.mode)} adventurer is on this table yet.`} The first to do so takes the top rank.</p><a class="btn gold small" href="/play">Play now</a>`;
    const pages = Math.max(1, Math.ceil(t.total / t.size)), from = (t.page - 1) * t.size + 1;
    $('count').textContent = t.rows.length ? `Showing ${n(from)}–${n(from + t.rows.length - 1)} of ${n(t.total)} adventurer${t.total === 1 ? '' : 's'}` : `${n(t.total)} adventurer${t.total === 1 ? '' : 's'}`;
    const nav = (label: string, to: number, name: string) => `<button type="button" class="pg" data-page="${to}" aria-label="${name}" ${to < 1 || to > pages || to === t.page ? 'disabled' : ''}>${label}</button>`;
    $('pager').innerHTML = pages > 1 || t.page > 1 ? `${nav('«', 1, 'First page')}${nav('‹ Prev', t.page - 1, 'Previous page')}<span>Page ${n(t.page)} of ${n(pages)}</span>${nav('Next ›', t.page + 1, 'Next page')}${nav('»', pages, 'Last page')}` : '';
  } catch (e) {
    if (mine !== asked) return;
    body.innerHTML = '';
    $('table').hidden = true;
    $('pager').innerHTML = $('count').textContent = '';
    empty.hidden = false;
    empty.innerHTML = `<h3>The ledger is shut</h3><p>${esc(e instanceof ApiError ? e.message : 'The server cannot be reached. Please try again in a moment.')}</p><button type="button" class="btn small" data-retry>Try again</button>`;
  } finally {
    if (mine === asked) $('table').removeAttribute('aria-busy');
  }
}

let carded = 0;
async function loadCard() {
  const el = $('card'), mine = ++carded;
  $('findnote').textContent = '';
  if (!state.player) { el.hidden = true; el.innerHTML = ''; return; }
  ($('name') as HTMLInputElement).value = state.player;
  try {
    const c = await api<Card>('GET', `/highscores/player?name=${encodeURIComponent(state.player)}`);
    if (mine !== carded) return;
    state.mark = c.name;
    const rank = (r: number | null) => (r === null ? 'Unranked' : `Rank ${n(r)}`);
    el.innerHTML = `<button type="button" class="close" data-close aria-label="Close ${esc(c.name)}’s card">×</button>
      <h2>${esc(c.name)}</h2><p class="who-line">${modeName(c.mode)} · Combat level <b>${c.combat}</b></p>
      <dl class="totals"><div><dt>Overall rank</dt><dd>${c.total.rank === null ? '—' : n(c.total.rank)}</dd></div><div><dt>Total level</dt><dd>${n(c.total.level)}</dd></div><div><dt>Total XP</dt><dd>${n(c.total.xp)}</dd></div></dl>
      <div class="tiles">${GROUPS.map((g) => `<div><h3>${g.name}</h3><ul>${g.skills.map((id) => { const s = c.skills.find((x) => x.id === id)!; return `<li>${skillIcon(id)}<span><b>${esc(s.name)}</b><small>${rank(s.rank)} · ${n(s.xp)} XP</small></span><strong class="num"><span class="sr">level </span>${s.level}</strong></li>`; }).join('')}</ul></div>`).join('')}</div>`;
    el.hidden = false;
    $('table').querySelectorAll('tbody tr').forEach((tr) => tr.classList.toggle('marked', tr.querySelector('a')?.dataset.player === c.name));
  } catch (e) {
    if (mine !== carded) return;
    el.hidden = true;
    state.mark = '';
    $('findnote').textContent = e instanceof ApiError && e.status === 404 ? `No adventurer is called “${state.player}”. Check the spelling.` : e instanceof ApiError ? e.message : 'The server cannot be reached.';
  }
}

async function standing() {
  const el = $('you');
  $('mine').hidden = !session.access;
  if (!session.access) { el.innerHTML = '<p>Log in to see your own rank.</p><a class="btn small" href="/account">Log in</a><p class="dim">No account yet? <a href="/account#new">Create one</a>, then earn some experience to be ranked.</p>'; return; }
  const name = session.name;
  if (session.role !== 'player') { $('mine').hidden = true; el.innerHTML = `<p class="you-name">${badgeHTML(session.role)}${esc(name)}</p><p class="dim">Staff accounts are not ranked.</p>`; return; }
  try {
    const c = await api<Card>('GET', `/highscores/player?name=${encodeURIComponent(name)}`);
    const best = c.skills.filter((s) => s.rank !== null).sort((a, b) => a.rank! - b.rank! || b.xp - a.xp)[0];
    el.innerHTML = `<p class="you-name">${esc(c.name)}</p><dl><div><dt>Overall rank</dt><dd>${c.total.rank === null ? '—' : n(c.total.rank)}</dd></div><div><dt>Total level</dt><dd>${n(c.total.level)}</dd></div><div><dt>Combat</dt><dd>${c.combat}</dd></div>${best ? `<div><dt>Best: ${esc(best.name)}</dt><dd>${n(best.rank!)}</dd></div>` : ''}</dl><button type="button" class="btn small" data-player="${esc(c.name)}">My card</button>`;
  } catch {
    el.innerHTML = `<p class="you-name">${esc(name)}</p><p class="dim">Your standing could not be read just now.</p>`;
  }
}

function show(push = true) { writeAddress(push); controls(); void loadTable(); }
function choose(player: string) {
  state.player = player;
  writeAddress();
  void loadCard().then(() => { if (!$('card').hidden) $('card').scrollIntoView({ block: 'start' }); });
}

document.addEventListener('click', (e) => {
  if (e.ctrlKey || e.metaKey || e.shiftKey) return;
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-skill],[data-group],[data-mode],[data-page],[data-player],[data-close],[data-retry],#mine');
  if (!el) return;
  e.preventDefault();
  const d = el.dataset;
  // the buttons are drawn afresh, so the focus is put back on the one that was pressed
  const again = (sel: string) => document.querySelector<HTMLElement>(sel)?.focus({ preventScroll: true });
  if (d.skill) { state.skill = d.skill; state.page = 1; show(); again(`[data-skill="${d.skill}"]`); }
  else if (d.group) { state.skill = GROUPS.find((g) => g.id === d.group)?.skills[0] ?? 'overall'; state.page = 1; show(); again(`[data-group="${d.group}"]`); }
  else if (d.mode) { state.mode = d.mode; state.page = 1; show(); again(`[data-mode="${d.mode}"]`); }
  else if (d.page) { state.page = Number(d.page); writeAddress(); void loadTable().then(() => $('title').scrollIntoView({ block: 'nearest' })); }
  else if (d.player !== undefined) choose(d.player);
  else if ('close' in d) { state.player = state.mark = ''; writeAddress(); ($('name') as HTMLInputElement).value = ''; void loadCard(); void loadTable(); $('name').focus(); }
  else if ('retry' in d) void loadTable();
  else if (el.id === 'mine') { state.mark = session.name; void loadTable(session.name); }
});
$('search').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = ($('name') as HTMLInputElement).value.trim();
  if (name) choose(name); else $('findnote').textContent = 'Type a name first.';
});
const fromAddress = () => { readAddress(); state.mark = state.player; controls(); void loadTable(); void loadCard(); };
addEventListener('popstate', fromAddress);
addEventListener('hashchange', () => { const h = skillKey(location.hash.slice(1)); if ((SKILLS.includes(h) ? h : 'overall') !== state.skill) fromAddress(); });

fromAddress();
void ready.then(() => onSession(() => void standing()));
