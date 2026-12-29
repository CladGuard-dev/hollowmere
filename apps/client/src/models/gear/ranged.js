// Bows, crossbows, quivers and what they shoot: one design per wood (the order of WOODS in game data).
//
// A bow lies in its own y/z plane: grip at the origin, limbs along y, the string on the -z side, arrows flying +z.
// A crossbow has its trigger hand at the origin, the stock along z (butt -z, stirrup +z) and the prod across x.
// Drawing is a handful of ready-made shapes per weapon, swapped as the archer pulls: nothing is built or
// moved per frame, and every archer with the same bow shares the same few geometries.
import { metalOf } from './tiers.js';
import { EDGE, DEEP, WRAP, rivet, bevel } from './forge.js';
import { pack, GLOW, tone } from '../kit.js';

export const RANGED_PIECES = ['shortbow', 'longbow', 'crossbow'];
/* Lifted well above the material swatches so the dark woods keep their shape on a phone at night. */
export const WOOD_LOOK = [
  null,
  { wood: 0x766143, belly: 0x50412d, tip: 0x3d3122, wrap: 0x342418, flight: 0x625d50 },
  { wood: 0x5c3d22, belly: 0x3f2918, tip: 0x766750, wrap: 0x261b14, flight: 0x503d2e },
  { wood: 0x653020, belly: 0x826744, tip: 0x877a63, wrap: 0x241712, flight: 0x5c3226 },
  { wood: 0x463c33, belly: 0x302822, tip: 0x5e6064, wrap: 0x40241c, flight: 0x3c3c42 },
  { wood: 0x5e6260, belly: 0x41403b, tip: 0x857d6a, wrap: 0x272930, flight: 0x62676c },
  { wood: 0x445a62, belly: 0x2e3d44, tip: 0x808d88, wrap: 0x1e2227, flight: 0x546a70, glow: 0x6ab0c8 },
  { wood: 0x222638, belly: 0x171a28, tip: 0x776638, wrap: 0x2e171b, flight: 0x5c5034, glow: 0xb4a460 },
  { wood: 0x44291f, belly: 0x2a1b15, tip: 0x45597c, wrap: 0x181e2a, flight: 0x3a5074, glow: 0x5d8cc4 },
];
const woodOf = (tier) => WOOD_LOOK[Math.max(1, Math.min(8, tier || 1))];
/* The three great weapons keep their tier's frame, so hands and string sit where they should, and are told apart
   by their own colours and by what is built on to them. */
const GREAT = {
  gale: { wood: 0xa29c88, belly: 0x34423f, tip: 0xc6bfa8, wrap: 0x1f3230, flight: 0x8d9690, glow: 0x6fd0b8 },
  cinder: { wood: 0x342a27, belly: 0x1b1514, tip: 0xa8542a, wrap: 0x4a1d10, flight: 0x6a3a26, glow: 0xff7a28 },
  aether: { wood: 0x262c48, belly: 0x141726, tip: 0x9aa3b8, wrap: 0x1c2446, flight: 0x56699a, glow: 0x66b4ff },
};
const GRAINED = [0.74, 0, 0.09, 2], RUBBED = [0.6, 0, 0.14, 1], STRING = 0x857e6b, SHAFT = 0x8a6c44;
const SIDES = [-1, 1];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** A limb or stock: six-sided sections carried along `path`, `w` across `side` and `t` at right angles to both. */
function sweep(P, path, side, w, t, face, back, surf = GRAINED, edge = RUBBED) {
  const rings = path.map((p, i) => {
    const d = unit(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)])), n = unit(cross(side, d));
    const a = w[i], b = t[i];
    return [[-a, 0], [-a * 0.6, b], [a * 0.6, b], [a, 0], [a * 0.6, -b], [-a * 0.6, -b]].map(([u, v]) => [p[0] + side[0] * u + n[0] * v, p[1] + side[1] * u + n[1] * v, p[2] + side[2] * u + n[2] * v]);
  });
  const look = [[face, edge], [face, surf], [face, edge], [back, edge], [back, surf], [back, edge]];
  for (let i = 0; i < rings.length - 1; i++) {
    const A = rings[i], B = rings[i + 1], inside = [(path[i][0] + path[i + 1][0]) / 2, (path[i][1] + path[i + 1][1]) / 2, (path[i][2] + path[i + 1][2]) / 2];
    for (let k = 0; k < 6; k++) { const j = (k + 1) % 6; P.quad(A[k], A[j], B[j], B[k], look[k][0], look[k][1], inside); }
  }
  for (const [i, o] of [[0, 1], [rings.length - 1, rings.length - 2]]) for (let k = 1; k < 5; k++) P.tri(rings[i][0], rings[i][k], rings[i][k + 1], face, surf, path[o]);
}
const line = (P, a, b, r, col, surf = [0.8, 0, 0.16]) => P.tube([[...a, r], [...b, r]], 3, col, surf, { capA: false, capB: false });
/** Piecewise linear over [[u, v]]. */
function sample(pts, u) {
  let i = 0;
  while (i < pts.length - 2 && u > pts[i + 1][0]) i++;
  const [a, b] = [pts[i], pts[i + 1]];
  return a[1] + (b[1] - a[1]) * ((u - a[0]) / (b[0] - a[0]));
}

/* ---------- arrows and bolts ---------- */
/**
 * A shaft from z0 (nock) to z1 (point), with a head in the tier's metal and two or three dull vanes.
 * A bolt is short, thick and leather-vaned; only the last tier carries a thin light on its head.
 */
export function shaft(P, tier, z0, z1, { y = 0, x = 0, bolt = false, vanes = 3 } = {}) {
  const w = woodOf(tier), m = metalOf(tier), r = bolt ? 0.015 : 0.01;
  P.tube([[x, y, z0, r], [x, y, z1 - 0.07, r]], 4, SHAFT, GRAINED);
  const head = bolt ? [0.026, 0.1] : [0.022, 0.11 + (tier >= 4 ? 0.01 : 0)];
  P.tube([[x, y, z1 - head[1], 0.008], [x, y, z1 - head[1] * 0.68, head[0], head[0] * (tier >= 5 ? 0.45 : 0.8)], [x, y, z1, 0.002]], 4, m.edge, [0.55, 0.4, 0.16, 2]);
  if (tier >= 6) for (const s of SIDES) P.spike([x + s * head[0] * 0.6, y, z1 - head[1] * 0.68], [x + s * head[0] * 1.7, y, z1 - head[1] * 1.2], 0.007, m.plate, EDGE, 3);
  if (tier === 8) line(P, [x, y + head[0] * 0.55, z1 - head[1] * 0.8], [x, y + 0.003, z1 - 0.012], 0.004, m.glow, GLOW(1.8));
  const long = bolt ? 0.07 : 0.12;
  for (let i = 0; i < vanes; i++) {
    const a = i / vanes * Math.PI * 2 + (vanes === 2 ? Math.PI / 2 : 0), dx = Math.sin(a), dy = Math.cos(a), at = (u, v) => [x + dx * u, y + dy * u, z0 + 0.015 + v];
    P.quad(at(0.006, long), at(0.04, long * 0.45), at(0.037, 0), at(0.006, 0.012), w.flight, WRAP);
  }
}
/** Flight geometry per kind and tier, shared by every shot. */
const shots = new Map();
export function shotGeo(look, tier) {
  const key = look + tier;
  if (!shots.has(key)) {
    const P = pack([0, 0, 0], 0.05), bolt = look === 'bolt';
    shaft(P, Math.max(1, Math.min(8, tier || 1)), bolt ? -0.2 : -0.34, bolt ? 0.22 : 0.34, { bolt, vanes: bolt ? 2 : 3 });
    shots.set(key, P.build());
  }
  return shots.get(key);
}

/* ---------- bows ---------- */
/* The limb of each wood from grip (u 0) to nock (u 1): how far it sits back from the grip (negative) or flicks
   forward again. This is the outline that tells the woods apart with the colour taken away. */
const LIMB = [null,
  [[0, 0], [0.25, -0.012], [0.5, -0.045], [0.75, -0.092], [1, -0.15]], // ash: a plain stave
  [[0, 0], [0.3, -0.004], [0.55, -0.038], [0.8, -0.1], [1, -0.17]], // oak: thick and flat
  [[0, 0], [0.25, -0.03], [0.55, -0.11], [0.78, -0.155], [0.9, -0.14], [1, -0.085]], // yew: tips flicked forward
  [[0, 0], [0.16, 0.022], [0.36, -0.018], [0.6, -0.092], [0.66, -0.135], [0.86, -0.14], [1, -0.19]], // ironwood: stepped
  [[0, 0], [0.2, -0.022], [0.4, -0.07], [0.6, -0.128], [0.8, -0.174], [1, -0.195]], // silverbark: one deep even sweep, curled horns
  [[0, 0], [0.16, 0.03], [0.32, 0.032], [0.5, -0.008], [0.68, -0.075], [0.84, -0.135], [1, -0.185]], // ghostwood: a long reflex S, swollen at the knots
  [[0, 0], [0.22, 0.006], [0.42, -0.022], [0.6, -0.085], [0.78, -0.165], [1, -0.24]], // starwood: broad shoulders, long swept ends
  [[0, 0], [0.18, -0.052], [0.36, -0.096], [0.55, -0.122], [0.74, -0.146], [1, -0.195]], // celestial: a heavy living curve
];
const BOW = { shortbow: { half: 0.48, bend: 1.12, w: 0.03, t: 0.022 }, longbow: { half: 0.72, bend: 0.92, w: 0.027, t: 0.022 } };
/** How far behind the grip the string is held at full draw. */
export const FULL_DRAW = 0.55;
/** The arrow rests this far above the grip. */
export const REST_Y = 0.035;
const tipAt = (piece, tier, draw) => {
  const b = BOW[piece];
  return [b.half * (1 - draw * 0.085), sample(LIMB[tier], 1) * b.bend - draw * 0.13];
};
/** Where the string is held, behind the grip, at a draw from 0 (braced) to 1. */
export function nockZ(piece, tier, draw) {
  const z = tipAt(piece, tier, draw)[1];
  return z + (-FULL_DRAW - z) * draw;
}

/* Tips and ornament. `at` is the nock, `d` the way the limb was heading, s = +1 upper limb. */
const TIP = [null,
  (P, w, at) => { P.lump(at, 0.022, 0.028, 0.022, w.tip, GRAINED, 0.1, 2); },
  (P, w, at, d) => { P.tube([[...at, 0.03, 0.026], [at[0], at[1] + d[1] * 0.055, at[2] + d[2] * 0.055, 0.024, 0.02]], 6, w.tip, RUBBED); },
  (P, w, at, d, s) => { P.tube([[...at, 0.022], [0, at[1] + s * 0.05, at[2] + 0.028, 0.017], [0, at[1] + s * 0.062, at[2] + 0.085, 0.004]], 5, w.tip, RUBBED); },
  (P, w, at, d, s) => {
    P.tube([[0, at[1] - d[1] * 0.05, at[2] - d[2] * 0.05, 0.03], [0, at[1] + d[1] * 0.035, at[2] + d[2] * 0.035, 0.026]], 4, w.tip, RUBBED);
    P.spike(at, [0, at[1] + s * 0.02, at[2] - 0.09], 0.024, w.tip, EDGE, 4);
  },
  (P, w, at, d, s) => { P.tube([[...at, 0.022], [0, at[1] + s * 0.075, at[2] + 0.005, 0.018], [0, at[1] + s * 0.1, at[2] + 0.065, 0.013], [0, at[1] + s * 0.055, at[2] + 0.085, 0.003]], 5, w.tip, RUBBED); },
  (P, w, at, d, s) => {
    for (const [dz, out] of [[-0.07, 0.085], [0.055, 0.075]]) P.spike(at, [0, at[1] + s * out, at[2] + dz], 0.022, w.tip, RUBBED, 4);
  },
  (P, w, at, d, s) => { bevel(P, [[-0.02, -0.03], [0.02, -0.02], [0.1, 0.075], [0.022, 0.045], [-0.008, 0.13], [-0.032, 0.035]], (u, v, q) => [q, at[1] + s * v, at[2] + u], 0.012, { face: w.tip, edge: w.tip, surf: GRAINED }); },
  (P, w, at, d, s) => {
    P.tube([[...at, 0.024], [0, at[1] + s * 0.07, at[2] + 0.05, 0.015], [0, at[1] + s * 0.14, at[2] + 0.045, 0.003]], 5, w.wood, GRAINED);
    P.tube([[0, at[1] - s * 0.02, at[2], 0.02], [0, at[1] + s * 0.05, at[2] - 0.065, 0.012], [0, at[1] + s * 0.115, at[2] - 0.075, 0.002]], 4, w.tip, RUBBED);
  },
];

/* The Gale-String: a fan of long pale feathers swept back from each nock, and a windlit seam down both limbs. */
function galeFittings(P, w, m, flex, b) {
  for (const s of SIDES) {
    const [ty, tz] = flex(1), y = s * ty;
    for (let i = 0; i < 4; i++) {
      const from = [0, y - s * i * 0.045, tz + i * 0.012], to = [0, y + s * (0.11 - i * 0.045), tz - 0.13 - i * 0.045];
      P.tube([[...from, 0.012, 0.03], [0, (from[1] + to[1]) / 2 + s * 0.02, (from[2] + to[2]) / 2, 0.01, 0.042], [...to, 0.002, 0.004]], 4, i % 2 ? w.belly : w.tip, GRAINED);
    }
    for (const [u, v] of [[0.14, 0.42], [0.46, 0.72], [0.76, 0.96]]) { const [y0, z0] = flex(u), [y1, z1] = flex(v); line(P, [0, s * y0, z0 + b.t * 1.7], [0, s * y1, z1 + b.t * 1.4], 0.008, w.glow, GLOW(1.8)); }
  }
  P.spike([0, 0.085, 0.035], [0, 0.15, 0.035], 0.026, w.glow, GLOW(1.2), 4);
}
/* The Cinder-Coil: a toothed crank on the flank, a firebox under the nose and iron jaws ahead of the prod. */
function cinderFittings(P, w, m) {
  const hub = [0.075, -0.02, 0.15];
  P.tube([[0.04, hub[1], hub[2], 0.022], [0.11, hub[1], hub[2], 0.022]], 6, m.edge, EDGE);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2, c = (r) => [0.1, hub[1] + Math.sin(a) * r, hub[2] + Math.cos(a) * r];
    P.spike(c(0.07), c(0.122), 0.02, m.plate, DEEP, 4);
    const q = (i + 1) / 6 * Math.PI * 2;
    line(P, c(0.075), [0.1, hub[1] + Math.sin(q) * 0.075, hub[2] + Math.cos(q) * 0.075], 0.017, 0x57504b, EDGE);
    if (i % 3 === 0) line(P, [0.1, hub[1], hub[2]], c(0.07), 0.01, m.plate, DEEP);
  }
  line(P, [0.11, hub[1], hub[2]], [0.17, hub[1] + 0.09, hub[2] - 0.03], 0.012, m.edge, EDGE);
  P.box(0.045, 0.045, 0.045, [0.175, hub[1] + 0.1, hub[2] - 0.035], w.wrap, WRAP);
  P.box(0.13, 0.085, 0.14, [0, -0.085, 0.3], 0x231b19, DEEP);
  for (const s of SIDES) for (const dy of [-0.065, -0.1]) line(P, [s * 0.069, dy, 0.25], [s * 0.069, dy, 0.35], 0.009, w.glow, GLOW(2.2));
  for (const s of SIDES) {
    P.spike([s * 0.05, -0.02, NOSE], [s * 0.1, 0.05, NOSE + 0.19], 0.038, 0x2e2826, DEEP, 4);
    line(P, [s * 0.07, 0.026, NOSE - 0.04], [s * 0.3, 0.02, NOSE - 0.06], 0.008, w.glow, GLOW(1.6));
  }
}
/* The Aether-Vane: a second prod behind the first, tall vanes along the back and a shard caged over the chamber. */
function aetherFittings(P, w, m) {
  for (const s of SIDES) {
    const path = [[0, -0.02, 0.22], [s * 0.14, -0.02, 0.24], [s * 0.27, -0.02, 0.17], [s * 0.34, -0.02, 0.06]];
    sweep(P, path, [0, s, 0], [0.042, 0.036, 0.028, 0.012], [0.026, 0.022, 0.018, 0.008], m.plate, w.wood, [0.62, 0.3, 0.1, 2], [0.58, 0.32, 0.2, 1]);
    line(P, path[3], [0, 0.04, 0.09], 0.0055, w.glow, GLOW(1.4));
    for (const [z, h] of [[-0.06, 0.17], [0.04, 0.13], [-0.16, 0.12]]) P.tri([s * 0.03, 0.02, z + 0.07], [s * 0.03, 0.02, z - 0.03], [s * 0.11, h, z - 0.11], w.tip, EDGE, [0, 0, z]);
    line(P, [s * 0.05, 0.03, 0.12], [s * 0.035, 0.14, 0.2], 0.01, m.edge, EDGE);
    line(P, [s * 0.035, 0.14, 0.2], [s * 0.05, 0.03, 0.3], 0.01, m.edge, EDGE);
  }
  P.spike([0, 0.125, 0.2], [0, 0.21, 0.2], 0.038, w.glow, GLOW(2.4), 4);
  P.spike([0, 0.125, 0.2], [0, 0.06, 0.2], 0.038, w.glow, GLOW(2.4), 4);
}

function bowFrame(piece, tier, draw, nocked, great) {
  const b = BOW[piece], w = GREAT[great] || woodOf(tier), m = metalOf(tier), P = pack([0, 0, 0], 0.07);
  const heavy = [1, 1, 1.3, 1.03, 1.32, 1.42, 1.36, 1.52, 1.62][tier];
  const flex = (u) => [b.half * u * (1 - draw * 0.085 * u), sample(LIMB[tier], u) * b.bend - draw * 0.13 * u * u];
  const us = [0, 0.1, ...LIMB[tier].slice(1, -1).map(([u]) => u), 0.92, 1].filter((u, i, a) => a.indexOf(u) === i).sort((p, q) => p - q);
  for (const s of SIDES) {
    const path = us.map((u) => { const [y, z] = flex(u); return [0, s * (0.05 + y * (1 - 0.05 / b.half)), z]; });
    const fat = us.map((u) => (tier === 6 && (u === 0.32 || u === 0.68) ? 1.35 : 1) * (1 - u * 0.4) * heavy);
    sweep(P, path, [s, 0, 0], fat.map((k) => b.w * k), fat.map((k) => b.t * k), s > 0 ? w.wood : w.belly, s > 0 ? w.belly : w.wood);
    const end = path[path.length - 1], d = unit(sub(end, path[path.length - 2]));
    TIP[great ? 2 : tier](P, w, end, d, s);
    const at = (u) => { const [y, z] = flex(u); return [0, s * y, z]; };
    // bindings and fittings along the limb
    const band = (u, col, grow = 1.35, len = 0.022) => { const p = at(u), q = at(u + len / b.half), k = (1 - u * 0.42) * heavy * grow; P.tube([[...p, b.w * k, b.t * k], [...q, b.w * k, b.t * k]], 6, col, WRAP); };
    if (tier === 2) { band(0.32, w.wrap); band(0.6, w.wrap); }
    if (tier === 3) band(0.72, w.tip);
    if (tier === 4) { band(0.64, m.plate, 1.5, 0.05); rivet(P, [0, at(0.66)[1], at(0.66)[2] + b.t * 1.8], 0.014, m.edge); }
    if (tier === 5) { band(0.45, w.tip); band(0.5, w.wrap); }
    if (tier === 6 && !great) for (const u of [0.32, 0.68]) { const p = at(u); P.lump(p, b.w * 1.25, 0.035, b.t * 1.7, w.tip, GRAINED, 0.3, u * 10 | 0); line(P, [0, p[1] - 0.02, p[2] + b.t * 1.75], [0, p[1] + 0.02, p[2] + b.t * 1.75], 0.005, w.glow, GLOW(0.8)); }
    if (tier === 7 && !great) { // star spurs standing off the back of each limb
      const p = at(0.55);
      P.spike(p, [0, p[1] + s * 0.035, p[2] + 0.11], 0.026, w.tip, EDGE, 4);
      P.spike(p, [0, p[1] - s * 0.075, p[2] + 0.045], 0.018, w.tip, EDGE, 4);
      rivet(P, [b.w * 1.1, p[1], p[2]], 0.017, w.glow, [1, 0, 0], [0.7, 0, 0.6]);
    }
    if (tier === 8 && !great) { // a shoot growing off each limb and a thin seam of light down the back
      const p = at(0.42);
      P.tube([[...p, 0.02], [0, p[1] + s * 0.045, p[2] + 0.07, 0.012], [0, p[1] + s * 0.12, p[2] + 0.085, 0.002]], 4, w.wood, GRAINED);
      P.lump([0, p[1] + s * 0.05, p[2] + 0.075], 0.018, 0.022, 0.018, w.tip, RUBBED, 0.2, 5);
      for (const [u, v] of [[0.16, 0.34], [0.5, 0.64], [0.7, 0.82]]) line(P, at(u).map((c, i) => c + (i === 2 ? b.t * 1.05 : 0)), at(v).map((c, i) => c + (i === 2 ? b.t * 0.95 : 0)), 0.006, w.glow, GLOW(1.6));
    }
  }
  if (great === 'gale') galeFittings(P, w, m, flex, b);
  // grip: a fat wrapped handle with a raised arrow shelf
  P.tube([[0, -0.085, 0, b.w * 1.18, b.t * 1.35], [0, -0.03, 0.006, b.w * 1.32, b.t * 1.6], [0, 0.03, 0, b.w * 1.15, b.t * 1.3], [0, 0.065, 0, b.w * 0.9, b.t]], 6, w.wrap, WRAP);
  for (const y of [-0.072, -0.045, -0.018, 0.009]) P.tube([[0, y, 0.002, b.w * 1.36, b.t * 1.66], [0, y + 0.01, 0.002, b.w * 1.36, b.t * 1.66]], 6, tone(w.wrap, 1.45), WRAP, { capA: false, capB: false });
  if (tier >= 3) for (const y of [-0.092, 0.06]) P.tube([[0, y, 0, b.w * 1.32, b.t * 1.5], [0, y + 0.018, 0, b.w * 1.32, b.t * 1.5]], 6, tier >= 4 ? m.edge : w.tip, EDGE);
  const [ty, tz] = tipAt(piece, tier, draw), z = nockZ(piece, tier, draw), nock = [0, nocked ? REST_Y : 0, z];
  for (const s of SIDES) line(P, [0, s * ty, tz], nock, 0.0065, STRING);
  if (nocked) shaft(P, tier, z, z + 0.69, { y: REST_Y });
  return P.build();
}

/* ---------- crossbows ---------- */
/* Stock as [z, half width, half height, drop] from butt to nose. */
const STOCK = [null,
  [[-0.3, 0.026, 0.055, -0.035], [-0.12, 0.024, 0.032, -0.012], [0.02, 0.03, 0.034, 0], [0.45, 0.028, 0.028, 0]],
  [[-0.31, 0.033, 0.075, -0.05], [-0.18, 0.032, 0.062, -0.028], [-0.08, 0.025, 0.03, -0.004], [0.06, 0.034, 0.038, 0], [0.45, 0.032, 0.03, 0]],
  [[-0.31, 0.025, 0.066, -0.052], [-0.2, 0.026, 0.038, -0.02], [-0.06, 0.022, 0.028, -0.006], [0.14, 0.036, 0.04, -0.004], [0.3, 0.027, 0.028, 0], [0.45, 0.033, 0.032, 0]],
  [[-0.3, 0.042, 0.072, -0.04], [-0.16, 0.038, 0.06, -0.025], [-0.14, 0.03, 0.036, -0.008], [0.2, 0.038, 0.042, 0], [0.45, 0.042, 0.038, 0]],
  [[-0.33, 0.022, 0.07, -0.05], [-0.24, 0.03, 0.066, -0.045], [-0.1, 0.022, 0.026, -0.004], [0.1, 0.03, 0.038, 0], [0.34, 0.026, 0.028, 0], [0.45, 0.038, 0.034, 0]],
  [[-0.3, 0.03, 0.028, -0.09], [-0.12, 0.022, 0.028, -0.02], [0.02, 0.03, 0.034, 0], [0.45, 0.026, 0.028, 0]],
  [[-0.32, 0.03, 0.082, -0.045], [-0.24, 0.022, 0.035, -0.015], [-0.02, 0.026, 0.03, 0], [0.18, 0.044, 0.032, 0], [0.45, 0.028, 0.03, 0]],
  [[-0.3, 0.02, 0.05, -0.066], [-0.2, 0.034, 0.066, -0.04], [-0.06, 0.02, 0.028, -0.004], [0.1, 0.038, 0.042, 0], [0.26, 0.024, 0.03, 0], [0.45, 0.042, 0.042, 0]],
];
/* Prod: half span, then [u, z] from the middle (0) to the tip, z measured from the seat at the nose. */
const PROD = [null,
  { half: 0.3, pts: [[0, 0], [0.5, -0.02], [1, -0.09]], h: 0.024, t: 0.017 },
  { half: 0.31, pts: [[0, 0], [0.45, -0.012], [1, -0.11]], h: 0.036, t: 0.022 },
  { half: 0.34, pts: [[0, 0], [0.4, -0.05], [0.75, -0.11], [0.9, -0.1], [1, -0.055]], h: 0.028, t: 0.018 },
  { half: 0.33, pts: [[0, 0], [0.3, 0.02], [0.55, -0.03], [1, -0.12]], h: 0.044, t: 0.022 },
  { half: 0.39, pts: [[0, 0], [0.3, -0.045], [0.65, -0.14], [0.86, -0.13], [1, -0.075]], h: 0.028, t: 0.019 },
  { half: 0.35, pts: [[0, 0], [0.22, -0.04], [0.45, -0.012], [0.7, -0.085], [1, -0.11]], h: 0.03, t: 0.022 },
  { half: 0.38, pts: [[0, 0], [0.3, 0.035], [0.7, -0.07], [1, -0.17]], h: 0.032, t: 0.019 },
  { half: 0.4, pts: [[0, 0], [0.25, -0.07], [0.5, -0.05], [0.75, -0.14], [1, -0.09]], h: 0.038, t: 0.022 },
];
const NOSE = 0.4;
/** Where the string sits along the stock: forward when spent, back on the catch when spanned. */
export const stringZ = (tier, cock) => { const slack = NOSE + PROD[tier].pts.at(-1)[1] - 0.015; return slack + (0.07 - slack) * cock; };

function crossbowFrame(tier, cock, loaded, great) {
  const w = GREAT[great] || woodOf(tier), m = metalOf(tier), pr = PROD[tier], st = STOCK[tier], P = pack([0, 0, 0], 0.07);
  const deco = great ? 1 : tier; // a great weapon wears its own fittings, not its wood's
  const stock = tone(w.wood, 0.68), grain = tone(w.wood, 0.4);
  P.tube(st.map(([z, a, b, y]) => [0, y - 0.01, z, a * 1.3, b * 1.3]), 4, stock, GRAINED);
  // grain: dark streaks along both cheeks and the top of the butt
  for (const s of SIDES) P.tube(st.map(([z, a, b, y], i) => [s * a * 0.94, y - 0.01 + b * (i % 2 ? 0.25 : -0.2), z, 0.004]), 3, grain, GRAINED, { capA: false, capB: false });
  line(P, [0.004, st[0][3] - 0.012 + st[0][2] * 0.93, st[0][0]], [-0.006, st[1][3] - 0.012 + st[1][2] * 0.93, st[1][0]], 0.005, grain, GRAINED);
  // the bolt groove's two metal rails and a butt plate
  for (const s of SIDES) P.box(0.009, 0.012, 0.42, [s * 0.022, 0.028, 0.22], m.plate, DEEP);
  P.box(st[0][1] * 2.3, st[0][2] * 2.1, 0.03, [0, st[0][3] - 0.01, st[0][0] - 0.008], m.plate, DEEP);
  P.tube([[0, -0.035, 0.005, 0.026, 0.03], [0, -0.12, -0.035, 0.025, 0.028]], 4, w.belly, GRAINED); // wrist
  for (const y of [-0.055, -0.085]) P.tube([[0, y, -0.006 + (y + 0.035) * 0.45, 0.034, 0.036], [0, y - 0.014, -0.012 + (y + 0.035) * 0.45, 0.034, 0.036]], 4, w.wrap, WRAP);
  P.tube([[0, -0.04, 0.085, 0.008], [0, -0.095, 0.055, 0.008], [0, -0.135, 0.008, 0.008]], 3, m.edge, EDGE); // trigger lever
  P.box(0.022, 0.05, 0.022, [0, -0.062, 0.035], m.plate, DEEP, [0.35, 0, 0]);
  P.box(0.038, 0.034, 0.03, [0, 0.032, 0.058], m.plate, DEEP); // the catch
  // prod: two limbs flexed back as the string is spanned
  const flex = (u) => [u * pr.half * (1 - cock * 0.07 * u), NOSE + sample(pr.pts, u) - cock * 0.075 * u * u];
  const us = [0, ...pr.pts.slice(1, -1).map(([u]) => u), 0.9, 1].filter((u, i, a) => a.indexOf(u) === i).sort((p, q) => p - q);
  const limbCol = tier >= 4 ? m.plate : w.belly, limbBack = tier >= 4 ? m.patch : tone(w.wood, 0.85);
  for (const s of SIDES) {
    const path = us.map((u) => { const [x, z] = flex(u); return [s * x, -0.005, z]; });
    sweep(P, path, [0, s, 0], us.map((u) => pr.h * 1.3 * (1 - u * 0.4)), us.map((u) => pr.t * 1.5 * (1 - u * 0.35)), limbCol, limbBack, [0.62, 0.3, 0.1, 2], [0.58, 0.32, 0.2, 1]);
    const [tx, tz] = flex(1), end = [s * tx, -0.005, tz];
    const horn = (dx, dz, r, col = m.edge) => P.spike(end, [s * (tx + dx), -0.005, tz + dz], r, col, EDGE, 4);
    if (deco === 1 || deco === 2) P.box(0.03, pr.h * 1.6, 0.03, end, w.tip, GRAINED);
    else if (deco === 3) horn(0.035, 0.055, 0.022, w.tip);
    else if (deco === 4) { P.box(0.045, pr.h * 2, 0.05, end, m.edge, EDGE); horn(0.03, -0.075, 0.022); }
    else if (deco === 5) P.tube([[...end, 0.018], [s * (tx + 0.05), -0.005, tz + 0.035, 0.014], [s * (tx + 0.035), -0.005, tz + 0.1, 0.003]], 4, w.tip, RUBBED);
    else if (deco === 6) { horn(0.06, -0.05, 0.022, w.tip); horn(0.035, 0.08, 0.02, w.tip); }
    else if (deco === 7) { horn(0.045, -0.105, 0.028); const [mx, mz] = flex(0.62); P.spike([s * mx, -0.005, mz], [s * (mx + 0.05), -0.005, mz + 0.11], 0.026, w.tip, EDGE, 4); }
    else { horn(0.07, 0.07, 0.024, w.tip); horn(-0.005, -0.1, 0.02, w.wood); const [mx, mz] = flex(0.5); P.spike([s * mx, -0.005, mz], [s * (mx + 0.02), -0.005, mz + 0.1], 0.022, w.wood, GRAINED, 4); line(P, [s * 0.06, 0.02 + pr.h * 0.6, flex(0.18)[1]], [s * pr.half * 0.7, 0.012, flex(0.72)[1]], 0.006, w.glow, GLOW(1.6)); }
    line(P, [s * tx, 0.02, tz], [s * 0.012, 0.043, stringZ(tier, cock)], 0.0065, STRING);
  }
  // binding the prod to the stock, and the stirrup it is spanned with
  P.box(0.085 + (tier === 4 ? 0.02 : 0), 0.085, 0.055, [0, -0.008, NOSE - 0.002], tier >= 3 ? m.plate : w.wrap, tier >= 3 ? [0.6, 0.35, 0.1, 2] : WRAP);
  for (const s of SIDES) rivet(P, [s * 0.046, -0.008, NOSE], 0.013, m.edge, [s, 0, 0]);
  const ring = tier === 4 || tier === 2 ? [[-0.05, 0.43], [-0.05, 0.53], [0.05, 0.53], [0.05, 0.43]] : tier >= 7 ? [[-0.035, 0.43], [-0.07, 0.5], [0, 0.57], [0.07, 0.5], [0.035, 0.43]] : [[-0.035, 0.43], [-0.055, 0.5], [-0.02, 0.54], [0.02, 0.54], [0.055, 0.5], [0.035, 0.43]];
  for (let i = 0; i < ring.length - 1; i++) line(P, [ring[i][0], -0.015, ring[i][1]], [ring[i + 1][0], -0.015, ring[i + 1][1]], 0.012, m.edge, EDGE);
  if (deco === 2 || deco === 7) P.box(0.06, 0.05, 0.11, [0, -0.035, -0.19], w.tip, GRAINED); // cheek riser
  if (deco === 6) for (const z of [-0.2, -0.13]) rivet(P, [0.032, -0.05, z], 0.018, w.glow, [1, 0, 0], [0.7, 0, 0.5]);
  if (deco >= 5) for (const z of [0.16, 0.3]) P.box(0.07, 0.074, 0.022, [0, -0.012, z], tier === 7 ? w.tip : m.plate, DEEP);
  if (deco === 8) for (const s of SIDES) line(P, [s * 0.042, -0.008, 0.1], [s * 0.04, -0.008, 0.33], 0.005, w.glow, GLOW(1.6));
  if (great === 'cinder') cinderFittings(P, w, m);
  if (great === 'aether') aetherFittings(P, w, m);
  if (loaded) shaft(P, tier, stringZ(tier, cock), stringZ(tier, cock) + 0.43, { y: 0.052, bolt: true, vanes: 2 });
  return P.build();
}

/* ---------- the ready-made shapes ---------- */
/* Bow: 0 = string home and no arrow; 1..5 = an arrow nocked and the string drawn (i - 1) / 4.
   Crossbow: 0 spent, 1 spanned, 2 spanned and loaded, 3 half way to spanned. */
export const BOW_DRAWS = [0, 0, 0.25, 0.5, 0.75, 1];
export const CROSS_STATES = [[0, false], [1, false], [1, true], [0.5, false]];
const cache = { shortbow: [], longbow: [], crossbow: [] };
/** One shape of a ranged weapon, made the first time it is needed and kept for good. Called every frame: no garbage. */
export function rangedFrame(piece, tier, i, great) {
  const t = Math.max(1, Math.min(8, tier || 1)), at = great ? `${great}${i}` : t * 8 + i;
  let g = cache[piece][at];
  if (!g) g = cache[piece][at] = piece === 'crossbow' ? crossbowFrame(t, ...CROSS_STATES[i], great) : bowFrame(piece, t, BOW_DRAWS[i], i > 0, great);
  return g;
}
/** The resting geometry of a ranged weapon, or null if `piece` is not one. */
export const rangedGeo = (piece, tier, great) => (RANGED_PIECES.includes(piece) ? rangedFrame(piece, tier, 0, great) : null);

/* ---------- quivers and bolt cases ---------- */
/* The colours a quiver takes: the hide it was sewn from, or, with no quiver worn, a plain one matched to the wood. */
const plain = (tier) => ({ c: 0x4a3524, t: woodOf(tier).tip, tier: 1 });
/** Arrows ride on the back unless a cloak is in the way; a bolt case always hangs at the hip. */
export const atHip = (wear) => wear.ranged?.piece === 'crossbow' || !!(wear.back && !wear.back.quiver);

/** Writes the quiver (or bolt case) into the torso. `wear.ranged` is the weapon carried, if it is a ranged one.
    `straps: false` leaves off what holds it to a body, for the pack icon. */
export function quiver(P, wear, x, { straps = true } = {}) {
  const tier = wear.ranged?.tier ?? wear.back?.tier ?? 1, q = wear.back?.quiver ? wear.back : plain(tier), t = q.tier;
  const hide = tone(q.c, 1.08), dark = tone(q.c, 0.62), m = metalOf(t), bolt = wear.ranged?.piece === 'crossbow', hip = atHip(wear), fem = x.female;
  // mouth and foot of the case, and which way it leans
  const foot = !hip ? [0.11, 1.03, -0.175] : bolt ? [-0.19, 0.72, -0.075] : [-0.14, 0.66, -0.17];
  const mouth = !hip ? [-0.075, 1.47, -0.2] : bolt ? [-0.215, 0.99, -0.085] : [-0.225, 1.02, -0.11];
  if (fem && hip) { foot[0] -= 0.012; mouth[0] -= 0.012; }
  const d = unit(sub(mouth, foot)), at = (f, out = 0) => [foot[0] + (mouth[0] - foot[0]) * f, foot[1] + (mouth[1] - foot[1]) * f, foot[2] + (mouth[2] - foot[2]) * f - out];
  const r = bolt ? 0.056 : 0.058, sides = bolt || t === 4 || t === 7 ? 5 : 7;
  P.tube([[...at(0), r * 0.7, r * 0.6], [...at(0.45), r, r * 0.82], [...at(1), r * 1.14, r * 0.95]], sides, hide, [0.82, 0, 0.05, 2]);
  for (const f of [0.06, 0.62, 0.96]) P.tube([[...at(f), r * 1.14, r * 0.98], [...at(f + 0.07), r * 1.2, r * 1.02]], sides, f > 0.9 ? q.t : dark, WRAP);
  if (t === 2) for (const f of [0.22, 0.38, 0.54]) rivet(P, at(f, r), 0.015, 0x72767c, [0, 0, -1]);
  if (t === 3) for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, p = at(0.9); P.lump([p[0] + Math.sin(a) * r, p[1], p[2] + Math.cos(a) * r], 0.028, 0.045, 0.028, q.t, [0.95, 0, 0.03], 0.45, i + 2); }
  if (t === 7) for (const f of [0.16, 0.34, 0.52]) P.tube([[...at(f), r * 1.2, r * 1.04], [...at(f + 0.12), r * 0.98, r * 0.88]], sides, q.t, [0.55, 0.02, 0.1, 2], { capA: false, capB: false }); // chitin sleeves
  if (t === 4) for (const f of [0.2, 0.34, 0.48]) { const p = at(f, r * 0.9); P.tri([p[0] - 0.045, p[1] + 0.035, p[2]], [p[0] + 0.045, p[1] + 0.035, p[2]], [p[0], p[1] - 0.045, p[2] - 0.022], q.t, [0.6, 0, 0.06, 1], at(f)); }
  if (t === 5) for (const f of [0.34, 0.5]) P.spike(at(f, r), [at(f)[0] - 0.02, at(f)[1] - 0.08, at(f)[2] - r - 0.05], 0.018, q.t);
  if (t === 6) for (const f of [0.02, 0.2]) P.quad(at(f, r), at(f + 0.3, r), [at(f)[0] + 0.07, at(f)[1] + 0.02, at(f)[2] - r - 0.03], [at(f)[0] + 0.05, at(f)[1] - 0.1, at(f)[2] - r - 0.02], dark, [0.95, 0, 0.03]);
  if (t === 8) line(P, at(0.14, r), at(0.58, r * 1.05), 0.006, q.glow || m.glow, GLOW(1.7));
  // the shafts standing out of the mouth, flights up
  const n = bolt ? 5 : 4, len = bolt ? 0.085 : 0.16;
  for (let i = 0; i < n; i++) {
    const ox = (i - (n - 1) / 2) * 0.024, oz = (i % 2 ? 0.02 : -0.02), base = [mouth[0] + ox, mouth[1], mouth[2] + oz], end = [base[0] + d[0] * len + ox * 0.45, base[1] + d[1] * len - (i % 3) * 0.012, base[2] + d[2] * len];
    line(P, base, end, 0.009, SHAFT, GRAINED);
    const col = i % 2 ? woodOf(tier).flight : tone(woodOf(tier).flight, 0.7), tail = [end[0] - d[0] * 0.075, end[1] - d[1] * 0.075, end[2] - d[2] * 0.075];
    for (const [a, c] of [[0.028, 0], [-0.028, 0], [0, 0.028]]) P.tri(tail, [end[0] + a - d[0] * 0.02, end[1] - d[1] * 0.02, end[2] + c], end, col, WRAP);
    if (bolt) P.box(0.02, 0.022, 0.02, end, m.plate, DEEP);
  }
  // what holds it on: a strap over the draw shoulder, or a hanger from the belt
  if (!straps) return;
  if (!hip) {
    for (const s of [1, -1]) P.tube([[-0.15, 1.45], [-0.05, 1.31], [0.04, 1.17], [0.12, 1.04]].map(([a, y]) => { const [, rz, z] = x.girth(x.tbl, y); return [a, y, z + s * (rz + 0.032), 0.022, 0.009]; }), 4, dark, WRAP);
  } else {
    P.tube([[...at(0.8), 0.014, 0.008], [mouth[0] + 0.075, 1.0, mouth[2] + 0.02, 0.016, 0.008]], 4, dark, WRAP);
  }
}
