// The Wyrdmere Wiki. Every article is written from the game's own data as the site is built
// (scripts/wiki-data.mjs), so this page only finds, lays out and links them. The address after # says which.
import { skillKey } from '@hollowmere/shared/skill-aliases';
import './wiki.css';
import './shell.js';
import { $, esc } from './api.js';
import articles from 'virtual:wiki';
import mapUrl from '@hollowmere/world/map.png?url';
import mapData from './map-data.json';

export interface Article { id: string; title: string; cat: string; group: string; summary: string; box: [string, string | number][]; body: string; icon?: string; spot?: [number, number] | null }

const CATEGORIES: [string, string, string][] = [
  ['guide', 'How to play', 'First steps, controls, fighting, trading'],
  ['skills', 'Skills', 'What each one does and how to train it'],
  ['quests', 'Quests', 'Who gives them, what you need, what you get'],
  ['items', 'Items', 'Where to find them and what they are for'],
  ['monsters', 'Monsters', 'Levels, weaknesses and drops'],
  ['places', 'Places', 'Cities, towns, villages and shrines'],
  ['people', 'People', 'Who to speak to'],
  ['resources', 'Resources', 'Trees, rocks, fish, flax and herbs'],
];
const byId = new Map(articles.map((a) => [a.id, a]));
// the New player guide used to be a page of its own, with #first, #revel and the like: those addresses still arrive
const oldChapter = (old: string) => {
  // a renamed skill's chapter or page, by its old address
  const at = old.replace(/^(guide-|skill-)?([a-z]+)$/, (_, kind: string | undefined, key: string) => (kind ?? '') + skillKey(key));
  return !byId.has(at) && byId.has(`guide-${at}`) ? `guide-${at}` : at;
};
const catName = (c: string) => CATEGORIES.find((x) => x[0] === c)![1];
const inCat = (c: string) => articles.filter((a) => a.cat === c);
const plain = (html: string) => html.replace(/<[^>]*>/g, '');
const skillsFirst = (a: Article, b: Article) => a.title.localeCompare(b.title, 'en', { numeric: true });

/** Which articles point at each one. */
const links = new Map<string, Set<string>>();
for (const a of articles) for (const [, to] of (a.summary + a.body + a.box.map((r) => r[1]).join('')).matchAll(/href="#([\w-]+)"/g)) {
  if (to !== a.id) (links.get(to!) ?? links.set(to!, new Set()).get(to!)!).add(a.id);
}

/** Titles that match first, those that start with the words ahead of those that merely hold them. */
function search(q: string) {
  const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const rank = (a: Article) => { const t = a.title.toLowerCase(), all = words.join(' '); return t === all ? 0 : t.startsWith(all) ? 1 : words.every((w) => t.includes(w)) ? 2 : 3; };
  return articles.filter((a) => { const text = `${a.title} ${a.group} ${plain(a.summary)}`.toLowerCase(); return words.every((w) => text.includes(w)); })
    .sort((a, b) => rank(a) - rank(b) || a.title.length - b.title.length || skillsFirst(a, b));
}

const listOf = (found: Article[], note = false) => `<ul class="wk-list">${found.map((a) => `<li><a href="#${a.id}">${esc(a.title)}</a>${note ? ` <small>${esc(catName(a.cat))}</small>` : ''}</li>`).join('')}</ul>`;
const title = (t: string) => `<h2 class="title">${esc(t)}</h2><p class="wk-from">From the Wyrdmere Wiki</p>`;

function front() {
  const chapters = inCat('guide');
  const start = ['guide-first', 'guide-controls'].flatMap((id) => byId.get(id) ?? []);
  return `${title('Front page')}<p>Welcome to the <b>Wyrdmere Wiki</b>: how to play, and everything in <a href="#wyrdmere">Wyrdmere</a>, written from the game itself.</p>
  <h2>New to Wyrdmere? Start here</h2>
  <ul class="wk-tiles">${start.map((a, i) => `<li><a href="#${a.id}"><b>${i + 1}. ${esc(a.title)}</b><span>${i ? 'Tapping, clicking and the screen' : 'Your first ten minutes'}</span></a></li>`).join('')}</ul>
  <h2>How to play</h2>${listOf(chapters.filter((a) => !start.includes(a)))}
  <h2>Look something up</h2>
  <ul class="wk-tiles">${CATEGORIES.filter(([c]) => c !== 'guide').map(([c, name, what]) => `<li><a href="#category-${c}"><b>${name}</b><span>${what} · ${inCat(c).length} pages</span></a></li>`).join('')}</ul>`;
}

function category(c: string) {
  const found = inCat(c);
  // Quests keep the order the game lists them in; everything else reads by name.
  const groups = new Map<string, Article[]>();
  for (const a of found) (groups.get(a.group) ?? groups.set(a.group, []).get(a.group)!).push(a);
  return `${title(catName(c))}<p>${found.length} pages.</p>${[...groups].map(([g, list]) => `${g ? `<h2>${esc(g)}</h2>` : ''}${listOf(c === 'quests' || c === 'guide' ? list : [...list].sort(skillsFirst))}`).join('')}`;
}

function box(a: Article) {
  if (!a.box.length && !a.icon && !a.spot) return '';
  // a window on the painted map, one screen pixel to a tile, centred on the spot
  const Z = 1;
  const map = a.spot ? `<div class="wk-map" role="img" aria-label="Where it is on the map" style="background-image:url(${mapUrl});background-size:${mapData.W * Z}px ${mapData.H * Z}px;background-position:calc(50% + ${(mapData.W / 2 - a.spot[0]) * Z}px) calc(50% + ${(mapData.H / 2 - a.spot[1]) * Z}px)"></div>` : '';
  return `<aside class="wk-box"><h3>${esc(a.title)}</h3>${a.icon ? '<img class="wk-pic" id="pic" alt="" hidden>' : ''}${map}<table><tbody>${a.box.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${v}</td></tr>`).join('')}</tbody></table></aside>`;
}

function page(a: Article) {
  const back = [...(links.get(a.id) ?? [])].map((id) => byId.get(id)!).sort(skillsFirst);
  return `${title(a.title)}${box(a)}${a.summary ? `<p class="lead">${a.summary}</p>` : ''}<div id="toc"></div>${a.body}
  <div class="wk-foot"><p>Category: <a href="#category-${a.cat}">${catName(a.cat)}</a></p>${back.length ? `<details><summary>Pages that link here (${back.length})</summary>${listOf(back)}</details>` : ''}</div>`;
}

/** A list of the article's headings, when there are enough to be worth it. */
function contents() {
  const at = $('toc');
  const heads = [...$('article').querySelectorAll('h2:not(.title)')] as HTMLElement[];
  if (!at || heads.length < 3) return;
  at.innerHTML = `<details class="wk-toc"${innerWidth > 700 ? ' open' : ''}><summary>Contents</summary><ol>${heads.map((h) => `<li><button class="lnk" type="button">${esc(h.textContent ?? '')}</button></li>`).join('')}</ol></details>`;
  at.querySelectorAll('button').forEach((b, i) => { b.onclick = () => heads[i]!.scrollIntoView(); });
}

/* ---------- item pictures: the game's own models, drawn by the game's own icon code, only when a page asks ---------- */
type Art = { url(key: string, def: unknown, flat: string): string };
let art: Promise<{ art: Art; def: (k: string) => unknown }> | null = null;
function loadArt() {
  return (art ??= (async () => {
    await new Promise((ok, bad) => {
      const s = document.createElement('script');
      s.src = '/vendor/three/three.min.js';
      s.onload = ok; s.onerror = bad;
      document.head.append(s);
    });
    // @ts-expect-error the game's art is plain JavaScript
    const [{ makeIconArt }, { itemDef }] = await Promise.all([import('../icons.js'), import('../gear-art.js')]);
    const THREE = (globalThis as unknown as { THREE: { WebGLRenderer: new (o: object) => { outputEncoding: unknown }; sRGBEncoding: unknown } }).THREE;
    const renderer = new THREE.WebGLRenderer({ alpha: true });
    renderer.outputEncoding = THREE.sRGBEncoding;
    return { art: makeIconArt(renderer) as Art, def: itemDef as (k: string) => unknown };
  })());
}
async function picture(a: Article) {
  const img = document.getElementById('pic') as HTMLImageElement | null;
  if (!img || !a.icon) return;
  try {
    const { art: maker, def } = await loadArt();
    // until the picture is made the address is a stand-in carrying the item's key, which icons.js swaps out itself
    const url = maker.url(a.icon, def(a.icon), 'data:image/gif;base64,R0lGODlhAQABAAAAACw=');
    img.onload = () => { img.hidden = img.naturalWidth < 2; };
    img.src = url;
  } catch { /* a phone with no 3D drawing still reads the page */ }
}

function show() {
  const at = oldChapter(decodeURIComponent(location.hash.slice(1)));
  const a = byId.get(at);
  const cat = at.startsWith('category-') ? CATEGORIES.find((c) => `category-${c[0]}` === at)?.[0] : undefined;
  let html: string, name: string;
  if (a) { html = page(a); name = a.title; }
  else if (cat) { html = category(cat); name = catName(cat); }
  else if (at.startsWith('search-')) {
    const q = at.slice(7), found = search(q);
    name = `Search: ${q}`;
    html = `${title(name)}<p>${found.length ? `${found.length} pages.` : 'Nothing by that name. Try fewer words.'}</p>${listOf(found.slice(0, 200), true)}`;
  } else if (at) { name = 'Not found'; html = `${title(name)}<p>There is no page here. Try the search, or go to the <a href="#">front page</a>.</p>`; }
  else { name = ''; html = front(); }
  // on a phone the name of the wiki gives way to the page being read
  document.body.classList.toggle('reading', !!at);
  $('article').innerHTML = html;
  document.title = name ? `${name} · Wyrdmere Wiki` : 'Wiki · Wyrdmere';
  contents();
  if (a) void picture(a);
}

const q = $<HTMLInputElement>('q'), suggest = $('suggest');
const close = () => { suggest.hidden = true; };
q.oninput = () => {
  const found = search(q.value).slice(0, 8);
  suggest.innerHTML = found.map((a) => `<li><a href="#${a.id}">${esc(a.title)}<small>${esc(catName(a.cat))}</small></a></li>`).join('');
  suggest.hidden = !found.length;
};
$('wform').onsubmit = (e) => {
  e.preventDefault();
  const found = search(q.value);
  if (!q.value.trim()) return;
  close(); q.blur();
  location.hash = found[0]?.title.toLowerCase() === q.value.trim().toLowerCase() ? found[0].id : `search-${encodeURIComponent(q.value.trim())}`;
};
document.addEventListener('click', (e) => { if (!(e.target as Element).closest('#wform') || (e.target as Element).closest('#suggest a')) close(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
$('random').onclick = () => { location.hash = articles[Math.floor(Math.random() * articles.length)]!.id; };
addEventListener('hashchange', () => { close(); show(); scrollTo(0, Math.min(scrollY, $('article').offsetTop - 90)); });

// the home page's search box arrives as ?q=
const asked = new URLSearchParams(location.search).get('q')?.trim();
if (asked) history.replaceState(null, '', `${location.pathname}#search-${encodeURIComponent(asked)}`);
show();
