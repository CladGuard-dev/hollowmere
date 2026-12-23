// The Wyrdmere Chronicle Cape: the island's book, worn. Soot-black wool lined in oxblood, a hem cut into
// page-tails, a raven-feather mantle, and on the back a bound and sealed leaf hung with ribbons. The gilded
// one (`kind`) is edged and cornered in old gold like a binding; the plain one in cold iron.
// Same interface as the other gear modules (see index.js).
import { tone, CLOTH, PLATE, HIDE, HORN, FUR } from '../kit.js';
import { hang, drape, capeCollar } from './cape.js';

const SOOT = 0x1a1719, BLOOD = 0x4a1014, GOLD = 0xb08a30, IRON = 0x55555c, VELLUM = 0x9c8a66, INK = 0x241a12, WAX = 0x6e120e, FEATHER = 0x121218;
const COLS = 8, LEN = 1.08;

export function cape(P, w, x) {
  const gilt = w.kind === 'gilded', edge = gilt ? GOLD : IRON, Y = x.CAPE_Y;
  // the hem falls in tails, the two outermost longest, like ribbon markers left in a book
  const TAIL = [0.1, -0.04, 0.03, -0.07, 0.0, -0.07, 0.03, -0.04, 0.1];
  const at = (i, j) => {
    const u = i / COLS - 0.5, v = j / 6, a = Math.floor(i), tail = TAIL[a] + (TAIL[Math.ceil(i)] - TAIL[a]) * (i - a);
    return [u * (0.4 + v * 0.36), Y + 0.015 - v * (LEN + tail * v), hang(u, v, i, LEN)];
  };
  const face = (i, k) => (k === 5 ? tone(edge, 0.95) : i === 0 || i === COLS - 1 ? tone(edge, 0.8) : k === 4 ? tone(BLOOD, 1.05) : tone(SOOT, i % 2 ? 0.8 : 1.15));
  drape(P, at, COLS, [0, 1, 2, 3, 4, 5.72, 6], { face, lining: BLOOD, edge: tone(edge, 0.7), surf: CLOTH });
  capeCollar(P, Y, tone(SOOT, 1.2), edge, CLOTH, PLATE);

  // the leaf: vellum in a binding frame, lines of names, held by a wax seal
  const on = (u, v, lift = 0.022) => { const i = (u + 0.5) * COLS, p = at(Math.max(0, Math.min(COLS, i)), v * 6); return [p[0], p[1], p[2] - lift]; };
  const patch = (u0, u1, v0, v1, col, surf, lift) => {
    for (let n = 0; n < 4; n++) {
      const a = u0 + (u1 - u0) * n / 4, b = u0 + (u1 - u0) * (n + 1) / 4;
      for (let m = 0; m < 3; m++) {
        const c = v0 + (v1 - v0) * m / 3, d = v0 + (v1 - v0) * (m + 1) / 3;
        P.quad(on(a, c, lift), on(b, c, lift), on(b, d, lift), on(a, d, lift), col, surf, [0, Y - 0.5, 0.4]);
      }
    }
  };
  patch(-0.27, 0.27, 0.19, 0.66, tone(edge, 0.9), PLATE, 0.02);
  patch(-0.235, 0.235, 0.215, 0.635, VELLUM, HIDE, 0.028);
  for (let r = 0; r < 6; r++) {
    const v = 0.25 + r * 0.047;
    for (const [a, b] of r % 2 ? [[-0.2, -0.03], [0.01, 0.17]] : [[-0.2, -0.09], [-0.06, 0.2]]) patch(a, b, v, v + 0.014, INK, CLOTH, 0.034);
  }
  for (const [u, v] of [[-0.27, 0.19], [0.27, 0.19], [-0.27, 0.66], [0.27, 0.66]]) P.box(0.04, 0.04, 0.012, on(u, v, 0.034), edge, PLATE, [0, 0, 0.78]);
  // the seal and its two ribbons
  for (const [du, len] of [[-0.05, 0.19], [0.055, 0.15]]) patch(du - 0.028, du + 0.028, 0.62, 0.62 + len, BLOOD, CLOTH, 0.038);
  P.lump(on(0, 0.62, 0.042), 0.05, 0.05, 0.018, WAX, HORN, 0.25, 7);
  P.box(0.012, 0.05, 0.006, on(0, 0.62, 0.064), tone(edge, 1.1), PLATE);
  P.box(0.036, 0.012, 0.006, on(0, 0.605, 0.064), tone(edge, 1.1), PLATE);
  // a tally stitched above the tails, gilt only when every saga is written
  if (gilt) for (let n = 0; n < 10; n++) patch(-0.38 + n * 0.08, -0.36 + n * 0.08, 0.735, 0.775, GOLD, PLATE, 0.026);

  // the raven mantle: two rows of long feathers over the shoulders
  for (let row = 0; row < 2; row++) for (let k = 0; k <= 10; k++) {
    const a = (k / 10 - 0.5) * (row ? 3.3 : 3.6), rx = 0.17 + row * 0.055, rz = 0.135 + row * 0.052, top = Y + 0.075 - row * 0.03 - Math.abs(Math.sin(a)) * 0.022;
    const c = [Math.sin(a) * rx, top, -Math.cos(a) * rz - 0.014], tip = [Math.sin(a) * (rx + 0.05), top - 0.095 - (k % 2) * 0.025 - row * 0.01, -Math.cos(a) * (rz + 0.06) - 0.014];
    const s = [Math.cos(a) * 0.036, 0, Math.sin(a) * 0.036];
    P.quad([c[0] - s[0], c[1], c[2] - s[2]], [c[0] + s[0], c[1], c[2] + s[2]], [tip[0] + s[0] * 0.35, tip[1], tip[2] + s[2] * 0.35], tip, tone(FEATHER, k % 2 ? 1.5 : 1), FUR, [0, Y - 0.2, 0]);
  }
  // the clasp chain across the throat
  P.tube([[-0.17, Y + 0.035, -0.07, 0.014], [0, Y - 0.03, 0.135, 0.016], [0.17, Y + 0.035, -0.07, 0.014]], 6, edge, PLATE);
  for (const s of [-1, 1]) P.lump([s * 0.172, Y + 0.04, -0.072], 0.035, 0.035, 0.022, edge, PLATE, 0.15, 3);
}
