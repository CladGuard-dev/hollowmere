// Where things are, and a small piece of the real map to show it: read from the world the game has loaded.
import { TILE } from '@hollowmere/world';

const DIR = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];

/**
 * `spawns` is [{ kind, x, y }] for every creature. `find(spec, from)` gives the nearest of something on each
 * side of the Deepwild line: { safe, wild }, each { x, y } or null.
 */
export function makeFinder(world, spawns) {
  const W = world.W;
  let objects = null; // "tree:ash" -> tile numbers, read from the whole map once, on first need
  let mons = null;
  const index = () => {
    objects = new Map();
    const put = (k, i) => { let l = objects.get(k); if (!l) objects.set(k, (l = [])); l.push(i); };
    for (let i = 0; i < world.obj.length; i++) {
      const o = world.obj[i];
      if (!o) continue;
      put(o.t, i);
      if (o.k) put(`${o.t}:${o.k}`, i);
    }
    mons = new Map();
    for (const s of spawns) { let l = mons.get(s.kind); if (!l) mons.set(s.kind, (l = [])); l.push(s.y * W + s.x); }
  };
  return {
    warm() { if (!objects) index(); },
    find(spec, from) {
      if (!objects) index();
      let list;
      if (spec.mon) list = mons.get(spec.mon);
      else if (spec.t === 'chest') list = [...(objects.get('chest') ?? []), ...(objects.get('npc:banker') ?? [])];
      else list = objects.get(spec.k ? `${spec.t}:${spec.k}` : spec.t);
      const best = { safe: null, wild: null }, near = { safe: Infinity, wild: Infinity };
      for (const i of list ?? []) {
        const x = i % W, y = (i - x) / W, side = y >= world.deepwildY ? 'safe' : 'wild';
        const d = (x - from[0]) ** 2 + (y - from[1]) ** 2;
        if (d < near[side]) { near[side] = d; best[side] = { x, y }; }
      }
      return best;
    },
  };
}

/** "120 paces north-east, near Fernwick". */
export function whereWords(world, from, at) {
  const dx = at.x - from[0], dy = at.y - from[1], paces = Math.max(Math.abs(dx), Math.abs(dy));
  let town = null, td = Infinity;
  for (const s of world.settlements) {
    const d = Math.hypot(s.x - at.x, s.y - at.y);
    if (d < td) { td = d; town = s; }
  }
  const compass = (x, y) => DIR[((Math.round(Math.atan2(y, x) / (Math.PI / 4)) % 8) + 8) % 8];
  const place = !town ? '' : td <= town.r + 4 ? `in ${town.name}` : td < 220 ? `near ${town.name}` : compass(at.x - town.x, at.y - town.y) === compass(dx, dy) ? `out beyond ${town.name}` : `${compass(at.x - town.x, at.y - town.y)} of ${town.name}`;
  const way = paces <= 4 ? 'Right beside you' : `${Math.max(5, Math.round(paces / 5) * 5).toLocaleString('en-GB')} paces ${compass(dx, dy)}`;
  return `${way}, ${place}`;
}

/* ground colours by region, after the painted map: plains, forest, marsh, fells, lakes, gallows, ashen, crags */
const LAND = ['#6f8a3c', '#4c6a30', '#5d6e44', '#86806a', '#628443', '#55503f', '#6e625a', '#70685e'];
const GROUND = { [TILE.WATER]: '#35688a', [TILE.PATH]: '#b89a62', [TILE.SAND]: '#cfb878', [TILE.FLOOR]: '#8a6a44', [TILE.WALL]: '#4a3a2c', [TILE.ROCKY]: '#8a857a', [TILE.BRIDGE]: '#9a7444', [TILE.MUD]: '#6e5a38', [TILE.BOULDER]: '#5c574f', [TILE.ROAD]: '#c6a76e', [TILE.PAVING]: '#a59a86', [TILE.CITY_WALL]: '#d0c4a8' };

/** A piece of the map about `at`, one tile to `px` pixels, with the place marked and you if you are in it. */
export function drawPatch(canvas, world, at, from, px = 3) {
  const g = canvas.getContext('2d'), cw = canvas.width, ch = canvas.height;
  const cols = Math.ceil(cw / px), rows = Math.ceil(ch / px);
  const x0 = Math.round(at.x - cols / 2), y0 = Math.round(at.y - rows / 2);
  const trees = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = x0 + i, y = y0 + j, inside = x >= 0 && y >= 0 && x < world.W && y < world.H, n = y * world.W + x;
    const t = inside ? world.tiles[n] : TILE.WATER;
    g.fillStyle = GROUND[t] ?? LAND[world.region?.[n] ?? 0] ?? LAND[0];
    g.fillRect(i * px, j * px, px, px);
    const o = inside && world.obj[n];
    if (o?.t === 'tree') trees.push([i, j]);
    else if (o?.t === 'rock') (g.fillStyle = '#3c3a38'), g.fillRect(i * px, j * px, px, px);
  }
  for (const [i, j] of trees) {
    g.fillStyle = '#24381c';
    g.beginPath();
    g.arc((i + 0.5) * px, (j + 0.5) * px, px * 0.95, 0, 7);
    g.fill();
  }
  if (y0 < world.deepwildY && y0 + rows > world.deepwildY) {
    g.fillStyle = '#c23a28';
    g.fillRect(0, (world.deepwildY - y0) * px - 1, cw, 3);
  }
  const fx = (from[0] - x0 + 0.5) * px, fy = (from[1] - y0 + 0.5) * px;
  const dot = (x, y, r, fill) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = fill; g.fill(); g.lineWidth = 2; g.strokeStyle = '#160f08'; g.stroke(); };
  if (fx > 6 && fy > 6 && fx < cw - 6 && fy < ch - 6) dot(fx, fy, 5, '#fff');
  const mx = (at.x - x0 + 0.5) * px, my = (at.y - y0 + 0.5) * px;
  g.fillStyle = 'rgba(255,210,90,.3)';
  g.beginPath();
  g.arc(mx, my, 16, 0, 7);
  g.fill();
  g.save();
  g.translate(mx, my);
  g.rotate(Math.PI / 4);
  g.fillStyle = '#ffd24a';
  g.strokeStyle = '#2a1a08';
  g.lineWidth = 2.5;
  g.fillRect(-6, -6, 12, 12);
  g.strokeRect(-6, -6, 12, 12);
  g.restore();
}
