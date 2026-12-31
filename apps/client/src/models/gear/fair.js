// The Solstice Fair's wardrobe: the Frostbeard hood, the Wintumber cape, tartan pyjamas, the festival
// lantern, and the two things carried as weapons (a tube of holly paper and the candy-cane staff wrap).
// Same interface as the other gear modules (see index.js).
import { pack, tone, CLOTH, FUR, PLATE, GLOW, HIDE } from '../kit.js';

const RED = 0x5a1a18, TARTAN = 0x571c1a, GREEN_LINE = 0x1f3a26, GOLD = 0x9a7428, BRASS = 0x8d6a2c;
const FURRY = 0xb9b2a2, BEARD = 0xc4c6c4, PINE = 0x17362a, OAK = 0x4a3018, OCT = 8;

export function under(w, part) {
  return w.kind === 'tartan' && (part === 'body' || part === 'arm' || part === 'leg') ? { col: TARTAN, surf: CLOTH } : null;
}
export const handTone = () => 0x8a6450;

export function head(P, w, x) {
  const H = x.H;
  // the hood: a maroon crown, a roll of fur round the brow, ear flaps and a bobble
  P.tube([[0, H + 0.19, -0.008, 0.108, 0.116], [0, H + 0.27, -0.012, 0.096, 0.104], [0, H + 0.325, -0.03, 0.05, 0.056], [0, H + 0.34, -0.04, 0.006]], 10, RED, CLOTH, { capA: false });
  P.tube([[0, H + 0.19, -0.006, 0.119, 0.128], [0, H + 0.228, -0.006, 0.117, 0.126]], 10, FURRY, FUR, { capA: false, capB: false });
  for (const s of [-1, 1]) {
    P.tube([[s * 0.108, H + 0.2, -0.012, 0.018, 0.064], [s * 0.112, H + 0.1, -0.008, 0.02, 0.05], [s * 0.096, H + 0.03, 0.004, 0.014, 0.022]], 7, RED, CLOTH);
    P.tube([[s * 0.122, H + 0.18, -0.012, 0.008, 0.05], [s * 0.125, H + 0.08, -0.008, 0.008, 0.028]], 6, FURRY, FUR);
  }
  P.lump([0, H + 0.345, -0.05], 0.032, 0.032, 0.032, FURRY, FUR, 0.3, 4);
  if (w.kind !== 'beard') return;
  // the frosted beard: it hangs on cords from the flaps
  P.tube([[0, H + 0.07, 0.072, 0.078, 0.04], [0, H - 0.015, 0.098, 0.072, 0.036], [0, H - 0.11, 0.112, 0.046, 0.026], [0, H - 0.19, 0.11, 0.006]], 8, BEARD, FUR);
  for (const s of [-1, 1]) P.box(0.056, 0.022, 0.026, [s * 0.034, H + 0.092, 0.098], BEARD, FUR, [0, s * 0.3, s * 0.3]);
}

/* Tartan: a second skin over the garment, coloured by where each facet falls on the sett. Green bands run
   both ways and darken where they cross; a gilt thread runs between them. */
const PLAID_RED = 0x8a2018, PLAID_GREEN = 0x1d5030, PLAID_CROSS = 0x0e2818, PLAID_GOLD = 0xc09a40;
function plaid(P, pts, sides, grow = 0.005) {
  const rows = [], full = pts.map(([x, y, z, rx, rz = rx]) => [x, y, z, rx, rz]);
  for (let n = 0; n < full.length - 1; n++) {
    const a = full[n], b = full[n + 1], cuts = Math.max(1, Math.round(Math.abs(b[1] - a[1]) / 0.024));
    for (let c = n ? 1 : 0; c <= cuts; c++) rows.push(a.map((v, i) => v + (b[i] - v) * c / cuts));
  }
  const rings = rows.map(([x, y, z, rx, rz]) => Array.from({ length: sides }, (_, k) => {
    const t = (k + 0.5) / sides * Math.PI * 2;
    return [x + Math.cos(t) * (rx + grow), y, z + Math.sin(t) * (rz + grow)];
  }));
  const sett = (n) => n % 6 < 2 ? 1 : n % 6 === 4 ? 2 : 0;
  const colour = (i, k) => {
    const down = sett(k + 1), across = sett(i);
    return down === 1 && across === 1 ? PLAID_CROSS : down === 2 || across === 2 ? PLAID_GOLD : down || across ? PLAID_GREEN : PLAID_RED;
  };
  const was = P.grain;
  P.grain = 0.02;
  P.skin(rings, colour, CLOTH, { capA: false, capB: false });
  P.grain = was;
}

export function body(P, w, x) {
  if (w.kind !== 'tartan') return;
  const z = (y) => x.front(x.tbl, y, 0.008);
  plaid(P, x.tbl.slice(0, -1).map(([y, rx, rz, cz]) => [0, y, cz, rx, rz]), 24);
  for (const y of [1.14, 1.24, 1.34]) P.box(0.02, 0.02, 0.014, [0, y, z(y) + 0.006], BRASS, PLATE);
  for (const s of [-1, 1]) P.box(0.05, 0.13, 0.012, [s * 0.045, 1.455, z(1.455) + 0.004], tone(PLAID_RED, 1.3), CLOTH, [-0.25, 0, -s * 0.5]);
}
export function hips() {}
export function arm(U, F, w, s, ax, x) {
  if (w.kind !== 'tartan') return;
  const Y = x.SHOULDER_Y, E = x.SHOULDER_Y - x.ELBOW;
  plaid(U, [[ax, Y - 0.008, 0, 0.066, 0.07], [ax + s * 0.004, Y - 0.11, 0, 0.059], [ax, E - 0.012, 0, 0.047]], 12);
  plaid(F, [[ax, E + 0.025, 0, 0.046], [ax, E - 0.07, 0, 0.052], [ax, E - 0.22, 0.004, 0.034]], 12);
}
export function hands() {}
export function feet() {}
export function legs(T, S, w, s, x) {
  const lx = s * 0.095, Y = x.HIP_Y, K = x.HIP_Y - x.KNEE;
  plaid(T, [[lx, Y + 0.02, 0, 0.082], [lx, Y - 0.2, 0.004, 0.077], [lx, K - 0.01, 0, 0.056]], 12);
  plaid(S, [[lx, K + 0.02, 0, 0.056], [lx, K - 0.1, -0.006, 0.064], [lx, K - 0.25, -0.003, 0.047], [lx, K - 0.38, 0, 0.04]], 12);
}

/* The Crucible's wares (crucible.ts): lanterns that burn another colour, and ragged cloaks, for looks only. */
const FLAME = { lantern_ash: [0x9ad8a8, 0x2e3030], lantern_gloom: [0x8a48e8, 0x241c28], lantern_dawn: [0xffe6a8, 0x6a5a3a], lantern_drowned: [0x3ad8b0, 0x24403a], lantern_convoy: [0x4a86e0, 0x2a2620] };
const CLOAK = {
  cloak_ashen: { cloth: 0x4c4844, edge: 0x8a847a, mark: 0x1c1a1a },
  cloak_gloom: { cloth: 0x241834, edge: 0x6a3a8a, mark: 0xa06ad0 },
  cloak_ember: { cloth: 0x3a100c, edge: 0xb0481c, mark: 0xe0902c },
  cloak_vigil: { cloth: 0x14202c, edge: 0xb89a50, mark: 0xe8d8a0 },
  cloak_grave: { cloth: 0x161a14, edge: 0xb8b0a0, mark: 0xd8d0bc },
  cloak_drowned: { cloth: 0x122420, edge: 0x2e5a44, mark: 0x8ac8a8 },
  cloak_sunken: { cloth: 0x0e1c30, edge: 0x8a6a24, mark: 0xc8a23c },
  cloak_convoy: { cloth: 0x14181c, edge: 0x5a4a2a, mark: 0xc8a050 },
  cloak_cinder: { cloth: 0x7a1e10, edge: 0x2a1008, mark: 0xf08a30 },
  cloak_crow: { cloth: 0x1c3446, edge: 0x6a8aa4, mark: 0xb8ccd8 },
};

/** A hooded man's cloak: torn at the hem, with its own mark on the back. */
function arenaCloak(P, c, x) {
  const Y = x.CAPE_Y, cols = 8, rows = 5;
  const at = (i, j, lift = 0) => {
    const u = i / cols - 0.5, v = j / rows, len = 1.02 - (j === rows ? (i % 2 ? 0.14 : 0) + (i % 3) * 0.03 : 0);
    return [u * (0.4 + v * 0.34), Y + 0.015 - v * len, -0.17 - v * 0.11 - (i % 2 ? 0.045 : -0.012) * (0.25 + v) + u * u * 0.16 - lift];
  };
  const back = (i, j) => { const p = at(i, j); return [p[0], p[1], p[2] + 0.02]; };
  P.mud = 0.7;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const col = j === rows - 1 ? c.edge : tone(c.cloth, i % 2 ? 1.15 : 0.82);
    P.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), col, CLOTH);
    P.quad(back(i, j), back(i + 1, j), back(i + 1, j + 1), back(i, j + 1), tone(c.cloth, 0.55), CLOTH);
  }
  const p = at(4, 2, 0.014);
  P.box(0.11, 0.11, 0.006, p, c.mark, CLOTH, [0, 0, 0.78]);
  P.box(0.05, 0.05, 0.01, p, c.cloth, CLOTH, [0, 0, 0.78]);
  P.box(0.018, 0.19, 0.008, p, c.mark, CLOTH);
  for (let i = 0; i <= 12; i++) { const a = (i / 12 - 0.5) * 3.3; P.lump([Math.sin(a) * 0.19, Y + 0.04 - Math.abs(Math.sin(a)) * 0.03, -Math.cos(a) * 0.14 - 0.012], 0.055, 0.045, 0.055, i % 2 ? c.cloth : tone(c.cloth, 0.75), CLOTH, 0.35, i); }
}

/** The lantern hangs from the left fist: brass cage, oak cap, and a flame that lights itself. */
export function shield(P, w, ax, x) {
  const hy = x.SHOULDER_Y - x.ELBOW - 0.3, cx = ax - 0.02, z = 0.07;
  const [flame, BRASS_] = FLAME[w.kind] ?? [0xd8902c, BRASS];
  P.tube([[cx, hy + 0.01, z, 0.006], [cx, hy - 0.06, z, 0.006]], 4, BRASS_, PLATE);
  P.tube([[cx, hy - 0.05, z, 0.008], [cx, hy - 0.085, z, 0.07], [cx, hy - 0.1, z, 0.066]], 8, OAK, HIDE);
  P.tube([[cx, hy - 0.1, z, 0.038], [cx, hy - 0.2, z, 0.044]], 8, flame, GLOW(1.7));
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; P.box(0.01, 0.12, 0.01, [cx + Math.sin(a) * 0.054, hy - 0.15, z + Math.cos(a) * 0.054], BRASS_, PLATE); }
  P.tube([[cx, hy - 0.2, z, 0.064], [cx, hy - 0.232, z, 0.072]], 8, BRASS_, PLATE);
}

/** The Wintumber cape: deep pine wool, gilt borders and embroidery, a fur collar. */
export function cape(P, w, x) {
  if (CLOAK[w.kind]) return arenaCloak(P, CLOAK[w.kind], x);
  const Y = x.CAPE_Y, cols = 8, rows = 5, len = 1.06;
  const at = (i, j, lift = 0) => {
    const u = i / cols - 0.5, v = j / rows;
    return [u * (0.4 + v * 0.36), Y + 0.015 - v * len, -0.17 - v * 0.11 - (i % 2 ? 0.04 : -0.012) * (0.25 + v) + u * u * 0.16 - lift];
  };
  const back = (i, j) => { const p = at(i, j); return [p[0], p[1], p[2] + 0.02]; };
  P.mud = 0.5;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const edge = j === rows - 1 || i === 0 || i === cols - 1, col = edge ? GOLD : i % 2 ? tone(PINE, 1.15) : tone(PINE, 0.8);
    P.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), col, edge ? PLATE : CLOTH);
    P.quad(back(i, j), back(i + 1, j), back(i + 1, j + 1), back(i, j + 1), tone(PINE, 0.55), CLOTH);
  }
  for (const i of [2, 4, 6]) for (const j of [1.6, 3, 3.9]) {
    const p = at(i, j, 0.012);
    P.box(0.035, 0.035, 0.006, p, GOLD, PLATE, [0, 0, 0.78]);
    P.box(0.008, 0.075, 0.005, p, GOLD, PLATE);
  }
  for (let i = 0; i <= 12; i++) { const a = (i / 12 - 0.5) * 3.3; P.lump([Math.sin(a) * 0.19, Y + 0.045 - Math.abs(Math.sin(a)) * 0.03, -Math.cos(a) * 0.14 - 0.012], 0.05, 0.04, 0.05, i % 2 ? FURRY : tone(FURRY, 0.85), FUR, 0.35, i); }
}

/* A striped cane: each facet takes its colour from a band that winds round as it climbs. */
export function candy(P, lo, hi, r, pitch, sides = 12) {
  const n = Math.round((hi - lo) / (pitch / sides * 2));
  const rings = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: sides }, (_, k) => {
    const t = k / sides * Math.PI * 2;
    return [Math.cos(t) * r, lo + (hi - lo) * i / n, Math.sin(t) * r];
  }));
  const was = P.grain;
  P.grain = 0.02;
  P.skin(rings, (i, k) => (Math.floor(i / 2 + k * 2 / sides * 2) % 2 ? 0xe8e2d4 : 0xa81c18), [0.45, 0.05, 0]);
  P.grain = was;
}
/* A gold star, centre height y and point radius r, inside a gilt hoop of radius `hoop`. */
export function star(P, y, r, hoop) {
  P.tube([[0, y - hoop - 0.04, 0, r * 0.3], [0, y - hoop + 0.015, 0, r * 0.18]], 8, BRASS, PLATE);
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2, b = (i + 1) / 16 * Math.PI * 2;
    P.tube([[Math.sin(a) * hoop, y + Math.cos(a) * hoop, 0, r * 0.13], [Math.sin(b) * hoop, y + Math.cos(b) * hoop, 0, r * 0.13]], 6, 0xb8862a, PLATE);
  }
  const pts = Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; return [Math.sin(a) * q, y + Math.cos(a) * q, 0]; });
  for (const z of [-r * 0.28, r * 0.28]) for (let i = 0; i < 10; i++) P.tri([0, y, z], pts[i], pts[(i + 1) % 10], i % 2 ? 0xf0c040 : 0xd8a428, GLOW(0.55), [0, y, 0]);
}

/* ---------- the two carried as weapons: grip at the origin, up the y axis ---------- */
const cache = new Map();
export function weapon(piece) {
  if (piece !== 'tube' && piece !== 'staff_candy') return null;
  let g = cache.get(piece);
  if (g) return g;
  const P = pack([0, 0, 0], 0.09);
  if (piece === 'tube') {
    P.tube([[0, -0.1, 0, 0.048], [0, 0.72, 0, 0.048]], 10, 0xa99c78, CLOTH);
    for (let i = 0; i < 9; i++) {
      const y = -0.02 + i * 0.085, a = i * 2.4;
      P.box(0.03, 0.045, 0.008, [Math.sin(a) * 0.05, y, Math.cos(a) * 0.05], 0x2c5234, CLOTH, [0, a, 0.7]);
      P.box(0.016, 0.016, 0.01, [Math.sin(a + 0.6) * 0.052, y + 0.02, Math.cos(a + 0.6) * 0.052], 0x8e1f1a, CLOTH, [0, a, 0]);
    }
    P.tube([[0, 0.1, 0, 0.052], [0, 0.135, 0, 0.052]], 10, RED, CLOTH, { capA: false, capB: false });
  } else {
    // bold red and white stripes wound round a stout cane, a gilt ring and a great gold star
    candy(P, -0.62, 0.8, 0.036, 0.105);
    star(P, 0.99, 0.15, 0.18);
  }
  cache.set(piece, g = P.build());
  g.userData = { head: 0.9 };
  return g;
}
