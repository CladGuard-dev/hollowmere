// Melee weapons, one design per metal (the order of tiers.js). Each is a single geometry standing along +y with
// the grip at the hand (y = 0), the blade's width across x and its thickness along z.
import { metalOf } from './tiers.js';
import { STEEL, EDGE, DEEP, WRAP, OCT, rivet, loft, bevel, faceZ, faceX, ngon } from './forge.js';
import { pack, GLOW, tone } from '../kit.js';

const WOOD = 0x6a4c30, DARKWOOD = 0x3c2c20, BONE = 0xb4a684;

/* ---------- blades ---------- */
/**
 * A blade as stations [along 0..1, left half-width, right half-width, centre offset], widths in units of `w`.
 * The section is edge, bevel, fuller, bevel, edge on both faces, so it has thickness and its edges catch light.
 * `fuller` < 1 is a groove (drawn dark), > 1 a raised midrib (drawn bright).
 */
function blade(P, m, stations, { y0 = 0.09, len, w, th = 0.016, fuller = 0.45, face = m.plate, edge = m.edge }) {
  const groove = fuller < 1 ? m.deep : m.edge;
  const ring = ([f, l, r, o = 0], i) => {
    const y = y0 + f * len, c = o * w, t = th * (i === stations.length - 1 ? 0.2 : 1 - f * 0.3);
    return [[c - l * w, y, 0], [c - l * w * 0.74, y, t], [c - l * w * 0.24, y, t], [c, y, t * fuller], [c + r * w * 0.24, y, t], [c + r * w * 0.74, y, t], [c + r * w, y, 0],
      [c + r * w * 0.74, y, -t], [c + r * w * 0.24, y, -t], [c, y, -t * fuller], [c - l * w * 0.24, y, -t], [c - l * w * 0.74, y, -t]];
  };
  const R = stations.map(ring);
  const look = [[edge, EDGE], [face, STEEL], [groove, DEEP], [groove, DEEP], [face, STEEL], [edge, EDGE], [edge, EDGE], [face, STEEL], [groove, DEEP], [groove, DEEP], [face, STEEL], [edge, EDGE]];
  for (let i = 0; i < R.length - 1; i++) {
    const A = R[i], B = R[i + 1], inside = [(A[3][0] + B[3][0]) / 2, (A[3][1] + B[3][1]) / 2, 0];
    for (let k = 0; k < 12; k++) { const j = (k + 1) % 12; P.quad(A[k], A[j], B[j], B[k], look[k][0], look[k][1], inside); }
  }
}

/* ---------- hilts ---------- */
/** A grip from the guard down, with raised wraps. */
function grip(P, len, col, wrap, r = 0.019, turns = 4) {
  loft(P, [[0.06 - len, r * 1.05], [0.06, r]], col, WRAP, 6);
  for (let i = 0; i < turns; i++) { const y = 0.05 - (i + 0.5) * (len - 0.02) / turns; loft(P, [[y - 0.006, r + 0.004], [y + 0.006, r + 0.003]], wrap, WRAP, 6); }
}
/** A guard as a flat bevelled bar of outline [[x, y]] about the blade's root. */
const guard = (P, m, pts, th = 0.022, face = m.plate, centre) => bevel(P, pts, faceZ(0, 0.075, 0), th, { face, edge: m.edge, inset: 0.24, centre });
const knob = (P, y, r, col, sides = 8) => loft(P, [[y - r, r * 0.35], [y - r * 0.35, r], [y + r * 0.35, r], [y + r, r * 0.45]], col, STEEL, sides, { capA: true, capB: true });
const both = (half) => half.concat(half.slice().reverse().filter(([x]) => x !== 0).map(([x, y]) => [-x, y]));

/**
 * Sword hilts and blades. `k` describes the size class: blade length, half width, grip length, guard scale
 * and whether it is the two-handed one (which gets a ricasso with side lugs or the like).
 */
const SWORD = [null,
  (P, m, k) => { // tin: a chipped, crooked chopper with a clipped end, bent bar guard, square nut
    blade(P, m, [[0, 0.62, 0.62], [0.22, 0.8, 0.95], [0.3, 0.55, 1.0], [0.34, 0.86, 1.02], [0.62, 0.95, 1.15], [0.67, 0.92, 0.8], [0.71, 0.9, 1.2], [0.85, 0.85, 1.25, 0.1], [1.0, -0.6, 0.85, 0.15]], { ...k, fuller: 1, face: m.plate });
    guard(P, m, [[-k.g, 0.018], [-k.g * 0.5, 0.012], [0.02, 0.018], [k.g * 0.85, 0.035], [k.g * 0.85, 0.005], [0.02, -0.018], [-k.g, -0.014]], 0.018, m.patch, [0, 0]);
    grip(P, k.grip, m.strap, m.cloth, 0.02, k.two ? 6 : 4);
    P.box(0.05, 0.042, 0.046, [0, 0.04 - k.grip, 0], m.patch, STEEL, [0, 0.5, 0.2]);
    for (const x of [-0.45, 0.45]) rivet(P, [x * k.w, 0.13, 0.016], 0.011, m.edge);
    bevel(P, [[-0.7, 0], [0.5, 0.02], [0.45, 0.09], [-0.65, 0.07]].map(([x, y]) => [x * k.w, y]), faceZ(0, 0.09 + k.len * 0.45, 0), 0.02, { face: m.patch, edge: m.edge });
  },
  (P, m, k) => { // bronze: leaf blade with a raised midrib, a crescent guard, bone grip
    blade(P, m, [[0, 0.62, 0.62], [0.14, 0.48, 0.48], [0.34, 0.68, 0.68], [0.6, 1.12, 1.12], [0.78, 0.98, 0.98], [0.9, 0.6, 0.6], [1.0, 0.02, 0.02]], { ...k, fuller: 1.6 });
    guard(P, m, both([[0, 0.028], [k.g * 0.6, 0.012], [k.g, -0.045], [k.g * 0.55, -0.02], [0, -0.022]]), 0.022, m.plate, [0, 0]);
    grip(P, k.grip, BONE, m.cloth, 0.019, k.two ? 4 : 3);
    loft(P, [[0.02 - k.grip, 0.022], [0.035 - k.grip, 0.02]], m.plate, STEEL);
    bevel(P, ngon(10, 0.036, 0.03), faceZ(0, 0.018 - k.grip, 0), 0.02, { face: m.accent, edge: m.edge });
    knob(P, -0.025 - k.grip, 0.014, m.edge);
  },
  (P, m, k) => { // iron: straight, single fuller, square-ended cross, wheel pommel: a soldier's blade
    blade(P, m, [[0, 0.9, 0.9], [0.45, 0.85, 0.85], [0.8, 0.76, 0.76], [0.9, 0.55, 0.55], [1.0, 0.02, 0.02]], { ...k, fuller: 0.3 });
    guard(P, m, [[-k.g, 0.02], [k.g, 0.02], [k.g, -0.018], [-k.g, -0.018]], 0.018);
    for (const s of [-1, 1]) P.box(0.022, 0.05, 0.042, [s * k.g, 0.076, 0], m.patch, STEEL);
    grip(P, k.grip, m.strap, tone(m.strap, 0.65), 0.019, k.two ? 7 : 4);
    bevel(P, ngon(8, 0.038), faceZ(0, 0.025 - k.grip, 0), 0.02, { face: m.plate, edge: m.edge });
    rivet(P, [0, 0.025 - k.grip, 0.024], 0.012, m.edge);
  },
  (P, m, k) => { // black steel: a broad-shouldered blade with a thick back, clipped to a hard angle
    blade(P, m, [[0, 0.72, 0.72], [0.12, 0.6, 0.72], [0.55, 0.62, 0.98], [0.76, 0.66, 1.42], [0.8, 0.7, 1.15], [1.0, -0.62, 0.68]], { ...k, fuller: 0.9, th: k.th * 1.25 });
    guard(P, m, [[-k.g, -0.055], [-k.g * 0.55, 0.026], [k.g * 0.55, 0.026], [k.g * 1.1, 0.075], [k.g * 0.7, -0.026], [0, -0.035], [-k.g * 0.6, -0.022]], 0.024, m.patch, [0, 0]);
    for (const s of [-1, 1]) rivet(P, [s * k.g * 0.45, 0.075, 0.026], 0.014, m.accent);
    grip(P, k.grip, m.cloth, m.strap, 0.021, k.two ? 7 : 4);
    loft(P, [[-0.045 - k.grip, 0.006], [0.005 - k.grip, 0.038], [0.04 - k.grip, 0.024]], m.plate, STEEL, 6, { capA: false, capB: true });
    for (const s of [-1, 1]) rivet(P, [s * 0.034, 0.005 - k.grip, 0], 0.013, m.accent, [s, 0, 0]);
  },
  (P, m, k) => { // cobalt: a long knightly diamond, twin flutes, drooping brass quillons
    blade(P, m, [[0, 0.9, 0.9], [0.3, 0.76, 0.76], [0.68, 0.64, 0.64], [0.86, 0.46, 0.46], [1.0, 0.02, 0.02]], { ...k, fuller: 1.35 });
    for (const s of [-1, 1]) {
      P.tube([[s * 0.012, 0.075, 0, 0.022], [s * k.g * 0.6, 0.078, 0, 0.016], [s * k.g * 0.98, 0.105, 0, 0.012], [s * k.g * 1.1, 0.15, 0, 0.01]], 6, m.accent, EDGE);
      P.lump([s * k.g * 1.1, 0.16, 0], 0.019, 0.019, 0.019, m.accent, EDGE, 0, 1);
    }
    bevel(P, both([[0, 0.07], [0.04, 0.008], [0.032, -0.03], [0, -0.042]]), faceZ(0, 0.08, 0), 0.028, { face: m.plate, edge: m.accent, centre: [0, 0] });
    grip(P, k.grip, m.cloth, m.accent, 0.018, 3);
    loft(P, [[-0.062 - k.grip, 0.008], [-0.04 - k.grip, 0.028], [0.0 - k.grip, 0.032], [0.035 - k.grip, 0.018]], m.accent, EDGE, OCT, { capA: true, capB: false });
  },
  (P, m, k) => { // gold-plate: a waisted ceremonial blade with side hooks, winged guard, open ring pommel
    blade(P, m, [[0, 0.62, 0.62], [0.09, 0.56, 0.56], [0.13, 1.45, 1.45], [0.2, 0.58, 0.58], [0.5, 0.76, 0.76], [0.74, 1.05, 1.05], [0.82, 0.72, 0.72], [1.0, 0.02, 0.02]], { ...k, fuller: 0.35, edge: m.edge });
    guard(P, m, both([[0, 0.03], [k.g * 0.45, 0.03], [k.g * 1.05, 0.105], [k.g * 0.95, 0.045], [k.g * 1.1, 0.03], [k.g * 0.8, -0.005], [k.g * 0.9, -0.028], [k.g * 0.35, -0.02], [0, -0.05]]), 0.018, m.plate, [0, -0.008]);
    bevel(P, ngon(4, 0.032, 0.044), faceZ(0, 0.08, 0), 0.032, { face: m.cloth, edge: m.edge, dome: 0.006 });
    grip(P, k.grip, m.cloth, m.accent, 0.018, k.two ? 6 : 4);
    const cy = 0.005 - k.grip;
    for (let i = 0; i < 8; i++) { const a = i * 0.785, b = a + 0.785, r = 0.036; P.tube([[Math.sin(a) * r, cy + Math.cos(a) * r, 0, 0.011], [Math.sin(b) * r, cy + Math.cos(b) * r, 0, 0.011]], 4, i % 2 ? m.plate : m.edge, EDGE, { capA: false, capB: false }); }
  },
  (P, m, k) => { // gloomstone: a knapped shard, thick, jagged and lopsided, a lump of rock for a guard
    blade(P, m, [[0, 0.66, 0.66], [0.13, 1.25, 0.6], [0.24, 0.62, 0.8], [0.4, 0.95, 1.3], [0.52, 0.7, 0.75], [0.67, 1.3, 0.9, -0.1], [0.78, 0.62, 0.78], [1.0, -0.3, 0.36, 0.38]], { ...k, fuller: 1.9, th: k.th * 1.5 });
    P.lump([-k.g * 0.25, 0.078, 0], k.g * 0.75, 0.042, 0.038, m.patch, STEEL, 0.34, 3);
    P.lump([k.g * 0.55, 0.062, 0], k.g * 0.4, 0.028, 0.028, m.plate, STEEL, 0.4, 8);
    bevel(P, [[-k.g * 1.15, 0.15], [-k.g * 0.55, 0.06], [-k.g * 0.3, 0.095]], faceZ(0, 0, 0), 0.016, { face: m.plate, edge: m.edge, rim: 0.002 });
    grip(P, k.grip, m.strap, m.cloth, 0.022, k.two ? 6 : 3);
    P.lump([0.006, 0.02 - k.grip, 0], 0.034, 0.04, 0.032, m.plate, STEEL, 0.35, 5);
  },
  (P, m, k) => { // voidalloy: a cleft blade whose two tines stand apart, a thread of light down the middle
    blade(P, m, [[0, 0.72, 0.72], [0.18, 0.55, 0.55], [0.6, 0.8, 0.8]], { ...k, fuller: 0.35 });
    for (const s of [-1, 1]) {
      const y = (f) => 0.09 + f * k.len, w = k.w;
      bevel(P, [[s * 0.8 * w, y(0.6)], [s * 1.15 * w, y(0.74)], [s * 0.7 * w, y(0.76)], [s * 0.5 * w, y(s > 0 ? 1.0 : 0.9)], [s * 0.2 * w, y(0.78)], [s * 0.2 * w, y(0.62)], [0, y(0.6)]], (u, v, t) => [u, v, t], k.th * 0.8, { face: m.plate, edge: m.edge, rim: 0, inset: 0.3, centre: [s * 0.45 * w, y(0.68)] });
    }
    for (const z of [-1, 1]) P.tube([[0, 0.1, z * k.th * 0.55, 0.0045], [0, 0.09 + k.len * 0.62, z * k.th * 0.5, 0.0045]], 3, m.glow, GLOW(2.2), { capA: false, capB: false });
    for (const s of [-1, 1]) bevel(P, [[0, 0.025], [s * k.g * 0.55, 0.035], [s * k.g * 0.95, 0.13], [s * k.g * 0.9, 0.02], [s * k.g * 0.45, -0.03], [0, -0.028]], faceZ(0, 0.075, 0), 0.022, { face: m.patch, edge: m.edge, centre: [s * k.g * 0.3, 0.004] });
    grip(P, k.grip, m.strap, m.deep, 0.019, k.two ? 6 : 3);
    for (const s of [-1, 1]) P.tube([[0, 0.05 - k.grip, 0, 0.018], [s * 0.04, 0.005 - k.grip, 0, 0.013], [s * 0.012, -0.045 - k.grip, 0, 0.005]], 4, m.plate, STEEL);
    P.lump([0, 0.005 - k.grip, 0], 0.015, 0.02, 0.015, m.glow, GLOW(2.2), 0, 1);
  },
];
// size classes: blade length, blade half width, half blade thickness, grip length, half guard span
const SIZE = {
  dagger: { len: 0.34, w: 0.046, th: 0.014, grip: 0.12, g: 0.078, two: false },
  shortsword: { len: 0.6, w: 0.054, th: 0.016, grip: 0.14, g: 0.11, two: false },
  longsword: { len: 0.88, w: 0.056, th: 0.017, grip: 0.19, g: 0.14, two: false },
  twohander: { len: 1.08, w: 0.082, th: 0.019, grip: 0.33, g: 0.2, two: true },
};
/** What only the two-handed sword has, above the guard: each metal parries differently. */
function ricasso(P, m, t, k) {
  if (t === 1) { for (let i = 0; i < 4; i++) loft(P, [[0.12 + i * 0.045, k.w * 0.82, 0.024], [0.145 + i * 0.045, k.w * 0.82, 0.024]], i % 2 ? m.strap : m.cloth, WRAP, 6); return; }
  loft(P, [[0.09, 0.03, 0.022], [0.27, 0.028, 0.02]], m.strap, WRAP, 6);
  for (const s of [-1, 1]) {
    const out = [0, 0, 0.1, 0.12, 0.15, 0.13, 0.15, 0.13, 0.16][t], up = [0, 0, -0.02, 0, 0.06, -0.035, 0.05, 0.02, 0.09][t];
    bevel(P, [[s * 0.025, 0.315], [s * out, 0.29 + up], [s * 0.028, 0.265]], (u, v, q) => [u, v, q], 0.014, { face: m.plate, edge: m.edge, rim: 0.002, centre: [s * 0.05, 0.29] });
  }
}

/* ---------- hafted ---------- */
/** A haft with a shod butt and a bound grip. */
function haft(P, m, t, lo, hi, r) {
  const wood = t >= 7 ? m.deep : t === 4 || t === 5 ? DARKWOOD : WOOD;
  if (t === 1) P.tube([[0.006, lo, 0, r], [-0.006, (lo + hi) * 0.5, 0.004, r * 1.1], [0, hi, 0, r]], 5, wood, WRAP);
  else loft(P, [[lo, r], [hi, r * 0.95]], wood, t >= 7 ? DEEP : WRAP, t === 4 || t === 7 ? 6 : OCT);
  for (let i = 0; i < 5; i++) loft(P, [[-0.085 + i * 0.038, r + 0.004], [-0.063 + i * 0.038, r + 0.003]], t === 5 || t === 6 ? m.cloth : m.strap, WRAP, 6);
  if (t > 1) loft(P, [[lo - 0.02, r * 0.8], [lo + 0.045, r + 0.008]], t === 6 ? m.plate : m.patch, STEEL, t === 4 ? 6 : OCT, { capA: true, capB: true });
}
const collar = (P, y, h, r, col, surf = STEEL, sides = OCT) => loft(P, [[y - h / 2, r], [y + h / 2, r]], col, surf, sides, { capA: true, capB: true });
/** A flange or petal standing out from the haft at angle a: outline [[out, up]]. */
const fin = (P, a, y, pts, th, face, edge, o = {}) => bevel(P, pts, (u, v, t) => [Math.cos(a) * u + Math.sin(a) * t, y + v, Math.sin(a) * u - Math.cos(a) * t], th, { face, edge, ...o });
const point = (P, y, h, r, col, sides = 4) => loft(P, [[y, r], [y + h, 0.003]], col, EDGE, sides);

const MACE = [null,
  (P, m, y) => { // tin: a dented cook-pot of a head with a few bent nails, lashed on
    loft(P, [[y - 0.075, 0.052], [y - 0.05, 0.082, 0.078], [y + 0.055, 0.09, 0.086, 0.006], [y + 0.075, 0.062]], m.plate, STEEL, 7, { capA: true, capB: true });
    collar(P, y - 0.02, 0.022, 0.092, m.strap, WRAP, 7);
    for (const [a, v, l] of [[0.2, 0.025, 0.07], [1.9, -0.045, 0.055], [3.3, 0.035, 0.075], [4.7, -0.02, 0.06]]) P.tube([[Math.cos(a) * 0.075, y + v, Math.sin(a) * 0.075, 0.015], [Math.cos(a) * (0.075 + l), y + v + 0.012, Math.sin(a) * (0.075 + l), 0.003]], 4, m.edge, EDGE);
    bevel(P, [[-0.045, -0.03], [0.04, -0.035], [0.035, 0.035], [-0.04, 0.028]], faceZ(0, y + 0.02, 0.086), 0.008, { face: m.patch, edge: m.edge });
    collar(P, y - 0.095, 0.035, 0.03, m.cloth, WRAP, 6);
  },
  (P, m, y) => { // bronze: stacked discs and a ring of round bosses
    for (const [v, r, h, col] of [[-0.075, 0.05, 0.03, m.edge], [0, 0.072, 0.11, m.plate], [0.075, 0.05, 0.03, m.edge], [0.105, 0.028, 0.03, m.plate]]) collar(P, y + v, h, r, col, STEEL, 10);
    for (let i = 0; i < 6; i++) P.lump([Math.cos(i * 1.047) * 0.082, y, Math.sin(i * 1.047) * 0.082], 0.032, 0.04, 0.032, m.accent, EDGE, 0, 1);
    knob(P, y + 0.14, 0.022, m.edge);
  },
  (P, m, y) => { // iron: six plain square flanges
    collar(P, y, 0.17, 0.036, m.patch);
    for (let i = 0; i < 6; i++) fin(P, i * 1.047, y, [[0.03, -0.08], [0.095, -0.055], [0.095, 0.055], [0.03, 0.08]], 0.011, m.plate, m.edge);
    collar(P, y + 0.095, 0.025, 0.028, m.edge);
    collar(P, y - 0.1, 0.03, 0.033, m.plate);
  },
  (P, m, y) => { // black steel: a squat eight-sided block set with square studs
    loft(P, [[y - 0.085, 0.052], [y - 0.05, 0.09], [y + 0.05, 0.09], [y + 0.085, 0.052]], m.plate, STEEL, 8, { capA: true, capB: true });
    for (const v of [-0.053, 0.053]) collar(P, y + v, 0.012, 0.094, m.edge, EDGE);
    for (let i = 0; i < 4; i++) { const a = i * 1.571; rivet(P, [Math.cos(a) * 0.086, y, Math.sin(a) * 0.086], 0.036, m.accent, [Math.cos(a), 0, Math.sin(a)]); }
    for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785; rivet(P, [Math.cos(a) * 0.08, y + 0.03, Math.sin(a) * 0.08], 0.022, m.accent, [Math.cos(a), 0, Math.sin(a)]); }
    point(P, y + 0.085, 0.085, 0.032, m.edge);
  },
  (P, m, y) => { // cobalt: tall fluted flanges drawn to points, brass bound
    collar(P, y, 0.2, 0.026, m.patch);
    for (let i = 0; i < 7; i++) fin(P, i * 0.898, y, [[0.022, -0.11], [0.062, -0.05], [0.105, 0.025], [0.065, 0.048], [0.05, 0.11], [0.022, 0.1]], 0.008, m.plate, m.edge, { centre: [0.048, 0.01] });
    for (const v of [-0.115, 0.11]) collar(P, y + v, 0.026, 0.034, m.accent, EDGE);
    point(P, y + 0.12, 0.1, 0.022, m.accent, 6);
  },
  (P, m, y) => { // gold-plate: a closed crown of petals round a dark heart
    loft(P, [[y - 0.07, 0.035], [y - 0.02, 0.062], [y + 0.05, 0.05], [y + 0.09, 0.028]], m.cloth, STEEL, 8, { capA: true, capB: true });
    for (let i = 0; i < 6; i++) {
      const a = i * 1.047;
      fin(P, a, y, [[0.045, -0.075], [0.09, -0.04], [0.105, 0.04], [0.085, 0.1], [0.07, 0.04], [0.045, 0.02]], 0.011, m.plate, m.edge, { centre: [0.072, 0.0] });
      P.tube([[Math.cos(a) * 0.082, y + 0.095, Math.sin(a) * 0.082, 0.007], [Math.cos(a) * 0.012, y + 0.135, Math.sin(a) * 0.012, 0.006]], 3, m.edge, EDGE);
    }
    collar(P, y - 0.085, 0.03, 0.042, m.plate, STEEL, 10);
    knob(P, y + 0.145, 0.024, m.accent);
  },
  (P, m, y) => { // gloomstone: a raw boulder held by three iron claws
    P.lump([0.012, y + 0.025, 0], 0.12, 0.115, 0.105, m.plate, STEEL, 0.32, 12);
    P.lump([-0.085, y + 0.075, 0.02], 0.05, 0.062, 0.045, m.patch, STEEL, 0.45, 2);
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; P.tube([[Math.cos(a) * 0.025, y - 0.13, Math.sin(a) * 0.025, 0.02], [Math.cos(a) * 0.12, y - 0.045, Math.sin(a) * 0.11, 0.017], [Math.cos(a) * 0.118, y + 0.055, Math.sin(a) * 0.108, 0.004]], 4, m.edge, EDGE); }
    collar(P, y - 0.12, 0.04, 0.036, m.strap, WRAP, 6);
  },
  (P, m, y) => { // voidalloy: three hooked blades about a lit core, not quite touching it
    collar(P, y - 0.09, 0.04, 0.038, m.plate, STEEL, 6);
    for (let i = 0; i < 3; i++) fin(P, i * 2.094, y, [[0.025, -0.085], [0.11, -0.06], [0.14, 0.03], [0.095, 0.14], [0.085, 0.05], [0.055, -0.03]], 0.014, m.plate, m.edge, { centre: [0.085, -0.015] });
    P.lump([0, y + 0.015, 0], 0.032, 0.048, 0.032, m.glow, GLOW(2.2), 0, 1);
    P.tube([[0, y - 0.08, 0, 0.016], [0, y - 0.02, 0, 0.006]], 4, m.patch, STEEL);
  },
];

/** An axe blade in the x-y plane: outline [[out, up]] mirrored by `dir`, edge sharp. */
const axeBlade = (P, m, y, dir, pts, centre, face = m.plate, th = 0.018) => bevel(P, pts.map(([u, v]) => [u * dir, v]), (u, v, t) => [u, y + v, t], th, { face, edge: m.edge, rim: 0.0015, inset: 0.3, centre: [centre[0] * dir, centre[1]] });
const AXE = [null,
  (P, m, y) => { // tin: one rough cleaver of sheet, lashed to the haft
    axeBlade(P, m, y, 1, [[0.015, 0.09], [0.11, 0.12], [0.22, 0.13], [0.245, 0.04], [0.21, 0.02], [0.25, -0.02], [0.23, -0.13], [0.09, -0.08], [0.015, -0.075]], [0.11, 0]);
    for (const v of [-0.055, 0, 0.065]) collar(P, y + v, 0.022, 0.036, m.strap, WRAP, 6);
    P.box(0.08, 0.14, 0.045, [-0.05, y, 0], m.patch, STEEL, [0, 0, 0.06]);
    rivet(P, [0.09, y + 0.045, 0.018], 0.016, m.edge);
    rivet(P, [0.09, y - 0.035, 0.018], 0.016, m.edge);
  },
  (P, m, y) => { // bronze: a single deep half-moon, joined at both horns
    axeBlade(P, m, y, 1, [[0.015, 0.075], [0.09, 0.055], [0.13, 0.17], [0.215, 0.125], [0.255, 0.0], [0.215, -0.125], [0.13, -0.17], [0.09, -0.055], [0.015, -0.075]], [0.165, 0]);
    collar(P, y, 0.18, 0.033, m.edge);
    bevel(P, ngon(8, 0.035), faceZ(0.11, y, 0.014), 0.008, { face: m.accent, edge: m.edge, one: true, dome: 0.012 });
    point(P, y + 0.09, 0.1, 0.028, m.plate, 8);
    knob(P, y - 0.11, 0.03, m.plate);
  },
  (P, m, y) => { // iron: a bearded war axe with a hammer back
    axeBlade(P, m, y, 1, [[0.015, 0.06], [0.09, 0.055], [0.18, 0.115], [0.225, 0.02], [0.22, -0.12], [0.165, -0.21], [0.12, -0.085], [0.015, -0.055]], [0.13, -0.02]);
    collar(P, y, 0.15, 0.034, m.patch, STEEL, 6);
    P.box(0.085, 0.07, 0.055, [-0.07, y, 0], m.plate, STEEL);
    P.box(0.018, 0.085, 0.07, [-0.118, y, 0], m.edge, EDGE);
    point(P, y + 0.075, 0.08, 0.025, m.edge);
  },
  (P, m, y) => { // black steel: two hard-cornered bits
    for (const d of [-1, 1]) { axeBlade(P, m, y, d, [[0.02, 0.07], [0.09, 0.075], [0.2, 0.175], [0.25, 0.085], [0.25, -0.085], [0.2, -0.175], [0.09, -0.075], [0.02, -0.07]], [0.14, 0], m.plate, 0.022); rivet(P, [d * 0.085, y, 0.024], 0.025, m.accent); rivet(P, [d * 0.085, y, -0.024], 0.025, m.accent, [0, 0, -1]); }
    collar(P, y, 0.2, 0.037, m.patch, STEEL, 6);
    point(P, y + 0.1, 0.13, 0.03, m.edge);
  },
  (P, m, y) => { // cobalt: twin fluted crescents under a long spear point
    for (const d of [-1, 1]) {
      axeBlade(P, m, y, d, [[0.02, 0.055], [0.1, 0.07], [0.155, 0.19], [0.235, 0.1], [0.255, -0.01], [0.22, -0.11], [0.15, -0.16], [0.1, -0.055], [0.02, -0.055]], [0.155, 0]);
      for (const v of [-0.07, 0.01, 0.085]) for (const z of [-1, 1]) P.tube([[d * 0.04, y + v * 0.25, z * 0.02, 0.006], [d * 0.18, y + v, z * 0.018, 0.005]], 3, m.edge, EDGE);
    }
    for (const v of [-0.075, 0.075]) collar(P, y + v, 0.03, 0.037, m.accent, EDGE);
    collar(P, y, 0.16, 0.031, m.patch);
    bevel(P, [[-0.018, 0], [-0.042, 0.07], [0, 0.22], [0.042, 0.07], [0.018, 0]], (u, v, t) => [u, y + 0.09 + v, t], 0.014, { face: m.plate, edge: m.edge, rim: 0.001, centre: [0, 0.07] });
  },
  (P, m, y) => { // gold-plate: a great fan with cut-outs in its outline and a back hook
    axeBlade(P, m, y, 1, [[0.015, 0.06], [0.085, 0.07], [0.12, 0.2], [0.17, 0.135], [0.24, 0.15], [0.235, 0.065], [0.285, 0.0], [0.235, -0.065], [0.24, -0.15], [0.17, -0.135], [0.12, -0.2], [0.085, -0.07], [0.015, -0.06]], [0.14, 0]);
    axeBlade(P, m, y, -1, [[0.015, 0.05], [0.09, 0.04], [0.17, 0.12], [0.13, 0.015], [0.09, -0.035], [0.015, -0.05]], [0.075, 0.01], m.patch);
    bevel(P, ngon(8, 0.05), faceZ(0.13, y, 0.012), 0.009, { face: m.cloth, edge: m.edge, one: true, dome: 0.012 });
    collar(P, y, 0.17, 0.035, m.plate, STEEL, 10);
    for (const v of [-0.1, 0.1]) collar(P, y + v, 0.02, 0.041, m.edge, EDGE, 10);
    loft(P, [[y + 0.11, 0.02], [y + 0.16, 0.035], [y + 0.21, 0.012], [y + 0.25, 0.002]], m.accent, EDGE, 6);
  },
  (P, m, y) => { // gloomstone: one huge jagged slab of an edge, a stub of a shard behind
    axeBlade(P, m, y, 1, [[0.02, 0.085], [0.1, 0.11], [0.13, 0.22], [0.21, 0.15], [0.29, 0.1], [0.25, 0.02], [0.29, -0.05], [0.2, -0.07], [0.17, -0.18], [0.08, -0.09], [0.02, -0.085]], [0.14, 0.02], m.plate, 0.032);
    axeBlade(P, m, y, -1, [[0.02, 0.05], [0.09, 0.09], [0.14, 0.005], [0.075, -0.035], [0.02, -0.05]], [0.06, 0.01], m.patch, 0.028);
    P.lump([0, y, 0], 0.055, 0.1, 0.052, m.patch, STEEL, 0.3, 4);
    collar(P, y - 0.115, 0.045, 0.035, m.strap, WRAP, 6);
  },
  (P, m, y) => { // voidalloy: twin blades held clear of the haft at two points, light in the gap
    for (const d of [-1, 1]) {
      axeBlade(P, m, y, d, [[0.02, 0.085], [0.1, 0.09], [0.2, 0.23], [0.235, 0.07], [0.225, -0.05], [0.15, -0.16], [0.02, -0.095], [0.02, -0.055], [0.085, -0.035], [0.09, 0.03], [0.02, 0.05]], [0.15, 0.015]);
      P.tube([[d * 0.092, y - 0.028, 0.019, 0.005], [d * 0.1, y + 0.03, 0.021, 0.005], [d * 0.14, y + 0.12, 0.012, 0.003]], 3, m.glow, GLOW(2.2), { capA: false, capB: false });
      P.tube([[d * 0.092, y - 0.028, -0.019, 0.005], [d * 0.1, y + 0.03, -0.021, 0.005], [d * 0.14, y + 0.12, -0.012, 0.003]], 3, m.glow, GLOW(2.2), { capA: false, capB: false });
    }
    for (const v of [-0.075, 0.07]) collar(P, y + v, 0.035, 0.033, m.patch, STEEL, 6);
    point(P, y + 0.09, 0.14, 0.022, m.edge);
  },
];

export const MELEE_PIECES = ['dagger', 'shortsword', 'longsword', 'mace', 'battleaxe', 'twohander'];
/* Throwing blades: the tier's own sword shape made small, a knife broad and short, a dart long in the neck and thin. */
const THROWN_SIZE = {
  knife: { len: 0.22, w: 0.05, th: 0.012, grip: 0.1, g: 0.03, two: false },
  dart: { len: 0.26, w: 0.02, th: 0.01, grip: 0.12, g: 0.022, two: false },
  // the three finer kinds: longer, with a wider guard
  knife_fine: { len: 0.27, w: 0.056, th: 0.013, grip: 0.11, g: 0.05, two: false },
  dart_fine: { len: 0.33, w: 0.022, th: 0.011, grip: 0.13, g: 0.04, two: false },
};
export function thrownGeo(piece, tier) {
  const k = THROWN_SIZE[piece];
  if (!k) return null;
  const t = Math.max(1, Math.min(8, tier || 1)), P = pack([0, 0, 0], 0.07);
  // the Cinder-edge burns where the other fine blades shine cold
  const m = piece === 'knife_fine' ? { ...metalOf(t), plate: 0x2a1d1a, patch: 0x4a2a20, edge: 0xd8702a, glow: 0xff6a1e } : metalOf(t);
  SWORD[t](P, m, k);
  // a dart is flighted, where a knife is not; the finer ones wear long vanes (pale for the Gale-feather)
  if (piece.startsWith('dart')) {
    const fine = piece === 'dart_fine', long = fine ? 0.11 : 0.06, wide = fine ? 0.06 : 0.035, col = !fine ? 0x7a2a22 : t === 6 ? 0xcfc8b4 : 0x3a6ea8;
    for (let i = 0; i < 3; i++) {
      const at = i / 3 * Math.PI * 2, x = Math.sin(at), z = Math.cos(at), y = -k.grip;
      for (const [a, b, c] of [[0, 1, 2], [0, 2, 1]].map((o) => o.map((n) => [[x * 0.006, y + 0.01, z * 0.006], [x * wide, y - long * 0.7, z * wide], [x * 0.006, y - long * 0.35, z * 0.006]][n]))) P.tri(a, b, c, col, [0.8, 0, 0.1]);
    }
  }
  return P.build();
}
/** The Scraper's knife: a long hooked flaying blade, far broader than any dagger, on a wrapped two-grip haft. */
export function scraperKnifeGeo() {
  const P = pack([0, 0, 0], 0.07), wood = 0x241810, brass = 0x7a6028, dark = 0x2e333a, steel = 0x4a525a, edge = 0x8e969e;
  P.tube([[0, -0.14, 0, 0.028], [0, 0.07, 0, 0.026]], 7, wood, [0.9, 0, 0.06]);
  for (const y of [-0.14, -0.04, 0.07]) P.tube([[0, y - 0.012, 0, 0.036], [0, y + 0.012, 0, 0.036]], 7, brass, [0.45, 0.45, 0.15]);
  // spine and belly of the blade in the x-y plane, sweeping out and hooking back
  const spine = [[-0.02, 0.09], [-0.035, 0.26], [-0.025, 0.43], [0.03, 0.57], [0.13, 0.66], [0.25, 0.64]];
  const belly = [[0.05, 0.09], [0.13, 0.22], [0.17, 0.37], [0.19, 0.49], [0.22, 0.57], [0.25, 0.64]];
  for (let i = 0; i < 5; i++) for (const z of [-1, 1]) {
    const a = [...spine[i], z * 0.014], b = [...belly[i], 0.002 * z], c = [...belly[i + 1], 0.002 * z], d = [...spine[i + 1], z * 0.014];
    const col = i % 2 ? steel : dark;
    if (z > 0) { P.tri(a, b, c, col, [0.5, 0.42, 0.14]); P.tri(a, c, d, col, [0.5, 0.42, 0.14]); }
    else { P.tri(a, c, b, col, [0.5, 0.42, 0.14]); P.tri(a, d, c, col, [0.5, 0.42, 0.14]); }
  }
  for (let i = 0; i < 5; i++) {
    P.tube([[...belly[i], 0, 0.011], [...belly[i + 1], 0, 0.009]], 4, edge, [0.35, 0.5, 0.25]);
    P.tube([[...spine[i], 0, 0.018], [...spine[i + 1], 0, 0.012]], 4, dark, [0.5, 0.42, 0.14]);
  }
  return P.build();
}

/** The geometry of a melee weapon, or null if `piece` is not one. */
export function meleeGeo(piece, tier) {
  if (!MELEE_PIECES.includes(piece)) return null;
  const t = Math.max(1, Math.min(8, tier || 1)), m = metalOf(t), P = pack([0, 0, 0], 0.07);
  if (piece === 'mace') { haft(P, m, t, -0.14, 0.52, 0.022); MACE[t](P, m, 0.56); }
  else if (piece === 'battleaxe') { haft(P, m, t, -0.26, 0.8, 0.025); AXE[t](P, m, 0.7); }
  else {
    const k = SIZE[piece];
    SWORD[t](P, m, k);
    if (k.two) ricasso(P, m, t, k);
  }
  return P.build();
}
