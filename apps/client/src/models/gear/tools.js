// Working tools held in the hand: felling axes, mining picks and fishing harpoons in the eight metals (the order
// of tiers.js), plus the rod and the small net. Same convention as melee.js: the haft runs along +y with the
// leading hand at y = 0, the bit points along +x, the thickness is along z. A felling axe has ONE narrow bit on
// a long haft (the battleaxes carry great war heads); a pick has two drooping arms. Each keeps the shape of its
// pack icon (icon-geo.js tool()).
//
// userData.tip = [x, y] is the point that meets the wood or the rock: the work poses aim that very point.
import { metalOf } from './tiers.js';
import { WOOD_LOOK } from './ranged.js';
import { STEEL, EDGE, DEEP, WRAP, OCT, rivet, loft, bevel, faceZ, ngon } from './forge.js';
import { pack, GLOW, tone } from '../kit.js';

const WOOD = 0x6a4c30, DARKWOOD = 0x3c2c20, BONE = 0xb4a684, CORD = 0x8a7a58, LINE = 0xb0a890;
export const TOOL_PIECES = ['axe', 'pickaxe', 'harpoon'];
export const KIT_PIECES = ['rod', 'net', 'hammer'];
/** Where the middle of an axe's or pick's head sits up the haft, and the haft's lower end. */
export const HEAD_AT = 0.48, BUTT = -0.27;

const collar = (P, y, h, r, col, surf = STEEL, sides = OCT) => loft(P, [[y - h / 2, r], [y + h / 2, r]], col, surf, sides, { capA: true, capB: true });
/** A flat bevelled piece of the head: outline [[out, up]] about the head's middle. */
const plate = (P, pts, th, face, edge, centre = [0, 0], o = {}) => bevel(P, pts, faceZ(0, HEAD_AT, 0), th, { face, edge, rim: 0.002, inset: 0.28, centre, ...o });
const spike = (P, pts, col, surf = STEEL, sides = 4) => P.tube(pts.map(([x, y, r]) => [x, HEAD_AT + y, 0, r]), sides, col, surf);

/** The haft of an axe or pick: ash or blackened wood, bound where the hands go, a swell at the butt. */
function haft(P, m, t, r = 0.022) {
  const wood = t >= 7 ? m.deep : t === 4 || t === 5 ? DARKWOOD : WOOD;
  if (t === 1) P.tube([[0.004, BUTT, 0, r * 1.15], [-0.007, 0.12, 0.003, r], [0.002, HEAD_AT + 0.04, 0, r]], 5, wood, WRAP);
  else P.tube([[0, BUTT, 0, r * 1.1], [t === 3 ? 0.008 : 0, 0.1, 0, r * 0.92], [0, HEAD_AT + 0.04, 0, r]], t >= 7 ? 6 : 7, wood, t >= 7 ? DEEP : WRAP);
  for (let i = 0; i < 3; i++) loft(P, [[-0.2 + i * 0.03, r + 0.006], [-0.183 + i * 0.03, r + 0.005]], t >= 5 ? m.cloth : m.strap, WRAP, 6);
  for (let i = 0; i < 2; i++) loft(P, [[-0.025 + i * 0.03, r + 0.004], [-0.008 + i * 0.03, r + 0.003]], m.strap, WRAP, 6);
  if (t > 1) collar(P, BUTT + 0.012, 0.035, r * 1.35, t === 6 ? m.plate : m.patch, STEEL, 6);
}
/** The eye: the socket of metal the haft passes through. */
const eye = (P, col, h = 0.1, r = 0.037, sides = 6) => collar(P, HEAD_AT, h, r, col, STEEL, sides);

// each returns the biting point [x, y above the head's middle]
const AXE = [null,
  (P, m) => { // tin: a square chip of plate, notched, lashed into a split haft
    plate(P, [[0.0, 0.05], [0.09, 0.062], [0.19, 0.074], [0.2, 0.012], [0.172, -0.004], [0.2, -0.026], [0.188, -0.085], [0.08, -0.055], [0.0, -0.045]], 0.017, m.plate, m.edge, [0.1, 0]);
    for (const v of [-0.04, -0.002, 0.042]) collar(P, HEAD_AT + v, 0.017, 0.032, CORD, WRAP, 6);
    P.box(0.055, 0.075, 0.036, [-0.035, HEAD_AT, 0], m.patch, STEEL, [0, 0, 0.09]);
    rivet(P, [0.07, HEAD_AT + 0.012, 0.018], 0.012, m.edge);
    return [0.195, 0.02];
  },
  (P, m) => { // bronze: a flared crescent cheek held by a bone wedge
    plate(P, [[0.01, 0.046], [0.08, 0.036], [0.155, 0.11], [0.205, 0.06], [0.222, -0.005], [0.205, -0.07], [0.155, -0.12], [0.08, -0.04], [0.01, -0.046]], 0.019, m.plate, m.edge, [0.13, -0.004]);
    eye(P, m.patch, 0.11, 0.035, 8);
    P.box(0.022, 0.035, 0.022, [0, HEAD_AT + 0.072, 0], BONE, STEEL, [0, 0.6, 0]);
    bevel(P, ngon(8, 0.02), faceZ(0.11, HEAD_AT - 0.004, 0.019), 0.005, { face: m.accent, edge: m.edge, one: true, dome: 0.006 });
    return [0.22, -0.005];
  },
  (P, m) => { // iron: the woodsman's felling axe, a swept bit and a square poll
    plate(P, [[0.01, 0.055], [0.1, 0.066], [0.2, 0.11], [0.232, 0.02], [0.212, -0.092], [0.11, -0.046], [0.01, -0.044]], 0.022, m.plate, m.edge, [0.12, 0]);
    plate(P, [[-0.02, 0.048], [-0.085, 0.042], [-0.085, -0.036], [-0.02, -0.042]], 0.028, m.patch, m.edge, [-0.052, 0.003]);
    eye(P, m.patch);
    return [0.228, 0.01];
  },
  (P, m) => { // black steel: hard corners, a long square poll, two pale rivets
    plate(P, [[0.01, 0.05], [0.075, 0.05], [0.13, 0.092], [0.215, 0.098], [0.238, 0.052], [0.238, -0.072], [0.2, -0.118], [0.12, -0.05], [0.01, -0.048]], 0.021, m.plate, m.edge, [0.14, -0.006]);
    P.box(0.085, 0.06, 0.05, [-0.062, HEAD_AT, 0], m.patch, STEEL);
    P.box(0.016, 0.072, 0.062, [-0.112, HEAD_AT, 0], m.edge, EDGE);
    eye(P, m.plate, 0.12);
    for (const z of [-1, 1]) rivet(P, [0.075, HEAD_AT, z * 0.022], 0.018, m.accent, [0, 0, z]);
    return [0.236, -0.01];
  },
  (P, m) => { // cobalt: a long bearded bit with a flute, brass bound
    plate(P, [[0.01, 0.052], [0.09, 0.052], [0.19, 0.095], [0.232, 0.03], [0.228, -0.075], [0.182, -0.178], [0.138, -0.112], [0.085, -0.042], [0.01, -0.044]], 0.019, m.plate, m.edge, [0.13, -0.018]);
    for (const z of [-1, 1]) P.tube([[0.045, HEAD_AT, z * 0.021, 0.006], [0.19, HEAD_AT + 0.012, z * 0.017, 0.004]], 3, m.edge, EDGE);
    eye(P, m.patch, 0.12);
    for (const v of [-0.068, 0.068]) collar(P, HEAD_AT + v, 0.018, 0.04, m.accent, EDGE);
    spike(P, [[-0.03, 0, 0.022], [-0.11, 0.006, 0.004]], m.edge, EDGE);
    return [0.232, -0.01];
  },
  (P, m) => { // gold-plate: a fan bit on a waisted neck, a knob above and behind
    plate(P, [[0.01, 0.034], [0.07, 0.03], [0.13, 0.082], [0.16, 0.128], [0.212, 0.095], [0.245, 0.0], [0.212, -0.095], [0.16, -0.128], [0.13, -0.082], [0.07, -0.03], [0.01, -0.034]], 0.018, m.plate, m.edge, [0.15, 0]);
    bevel(P, ngon(8, 0.032), faceZ(0.14, HEAD_AT, 0.016), 0.006, { face: m.cloth, edge: m.edge, one: true, dome: 0.01 });
    eye(P, m.plate, 0.11, 0.037, 8);
    P.lump([-0.066, HEAD_AT, 0], 0.028, 0.028, 0.028, m.accent, EDGE, 0, 1);
    loft(P, [[HEAD_AT + 0.055, 0.016], [HEAD_AT + 0.085, 0.024], [HEAD_AT + 0.125, 0.003]], m.accent, EDGE, 6);
    return [0.242, 0];
  },
  (P, m) => { // gloomstone: a knapped slab forced through a split haft and lashed
    plate(P, [[-0.01, 0.052], [0.08, 0.055], [0.175, 0.118], [0.205, 0.055], [0.19, 0.03], [0.232, -0.025], [0.212, -0.135], [0.13, -0.085], [0.065, -0.048], [-0.01, -0.048]], 0.029, m.plate, m.edge, [0.12, -0.004]);
    P.lump([-0.042, HEAD_AT + 0.006, 0], 0.036, 0.038, 0.032, m.patch, STEEL, 0.4, 7);
    for (const v of [-0.052, 0.058]) collar(P, HEAD_AT + v, 0.028, 0.04, m.strap, WRAP, 6);
    for (const s of [-1, 1]) P.tube([[s * 0.035, HEAD_AT - 0.06, 0.03, 0.007], [-s * 0.03, HEAD_AT + 0.062, 0.035, 0.007]], 3, CORD, WRAP);
    return [0.229, -0.03];
  },
  (P, m) => { // voidalloy: the bit held clear of the eye on two tines, a line of light between
    plate(P, [[0.028, 0.06], [0.095, 0.06], [0.185, 0.14], [0.228, 0.04], [0.224, -0.05], [0.165, -0.14], [0.09, -0.066], [0.025, -0.066], [0.025, -0.036], [0.105, -0.022], [0.11, 0.022], [0.028, 0.032]], 0.018, m.plate, m.edge, [0.16, 0]);
    for (const z of [-1, 1]) P.tube([[0.116, HEAD_AT - 0.03, z * 0.02, 0.0055], [0.122, HEAD_AT + 0.024, z * 0.021, 0.0055], [0.165, HEAD_AT + 0.088, z * 0.012, 0.003]], 3, m.glow, GLOW(2.2), { capA: false, capB: false });
    eye(P, m.patch, 0.13, 0.035);
    spike(P, [[-0.025, 0.02, 0.022], [-0.075, 0.035, 0.012], [-0.11, 0.02, 0.003]], m.edge, EDGE);
    return [0.228, 0];
  },
];

/** One arm of a pick out to the side `s`, drooping to its point: [out, up, radius] stations. */
const arm = (P, s, rows, col, surf = STEEL, sides = 4) => spike(P, rows.map(([x, y, r]) => [s * x, y, r]), col, surf, sides);
const PICK = [null,
  (P, m) => { // tin: one bent spike and a blunt stub, lashed on
    arm(P, 1, [[0, 0.01, 0.034], [0.1, 0.012, 0.027], [0.17, -0.02, 0.018], [0.215, -0.092, 0.004]], m.plate);
    arm(P, -1, [[0, 0.01, 0.032], [0.09, 0.0, 0.025], [0.125, -0.018, 0.019]], m.patch);
    for (const v of [-0.034, 0.038]) collar(P, HEAD_AT + v, 0.02, 0.034, CORD, WRAP, 6);
    for (const s of [-1, 1]) P.tube([[s * 0.05, HEAD_AT + 0.02, 0.028, 0.006], [-s * 0.012, HEAD_AT - 0.05, 0.026, 0.006]], 3, CORD, WRAP);
    return [0.213, -0.088];
  },
  (P, m) => { // bronze: two curved round points from a banded eye
    for (const s of [-1, 1]) arm(P, s, [[0.01, 0.022, 0.031], [0.09, 0.03, 0.024], [0.165, -0.004, 0.017], [0.232, -0.088, 0.003]], m.plate, STEEL, 6);
    eye(P, m.edge, 0.092, 0.037, 8);
    for (const v of [-0.05, 0.05]) collar(P, HEAD_AT + v, 0.014, 0.041, m.patch, STEEL, 8);
    knob(P, 0.072, m.accent);
    return [0.23, -0.085];
  },
  (P, m) => { // iron: the miner's pick, flat arms drooping evenly
    for (const s of [-1, 1]) plate(P, [[0.015 * s, 0.045], [0.12 * s, 0.038], [0.27 * s, -0.082], [0.11 * s, -0.012], [0.015 * s, -0.035]], 0.021, m.plate, m.edge, [0.1 * s, 0.008], { inset: 0.3 });
    eye(P, m.patch, 0.1, 0.038);
    return [0.268, -0.082];
  },
  (P, m) => { // black steel: a long square point and a chisel back, pale rivets
    arm(P, 1, [[0.01, 0.012, 0.038], [0.11, 0.016, 0.028], [0.2, -0.016, 0.019], [0.275, -0.075, 0.003]], m.plate);
    plate(P, [[-0.02, 0.04], [-0.135, 0.022], [-0.185, -0.012], [-0.19, -0.075], [-0.12, -0.018], [-0.02, -0.032]], 0.026, m.plate, m.edge, [-0.1, -0.002]);
    eye(P, m.patch, 0.12, 0.04);
    for (const z of [-1, 1]) rivet(P, [0, HEAD_AT, z * 0.038], 0.017, m.accent, [0, 0, z]);
    point(P, 0.06, 0.065, 0.022, m.edge);
    return [0.272, -0.073];
  },
  (P, m) => { // cobalt: long fluted points, brass collars
    for (const s of [-1, 1]) {
      plate(P, [[0.015 * s, 0.05], [0.09 * s, 0.056], [0.19 * s, 0.02], [0.295 * s, -0.098], [0.16 * s, -0.022], [0.015 * s, -0.035]], 0.018, m.plate, m.edge, [0.12 * s, 0.01], { inset: 0.3 });
      for (const z of [-1, 1]) P.tube([[s * 0.04, HEAD_AT + 0.012, z * 0.022, 0.006], [s * 0.19, HEAD_AT - 0.008, z * 0.015, 0.003]], 3, m.edge, EDGE);
    }
    eye(P, m.patch, 0.12, 0.036);
    for (const v of [-0.066, 0.066]) collar(P, HEAD_AT + v, 0.02, 0.042, m.accent, EDGE);
    point(P, 0.075, 0.07, 0.018, m.accent);
    return [0.292, -0.095];
  },
  (P, m) => { // gold-plate: waisted arms with a barb under each, a knobbed crown
    for (const s of [-1, 1]) plate(P, [[0.015 * s, 0.046], [0.075 * s, 0.028], [0.145 * s, 0.052], [0.215 * s, 0.006], [0.268 * s, -0.102], [0.175 * s, -0.04], [0.14 * s, -0.05], [0.12 * s, -0.006], [0.015 * s, -0.032]], 0.019, m.plate, m.edge, [0.14 * s, 0.01], { inset: 0.25 });
    eye(P, m.plate, 0.11, 0.039, 8);
    bevel(P, ngon(4, 0.026, 0.034), faceZ(0, HEAD_AT, 0.04), 0.006, { face: m.cloth, edge: m.edge, one: true, dome: 0.008 });
    knob(P, 0.078, m.accent);
    return [0.266, -0.1];
  },
  (P, m) => { // gloomstone: two jagged stone tines, unmatched, lashed through the haft
    plate(P, [[0.0, 0.058], [0.075, 0.075], [0.11, 0.035], [0.17, 0.045], [0.262, -0.098], [0.15, -0.038], [0.11, -0.055], [0.0, -0.042]], 0.031, m.plate, m.edge, [0.09, 0.004]);
    plate(P, [[0.0, 0.052], [-0.06, 0.042], [-0.095, 0.068], [-0.215, -0.062], [-0.105, -0.028], [-0.055, -0.048], [0.0, -0.04]], 0.027, m.patch, m.edge, [-0.08, 0.004]);
    for (const v of [-0.052, 0.062]) collar(P, HEAD_AT + v, 0.024, 0.042, m.strap, WRAP, 6);
    return [0.258, -0.095];
  },
  (P, m) => { // voidalloy: each arm split into two tines with a light held between them
    for (const s of [-1, 1]) {
      arm(P, s, [[0.02, 0.028, 0.022], [0.12, 0.045, 0.016], [0.2, 0.0, 0.011], [0.272, -0.1, 0.002]], m.plate);
      arm(P, s, [[0.02, -0.028, 0.018], [0.09, -0.02, 0.012], [0.16, -0.048, 0.008], [0.205, -0.092, 0.002]], m.edge, EDGE);
      P.tube([[s * 0.045, HEAD_AT, 0, 0.006], [s * 0.13, HEAD_AT + 0.01, 0, 0.007], [s * 0.185, HEAD_AT - 0.025, 0, 0.003]], 3, m.glow, GLOW(2.2), { capA: false, capB: false });
    }
    eye(P, m.patch, 0.115, 0.036);
    point(P, 0.065, 0.085, 0.018, m.edge);
    return [0.268, -0.097];
  },
];
function knob(P, up, col) { const y = HEAD_AT + up; loft(P, [[y - 0.02, 0.01], [y - 0.006, 0.022], [y + 0.012, 0.02], [y + 0.028, 0.006]], col, EDGE, 6, { capA: true, capB: true }); }
function point(P, up, h, r, col) { loft(P, [[HEAD_AT + up, r], [HEAD_AT + up + h, 0.002]], col, EDGE, 4); }

/* ---------- harpoons ---------- */
// barbs down each side of the head: [height on the head, how far out, how long back]
const BARBS = [null,
  [[0.07, 0.038, 0.045]], [[0.06, 0.05, 0.075]], [[0.05, 0.06, 0.06], [0.12, 0.045, 0.045]], [[0.04, 0.072, 0.05], [0.1, 0.05, 0.04]],
  [[0.04, 0.078, 0.11]], [[0.03, 0.07, 0.06], [0.09, 0.066, 0.055], [0.15, 0.048, 0.045]], [[0.035, 0.085, 0.045], [0.115, 0.055, 0.07]], [[0.025, 0.09, 0.12], [0.13, 0.055, 0.07]],
];
function harpoon(P, m, t) {
  const wood = t >= 7 ? m.deep : t === 4 || t === 5 ? DARKWOOD : WOOD, tip = 0.86;
  P.tube([[0, -0.46, 0, 0.018], [t === 1 ? 0.008 : 0, 0.1, 0, 0.019], [0, 0.66, 0, 0.015]], 6, wood, t >= 7 ? DEEP : WRAP);
  collar(P, -0.455, 0.03, 0.023, m.patch, STEEL, 6);
  for (let i = 0; i < 3; i++) loft(P, [[-0.02 + i * 0.026, 0.024], [-0.004 + i * 0.026, 0.023]], m.strap, WRAP, 6);
  collar(P, 0.66, 0.06, 0.025, m.patch, STEEL, 6);
  // the head: a long point, wider as the metal gets finer
  const w = 0.022 + t * 0.0022, y = 0.68;
  bevel(P, [[-0.012, 0], [-w, 0.11 + t * 0.004], [0, tip - y + t * 0.008], [w, 0.11 + t * 0.004], [0.012, 0]], faceZ(0, y, 0), 0.012, { face: m.plate, edge: m.edge, rim: 0.001, centre: [0, 0.09] });
  for (const [v, out, back] of BARBS[t]) for (const s of t === 1 ? [1] : [-1, 1]) {
    bevel(P, [[s * 0.01, v + 0.035], [s * out, v - back], [s * 0.012, v - 0.008]], faceZ(0, y, 0), 0.008, { face: m.plate, edge: m.edge, rim: 0.001, centre: [s * (out * 0.35), v - 0.004] });
  }
  if (t === 8) for (const z of [-1, 1]) P.tube([[0, y + 0.01, z * 0.014, 0.0045], [0, y + 0.13, z * 0.012, 0.004]], 3, m.glow, GLOW(2.2), { capA: false, capB: false });
  if (t === 6) collar(P, 0.615, 0.02, 0.03, m.plate, EDGE, 8);
  // the line, tied under the head and hanging in one loose coil
  for (let i = 0; i < 2; i++) loft(P, [[0.585 + i * 0.022, 0.022], [0.598 + i * 0.022, 0.022]], CORD, WRAP, 6);
  P.tube([[0.018, 0.59, 0, 0.006], [0.07, 0.42, 0.01, 0.006], [0.05, 0.26, 0.012, 0.006], [0.02, 0.2, 0.008, 0.006]], 3, CORD, WRAP);
  return [0, tip + t * 0.008];
}

/** A smith's two-handed hammer: a squared head on the axe's haft. Its striking face is the biting point. */
function hammer(P, m, t) {
  haft(P, m, t);
  eye(P, m.patch, 0.1, 0.04, 8);
  P.box(0.19, 0.11, 0.11, [0.03, HEAD_AT, 0], m.plate, STEEL);
  P.box(0.025, 0.125, 0.125, [0.125, HEAD_AT, 0], m.edge, STEEL);
  P.box(0.05, 0.08, 0.08, [-0.085, HEAD_AT, 0], m.patch, STEEL);
  return [0.14, HEAD_AT];
}

/* ---------- rod and net ---------- */
/* `tier` 0 is the belt's plain rod; 1 to 8 are cut from the eight woods, with fittings in the matching metal. */
function rod(P, tier) {
  const shaftCol = tier ? WOOD_LOOK[tier].wood : 0x7a5a34, fit = tier > 1 ? metalOf(tier).edge : 0x4a4e54;
  P.tube([[0, -0.24, 0, 0.022], [0, 0.1, 0, 0.018], [0, 0.55, 0, 0.012], [0, 0.95, 0, 0.008], [0, 1.25, 0, 0.004]], 5, shaftCol, WRAP);
  loft(P, [[-0.22, 0.027], [0.06, 0.025]], 0x3c2a1c, WRAP, 6);
  P.tube([[-0.022, 0.1, 0.028, 0.026], [0.022, 0.1, 0.028, 0.026]], 6, fit, STEEL);
  for (const y of [0.42, 0.78, 1.08]) collar(P, y, 0.012, 0.016, fit, STEEL, 5);
  return [0, 1.25];
}
function net(P) {
  P.tube([[0, -0.24, 0, 0.022], [0, 0.42, 0, 0.018]], 6, WOOD, WRAP);
  for (let i = 0; i < 3; i++) loft(P, [[-0.02 + i * 0.028, 0.025], [-0.003 + i * 0.028, 0.024]], 0x3c2a1c, WRAP, 6);
  const cy = 0.6, r = 0.17, ring = Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2; return [Math.sin(a) * r, cy + Math.cos(a) * r * 1.1]; });
  ring.forEach((a, i) => { const b = ring[(i + 1) % 10]; P.tube([[a[0], a[1], 0, 0.012], [b[0], b[1], 0, 0.012]], 4, DARKWOOD, WRAP, { capA: false, capB: false }); });
  // the bag hangs behind the hoop
  for (let i = 0; i < 10; i += 1) { const [x, y] = ring[i]; P.tube([[x, y, 0, 0.004], [x * 0.55, cy + (y - cy) * 0.55, -0.11, 0.004], [0, cy, -0.15, 0.004]], 3, LINE, WRAP, { capA: false, capB: false }); }
  for (let i = 0; i < 10; i++) { const [x, y] = ring[i], [u, v] = ring[(i + 1) % 10]; P.tube([[x * 0.6, cy + (y - cy) * 0.6, -0.105, 0.004], [u * 0.6, cy + (v - cy) * 0.6, -0.105, 0.004]], 3, LINE, WRAP, { capA: false, capB: false }); }
  return [0, cy];
}

const cache = new Map();
/** The geometry of a held tool, or null if `piece` is not one. Shared for good, like the other weapons'. */
export function toolGeo(piece, tier) {
  if (!TOOL_PIECES.includes(piece) && !KIT_PIECES.includes(piece) && piece !== 'mallet') return null;
  const t = piece === 'net' ? 1 : Math.max(piece === 'rod' ? 0 : 1, Math.min(8, tier ?? 1)), key = piece + t;
  let g = cache.get(key);
  if (g) return g;
  const m = metalOf(t), P = pack([0, 0, 0], 0.07);
  let tip;
  if (piece === 'rod') tip = rod(P, t);
  else if (piece === 'net') tip = net(P);
  else if (piece === 'harpoon') tip = harpoon(P, m, t);
  else if (piece === 'mallet') { // the wheelwright's: an iron-faced block on a short haft (the Black Convoy)
    haft(P, m, t);
    plate(P, [[-0.11, 0.065], [0.11, 0.065], [0.11, -0.065], [-0.11, -0.065]], 0.11, m.plate, m.edge);
    tip = [0.11, HEAD_AT];
  }
  else if (piece === 'hammer') tip = hammer(P, m, t);
  else {
    haft(P, m, t);
    const [x, up] = (piece === 'axe' ? AXE : PICK)[t](P, m);
    tip = [x, HEAD_AT + up];
  }
  g = P.build();
  g.userData.tip = tip;
  g.userData.tool = piece;
  cache.set(key, g);
  return g;
}

/** Which held tool an item is, from its data: {piece, tier}, or null. */
export function toolLook(key, look) {
  if (look && (TOOL_PIECES.includes(look.piece) || look.piece === 'rod' || look.piece === 'mallet' || look.piece === 'hammer')) return { piece: look.piece, tier: look.tier };
  if (key === 'fishing_rod') return { piece: 'rod', tier: 0 };
  if (key === 'small_net') return { piece: 'net', tier: 1 };
  return null;
}
