// Pack pictures for the necklaces, rings and back items (game-data/src/jewels.ts): one drawing per shape, in each thing's own two colours.
import { JEWEL_ART } from '@hollowmere/game-data';
import { tone, GLOW, HIDE, CLOTH, HORN } from './models/kit.js';

const METAL = [0.45, 0.25, 0.2], GEM = [0.2, 0.6, 0.35];
/** A loop of metal or cord in the flat of the picture, squashed by `sy`. */
const loop = (P, x, y, z, r, w, col, mat, sy = 1, sides = 7) => P.tube(Array.from({ length: 19 }, (_, i) => { const a = i / 18 * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r * sy, z, w]; }), sides, col, mat);
const stone = (P, x, y, z, r, col) => P.lump([x, y, z], r, r * 1.1, r * 0.7, col, GEM, 0.08, 5, 1);
/** The string of a necklace: a V of a loop that the hanging thing sits under. */
const neck = (P, col, mat, w = 0.02) => P.tube([[-0.06, -0.12, 0.02, w], [-0.24, 0.04, 0, w], [-0.3, 0.24, 0, w], [-0.18, 0.4, 0, w], [0, 0.45, 0, w], [0.18, 0.4, 0, w], [0.3, 0.24, 0, w], [0.24, 0.04, 0, w], [0.06, -0.12, 0.02, w]], 6, col, mat);
/** Separate links or beads strung along the same curve. */
const strung = (P, col, mat, r, n) => { for (let i = 0; i <= n; i++) { const a = -Math.PI * 0.38 + i / n * Math.PI * 1.76; P.lump([Math.cos(a) * 0.31, 0.14 + Math.sin(a) * 0.3, 0], r, r, r * 0.8, i % 2 ? tone(col, 0.75) : col, mat, 0.1, i + 2); } };

/** The two casting moulds: a clay block with the shape pressed into it. */
const mould = (shape) => (P) => { P.box(0.6, 0.62, 0.16, [0, 0, 0], 0x7a5a42, HIDE); P.box(0.5, 0.52, 0.02, [0, 0, 0.085], 0x5a402e, HIDE); loop(P, 0, shape === 'neck' ? 0.04 : 0, 0.1, shape === 'neck' ? 0.19 : 0.13, shape === 'neck' ? 0.028 : 0.05, 0x1c1614, HIDE); if (shape === 'neck') P.lump([0, -0.17, 0.1], 0.07, 0.08, 0.02, 0x1c1614, HIDE, 0, 3, 1); else P.lump([0, 0.15, 0.1], 0.07, 0.06, 0.02, 0x1c1614, HIDE, 0, 3, 1); };

/** Draw functions: (P, main colour, trim). */
const SHAPES = {
  band: (P, a, b) => { loop(P, 0, 0, 0, 0.27, 0.075, a, METAL, 0.82, 9); loop(P, 0, 0, 0.066, 0.27, 0.018, b, METAL, 0.82, 4); },
  signet: (P, a, b) => { loop(P, 0, -0.07, 0, 0.25, 0.06, a, METAL, 0.9, 9); P.tube([[0, 0.17, -0.02, 0.13], [0, 0.17, 0.1, 0.12]], 8, a, METAL); stone(P, 0, 0.17, 0.12, 0.075, b); },
  stone: (P, a, b) => { loop(P, 0, -0.08, 0, 0.25, 0.048, a, METAL, 0.9, 8); for (const s of [-1, 1]) P.tube([[s * 0.11, 0.12, 0.03, 0.035], [s * 0.09, 0.28, 0.06, 0.012]], 5, a, METAL); P.tube([[0, 0.12, 0.02, 0.05], [0, 0.22, 0.05, 0.13], [0, 0.31, 0.04, 0.09], [0, 0.37, 0.02, 0.004]], 7, b, GEM); },
  twist: (P, a, b) => { for (const [c, off] of [[a, 0], [b, Math.PI]]) P.tube(Array.from({ length: 49 }, (_, i) => { const t = i / 48 * Math.PI * 2, r = 0.27 + Math.cos(t * 6 + off) * 0.035; return [Math.cos(t) * r, Math.sin(t) * r * 0.84, Math.sin(t * 6 + off) * 0.035, 0.038]; }), 6, c, METAL); },
  claw: (P, a, b) => { loop(P, 0, -0.06, 0, 0.26, 0.058, a, METAL, 0.86, 9); for (const [x, lean] of [[-0.15, -0.14], [0, 0], [0.15, 0.14]]) P.spike([x, 0.12 - Math.abs(x) * 0.35, 0.02], [x + lean, 0.36 - Math.abs(x) * 0.6, 0.06], 0.06, b, HORN); },
  cord: (P, a, b) => { neck(P, a, CLOTH, 0.016); P.lump([0, -0.2, 0.03], 0.12, 0.14, 0.07, b, HORN, 0.14, 7, 1); loop(P, 0, -0.09, 0.03, 0.04, 0.014, a, CLOTH); },
  chain: (P, a, b) => { strung(P, a, METAL, 0.042, 22); P.tube([[0, -0.2, -0.02, 0.14], [0, -0.2, 0.05, 0.13]], 6, a, METAL); stone(P, 0, -0.2, 0.07, 0.075, b); },
  torc: (P, a, b) => { P.tube(Array.from({ length: 23 }, (_, i) => { const t = -Math.PI * 0.33 + i / 22 * Math.PI * 1.66; return [Math.cos(t) * 0.32, 0.06 + Math.sin(t) * 0.3, 0, 0.06]; }), 8, a, METAL); for (const s of [-1, 1]) P.lump([s * 0.165, -0.2, 0], 0.085, 0.085, 0.07, a, METAL, 0.1, 3 + s, 1); stone(P, 0, -0.3, 0.04, 0.1, b); loop(P, 0, -0.3, 0.03, 0.11, 0.022, a, METAL); },
  locket: (P, a, b) => { neck(P, a, METAL); P.tube([[0, -0.26, -0.02, 0.17, 0.19], [0, -0.26, 0.07, 0.16, 0.18]], 12, a, METAL); loop(P, 0, -0.26, 0.085, 0.11, 0.016, tone(a, 1.4), METAL, 1.12, 5); stone(P, 0, -0.26, 0.09, 0.055, b); },
  beads: (P, a, b) => { strung(P, a, HORN, 0.062, 17); P.lump([0, -0.2, 0.03], 0.09, 0.09, 0.07, b, HORN, 0.1, 9, 1); for (const x of [-0.04, 0.04]) P.tube([[x * 0.5, -0.27, 0.03, 0.016], [x * 1.6, -0.44, 0.03, 0.008]], 4, b, CLOTH); },
  coin: (P, a, b) => { neck(P, b, HIDE); P.tube([[0, -0.24, -0.02, 0.2], [0, -0.24, 0.03, 0.2]], 14, a, METAL); loop(P, 0, -0.24, 0.04, 0.165, 0.018, tone(a, 1.35), METAL, 1, 5); P.box(0.055, 0.2, 0.02, [0, -0.24, 0.045], tone(a, 0.65), METAL); P.box(0.15, 0.05, 0.02, [0, -0.21, 0.046], tone(a, 0.65), METAL); },
  bell: (P, a, b) => { neck(P, b, CLOTH, 0.018); loop(P, 0, -0.14, 0.02, 0.05, 0.016, a, METAL); P.tube([[0, -0.17, 0.02, 0.05], [0, -0.22, 0.02, 0.11], [0, -0.34, 0.02, 0.13], [0, -0.42, 0.02, 0.18]], 11, a, METAL, { capB: false }); P.lump([0, -0.45, 0.04], 0.045, 0.045, 0.045, tone(a, 0.6), METAL, 0, 4, 1); },
  cloak: (P, a, b) => { P.tube([[0, -0.42, 0, 0.33, 0.09], [0, -0.14, 0, 0.24, 0.11], [0, 0.16, 0, 0.19, 0.11], [0, 0.28, 0, 0.1, 0.08]], 11, a, CLOTH); for (const x of [-0.14, 0, 0.14]) P.tube([[x * 0.5, 0.18, 0.11, 0.012], [x * 1.4, -0.4, 0.095, 0.022]], 5, tone(a, 0.65), CLOTH); P.tube([[0, -0.42, 0, 0.338, 0.098], [0, -0.37, 0, 0.325, 0.1]], 11, b, CLOTH, { capA: false, capB: false }); P.tube([[-0.13, 0.25, 0.1, 0.022], [0, 0.2, 0.14, 0.022], [0.13, 0.25, 0.1, 0.022]], 5, b, HIDE); P.lump([0, 0.2, 0.16], 0.045, 0.045, 0.03, b, METAL, 0, 3, 1); },
  quiver: (P, a, b) => { for (const x of [-0.07, 0.03, 0.12]) { P.tube([[x, 0.05, 0, 0.014], [x + 0.11, 0.42, 0, 0.012]], 4, 0x5a3a24, HIDE); P.spike([x + 0.085, 0.34, 0], [x + 0.13, 0.49, 0], 0.05, b, GLOW(0.5)); } P.tube([[-0.14, -0.43, 0, 0.11], [0.04, 0.16, 0, 0.15]], 10, a, HIDE); for (const t of [0.12, 0.92]) P.tube([[-0.14 + t * 0.18 - 0.012, -0.43 + t * 0.59 - 0.04, 0, 0.11 + t * 0.04 + 0.012], [-0.14 + t * 0.18 + 0.012, -0.43 + t * 0.59 + 0.04, 0, 0.112 + t * 0.04 + 0.012]], 10, b, METAL, { capA: false, capB: false }); P.tube([[-0.18, -0.34, 0.1, 0.022], [-0.3, -0.04, 0.08, 0.02], [-0.07, 0.1, 0.13, 0.022]], 5, b, HIDE); },
};

/** The draw function and camera turn for one of the jewels, or null. */
export function jewelArt(key) {
  if (key === 'neck_mould' || key === 'ring_mould') return { draw: mould(key.slice(0, 4)), view: [-14, 24] };
  const a = JEWEL_ART[key];
  if (!a) return null;
  const [shape, main, trim] = a;
  return { draw: (P) => SHAPES[shape](P, main, trim), view: ['band', 'signet', 'stone', 'twist', 'claw'].includes(shape) ? [-24, 30] : [-12, 10] };
}
