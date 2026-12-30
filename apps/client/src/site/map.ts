// The World map page: the painted map the game uses, with places, training spots and monsters drawn over it
// at screen size. Everything it lists comes from map-data.json (scripts/site-data.mjs builds it from the world).
// Dragging and pinching work as they do on the game's own map tab (src/worldmap.js).
import './map.css';
import './shell.js';
import mapUrl from '@hollowmere/world/map.png?url';
import data from './map-data.json';
import { $, esc } from './api.js';

type Kind = 'places' | 'woodcutting' | 'mining' | 'fishing' | 'crafting' | 'draughtcraft' | 'monsters' | 'boss' | 'shrines' | 'hall' | 'court' | 'minigames';
interface Marker { id: string; kind: Kind; x: number; y: number; name: string; short: string; level?: number; colour: string; card: () => string }

const KINDS: [Kind, string, string][] = [
  ['places', 'Places', '#e8b04a'], ['woodcutting', 'Trees', '#6f9a44'], ['mining', 'Rocks', '#a69a8c'], ['fishing', 'Fishing', '#4f9ec0'], ['crafting', 'Flax', '#b07a5a'], ['draughtcraft', 'Herbs', '#b8c85a'],
  ['monsters', 'Monsters', '#a8382a'], ['boss', 'Boss', '#ff7a2a'], ['shrines', 'Shrines', '#9a7ae0'], ['hall', 'Revel Hall', '#d8564a'], ['court', 'Starting yard', '#8fd0a0'], ['minigames', 'Minigames', '#ff6a3a'],
];
const colourOf = Object.fromEntries(KINDS.map(([k, , c]) => [k, c])) as Record<Kind, string>;
const shown = new Set<Kind>(['places', 'boss', 'shrines', 'hall', 'court', 'minigames']);
const SKILL_NAME: Record<string, string> = { woodcutting: 'Woodcutting', mining: 'Mining', fishing: 'Fishing', crafting: 'Flax (Crafting)', draughtcraft: 'Draughtcraft' };
const HAS: Record<string, string> = { bank: 'bank', exchange: 'the Exchange', trader: 'trader', furnace: 'furnace', anvil: 'anvil', range: 'cooking range', inn: 'inn', loom: 'loom', altar: 'arcane altar', patch: 'farm patches' };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const list = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0] ?? '');
const depth = (l: number[]) => (l[0] === l[1] ? `Deepwild level ${l[0]}` : `Deepwild levels ${l[0]} to ${l[1]}`);
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/* ---------------------------------------------------------------- markers ---------------------------------------------------------------- */
const markers: Marker[] = [];
for (const p of data.places) markers.push({
  id: `place:${p.name}`, kind: 'places', x: p.x, y: p.y, name: p.name, short: p.name, colour: p.type === 'village' ? '#d8c8a0' : '#e8b04a',
  card: () => {
    const near = data.gather.flatMap((g) => g.nodes.filter((n) => n.spots.some((s) => s.near === p.name && !('level' in s))).map((n) => n.product.toLowerCase()));
    return `<h3>${esc(p.name)}</h3><p class="dim">${p.capital ? 'Capital city' : cap(p.type)}${p.start ? ' · new players start here' : ''} · teleport at Magic ${p.tp}</p><p>Here: ${esc(list(p.has.map((h) => HAS[h] ?? h)))}.</p>${near.length ? `<p>Good nearby for ${esc(list(near))}.</p>` : ''}`;
  },
});
for (const g of data.gather) for (const n of g.nodes) n.spots.forEach((s, i) => {
  const level = 'level' in s ? (s.level as number) : 0;
  markers.push({
    id: `${n.key}:${i}`, kind: g.skill as Kind, x: s.x, y: s.y, name: n.name, short: `${n.product} ${n.level}`, level: n.level, colour: colourOf[g.skill as Kind],
    card: () => `<h3>${esc(n.name)}</h3><p class="dim">${esc(SKILL_NAME[g.skill] ?? g.skill)} level ${n.level}</p><p>Gives ${esc(n.product.toLowerCase())}. ${level ? `The thickest patch is at Deepwild level ${level}. It is found at ${depth(n.deep as number[])}, where other players can attack you.` : `Plenty near ${esc(s.near)}.`}</p>`,
  });
});
for (const m of data.monsters) m.spots.forEach((s, i) => markers.push({
  id: `${m.key}:${i}`, kind: m.boss ? 'boss' : 'monsters', x: s.x, y: s.y, name: m.name, short: `${m.name} (${m.level})`, level: m.level, colour: colourOf[m.boss ? 'boss' : 'monsters'],
  card: () => `<h3>${esc(m.name)}</h3><p class="dim">${m.boss ? 'Boss · ' : ''}Combat level ${m.level} · ${m.hp} Hitpoints · ${m.aggressive ? 'attacks on sight' : 'leaves you alone unless attacked'}</p><p>${'under' in m ? `In the Shattered Sanctum. The way down is the breach outside ${esc(m.safe[0]!)}.` : m.key === 'stone_warden' ? `Guards Warden’s Hollow${m.deep ? ` at ${depth(m.deep as number[])}` : ''}.` : `Lives ${[m.safe.length ? `around ${list(m.safe.map(esc))}` : '', m.deep ? `in the Deepwild (${depth(m.deep)})` : ''].filter(Boolean).join(' and ')}.`}${m.weakness ? ` Weak to ${m.weakness} magic.` : ''}</p>`,
}));
for (const s of data.shrines) markers.push({ id: `shrine:${s.element}`, kind: 'shrines', x: s.x, y: s.y, name: `${cap(s.element)} shrine`, short: `${cap(s.element)} shrine`, colour: colourOf.shrines, card: () => `<h3>${cap(esc(s.element))} shrine</h3><p class="dim">Near ${esc(s.near)}</p><p>Bring a blank orb here to charge it with ${esc(s.element)}, or split raw aether into its shards.</p>` });
markers.push({ id: 'hall', kind: 'hall', x: data.hall.x, y: data.hall.y, name: 'The Revel Hall', short: 'Revel Hall', colour: colourOf.hall, card: () => `<h3>The Revel Hall</h3><p class="dim">South east of ${esc(data.hall.near)}</p><p>Give to the chest, pull the lever and burst the balloons. <a href="/wiki#guide-revel">How it works</a>.</p>` });
markers.push({ id: 'court', kind: 'court', x: data.court.x, y: data.court.y, name: data.court.name, short: data.court.name, colour: colourOf.court, card: () => `<h3>${esc(data.court.name)}</h3><p class="dim">South of ${esc(data.court.near)}</p><p>The walled yard where new players start. <a href="/wiki#guide-first">First steps</a>.</p>` });
const MINIGAME: Record<string, { what: string; line: string }> = {
  crucible: { what: 'Marshal Cael rows fighters to an island where one walks out.', line: 'a last-one-standing fight' },
  longnight: { what: 'Sexton Morrow needs a ruined chapel held until dawn, alone or with friends.', line: 'hold a chapel until dawn' },
};
for (const m of data.minigames) markers.push({ id: `minigame:${m.id}`, kind: 'minigames', x: m.x, y: m.y, name: m.name, short: m.name, colour: colourOf.minigames, card: () => `<h3>${esc(m.name)}</h3><p class="dim">Minigame · by ${esc(m.near)}</p><p>${MINIGAME[m.id]?.what ?? ''} Your own things are never at risk. <a href="/wiki#guide-${m.id}">How it works</a></p>` });
const byId = new Map(markers.map((m) => [m.id, m]));

/* ---------------------------------------------------------------- drawing ---------------------------------------------------------------- */
const canvas = $<HTMLCanvasElement>('map');
const g = canvas.getContext('2d')!;
const img = new Image();
const still = matchMedia('(prefers-reduced-motion: reduce)');
const MAX_ZOOM = 7;
let cw = 1, ch = 1, zoom = 1, cx = data.W / 2, cy = data.H / 2; // zoom 1 fits the whole map; cx, cy in tiles
let selected: Marker | null = null, anim = 0, frame = 0;
const scale = () => Math.min(cw / data.W, ch / data.H) * zoom;
const toScreen = (x: number, y: number): [number, number] => [(x - cx) * scale() + cw / 2, (y - cy) * scale() + ch / 2];
function hold() {
  const s = scale(), hw = cw / 2 / s, hh = ch / 2 / s;
  cx = hw * 2 >= data.W ? data.W / 2 : clamp(cx, hw, data.W - hw);
  cy = hh * 2 >= data.H ? data.H / 2 : clamp(cy, hh, data.H - hh);
}
const redraw = () => { frame ||= requestAnimationFrame(draw); };

/* small signs for each kind, drawn in a 24-unit box */
const GLYPH: Partial<Record<Kind, Path2D>> = {
  woodcutting: new Path2D('M12 3l6 8h-3l4 6h-6v4h-2v-4H5l4-6H6z'),
  mining: new Path2D('M4 9c4-5 12-5 16 0l-1.5 1.2C16 8 14 7.3 13 7.200V21h-2V7.200C10 7.300 8 8 5.500 10.200z'),
  fishing: new Path2D('M3 12c3-5 9-5 13-1l4-4v10l-4-4c-4 4-10 4-13-1z'),
  draughtcraft: new Path2D('M11 22v-8C6 14 3 11 3 6c5 0 8 3 8 8 0-6 4-11 10-11 0 7-3 11-8 11v8z'),
  crafting: new Path2D('M11 21V9L8 6l1-2 3 3 3-3 1 2-3 3v12zM11 15l-4-3V9l2 2 2 1.500zM13 15l4-3V9l-2 2-2 1.500z'),
  monsters: new Path2D('M12 4a8 7 0 00-8 7c0 2.500 1.500 4 3 5v4h3v-2h1v2h2v-2h1v2h3v-4c1.500-1 3-2.500 3-5a8 7 0 00-8-7zM6.500 11.500a2.200 2.200 0 104.400 0 2.200 2.200 0 10-4.400 0zM13.100 11.500a2.200 2.200 0 104.400 0 2.200 2.200 0 10-4.400 0z'),
  boss: new Path2D('M3 8l5 4 4-8 4 8 5-4-2 12H5z'),
  shrines: new Path2D('M12 3l6 9-6 9-6-9z'),
  hall: new Path2D('M3 9l4 4 5-8 5 8 4-4-2 11H5z'),
  court: new Path2D('M4 21V6h3v3h3V6h4v3h3V6h3v15h-6v-6h-4v6z'),
  minigames: new Path2D('M5 3l9 11 2-2 3 3-2 2 2 3-2 2-3-2-2 2-3-3 2-2L2 5V3zM19 3h-3l-4 5 3 3 4-5z'),
};
// taken: what a name may not cover. small: other markers, which place names may sit over but lesser names may not.
let taken: number[][] = [], small: number[][] = [];
function label(text: string, x: number, y: number, size: number, colour: string, force = false, spacing = 0, minor = false) {
  g.font = `700 ${size}px Cinzel, Georgia, serif`;
  if ('letterSpacing' in g) g.letterSpacing = `${spacing}px`;
  const w = g.measureText(text).width + 4, h = size + 2;
  if (x < -w / 2 || x > cw + w / 2) return false;
  x = clamp(x, w / 2 + 2, Math.max(w / 2 + 2, cw - w / 2 - 2));
  const box = [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
  if (box[3]! < 0 || box[1]! > ch) return false;
  const hits = (t: number[]) => box[0]! < t[2]! && box[2]! > t[0]! && box[1]! < t[3]! && box[3]! > t[1]!;
  if (!force && (taken.some(hits) || (minor && small.some(hits)))) return false;
  taken.push(box);
  g.lineJoin = 'round';
  g.lineWidth = Math.max(3, size / 4);
  g.strokeStyle = 'rgba(16,9,3,.92)';
  g.strokeText(text, x, y);
  g.fillStyle = colour;
  g.fillText(text, x, y);
  return true;
}
/** How big a marker is on screen; the ring of the chosen one goes round it. */
const radius = (m: Marker) => (m.kind === 'places' ? (m.colour === '#d8c8a0' ? 4 : 6) : m.kind === 'boss' ? 12 : 9) * (cw < 500 ? 0.85 : 1);
function mark(m: Marker) {
  const [x, y] = toScreen(m.x, m.y), r = radius(m);
  if (x < -20 || y < -20 || x > cw + 20 || y > ch + 20) return;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = m.kind === 'places' ? m.colour : '#1d130a';
  g.fill();
  g.lineWidth = m.kind === 'places' ? 2 : 2.200;
  g.strokeStyle = m.kind === 'places' ? '#1a1008' : m.colour;
  g.stroke();
  const glyph = GLYPH[m.kind];
  if (glyph && m.kind !== 'places') {
    g.save();
    g.translate(x, y);
    const k = (r * 1.45) / 24;
    g.scale(k, k);
    g.translate(-12, -12);
    g.fillStyle = m.kind === 'monsters' ? '#f0d8c0' : m.colour;
    g.fill(glyph, 'evenodd');
    g.restore();
  }
}

function draw() {
  frame = 0;
  const r = canvas.getBoundingClientRect();
  if (!r.width) return;
  const dpr = Math.min(2, devicePixelRatio || 1);
  cw = r.width;
  ch = r.height;
  if (canvas.width !== Math.round(cw * dpr)) canvas.width = Math.round(cw * dpr);
  if (canvas.height !== Math.round(ch * dpr)) canvas.height = Math.round(ch * dpr);
  hold();
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#131a1c';
  g.fillRect(0, 0, cw, ch);
  const s = scale(), [ox, oy] = toScreen(0, 0), narrow = cw < 500;
  g.imageSmoothingQuality = 'high';
  if (img.complete && img.naturalWidth) {
    g.filter = 'brightness(1.18) saturate(1.1)';
    g.drawImage(img, ox, oy, data.W * s, data.H * s);
    g.filter = 'none';
  }
  taken = [];
  small = [];
  g.textAlign = 'center';
  g.textBaseline = 'middle';

  /* the Deepwild: a red wash, the line itself, and a level line every ten levels */
  const line = toScreen(0, data.deepwildY)[1];
  g.fillStyle = 'rgba(128,20,8,.16)';
  g.fillRect(ox, oy, data.W * s, data.deepwildY * s);
  for (let level = 1; level <= data.deepest; level = level === 1 ? 10 : level + 10) {
    const y = line - (level - 1) * data.band * s, first = level === 1, limit = level === data.teleportMax + 0;
    g.beginPath();
    g.setLineDash(first ? [] : [7, 6]);
    g.moveTo(Math.max(0, ox), y);
    g.lineTo(Math.min(cw, ox + data.W * s), y);
    g.lineWidth = first ? 3 : limit ? 2 : 1;
    g.strokeStyle = first ? '#e0482e' : limit ? '#ff9a6a' : 'rgba(255,170,130,.55)';
    g.stroke();
    g.setLineDash([]);
    if (first || level * data.band * s > 16) {
      const text = first ? 'Level 1: the Deepwild begins' : limit && !narrow ? `Level ${level}: the last you can teleport from` : `Level ${level}`;
      g.font = `700 ${narrow ? 10 : 12}px Cinzel, Georgia, serif`;
      label(text, Math.max(0, ox) + g.measureText(text).width / 2 + 8, y - 8, narrow ? 10 : 12, '#ffc4a8');
    }
  }

  const on = markers.filter((m) => shown.has(m.kind) || m === selected);
  for (const m of on) { const [x, y] = toScreen(m.x, m.y), k = radius(m); (m.kind === 'places' || m.kind === 'boss' ? taken : small).push([x - k, y - k, x + k, y + k]); }
  for (const m of on) if (m.kind !== 'places') mark(m);
  for (const m of on) if (m.kind === 'places') mark(m);
  /* over the markers, so none of them cuts a letter out of it */
  label('THE DEEPWILD', toScreen(data.W / 2, 0)[0], Math.min(line - 26, toScreen(0, data.deepwildY * 0.42)[1]), clamp(15 * Math.sqrt(zoom) * (narrow ? 1 : 1.5), 15, 40), '#ff8a70', true, narrow ? 2 : 6);

  if (selected) {
    const [x, y] = toScreen(selected.x, selected.y), k = radius(selected) + 6;
    g.strokeStyle = '#ffd24a';
    g.lineWidth = 2.5;
    g.beginPath();
    g.arc(x, y, k, 0, Math.PI * 2);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { g.moveTo(x + dx * (k - 3), y + dy * (k - 3)); g.lineTo(x + dx * (k + 8), y + dy * (k + 8)); }
    g.stroke();
  }

  /* names: the chosen one first, then cities, towns, villages, then the rest once there is room for them */
  const name = (m: Marker, size: number, colour: string, force = false) => {
    const [x, y] = toScreen(m.x, m.y), d = radius(m) + size / 2 + 3;
    if (x < -30 || x > cw + 30) return;
    const minor = m.kind !== 'places', side = radius(m) + m.short.length * size * 0.35 + 4;
    if (label(m.short, x, y - d, size, colour, force, 0, minor) || label(m.short, x, y + d, size, colour, false, 0, minor) || minor) return;
    if (!label(m.short, x + side, y, size, colour)) label(m.short, x - side, y, size, colour);
  };
  if (selected) name(selected, narrow ? 13 : 16, '#ffe9a8', true);
  const rank = (m: Marker) => (m.kind !== 'places' ? 3 : data.places.find((p) => p.name === m.name)!.type === 'city' ? 0 : m.colour === '#d8c8a0' ? 2 : 1);
  for (const m of [...on].sort((a, b) => rank(a) - rank(b))) {
    if (m === selected) continue;
    const k = rank(m);
    if (k < 3) name(m, (k === 0 ? 17 : k === 1 ? 14.5 : 12.5) * (narrow ? 0.76 : 1) * clamp(zoom ** 0.2, 1, 1.25), k === 2 ? '#eee2c2' : '#ffe6ac');
    else if (zoom >= 2.2 || m.kind === 'boss' || m.kind === 'minigames') name(m, narrow ? 10 : 12, m.kind === 'boss' ? '#ffb27a' : '#f0e2c4');
  }
}

/* ---------------------------------------------------------------- moving about ---------------------------------------------------------------- */
function stopFlying() { cancelAnimationFrame(anim); anim = 0; }
function zoomBy(f: number, sx = cw / 2, sy = ch / 2) {
  stopFlying();
  const s = scale(), wx = cx + (sx - cw / 2) / s, wy = cy + (sy - ch / 2) / s;
  zoom = clamp(zoom * f, 1, MAX_ZOOM);
  const t = scale();
  cx = wx - (sx - cw / 2) / t;
  cy = wy - (sy - ch / 2) / t;
  hold();
  redraw();
}
function pan(dx: number, dy: number) { stopFlying(); cx += dx / scale(); cy += dy / scale(); hold(); redraw(); }
function flyTo(x: number, y: number, z: number) {
  stopFlying();
  const from = [cx, cy, zoom] as const, start = performance.now(), ms = still.matches ? 0 : 450;
  const step = (now: number) => {
    const k = ms ? clamp((now - start) / ms, 0, 1) : 1, e = 1 - (1 - k) ** 3;
    zoom = from[2] * (z / from[2]) ** e;
    cx = from[0] + (x - from[0]) * e;
    cy = from[1] + (y - from[1]) * e;
    hold();
    redraw();
    if (k < 1) anim = requestAnimationFrame(step);
  };
  step(start);
}

function select(m: Marker | null) {
  selected = m;
  $('card').innerHTML = m ? m.card() : '<p>Choose a place on the map or from the list to see what is there.</p>';
  document.querySelectorAll<HTMLElement>('[data-go]').forEach((b) => b.setAttribute('aria-pressed', String(!!m && b.dataset.go === m.id)));
  redraw();
}
function goTo(id: string) {
  const m = byId.get(id);
  if (!m) return;
  if (!shown.has(m.kind)) { shown.add(m.kind); $<HTMLInputElement>(`k-${m.kind}`).checked = true; }
  select(m);
  flyTo(m.x, m.y, Math.max(zoom, 3.200));
  const box = $('view').getBoundingClientRect();
  if (box.bottom < 120 || box.top > innerHeight - 120) $('view').scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth', block: 'center' });
}

const pointers = new Map<number, [number, number]>();
let gap = 0, moved = 0;
canvas.addEventListener('pointerdown', (e) => {
  stopFlying();
  try { canvas.setPointerCapture(e.pointerId); } catch { /* a pointer that is already gone */ }
  if (!pointers.size) moved = 0;
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (pointers.size > 1) moved = 99;
  gap = 0;
});
// no text selection while the map is being dragged
canvas.addEventListener('mousedown', (e) => { e.preventDefault(); canvas.focus({ preventScroll: true }); });
canvas.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p[0], dy = e.clientY - p[1];
  p[0] = e.clientX;
  p[1] = e.clientY;
  moved += Math.abs(dx) + Math.abs(dy);
  if (pointers.size === 1) return pan(-dx, -dy);
  const [a, b] = [...pointers.values()] as [[number, number], [number, number]], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = canvas.getBoundingClientRect();
  if (gap) zoomBy(d / gap, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top);
  gap = d;
});
const lift = (e: PointerEvent) => {
  const had = pointers.delete(e.pointerId);
  gap = 0;
  if (!had || e.type !== 'pointerup' || pointers.size || moved > 8) return;
  const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  let best: Marker | null = null, at = 22; // half of a 44 px target
  for (const m of markers) {
    if (!shown.has(m.kind)) continue;
    const [mx, my] = toScreen(m.x, m.y), d = Math.hypot(mx - x, my - y);
    if (d < at) { at = d; best = m; }
  }
  if (best) select(best);
};
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); const r = canvas.getBoundingClientRect(); zoomBy(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015)), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
canvas.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const step = 60;
  const act: Record<string, () => void> = {
    ArrowLeft: () => pan(-step, 0), ArrowRight: () => pan(step, 0), ArrowUp: () => pan(0, -step), ArrowDown: () => pan(0, step),
    '+': () => zoomBy(1.6), '=': () => zoomBy(1.6), '-': () => zoomBy(1 / 1.6), _: () => zoomBy(1 / 1.6), 0: () => flyTo(data.W / 2, data.H / 2, 1),
  };
  const run = act[e.key];
  if (run) { e.preventDefault(); run(); }
});
$('zin').onclick = () => zoomBy(1.6);
$('zout').onclick = () => zoomBy(1 / 1.6);
$('home').onclick = () => { const p = data.places.find((q) => q.start)!; select(byId.get(`place:${p.name}`)!); flyTo(p.x, p.y, 3.200); };
$('all').onclick = () => flyTo(data.W / 2, data.H / 2, 1);

/* ---------------------------------------------------------------- the lists ---------------------------------------------------------------- */
const item = (id: string, colour: string, title: string, note: string, right: string) => `<li><button type="button" data-go="${esc(id)}" aria-pressed="false"><i class="dot" style="--c:${colour}"></i><span>${esc(title)}<small>${esc(note)}</small></span><b>${esc(right)}</b></button></li>`;
const rankType = { city: 0, town: 1, village: 2 } as Record<string, number>;
const places = [...data.places].sort((a, b) => rankType[a.type]! - rankType[b.type]! || a.name.localeCompare(b.name));
const bosses = data.monsters.filter((m) => m.boss), beasts = data.monsters.filter((m) => !m.boss);
const lives = (m: (typeof data.monsters)[number]) => ('under' in m ? `Sanctum, breach outside ${m.safe[0]}` : m.key === 'stone_warden' ? `Warden’s Hollow${m.deep ? `, ${depth(m.deep)}` : ''}` : m.safe.length ? `Near ${m.safe.slice(0, 2).join(', ')}${m.deep ? '; Deepwild' : ''}` : depth(m.deep!));
$('side').innerHTML = `<section class="places"><h2>Cities, towns and villages</h2><ul>${places.map((p) => item(`place:${p.name}`, p.type === 'village' ? '#d8c8a0' : '#e8b04a', p.name, `${p.capital ? 'Capital city' : cap(p.type)}${p.has.includes('bank') ? ', bank' : ''}`, '')).join('')}</ul></section>
<section><h2>Where to train</h2>${data.gather.map((s, i) => `<details${i ? '' : ' open'}><summary>${esc(SKILL_NAME[s.skill] ?? s.skill)}</summary><ul>${s.nodes.map((n) => item(`${n.key}:0`, colourOf[s.skill as Kind], n.product, n.deep ? depth(n.deep) : `Near ${n.spots.map((p) => p.near).join(' or ')}`, `Lvl ${n.level}`)).join('')}</ul></details>`).join('')}</section>
<section><h2>New players</h2><ul>${item('court', colourOf.court, data.court.name, `South of ${data.court.near}, new players start here`, '')}</ul></section>
<section><h2>Minigames</h2><ul>${data.minigames.map((m) => item(`minigame:${m.id}`, colourOf.minigames, m.name, `By ${m.near}, ${MINIGAME[m.id]?.line ?? ''}`, '')).join('')}</ul></section>
<section><h2>Gatherings</h2><ul>${item('hall', colourOf.hall, 'The Revel Hall', `South east of ${data.hall.near}`, '')}</ul></section>
<section><h2>Bosses</h2><ul>${bosses.map((m) => item(`${m.key}:0`, colourOf.boss, m.name, lives(m), `Lvl ${m.level}`)).join('')}</ul></section>
<section><h2>Monsters</h2><ul>${beasts.map((m) => item(`${m.key}:0`, colourOf.monsters, m.name, lives(m), `Lvl ${m.level}`)).join('')}</ul></section>`;
$('side').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-go]'); if (b) goTo(b.dataset.go!); });

$('kinds').insertAdjacentHTML('beforeend', KINDS.map(([k, n, c]) => `<label><input type="checkbox" id="k-${k}"${shown.has(k) ? ' checked' : ''}><i style="--c:${c}"></i>${n}</label>`).join(''));
$('kinds').addEventListener('change', (e) => {
  const box = e.target as HTMLInputElement, k = box.id.slice(2) as Kind;
  if (box.checked) shown.add(k); else { shown.delete(k); if (selected?.kind === k) return select(null); }
  redraw();
});

// a phone opens on the starting village, close enough to read; the last button shows the whole realm
if (matchMedia('(max-width: 560px)').matches) { const s = data.places.find((p) => p.start)!; zoom = 1.9; cx = s.x; cy = s.y; }
select(null);
img.onload = redraw;
img.src = mapUrl;
new ResizeObserver(redraw).observe(canvas);
void document.fonts?.load('700 14px Cinzel').then(redraw);
