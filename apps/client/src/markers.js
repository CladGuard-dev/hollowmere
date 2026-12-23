/*
 * Ground markers the player can turn on: safe spots, fishing spots, resources and a boss's reach.
 * Nothing here is made up. Reach, line of sight and the leash come from the rules the server fights
 * with (packages/world/src/reach.ts), and gathering needs from the same node table it gathers by.
 */
import { safeSpots, strikeTiles, resourceNodeKey } from '@hollowmere/world';

/** The only boss on the map. It has no wind-up attacks: what can be marked is what it can strike. */
const BOSSES = new Set(['stone_warden']);
export const MARKER_KINDS = [
  ['safe', 'Safe spots', 'No creature near by can get to you here, and one is in range to shoot. They are rare. Needs a bow or staff in hand.'],
  ['fish', 'Fishing spots', 'Bright: you can fish it now. Grey: you lack the level or the tool.'],
  ['nodes', 'Trees, ore and flax', 'Bright: you can gather it now. Grey with a number: the level it needs.'],
  ['boss', 'Boss reach', 'Every tile the Stone Warden can strike from where it stands.'],
];
const KEY = 'hm_marks';
/** How far from the player tiles are marked. */
export const NEAR = 14;
const SAFE_NEAR = 11;

export function loadMarkerChoice() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* nothing kept */ }
  return Object.fromEntries(MARKER_KINDS.map(([k]) => [k, saved?.[k] === true]));
}

/* ---------- what to mark (no drawing in here, so it can be tested on its own) ---------- */

export function bossReach(world, mons, px, py, open) {
  const tiles = new Set();
  for (const m of mons) if (BOSSES.has(m.kind) && Math.max(Math.abs(m.x - px), Math.abs(m.y - py)) <= NEAR + m.range) strikeTiles(world, m.x, m.y, m.range, tiles);
  const W = world.W;
  return [...tiles].map((i) => [i % W, (i - (i % W)) / W]).filter(([x, y]) => open(x, y));
}

/**
 * Fishing spots and gathering nodes round the player: [{ x, y, kind: 'fish'|'node', state, level }].
 * state: 'ready', 'locked' (level or tool), or 'spent' (cut or mined out, and growing back).
 */
export function resources(world, { px, py, object, spent, node, level, hasTool }) {
  const out = [], W = world.W;
  for (let y = py - NEAR; y <= py + NEAR; y++)
    for (let x = px - NEAR; x <= px + NEAR; x++) {
      if (!world.inBounds(x, y)) continue;
      const i = y * W + x, gone = spent(i), o = gone ?? object(i);
      if (!o) continue;
      const key = resourceNodeKey(o), def = key && node(key);
      if (!def) continue;
      const short = level(def.skill) < def.level;
      out.push({ x, y, kind: o.t === 'spot' ? 'fish' : 'node', level: short ? def.level : 0, state: gone ? 'spent' : short || (def.tool !== 'hands' && !hasTool(def.tool)) ? 'locked' : 'ready' });
    }
  return out;
}

/* ---------- drawing ---------- */

const CELLS = 8, PX = 64, ROOM = 1600;
const PATTERNS = ['fish', 'node', 'locked', 'spent'];
const OAK = '#1c1108';
/* Areas are a faint wash with one line round the outside, so the ground still reads through them. */
const AREAS = { safe: { fill: 'rgba(2,38,36,.36)', edge: '#2a5c46' }, boss: { fill: 'rgba(72,6,2,.32)', edge: '#74180a' } };
/** A side of a tile with no marked neighbour, as a bit: [bit, dx, dy, x0, y0, x1, y1]. */
const SIDES = [[1, 0, -1, 0, 3, 64, 3], [2, 1, 0, 61, 0, 61, 64], [4, 0, 1, 0, 61, 64, 61], [8, -1, 0, 3, 0, 3, 64]];

function paintArea(g, { fill, edge }, mask) {
  g.beginPath(); g.rect(0, 0, PX, PX); g.clip();
  g.fillStyle = fill; g.fillRect(0, 0, PX, PX);
  for (const [colour, width] of [['rgba(12,8,4,.7)', 10], [edge, 5]]) {
    g.strokeStyle = colour; g.lineWidth = width; g.beginPath();
    for (const [bit, , , x0, y0, x1, y1] of SIDES) if (mask & bit) { g.moveTo(x0, y0); g.lineTo(x1, y1); }
    g.stroke();
  }
}

/** Every tile of an area with the pattern that draws the outline where the area stops. */
export function outlined(kind, tiles) {
  const inside = new Set(tiles.map(([x, y]) => `${x},${y}`));
  return tiles.map(([x, y]) => ({ x, y, grow: 0, pattern: `${kind}:${SIDES.reduce((m, [bit, dx, dy]) => (inside.has(`${x + dx},${y + dy}`) ? m : m | bit), 0)}` }));
}

function paint(g, name) {
  const line = (colour, width, path) => {
    for (const [c, w] of [[OAK, width + 5], [colour, width]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); path(); g.stroke(); }
  };
  const corners = (n) => () => {
    for (const [x, y, dx, dy] of [[6, 6, 1, 1], [58, 6, -1, 1], [58, 58, -1, -1], [6, 58, 1, -1]]) { g.moveTo(x + dx * n, y); g.lineTo(x, y); g.lineTo(x, y + dy * n); }
  };
  if (name === 'fish') {
    g.fillStyle = 'rgba(24,100,124,.45)'; g.fillRect(3, 3, 58, 58);
    line('#4fb6cf', 5, () => g.arc(32, 32, 25, 0, Math.PI * 2));
    line('#e39b38', 4, corners(12));
  } else if (name === 'node') {
    g.fillStyle = 'rgba(197,155,82,.22)'; g.fillRect(4, 4, 56, 56);
    line('#e39b38', 6, corners(17));
  } else if (name === 'locked') {
    g.fillStyle = 'rgba(30,24,20,.42)'; g.fillRect(4, 4, 56, 56);
    line('#8d8375', 4, corners(15));
  } else if (name === 'spent') {
    g.setLineDash([7, 7]); line('#75695a', 3, () => g.rect(9, 9, 46, 46)); g.setLineDash([]);
  }
}

/** One mesh for every marker: a quad per tile, laid over the ground. */
export function makeMarkerLayer(THREE, scene, height) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = CELLS * PX;
  const g = canvas.getContext('2d');
  const cells = new Map();
  const texture = new THREE.CanvasTexture(canvas);
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  function cell(name) {
    let n = cells.get(name);
    if (n !== undefined) return n;
    cells.set(name, (n = cells.size));
    g.save();
    g.translate((n % CELLS) * PX, Math.floor(n / CELLS) * PX);
    const [kind, mask] = name.split(':');
    if (AREAS[kind]) paintArea(g, AREAS[kind], Number(mask));
    else paint(g, name);
    g.restore();
    texture.needsUpdate = true;
    return n;
  }
  PATTERNS.forEach(cell);

  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(ROOM * 12), 3), uv = new THREE.BufferAttribute(new Float32Array(ROOM * 8), 2);
  const index = new Uint16Array(ROOM * 6);
  for (let q = 0; q < ROOM; q++) index.set([0, 2, 1, 1, 2, 3].map((v) => q * 4 + v), q * 6);
  geo.setAttribute('position', pos);
  geo.setAttribute('uv', uv);
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.visible = false;
  scene.add(mesh);

  return {
    mesh,
    /** `list` is [{ x, y, pattern, grow, level? }]; `level` fixes a flat height (water). */
    set(list) {
      const n = Math.min(list.length, ROOM);
      for (let q = 0; q < n; q++) {
        const { x, y, pattern, grow, flat } = list[q];
        /* half a texel in from each side, so one cell never bleeds into the next */
        const c = cell(pattern), t = 0.5 / (CELLS * PX), u = (c % CELLS) / CELLS + t, v = 1 - Math.floor(c / CELLS) / CELLS - t, s = 1 / CELLS - 2 * t;
        let k = q * 4;
        for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          const wx = x + (dx ? 1 + grow : -grow), wz = y + (dy ? 1 + grow : -grow);
          pos.setXYZ(k, wx, flat ?? height(wx, wz) + 0.06, wz);
          uv.setXY(k, u + dx * s, v - dy * s);
          k++;
        }
      }
      pos.needsUpdate = uv.needsUpdate = true;
      geo.setDrawRange(0, n * 6);
      mesh.visible = n > 0;
      return n;
    },
  };
}

/**
 * The markers in the running game. `h.look()` says what is true this moment; the layer is rebuilt
 * only when that changes, and looked at a few times a second.
 */
export function makeMarkers(h) {
  const layer = makeMarkerLayer(h.THREE, h.scene, h.height);
  const on = loadMarkerChoice(), cache = new Map();
  let next = 0, was = '', last = { safe: [], boss: [], resources: [] };
  const any = () => Object.values(on).some(Boolean);

  function build(s) {
    const list = [];
    const safe = on.safe && s.online ? safeSpots(h.world, { px: s.px, py: s.py, near: SAFE_NEAR, range: s.range, mons: s.mons, open: s.open, cache }) : [];
    const boss = on.boss && s.online ? bossReach(h.world, s.mons, s.px, s.py, s.open) : [];
    const found = on.fish || on.nodes ? resources(h.world, { px: s.px, py: s.py, ...s }).filter((r) => on[r.kind === 'fish' ? 'fish' : 'nodes']) : [];
    list.push(...outlined('boss', boss), ...outlined('safe', safe));
    for (const r of found) {
      /* the level a locked one needs is written above it by the game, where the rock cannot hide it */
      const pattern = r.state === 'ready' ? (r.kind === 'fish' ? 'fish' : 'node') : r.state;
      list.push({ x: r.x, y: r.y, pattern, grow: r.kind === 'fish' ? 0 : 0.14, ...(r.kind === 'fish' ? { flat: h.water } : {}) });
    }
    last = { safe, boss, resources: found };
    layer.set(list);
  }

  return {
    on,
    any,
    set(kind, value) {
      on[kind] = !!value;
      try { localStorage.setItem(KEY, JSON.stringify(on)); } catch { /* kept for this visit only */ }
      next = 0;
      was = '';
    },
    frame(now) {
      if (!any()) { if (layer.mesh.visible) layer.set([]); last = { safe: [], boss: [], resources: [] }; return; }
      if (now < next) return;
      next = now + 250;
      const s = h.look();
      const sig = `${s.online}|${s.px},${s.py}|${s.range}|${s.stamp}|${s.mons.map((m) => `${m.id},${m.x},${m.y}`).join(';')}`;
      if (sig === was) return;
      was = sig;
      build(s);
    },
    /** What is marked right now, for the panel's notes and the browser check. */
    marked: () => last,
  };
}
