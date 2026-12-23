import './shell.js';
import { $, api, ApiError, esc, when } from './api.js';
import { drawChart, stamp, type Point } from './price-chart.js';

interface Item { key: string; name: string; category: string; tier: number | null; buy: number; sell: number; stock: number; change: number | null }
interface Listing { item: string; qty: number; price: number; seller: string; at: string }
interface Board { at: string; since: string | null; partial: boolean; categories: string[]; items: Item[]; listings: Listing[] }
interface History { item: string; days: number; bucketHours: number; high: number | null; low: number | null; points: Point[] }

/** Shorter pages where each item is a card of its own. */
const SIZE = matchMedia('(max-width: 560px)').matches ? 10 : 20;
const state = { q: '', cat: '', tier: '', sort: 'stock', page: 1, item: '', days: 7 };
let board: Board | null = null, byKey = new Map<string, Item>(), history_: History | null = null;
const n = (v: number) => v.toLocaleString('en-GB');
const pic = (key: string, size = 40) => `<img src="/site/items/${encodeURIComponent(key)}.webp" alt="" width="${size}" height="${size}" loading="lazy">`;
/** Never colour alone: an arrow and a sign say which way it went. */
function change(i: Item) {
  if (i.change === null) return '<span class="flat" title="No price was recorded a day ago">—<span class="sr">not known</span></span>';
  if (!i.change) return '<span class="flat">No change</span>';
  const up = i.change > 0;
  return `<span class="${up ? 'up' : 'down'}"><span aria-hidden="true">${up ? '▲' : '▼'}</span> ${up ? '+' : '−'}${n(Math.abs(i.change))} <small>(${up ? '+' : '−'}${Math.abs((i.change / (i.buy - i.change)) * 100).toFixed(1)}%)</small></span>`;
}

function shown() {
  const q = state.q.trim().toLowerCase();
  const list = board!.items.filter((i) => (!q || i.name.toLowerCase().includes(q)) && (!state.cat || i.category === state.cat) && (!state.tier || String(i.tier) === state.tier));
  const name = (a: Item, b: Item) => a.name.localeCompare(b.name);
  const by: Record<string, (a: Item, b: Item) => number> = {
    stock: (a, b) => b.stock - a.stock || name(a, b), name, cheap: (a, b) => a.buy - b.buy || name(a, b), dear: (a, b) => b.buy - a.buy || name(a, b),
    pays: (a, b) => b.sell - a.sell || name(a, b), change: (a, b) => Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0) || name(a, b),
  };
  return list.sort(by[state.sort] ?? name);
}

function table() {
  if (!board) return;
  const list = shown(), pages = Math.max(1, Math.ceil(list.length / SIZE));
  state.page = Math.min(state.page, pages);
  const rows = list.slice((state.page - 1) * SIZE, state.page * SIZE);
  $('items').querySelector('tbody')!.innerHTML = rows.map((i) => `<tr class="${i.key === state.item ? 'marked' : ''}" data-row="${i.key}">
    <th scope="row"><button type="button" data-item="${i.key}" aria-pressed="${i.key === state.item}">${pic(i.key)}<span>${esc(i.name)}</span></button></th>
    <td class="cat">${esc(i.category)}${i.tier ? ` <small>Tier ${i.tier}</small>` : ''}</td>
    <td class="r num" data-label="To buy">${n(i.buy)}</td><td class="r num" data-label="You get">${n(i.sell)}</td>
    <td class="r num" data-label="Stock">${i.stock ? n(i.stock) : '<span class="flat">None</span>'}</td><td class="r num" data-label="Since yesterday">${change(i)}</td></tr>`).join('');
  $('items').hidden = !rows.length;
  $('empty').hidden = rows.length > 0;
  $('empty').innerHTML = '<h3>Nothing by that description</h3><p>The brokers have no such goods. Try another name, category or tier.</p><button type="button" class="btn small" data-clear>Clear the search</button>';
  $('count').textContent = list.length ? `Showing ${n((state.page - 1) * SIZE + 1)}–${n((state.page - 1) * SIZE + rows.length)} of ${n(list.length)} item${list.length === 1 ? '' : 's'}` : 'No items';
  const nav = (label: string, to: number, name: string) => `<button type="button" class="pg" data-page="${to}" aria-label="${name}" ${to < 1 || to > pages || to === state.page ? 'disabled' : ''}>${label}</button>`;
  $('pager').innerHTML = pages > 1 ? `${nav('«', 1, 'First page')}${nav('‹ Prev', state.page - 1, 'Previous page')}<span>Page ${state.page} of ${pages}</span>${nav('Next ›', state.page + 1, 'Next page')}${nav('»', pages, 'Last page')}` : '';
}

function listings() {
  if (!board) return;
  const q = state.q.trim().toLowerCase();
  const list = board.listings.filter((l) => { const i = byKey.get(l.item); return i && (!q || i.name.toLowerCase().includes(q)) && (!state.cat || i.category === state.cat) && (!state.tier || String(i.tier) === state.tier); });
  $('lists').hidden = !list.length;
  $('lists').querySelector('tbody')!.innerHTML = list.map((l) => `<tr><th scope="row"><button type="button" data-item="${l.item}">${pic(l.item)}<span>${esc(byKey.get(l.item)!.name)}</span></button></th>
    <td class="r num" data-label="How many">${n(l.qty)}</td><td class="r num" data-label="Coins each">${n(l.price)}</td><td data-label="Seller"><a href="/scores?player=${encodeURIComponent(l.seller)}">${esc(l.seller)}</a></td><td data-label="Listed">${when(l.at)}</td></tr>`).join('');
  $('lempty').hidden = list.length > 0;
  $('lempty').innerHTML = board.partial ? '<h3>The board cannot be read</h3><p>The listings are out of reach for the moment. Please try again shortly.</p>'
    : board.listings.length ? '<h3>No such goods on the board</h3><p>Nobody has listed anything matching your search.</p>'
      : '<h3>The board is bare</h3><p>No adventurer has goods listed just now. Take yours to the Exchange in Varnholt and name your price.</p>';
}

function controls() {
  $('cats').innerHTML = ['', ...board!.categories.filter((c) => board!.items.some((i) => i.category === c))].map((c) => `<button type="button" class="tab" data-cat="${esc(c)}" aria-pressed="${c === state.cat}">${esc(c || 'All items')}</button>`).join('');
  const tiers = [...new Set(board!.items.map((i) => i.tier).filter((t) => t !== null))].sort((a, b) => a! - b!);
  $('tier').innerHTML = '<option value="">All tiers</option>' + tiers.map((t) => `<option value="${t}">Tier ${t}</option>`).join('');
  ($('tier') as HTMLSelectElement).value = state.tier;
}
const ranges = () => { $('range').innerHTML = [7, 30, 90].map((d) => `<button type="button" class="tab" data-days="${d}" aria-pressed="${d === state.days}">${d} days</button>`).join(''); };

function plot() {
  const i = byKey.get(state.item), h = history_;
  if (!i || !h || h.item !== state.item || h.days !== state.days) return;
  // nothing recorded, nothing drawn: the note below says so
  $('plot').parentElement!.hidden = !h.points.length;
  if (h.points.length) drawChart($('plot'), $('tip'), i.name, h.points, h.bucketHours, h.days);
}

let asked = 0;
async function chart() {
  const i = byKey.get(state.item), mine = ++asked;
  ranges();
  if (!i) return;
  $('ctitle').innerHTML = `${esc(i.name)}${i.tier ? ` <small>Tier ${i.tier}</small>` : ''}`;
  const img = $('cimg') as HTMLImageElement;
  img.src = `/site/items/${i.key}.webp`; img.hidden = false;
  const chips = (high: number | null, low: number | null) => [['To buy', `${n(i.buy)}`], ['You get', n(i.sell)], ['In stock', n(i.stock)], ['Since yesterday', change(i)], [`${state.days}-day high`, high === null ? '—' : n(high)], [`${state.days}-day low`, low === null ? '—' : n(low)]].map(([k, v]) => `<div><dt>${k}</dt><dd class="num">${v}</dd></div>`).join('');
  $('chips').innerHTML = chips(null, null);
  try {
    const h = await api<History>('GET', `/market/${i.key}/history?days=${state.days}`);
    if (mine !== asked) return;
    history_ = h;
    $('chips').innerHTML = chips(h.high, h.low);
    plot();
    const since = board!.since ? stamp(board!.since, 1) : null;
    const young = !board!.since || Date.now() - Date.parse(board!.since) < h.days * 86_400_000;
    $('cnote').textContent = h.points.length === 0 ? `Recording has only just begun, and nothing is written down for ${i.name.toLowerCase()} yet. Prices appear here once the brokers have dealt in it.`
      : h.points.length < 3 ? `Recording has just begun${since ? ` (${since})` : ''}. This is all there is so far; the line grows hour by hour.`
        : young ? `Recording began ${since}. Nothing earlier was kept.` : '';
    $('asTable').hidden = !h.points.length;
    $('asTable').querySelector('tbody')!.innerHTML = [...h.points].reverse().map((p) => `<tr><th scope="row">${stamp(p.t, h.bucketHours)}</th><td class="r num">${n(p.buy)}</td><td class="r num">${n(p.sell)}</td><td class="r num">${n(p.high)}</td><td class="r num">${n(p.low)}</td><td class="r num">${n(p.stock)}</td></tr>`).join('');
  } catch (e) {
    if (mine !== asked) return;
    history_ = null;
    $('plot').parentElement!.hidden = true; $('asTable').hidden = true;
    $('cnote').textContent = e instanceof ApiError ? e.message : 'The price record cannot be reached just now.';
  }
}

function pick(key: string, scroll: boolean) {
  if (!byKey.has(key)) return;
  state.item = key;
  history.replaceState(null, '', `${location.pathname}?item=${key}`);
  document.querySelectorAll<HTMLElement>('#items tr[data-row]').forEach((tr) => { const on = tr.dataset.row === key; tr.classList.toggle('marked', on); tr.querySelector('button')!.setAttribute('aria-pressed', String(on)); });
  void chart();
  if (scroll) document.querySelector('.chart')!.scrollIntoView({ block: 'start' });
}

async function load() {
  try {
    board = await api<Board>('GET', '/market');
    byKey = new Map(board.items.map((i) => [i.key, i]));
    $('asof').textContent = `Prices read at ${new Date(board.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} · ${n(board.items.length)} goods · ${n(board.listings.length)} on the players’ board`;
    controls(); table(); listings();
    const wanted = new URLSearchParams(location.search).get('item') ?? '';
    if (!byKey.has(state.item)) pick(byKey.has(wanted) ? wanted : shown()[0]?.key ?? '', false); else void chart();
  } catch (e) {
    if (board) return; // a later refresh that fails leaves the last prices standing
    $('asof').textContent = '';
    $('items').hidden = true; $('empty').hidden = false; $('pager').innerHTML = $('count').textContent = '';
    $('empty').innerHTML = `<h3>The brokers cannot be reached</h3><p>${esc(e instanceof ApiError ? e.message : 'The server is not answering. Please try again in a moment.')}</p><button type="button" class="btn small" data-retry>Try again</button>`;
    $('lempty').innerHTML = '<p>No listings to show until the server answers.</p>';
    $('cnote').textContent = 'No prices to chart until the server answers.';
    $('plot').parentElement!.hidden = true;
    ranges();
  }
}

document.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-item],[data-cat],[data-days],[data-page],[data-clear],[data-retry]');
  if (!el) return;
  const d = el.dataset;
  const again = (sel: string) => document.querySelector<HTMLElement>(sel)?.focus({ preventScroll: true });
  if (d.item) pick(d.item, true);
  else if (d.cat !== undefined) { state.cat = d.cat; state.page = 1; controls(); table(); listings(); again(`[data-cat="${d.cat}"]`); }
  else if (d.days) { state.days = Number(d.days); void chart(); again(`[data-days="${d.days}"]`); }
  else if (d.page) { state.page = Number(d.page); table(); $('ptitle').scrollIntoView({ block: 'start' }); }
  else if ('clear' in d) { state.q = state.cat = state.tier = ''; state.page = 1; ($('q') as HTMLInputElement).value = ''; controls(); table(); listings(); }
  else if ('retry' in d) void load();
});
for (const [id, key] of [['q', 'q'], ['tier', 'tier'], ['sort', 'sort']] as const) $(id).addEventListener('input', () => { state[key] = ($(id) as HTMLInputElement).value; state.page = 1; table(); listings(); });
let width = 0;
new ResizeObserver(() => { const w = $('plot').clientWidth; if (w !== width) { width = w; plot(); } }).observe($('plot'));
setInterval(() => { if (!document.hidden && !document.activeElement?.closest('#items, #lists')) void load(); }, 60_000);
void load();
