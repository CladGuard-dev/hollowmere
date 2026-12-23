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

/* tartan: dark stripes down and across, a gilt thread beside each */
export function body(P, w, x) {
  if (w.kind !== 'tartan') return;
  const z = (y) => x.front(x.tbl, y, 0.004);
  for (const sx of [-0.075, 0.075]) for (const y of [1.08, 1.2, 1.32, 1.42]) {
    P.box(0.026, 0.11, 0.006, [sx, y, z(y)], GREEN_LINE, CLOTH);
    P.box(0.005, 0.11, 0.008, [sx + 0.022, y, z(y)], GOLD, CLOTH);
  }
  for (const y of [1.1, 1.3]) { P.box(0.22, 0.022, 0.005, [0, y, z(y) - 0.002], GREEN_LINE, CLOTH); P.box(0.22, 0.022, 0.005, [0, y, -0.105], GREEN_LINE, CLOTH); }
  for (const y of [1.14, 1.24, 1.34]) P.box(0.018, 0.018, 0.012, [0, y, z(y) + 0.004], BRASS, PLATE);
  for (const s of [-1, 1]) P.box(0.05, 0.13, 0.012, [s * 0.045, 1.45, z(1.45)], tone(TARTAN, 1.35), CLOTH, [-0.25, 0, -s * 0.5]);
}
export function hips() {}
export function arm() {}
export function hands() {}
export function feet() {}
export function legs(T, S, w, s, x) {
  const lx = s * 0.095, K = x.HIP_Y - x.KNEE;
  for (const y of [x.HIP_Y - 0.13, x.HIP_Y - 0.33]) T.tube([[lx, y, 0.004, 0.082], [lx, y - 0.022, 0.004, 0.08]], OCT, GREEN_LINE, CLOTH, { capA: false, capB: false });
  for (const y of [K - 0.12, K - 0.3]) S.tube([[lx, y, -0.004, 0.065], [lx, y - 0.022, -0.004, 0.062]], OCT, GREEN_LINE, CLOTH, { capA: false, capB: false });
}

/** The lantern hangs from the left fist: brass cage, oak cap, and a flame that lights itself. */
export function shield(P, w, ax, x) {
  const hy = x.SHOULDER_Y - x.ELBOW - 0.3, cx = ax - 0.02, z = 0.07;
  P.tube([[cx, hy + 0.01, z, 0.006], [cx, hy - 0.06, z, 0.006]], 4, BRASS, PLATE);
  P.tube([[cx, hy - 0.05, z, 0.008], [cx, hy - 0.085, z, 0.07], [cx, hy - 0.1, z, 0.066]], 8, OAK, HIDE);
  P.tube([[cx, hy - 0.1, z, 0.038], [cx, hy - 0.2, z, 0.044]], 8, 0xd8902c, GLOW(1.7));
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; P.box(0.01, 0.12, 0.01, [cx + Math.sin(a) * 0.054, hy - 0.15, z + Math.cos(a) * 0.054], BRASS, PLATE); }
  P.tube([[cx, hy - 0.2, z, 0.064], [cx, hy - 0.232, z, 0.072]], 8, BRASS, PLATE);
}

/** The Wintumber cape: deep pine wool, gilt borders and embroidery, a fur collar. */
export function cape(P, w, x) {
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
    const n = 26, lo = -0.62, hi = 0.82;
    for (let i = 0; i < n; i++) {
      const a = lo + (hi - lo) * i / n, b = lo + (hi - lo) * (i + 1) / n;
      P.tube([[0, a, 0, 0.026], [0, b, 0, 0.026]], 8, i % 2 ? 0xc8c2b4 : 0x8e1c18, [0.45, 0.05, 0], { capA: i === 0, capB: false });
    }
    const c = [0, hi + 0.13, 0];
    P.tube([[0, hi, 0, 0.034], [0, hi + 0.035, 0, 0.02]], 8, BRASS, PLATE);
    const pts = Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5, r = i % 2 ? 0.045 : 0.11; return [Math.sin(a) * r, c[1] + Math.cos(a) * r, 0]; });
    for (const z of [-0.022, 0.022]) for (let i = 0; i < 10; i++) P.tri([0, c[1], z], pts[i], pts[(i + 1) % 10], 0xc99a2e, [0.35, 0.5, 0.35]);
  }
  cache.set(piece, g = P.build());
  g.userData = { head: 0.9 };
  return g;
}
