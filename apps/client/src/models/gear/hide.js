// Hide armour and shields, one design per hide (the order of HIDES in game data), in two builds:
//   light: a scout. Hood or coif, a laced jerkin, slim limbs, straps, tails that move with the legs;
//   heavy: the same beast reinforced. Layered hide with horn, bone or scale, broad shoulders, big boots.
// Same interface as metal.js: each function writes into the bone's geometry that figure.js hands it, with `x`
// the shared figure context. w = { heavy, tier }; colours come from the table here, not from the item dye.
import { bevel, loft, band, rivet, faceZ, faceX, ngon } from './forge.js';
import { GLOW, tone, recolour } from '../kit.js';
import { drape, capeCollar, hang } from './cape.js';

/* Base tones are lifted well above the material swatch, so hide, straps and horn separate even for the dark ones. */
export const HIDE_LOOK = [
  null,
  { hide: 0x533a28, alt: 0x412d1f, edge: 0x745b42, deep: 0x251a10, strap: 0x1f160e, cloth: 0x413b2e, trim: 0x77664a },
  { hide: 0x3f2c21, alt: 0x33241b, edge: 0x62503f, deep: 0x1d150f, strap: 0x17110c, cloth: 0x34352f, trim: 0x74787c },
  { hide: 0x42413d, alt: 0x35332e, edge: 0x625f57, deep: 0x21201d, strap: 0x211811, cloth: 0x332f2a, trim: 0x8b846e, fur: 0x57554f, fur2: 0x3a3936 },
  { hide: 0x3b4336, alt: 0x2f372c, edge: 0x666a53, deep: 0x231d16, strap: 0x1f1b13, cloth: 0x343126, trim: 0x857c62 },
  { hide: 0x43201e, alt: 0x311817, edge: 0x66392f, deep: 0x180f0f, strap: 0x1a100e, cloth: 0x2d211e, trim: 0x8c7f67 },
  { hide: 0x2a2834, alt: 0x201e29, edge: 0x464356, deep: 0x15141a, strap: 0x121015, cloth: 0x2e2b35, trim: 0x5a5866 },
  { hide: 0x2f2640, alt: 0x241d32, edge: 0x4d4262, deep: 0x161321, strap: 0x131119, cloth: 0x24202c, trim: 0x625876 },
  { hide: 0x2b303b, alt: 0x20242e, edge: 0x4e596a, deep: 0x15171d, strap: 0x181a20, cloth: 0x22262f, trim: 0x576473, glow: 0x2fbdbd },
];
export const hideOf = (tier, dyed) => recolour(HIDE_LOOK[Math.max(1, Math.min(8, tier || 1))], dyed);

/* surfaces: [roughness, metalness, floor of light, wear] (see forge.js) */
const TAN = [0.8, 0, 0.19, 2], LIP = [0.68, 0.04, 0.2, 1], HARD = [0.55, 0.02, 0.13, 1], IRONS = [0.55, 0.4, 0.14, 1], RAGS = [0.95, 0, 0.13], PELT = [0.96, 0, 0.13], SLIT = 0x0d0a09;
const SIDES = [-1, 1];

/** A piece of shaped hide (or horn): an outline with a thickness and a worn, lighter lip. */
const piece = (P, pts, at, th, face, edge, o = {}) => {
  // a worn lip, not an outline: caught along the top and on a scattered share of the other sides
  const mid = pts.reduce((m, [, v]) => m + v / pts.length, 0), dull = tone(face, 0.66), part = tone(face, 1.08);
  const lip = o.surf === PELT || o.surf === RAGS ? edge : (k) => {
    const [u, v] = pts[k], [, y] = pts[(k + 1) % pts.length], p = at(u, v, 0), n = Math.abs(Math.sin(p[0] * 191 + p[1] * 317 + p[2] * 127 + k * 2.3));
    return (v + y) / 2 > mid + 0.004 ? (n < 0.7 ? edge : part) : n < 0.22 ? edge : n < 0.5 ? part : dull;
  };
  return bevel(P, pts, at, th, { face, edge: lip, surf: TAN, edgeSurf: LIP, inset: 0.18, ...o });
};
const strapTube = (P, pts, col, w = 0.02, t = 0.009) => P.tube(pts.map(([a, b, c]) => [a, b, c, w, t]), 4, col, [0.9, 0, 0.06]);
const seam = (P, pts, col, r = 0.006) => P.tube(pts.map(([a, b, c]) => [a, b, c, r * 0.8]), 3, col, GLOW(1.9), { capA: false, capB: false });
const horn = (P, pts, col, sides = 5) => P.tube(pts, sides, col, HARD);
/** A scale: square at the top, pointed at the foot. */
const scale = (w, h) => [[-w, h], [w, h], [w * 0.85, -h * 0.15], [0, -h], [-w * 0.85, -h * 0.15]];
/** A plane lying on the trunk at angle `a` (0 = front) and height y, `g` proud of the body. */
function around(x, a, y, g, lean = 0) {
  const [rx, rz, z] = x.girth(x.tbl, y), s = Math.sin(a), c = Math.cos(a);
  return (u, v, t) => [s * (rx + g + t - v * lean) + c * u, y + v, z + c * (rz + g + t - v * lean) - s * u];
}
const onFront = (x, a, v, g) => around(x, a, v, g)(0, 0, 0);
/** The trunk plus a margin, as a loft row. */
const over = (x, y, gx, gz = gx) => { const [rx, rz, z] = x.girth(x.tbl, y); return [y, rx + gx, rz + gz, z]; };
const coat = (P, x, col, g, y0 = 1.0, top = [1.53, 0.078, 0.072, -0.004]) => loft(P, [y0, 1.12, 1.25, 1.38, 1.47].map((y) => over(x, y, g)).concat([top]), col, TAN, 10);
function belt(P, x, col, g, buckle, h = 0.055) {
  const [, rx, rz, z] = over(x, 1.0, g);
  loft(P, [[0.99 - h / 2, rx + 0.003, rz + 0.003, z], [0.99 + h / 2, rx, rz, z]], col, [0.9, 0, 0.06], 10);
  piece(P, ngon(4, 0.034, 0.032, Math.PI / 4), faceZ(0, 0.99, z + rz + 0.004), 0.01, buckle, buckle, { one: true, dome: 0.008, edgeSurf: IRONS });
}
const baldric = (P, x, col, g, dir = 1, side = 1) => strapTube(P, [[-0.15, 1.45], [-0.05, 1.31], [0.04, 1.17], [0.125, 1.02]].map(([a, y]) => { const [, rz, z] = x.girth(x.tbl, y); return [a * dir, y, z + side * (rz + g)]; }), col, 0.024);
/** A collar standing round the neck. */
const collar = (P, col, h, r = 0.088, z = -0.006, surf = TAN) => loft(P, [[1.485, r + 0.035, r + 0.02, z], [1.52 + h, r, r - 0.004, z - 0.006]], col, surf, 10);
/** Tufts of pelt along a ring of the shoulders. */
function ruff(P, m, n, rx, rz, y, size, z = 0) {
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2;
    P.lump([Math.sin(a) * rx, y - Math.abs(Math.sin(a)) * 0.035, z + Math.cos(a) * rz], size, size * (0.75 + (i % 3) * 0.2), size * 0.9, i % 2 ? m.fur : m.fur2, PELT, 0.45, i + 3);
  }
}
/** Hanging tongues of cloth or hide: ragged capes, tails, lappets. `at(u, v, w)` places them. */
const tongue = (P, at, w0, w1, len, col, edge, th = 0.007) => piece(P, [[-w0, 0], [w0, 0], [w1, -len * 0.75], [w1 * 0.1, -len], [-w1, -len * 0.82]], at, th, col, edge, { surf: RAGS, edgeSurf: RAGS, centre: [0, -len * 0.4] });

export function under(w, part) {
  const m = hideOf(w.tier, w.dye);
  if (part === 'leg') return { col: tone(m.cloth, 1.12), surf: [0.95, 0, 0.24] };
  return { col: w.heavy ? m.alt : m.cloth, surf: RAGS };
}
export const handTone = (g) => tone(hideOf(g.tier, g.dye).strap, 1.25);

/* ---------- heads ---------- */
/** The soft hood or coif most heads start from. */
const cowl = (P, x, col, grow, f, s, b, o = {}) => x.shell(P, x.edge(f, s, b), grow, col, TAN, { top: 0.306, n: 12, ...o });
const stitch = (P, H, col, z0 = 0.115) => strapTube(P, [[0, H + 0.245, z0], [0, H + 0.315, 0.035], [0, H + 0.31, -0.06], [0, H + 0.19, -0.125]], col, 0.011, 0.007);
/** A cloth wrap over nose and mouth, with a crease. */
function wrapFace(P, x, col, edge, y = 0.118) {
  x.shell(P, x.edge(0.02, 0.03, 0.05), 0.022, col, RAGS, { top: y, a0: -1.75, a1: 1.75, n: 8 });
  x.shell(P, x.edge(y - 0.016, y - 0.02, y - 0.02), 0.026, edge, RAGS, { top: y, a0: -1.6, a1: 1.6, n: 8 });
}
const ears = (P, H, m, big, back = false) => {
  for (const s of SIDES) {
    if (back) { // flattened along the skull, a bite out of each
      piece(P, [[0.035, 0], [-0.04, -0.012], [-0.135, 0.018], [-0.088, 0.024], [-0.115, 0.052], [-0.05, 0.044], [0.005, 0.038]], (u, v, t) => [s * (0.096 + v * 0.35 + t), H + 0.262 + v - u * 0.12, -0.01 + u], 0.012, m.fur2, m.fur, { surf: PELT, edgeSurf: PELT });
      continue;
    }
    piece(P, [[-0.045, 0], [0.042, 0], [0.012, 0.075 * big], [-0.016, 0.1 * big]], (u, v, t) => [s * (0.085 + v * 0.32 - u * 0.4), H + 0.272 + v, -0.01 + u * 0.55 + t], 0.016, m.fur2, m.fur, { surf: PELT, edgeSurf: PELT });
  }
};

const LIGHT_HEAD = [null,
  (P, m, H, x) => { // leather: a close stitched coif tied under the chin
    cowl(P, x, m.hide, 0.022, 0.217, 0.02, -0.02);
    x.shell(P, x.edge(0.21, 0.19, 0.17), 0.027, m.alt, TAN, { top: 0.238 });
    stitch(P, H, m.edge);
    for (const s of SIDES) strapTube(P, [[s * 0.105, H + 0.09, 0.035], [s * 0.06, H + 0.025, 0.085], [s * 0.008, H + 0.02, 0.1]], m.strap, 0.009, 0.006);
  },
  (P, m, H, x) => { // studded: a quilted hood with a row of iron studs over the brow
    cowl(P, x, m.hide, 0.028, 0.222, -0.01, -0.035);
    x.shell(P, x.edge(0.212, 0.19, 0.17), 0.036, m.strap, TAN, { top: 0.252 });
    for (let i = -3; i <= 3; i++) { const a = i * 0.36; rivet(P, [Math.sin(a) * 0.129, H + 0.232, Math.cos(a) * 0.134], 0.015, m.trim, [Math.sin(a), 0, Math.cos(a)], IRONS); }
    for (const a of [-0.55, 0, 0.55]) strapTube(P, [[Math.sin(a) * 0.12, H + 0.25, Math.cos(a) * 0.118], [a * 0.06, H + 0.318, 0.0], [a * 0.07, H + 0.25, -0.12]], m.deep, 0.008, 0.006);
    P.tube([[0, H + 0.24, -0.11, 0.07, 0.05], [0, H + 0.12, -0.16, 0.012]], 5, m.hide, TAN);
  },
  (P, m, H, x) => { // wolfpelt: the pelt worn as a hood, ears up, fur framing the face
    cowl(P, x, m.fur2, 0.034, 0.228, -0.02, -0.05, { flare: 0.06 });
    for (let i = -4; i <= 4; i++) {
      const a = i * 0.34, y = H + 0.238 - Math.max(0, Math.abs(i) - 1) * 0.05;
      P.lump([Math.sin(a) * 0.12, y, Math.cos(a) * 0.115], 0.032, 0.03, 0.03, i % 2 ? m.fur : m.hide, PELT, 0.45, i + 9);
    }
    ears(P, H, m, 1, true);
    // the upper jaw of the pelt resting over the brow
    P.tube([[0, H + 0.295, 0.02, 0.078, 0.042], [0, H + 0.288, 0.105, 0.052, 0.032], [0, H + 0.254, 0.172, 0.028, 0.02]], 6, m.fur, PELT);
    P.lump([0, H + 0.252, 0.182], 0.02, 0.017, 0.016, m.deep, HARD, 0.1, 1);
    for (const s of SIDES) {
      P.spike([s * 0.032, H + 0.256, 0.15], [s * 0.034, H + 0.214, 0.16], 0.01, m.trim);
      P.box(0.022, 0.012, 0.012, [s * 0.044, H + 0.296, 0.11], m.deep, HARD, [0.3, s * 0.4, s * 0.3]);
    }
    P.tube([[0, H + 0.14, -0.13, 0.07, 0.04], [0, H - 0.02, -0.17, 0.045, 0.025], [0, H - 0.14, -0.175, 0.004]], 5, m.fur2, PELT);
  },
  (P, m, H, x) => { // basilisk: a coif of small scales with a low ridge of spines
    cowl(P, x, m.alt, 0.022, 0.215, 0.0, -0.03);
    for (const [y, r, n] of [[0.235, 0.122, 9], [0.175, 0.128, 8], [0.11, 0.126, 7]]) for (let i = 0; i < n; i++) {
      const a = 1.0 + i / (n - 1) * 4.28;
      piece(P, scale(0.032, 0.033), (u, v, t) => [Math.sin(a) * (r + t - v * 0.12) + Math.cos(a) * u, H + y + v, Math.cos(a) * (r + t - v * 0.12) - Math.sin(a) * u], 0.007, i % 2 ? m.hide : m.alt, m.edge, { one: true });
    }
    piece(P, scale(0.055, 0.032), faceZ(0, H + 0.246, 0.116, 0.5), 0.008, m.hide, m.edge, { one: true });
    for (let i = 0; i < 4; i++) { const z = 0.055 - i * 0.062, y = H + 0.308 - i * i * 0.008; P.spike([0, y - 0.015, z], [0, y + 0.05 - i * 0.004, z - 0.04], 0.022, m.trim); }
  },
  (P, m, H, x) => { // wyvern: a red hood, two horn nubs swept back, a horn brow
    cowl(P, x, m.hide, 0.03, 0.224, -0.02, -0.045);
    piece(P, [[-0.085, 0.012], [0, 0.028], [0.085, 0.012], [0.02, -0.012], [0, -0.038], [-0.02, -0.012]], faceZ(0, H + 0.243, 0.127, 0.3), 0.012, m.trim, tone(m.trim, 1.15), { surf: HARD });
    for (const s of SIDES) horn(P, [[s * 0.095, H + 0.255, 0.02, 0.03], [s * 0.135, H + 0.3, -0.05, 0.022], [s * 0.15, H + 0.31, -0.15, 0.003]], m.trim);
    P.tube([[0, H + 0.26, -0.09, 0.07, 0.05], [0, H + 0.16, -0.175, 0.01]], 5, m.alt, TAN);
  },
  (P, m, H, x) => { // shadowpelt: a deep pointed hood and a wrapped face, one long ragged tail
    cowl(P, x, m.hide, 0.04, 0.232, -0.04, -0.07, { flare: 0.09, top: 0.318 });
    piece(P, [[-0.11, -0.04], [-0.06, 0.02], [0, 0.038], [0.06, 0.02], [0.11, -0.04], [0, -0.005]], faceZ(0, H + 0.262, 0.14, -0.2), 0.012, m.alt, m.edge, { centre: [0, 0.015], surf: RAGS });
    P.tube([[0, H + 0.28, -0.07, 0.08, 0.06], [0, H + 0.25, -0.19, 0.04, 0.035], [0, H + 0.14, -0.24, 0.004]], 5, m.hide, TAN);
    wrapFace(P, x, m.cloth, m.edge);
    tongue(P, faceZ(-0.07, H + 0.02, -0.15), 0.03, 0.04, 0.24, m.cloth, m.edge);
  },
  (P, m, H, x) => { // gloomscale: a cowl of overlapping chitin bands with jaw guards
    cowl(P, x, m.alt, 0.022, 0.215, 0.0, -0.03);
    for (let i = 0; i < 4; i++) { const z = 0.085 - i * 0.062, y = 0.232 - i * 0.012 - (i === 3 ? 0.04 : 0); loft(P, [[H + y, 0.128 - Math.abs(i - 1) * 0.006, 0.03, z], [H + y + 0.062, 0.1 - Math.abs(i - 1) * 0.008, 0.026, z - 0.012], [H + y + 0.092 - i * 0.008, 0.02, 0.014, z - 0.022]], i % 2 ? m.alt : m.hide, HARD, 8); band(P, H + y - 0.004, 0.014, 0.129 - Math.abs(i - 1) * 0.006, 0.032, m.edge, { z, surf: LIP }); }
    for (const s of SIDES) piece(P, [[0.05, 0.19], [-0.035, 0.18], [-0.025, 0.09], [0.075, 0.025], [0.04, 0.1]], faceX(s * 0.115, H, 0.01, s), 0.014, m.hide, m.edge, { surf: HARD });
  },
  (P, m, H, x) => { // voidhide: an angular hood torn into one ridge swept back over the crown, a half mask
    cowl(P, x, m.hide, 0.028, 0.228, -0.03, -0.05, { n: 8, flare: 0.05 });
    piece(P, [[0.11, 0.29], [0.03, 0.352], [-0.02, 0.322], [-0.11, 0.362], [-0.12, 0.318], [-0.235, 0.33], [-0.165, 0.27], [-0.2, 0.19], [-0.12, 0.22], [-0.03, 0.28]], (u, v, t) => [t, H + v, u], 0.016, m.alt, m.edge, { centre: [-0.07, 0.3], surf: HARD });
    wrapFace(P, x, m.deep, m.edge, 0.108);
    for (const s of SIDES) seam(P, [[s * 0.012, H + 0.245, 0.126], [s * 0.05, H + 0.298, 0.05], [s * 0.07, H + 0.29, -0.06]], m.glow, 0.0035);
    for (const s of SIDES) seam(P, [[s * 0.01, H + 0.04, 0.114], [s * 0.075, H + 0.1, 0.085]], m.glow, 0.0035);
  },
];

const HEAVY_HEAD = [null,
  (P, m, H, x) => { // leather: a boiled round cap, crossed bands, long ear and neck flaps
    loft(P, [[H + 0.19, 0.132, 0.14], [H + 0.265, 0.118, 0.124], [H + 0.318, 0.07, 0.078], [H + 0.336, 0.006]], m.hide, TAN, 10);
    band(P, H + 0.19, 0.038, 0.134, 0.144, m.strap, { sides: 10, surf: TAN });
    for (const d of [0, 1]) strapTube(P, d ? [[-0.13, H + 0.22, 0], [-0.075, H + 0.32, 0], [0.075, H + 0.32, 0], [0.13, H + 0.22, 0]] : [[0, H + 0.22, 0.142], [0, H + 0.318, 0.08], [0, H + 0.325, -0.08], [0, H + 0.22, -0.142]], m.alt, 0.022, 0.012);
    for (const s of SIDES) piece(P, [[0.055, 0.2], [-0.075, 0.2], [-0.085, 0.05], [-0.03, -0.005], [0.04, 0.07]], faceX(s * 0.122, H, 0, s), 0.014, m.alt, m.edge);
    piece(P, [[-0.12, 0.2], [0.12, 0.2], [0.15, 0.03], [-0.15, 0.03]], (u, v, t) => [u, H + v, -0.125 - (0.2 - v) * 0.25 - t + Math.abs(u) * 0.3], 0.012, m.hide, m.edge, { one: true });
  },
  (P, m, H, x) => { // studded: a quilted cap with a thick studded band, square cheek flaps and a nose strap
    loft(P, [[H + 0.19, 0.134, 0.142], [H + 0.28, 0.126, 0.132], [H + 0.33, 0.085, 0.09], [H + 0.338, 0.006]], m.hide, TAN, 8);
    band(P, H + 0.186, 0.055, 0.14, 0.15, m.strap, { surf: TAN });
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; rivet(P, [Math.sin(a) * 0.14, H + 0.212, Math.cos(a) * 0.15], 0.018, m.trim, [Math.sin(a), 0, Math.cos(a)], IRONS); }
    for (const s of SIDES) {
      piece(P, [[0.075, 0.19], [-0.06, 0.19], [-0.06, 0.04], [0.06, 0.04]], faceX(s * 0.125, H, 0.012, s), 0.018, m.hide, m.edge);
      for (const [u, v] of [[0.045, 0.16], [0.04, 0.075], [-0.03, 0.115]]) rivet(P, [s * 0.146, H + v, 0.012 + u], 0.014, m.trim, [s, 0, 0], IRONS);
    }
    P.box(0.028, 0.1, 0.018, [0, H + 0.165, 0.135], m.strap, TAN);
    rivet(P, [0, H + 0.175, 0.146], 0.012, m.trim, [0, 0, 1], IRONS);
    rivet(P, [0, H + 0.34, 0], 0.03, m.trim, [0, 1, 0], IRONS);
    wrapFace(P, x, m.alt, m.edge, 0.1);
  },
  (P, m, H, x) => { // wolfpelt: the whole head of the beast over the brow, fangs hanging
    cowl(P, x, m.fur2, 0.042, 0.215, -0.04, -0.07, { flare: 0.1, top: 0.315 });
    P.tube([[0, H + 0.29, -0.01, 0.105, 0.06], [0, H + 0.285, 0.09, 0.085, 0.05], [0, H + 0.248, 0.175, 0.042, 0.032]], 7, m.fur, PELT);
    P.lump([0, H + 0.248, 0.19], 0.028, 0.022, 0.02, m.deep, HARD, 0.1, 1);
    for (const s of SIDES) {
      P.spike([s * 0.045, H + 0.25, 0.15], [s * 0.045, H + 0.17, 0.165], 0.014, m.trim);
      P.box(0.026, 0.016, 0.012, [s * 0.058, H + 0.296, 0.114], m.deep, HARD, [0.3, s * 0.4, s * 0.3]);
      for (let i = 0; i < 3; i++) P.lump([s * (0.13 + i * 0.006), H + 0.17 - i * 0.07, 0.02 - i * 0.02], 0.045, 0.05, 0.05, i % 2 ? m.fur2 : m.fur, PELT, 0.45, i + 4 + s);
    }
    ears(P, H, m, 1.35);
    wrapFace(P, x, m.strap, m.alt, 0.095);
  },
  (P, m, H, x) => { // basilisk: a scaled helm under a tall ragged fin, jaw scutes closing the face
    loft(P, [[H + 0.06, 0.118, 0.13, -0.008], [H + 0.2, 0.134, 0.144], [H + 0.28, 0.112, 0.124], [H + 0.325, 0.05, 0.06, -0.012], [H + 0.332, 0.006]], m.alt, TAN, 10);
    for (let i = -2; i <= 2; i++) piece(P, scale(0.036, 0.038), (u, v, t) => { const a = i * 0.48; return [Math.sin(a) * (0.14 + t) + Math.cos(a) * u, H + 0.228 + v, Math.cos(a) * (0.148 + t) - Math.sin(a) * u]; }, 0.012, i % 2 ? m.hide : m.alt, m.edge, { one: true });
    slitEyes(P, H, m, 0.166);
    for (const s of SIDES) {
      piece(P, [[0.13, 0.145], [-0.02, 0.17], [-0.07, 0.06], [0.04, -0.005], [0.14, 0.05]], (u, v, t) => [s * (0.128 - Math.max(0, u) * 0.6 + t), H + v, u], 0.014, m.hide, m.edge, { surf: HARD });
      piece(P, scale(0.03, 0.038), faceZ(s * 0.038, H + 0.075, 0.132), 0.012, m.alt, m.edge, { one: true });
    }
    piece(P, [[0.11, 0.3], [0.09, 0.39], [0.02, 0.36], [-0.01, 0.45], [-0.075, 0.37], [-0.14, 0.42], [-0.145, 0.33], [-0.21, 0.32], [-0.14, 0.24], [-0.05, 0.31]], (u, v, t) => [t, H + v, u], 0.014, m.trim, tone(m.trim, 1.12), { centre: [-0.04, 0.34], surf: HARD });
  },
  (P, m, H, x) => { // wyvern: a horned mask, the horns curling back and up
    loft(P, [[H + 0.03, 0.09, 0.104, 0.012], [H + 0.11, 0.124, 0.142], [H + 0.21, 0.134, 0.146], [H + 0.29, 0.108, 0.118, -0.008], [H + 0.33, 0.045, 0.055, -0.02], [H + 0.336, 0.006, 0.006, -0.02]], m.hide, TAN, 8);
    slitEyes(P, H, m, 0.163);
    piece(P, [[-0.11, 0.2], [0, 0.245], [0.11, 0.2], [0.04, 0.185], [0, 0.11], [-0.04, 0.185]], (u, v, t) => [u, H + v, 0.155 - Math.abs(u) * 0.3 + t], 0.012, m.trim, tone(m.trim, 1.12), { centre: [0, 0.2], surf: HARD });
    for (const s of SIDES) {
      horn(P, [[s * 0.11, H + 0.24, 0.02, 0.046], [s * 0.19, H + 0.3, -0.05, 0.038], [s * 0.215, H + 0.37, -0.15, 0.026], [s * 0.185, H + 0.45, -0.17, 0.003]], m.trim, 6);
      horn(P, [[s * 0.108, H + 0.11, 0.05, 0.022], [s * 0.14, H + 0.06, 0.11, 0.002]], m.trim, 4);
      for (let i = 0; i < 3; i++) P.box(0.008, 0.042, 0.012, [s * (0.018 + i * 0.022), H + 0.07, 0.143 - i * 0.014], SLIT, TAN, [0, s * 0.45, 0]);
    }
    for (let i = 0; i < 3; i++) P.spike([0, H + 0.315 - i * 0.02, 0.04 - i * 0.065], [0, H + 0.385 - i * 0.012, -0.0 - i * 0.075], 0.022, m.trim);
  },
  (P, m, H, x) => { // shadowpelt: hood over hood and only the eyes left, scarves hanging ragged
    cowl(P, x, m.cloth, 0.034, 0.215, -0.04, -0.07, { flare: 0.1 });
    cowl(P, x, m.hide, 0.052, 0.238, 0.05, -0.02, { flare: 0.04, top: 0.322 });
    piece(P, [[-0.12, -0.05], [-0.07, 0.022], [0, 0.04], [0.07, 0.022], [0.12, -0.05], [0, -0.008]], faceZ(0, H + 0.262, 0.148, -0.25), 0.014, m.alt, m.edge, { centre: [0, 0.015], surf: RAGS });
    wrapFace(P, x, m.alt, m.edge, 0.128);
    wrapFace(P, x, m.cloth, m.edge, 0.084);
    P.tube([[0, H + 0.3, -0.05, 0.1, 0.07], [0.02, H + 0.33, -0.18, 0.05, 0.035], [0.06, H + 0.26, -0.27, 0.004]], 5, m.hide, TAN);
    tongue(P, faceZ(-0.085, H + 0.02, -0.165), 0.042, 0.05, 0.34, m.hide, m.edge);
    tongue(P, faceZ(0.06, H + 0.03, -0.17), 0.032, 0.03, 0.22, m.alt, m.edge);
    tongue(P, faceX(-0.125, H + 0.1, -0.01, -1), 0.035, 0.03, 0.17, m.cloth, m.edge);
  },
  (P, m, H, x) => { // gloomscale: a domed carapace, ridged along the middle, mandible blades at the jaw
    loft(P, [[H + 0.1, 0.13, 0.142], [H + 0.21, 0.152, 0.162], [H + 0.29, 0.134, 0.146, -0.008], [H + 0.345, 0.07, 0.09, -0.02], [H + 0.355, 0.006, 0.006, -0.02]], tone(m.hide, 0.86), TAN, 12);
    band(P, H + 0.175, 0.026, 0.156, 0.168, m.edge, { sides: 12, surf: LIP });
    loft(P, [[H + 0.02, 0.098, 0.11, 0.008], [H + 0.11, 0.126, 0.138]], m.alt, TAN, 8);
    slitEyes(P, H, m, 0.15);
    P.tube([[0, H + 0.21, 0.165, 0.016], [0, H + 0.31, 0.12, 0.024, 0.034], [0, H + 0.37, -0.01, 0.026, 0.038], [0, H + 0.32, -0.12, 0.022, 0.03], [0, H + 0.2, -0.17, 0.008]], 4, m.trim, HARD);
    for (const s of SIDES) {
      horn(P, [[s * 0.118, H + 0.11, 0.03, 0.036, 0.022], [s * 0.125, H + 0.035, 0.125, 0.024, 0.016], [s * 0.05, H - 0.005, 0.175, 0.003]], m.trim, 4);
      piece(P, scale(0.045, 0.055), faceX(s * 0.15, H + 0.16, -0.035, s), 0.014, m.alt, m.edge, { surf: HARD });
    }
  },
  (P, m, H, x) => { // voidhide: a helm of split black plates, tall swept points, two lit slits
    loft(P, [[H + 0.02, 0.09, 0.1, 0.012], [H + 0.14, 0.132, 0.144], [H + 0.27, 0.12, 0.128], [H + 0.325, 0.055, 0.07, -0.02], [H + 0.33, 0.006, 0.006, -0.02]], m.deep, HARD, 6);
    for (const s of SIDES) {
      piece(P, [[0.008, 0.19], [0.12, 0.215], [0.135, 0.13], [0.05, 0.03], [0.012, 0.015]], (u, v, t) => [s * u, H + v, 0.15 - u * 0.55 + t], 0.012, m.hide, m.edge, { surf: HARD });
      piece(P, [[0.11, 0.21], [0.02, 0.295], [-0.13, 0.32], [-0.33, 0.37], [-0.19, 0.268], [-0.24, 0.19], [-0.17, 0.13], [-0.04, 0.18]], (u, v, t) => [s * (0.128 - u * 0.05 + Math.max(0, v - 0.3) * 0.25) + t, H + v, u], 0.02, m.alt, m.edge, { centre: [-0.08, 0.25], surf: HARD });
      P.box(0.064, 0.012, 0.012, [s * 0.048, H + 0.17, 0.135], m.glow, GLOW(2.4), [0, s * 0.5, s * 0.28]);
    }
    seam(P, [[0, H + 0.03, 0.12], [0.006, H + 0.1, 0.148], [-0.004, H + 0.19, 0.16], [0.005, H + 0.27, 0.138], [0, H + 0.33, 0.04]], m.glow, 0.0045);
  },
];
function slitEyes(P, H, m, y) { for (const s of SIDES) P.box(0.058, 0.022, 0.014, [s * 0.042, H + y, 0.14], SLIT, TAN, [0, s * 0.42, s * 0.2]); }

export function head(P, w, x) { (w.heavy ? HEAVY_HEAD : LIGHT_HEAD)[w.tier](P, hideOf(w.tier, w.dye), x.H, x); }

/* ---------- trunk ---------- */
/** A lacing up the middle of the chest. */
function lacing(P, x, m, g, y0 = 1.1, y1 = 1.43) {
  P.tube([y0, 1.22, 1.33, y1].map((y) => [0, y, x.front(x.tbl, y, g), 0.016, 0.008]), 4, m.deep, TAN);
  for (let y = y0 + 0.025, i = 0; y < y1; y += 0.058, i++) for (const d of SIDES) P.box(0.072, 0.012, 0.012, [0, y, x.front(x.tbl, y, g + 0.012)], m.edge, LIP, [0, 0, d * 0.42]);
}
/** Rows of overlapping scales round the trunk. */
function scales(P, x, m, rows, y0, step, n, w, h, g, a0 = -Math.PI, a1 = Math.PI, pts = scale) {
  for (let row = 0; row < rows; row++) {
    const y = y0 - row * step;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i + 0.5 + (row % 2) * 0.35) / n * (a1 - a0);
      piece(P, pts(w, h), around(x, a, y, g + (rows - row) * 0.002, 0.14), 0.008, (row + i) % 3 ? m.hide : m.alt, m.edge, { one: true, surf: HARD });
    }
  }
}
/** Spines down the back, for other players to see. */
function spine(P, x, col, n, y0, step, len, g) {
  for (let i = 0; i < n; i++) {
    const y = y0 - i * step, [, rz, z] = x.girth(x.tbl, y), at = z - rz - g;
    P.spike([0, y, at + 0.02], [0, y + len * 0.6, at - len], 0.028 - i * 0.0015, col, HARD, 4);
  }
}

const LIGHT_BODY = [null,
  (P, m, w, x) => { // leather: a plain laced jerkin and one strap
    coat(P, x, m.hide, 0.012);
    lacing(P, x, m, 0.014);
    collar(P, m.alt, 0.035, 0.078);
    baldric(P, x, m.strap, 0.02, 1, -1);
    for (const y of [1.075]) { const r = over(x, y, 0.017); loft(P, [[y - 0.012, r[1], r[2], r[3]], [y + 0.012, r[1], r[2], r[3]]], m.edge, LIP, 10); }
    belt(P, x, m.strap, 0.022, m.trim);
    P.box(0.075, 0.09, 0.05, [x.female ? 0.12 : 0.115, 0.93, 0.11], m.alt, TAN, [0, 0.6, 0]);
  },
  (P, m, w, x) => { // studded: quilted in diamonds, an iron stud where the stitching crosses
    coat(P, x, m.hide, 0.016);
    for (const d of SIDES) for (const c of [-0.1, 0.02, 0.14]) strapTube(P, [1.07, 1.16, 1.25, 1.34, 1.43].map((y) => { const a = Math.max(-1.15, Math.min(1.15, d * ((y - 1.25) * 5.5) + c * 6)); return onFront(x, a, y, 0.017); }), m.deep, 0.007, 0.006);
    for (const [u, v] of [[-0.62, 1.36], [0, 1.37], [0.62, 1.36], [-0.31, 1.27], [0.31, 1.27], [-0.62, 1.18], [0, 1.18], [0.62, 1.18], [-0.31, 1.09], [0.31, 1.09]]) { const p = onFront(x, u, v, 0.026); rivet(P, p, 0.018, m.trim, [Math.sin(u), 0, Math.cos(u)], IRONS); }
    for (const u of [2.5, 3.14, 3.78]) for (const v of [1.14, 1.28, 1.4]) rivet(P, onFront(x, u, v, 0.024), 0.017, m.trim, [Math.sin(u), 0, Math.cos(u)], IRONS);
    collar(P, m.strap, 0.045, 0.082);
    belt(P, x, m.strap, 0.026, m.trim);
  },
  (P, m, w, x) => { // wolfpelt: a fur mantle over a short jerkin, bone toggles on a slung strap
    coat(P, x, m.hide, 0.012);
    lacing(P, x, m, 0.014, 1.08, 1.3);
    ruff(P, m, 14, x.female ? 0.15 : 0.178, 0.11, 1.475, 0.054);
    for (const [a, y, len] of [[2.75, 1.42, 0.28], [3.14, 1.43, 0.34], [3.53, 1.42, 0.27]]) tongue(P, around(x, a, y, 0.045), 0.05, 0.045, len, m.fur2, m.fur, 0.014);
    baldric(P, x, m.strap, 0.02);
    for (const y of [1.34, 1.24]) { const a = y === 1.34 ? -0.09 : -0.01; P.tube([[a - 0.035, y - 0.01, x.front(x.tbl, y, 0.045), 0.012], [a + 0.035, y + 0.01, x.front(x.tbl, y, 0.045), 0.004]], 4, m.trim, HARD); }
    belt(P, x, m.strap, 0.022, m.trim);
  },
  (P, m, w, x) => { // basilisk: overlapping scutes over the chest and back, a low spine
    coat(P, x, m.deep, 0.01);
    scales(P, x, m, 5, 1.44, 0.074, 11, 0.056, 0.062, 0.018);
    spine(P, x, m.trim, 5, 1.43, 0.08, 0.055, 0.026);
    collar(P, m.alt, 0.04, 0.08);
    baldric(P, x, m.strap, 0.042, -1);
    belt(P, x, m.strap, 0.034, m.trim);
  },
  (P, m, w, x) => { // wyvern: a wrap-over of red wing leather clasped with claws
    coat(P, x, m.alt, 0.012);
    piece(P, [[-0.13, 1.46], [0.05, 1.49], [0.14, 1.3], [0.09, 1.05], [-0.115, 1.04], [-0.165, 1.28]], (u, v, t) => [u, v, x.front(x.tbl, v, 0.024) - Math.abs(u) * 0.24 + t], 0.01, m.hide, m.edge, { centre: [-0.02, 1.27] });
    for (const [u, v] of [[0.085, 1.38], [0.118, 1.27], [0.1, 1.16]]) { const z = x.front(x.tbl, v, 0.038) - Math.abs(u) * 0.22; P.tube([[u + 0.028, v + 0.012, z, 0.015], [u - 0.02, v - 0.005, z + 0.008, 0.012], [u - 0.05, v - 0.04, z, 0.002]], 4, m.trim, HARD); }
    piece(P, [[-0.05, 0], [0.05, 0], [0.06, 0.07], [0, 0.05], [-0.06, 0.07]], faceZ(0, 1.48, 0.082), 0.008, m.hide, m.edge);
    collar(P, m.hide, 0.05, 0.082);
    belt(P, x, m.strap, 0.03, m.trim);
    for (const s of SIDES) strapTube(P, [[s * 0.11, 1.46, 0.09], [s * 0.08, 1.3, onFront(x, 0.3 * s, 1.3, 0.04)[2]], [0, 1.2, x.front(x.tbl, 1.2, 0.045)]], m.strap, 0.012, 0.007);
  },
  (P, m, w, x) => { // shadowpelt: crossed wrappings under a torn double capelet
    coat(P, x, m.alt, 0.012);
    for (const d of SIDES) for (const y of [1.06, 1.14]) strapTube(P, [-1.3, -0.65, 0, 0.65, 1.3].map((a) => onFront(x, a, y + d * a * 0.06, 0.018 + (d > 0 ? 0.004 : 0))), d > 0 ? m.cloth : m.hide, 0.028, 0.008);
    for (let i = 0; i < 9; i++) { const a = (i + 0.3) / 9 * Math.PI * 2; tongue(P, around(x, a, 1.485, 0.04, 0.3), 0.055, 0.04, 0.15 + (i % 3) * 0.05 + (Math.cos(a) < 0 ? 0.08 : 0), i % 2 ? m.hide : m.cloth, m.edge); }
    collar(P, m.cloth, 0.055, 0.086, -0.006, RAGS);
    belt(P, x, m.strap, 0.028, m.trim);
  },
  (P, m, w, x) => { // gloomscale: a fitted cuirass of banded chitin, each band pointed at the breastbone
    coat(P, x, m.deep, 0.01);
    for (let i = 0; i < 6; i++) {
      const y = 1.43 - i * 0.068, a = over(x, y - 0.052, 0.028 - i * 0.0015), b = over(x, y + 0.02, 0.014);
      loft(P, [[a[0], a[1], a[2], a[3]], [b[0], b[1], b[2], b[3]]], i % 2 ? m.alt : tone(m.hide, 0.86), TAN, 10);
      piece(P, [[-0.07, 0.03], [0.07, 0.03], [0, -0.062]], (u, v, t) => [u, y - 0.012 + v, x.front(x.tbl, y - 0.012, 0.036) - Math.abs(u) * 0.3 + t], 0.008, tone(m.hide, 0.86), m.edge, { one: true });
    }
    for (const s of SIDES) horn(P, [[s * 0.07, 1.49, 0.085, 0.024], [s * 0.135, 1.55, 0.06, 0.003]], m.trim, 4);
    collar(P, m.alt, 0.035, 0.08);
    belt(P, x, m.strap, 0.028, m.trim);
  },
  (P, m, w, x) => { // voidhide: black hide cracked into plates, the light showing thinly in the cracks
    coat(P, x, m.hide, 0.012);
    const front = (u, v, t) => [u, v, x.front(x.tbl, v, 0.024) - Math.abs(u) * 0.24 + t];
    piece(P, [[-0.16, 1.47], [0.07, 1.49], [-0.02, 1.33], [-0.135, 1.27]], front, 0.01, m.alt, m.edge, { surf: HARD });
    piece(P, [[0.14, 1.44], [0.13, 1.24], [0.0, 1.14], [0.02, 1.33]], front, 0.01, m.hide, m.edge, { surf: HARD });
    piece(P, [[-0.11, 1.22], [-0.02, 1.27], [0.1, 1.09], [-0.09, 1.07]], front, 0.01, m.alt, m.edge, { surf: HARD });
    seam(P, [[0.095, 1.485], [0.0, 1.335], [0.015, 1.24], [-0.04, 1.2], [0.02, 1.11]].map(([u, v]) => [u, v, x.front(x.tbl, v, 0.036) - Math.abs(u) * 0.2]), m.glow, 0.0045);
    for (const s of SIDES) piece(P, [[0.03, 0], [-0.045, 0.01], [-0.03, 0.12]], (u, v, t) => [s * (0.092 - u * 0.4) + t * s, 1.49 + v, u], 0.01, m.alt, m.edge, { surf: HARD });
    seam(P, [1.45, 1.33, 1.22, 1.1].map((y, i) => [i % 2 ? 0.012 : -0.012, y, x.girth(x.tbl, y)[2] - x.girth(x.tbl, y)[1] - 0.02]), m.glow, 0.0045);
    belt(P, x, m.strap, 0.022, m.trim);
  },
];

/** The reinforced body the heavy kits are built on: wider at the chest than the man wearing it. */
function cuirass(P, x, col, k = 1) {
  const f = x.female ? 0.9 : 1;
  loft(P, [over(x, 1.035, 0.022), over(x, 1.17, 0.032), [1.32, 0.245 * f * k, 0.165, 0.016], [1.43, 0.265 * f * k, 0.145, 0.004], [1.515, 0.14, 0.102]], col, TAN, 10);
}
const depth = (x, y) => (y > 1.38 ? 0.15 : y > 1.25 ? 0.182 : x.front(x.tbl, y, 0.038));
/** Heavy plate laid on the chest (side 1) or back (-1), curving back towards the flanks. */
const chest = (x, side = 1) => (u, v, t) => [u * (x.female ? 0.9 : 1), v, side * (depth(x, v) - Math.abs(u) * (side > 0 ? 0.3 : 0.2) + t) - (side < 0 ? 0.012 : 0)];

const HEAVY_BODY = [null,
  (P, m, w, x) => { // leather: a doubled breast piece held on by two buckled straps
    cuirass(P, x, m.hide);
    for (const s of [1, -1]) piece(P, [[-0.19, 1.44], [-0.07, 1.475], [0, 1.45], [0.07, 1.475], [0.19, 1.44], [0.14, 1.24], [0, 1.19], [-0.14, 1.24]], chest(x, s), 0.012, m.alt, m.edge, { centre: [0, 1.34] });
    for (const y of [1.14, 1.27]) { const r = over(x, y, 0.046); loft(P, [[y - 0.022, r[1], r[2], r[3]], [y + 0.022, r[1], r[2], r[3]]], m.strap, [0.9, 0, 0.06], 10); for (const u of [-0.075, 0.075]) piece(P, ngon(4, 0.03, 0.028, Math.PI / 4), faceZ(u, y, r[2] + r[3] - 0.005), 0.009, m.trim, m.edge, { one: true }); }
    collar(P, m.alt, 0.075, 0.1);
    belt(P, x, m.strap, 0.042, m.trim, 0.075);
  },
  (P, m, w, x) => { // studded: a thick quilted coat with two iron-studded boards
    cuirass(P, x, m.hide);
    for (const s of [1, -1]) {
      for (const [u, col] of [[-0.098, m.alt], [0.098, m.alt]]) {
        piece(P, [[u - 0.082, 1.45], [u + 0.082, 1.45], [u + 0.078, 1.16], [u - 0.078, 1.16]], chest(x, s), 0.014, col, m.edge, { centre: [u, 1.3] });
        for (const v of [1.19, 1.3, 1.41]) for (const d of [-0.048, 0.048]) rivet(P, chest(x, s)(u + d, v, 0.022), 0.02, m.trim, [0, 0, s], IRONS);
      }
      for (const u of [-0.06, 0, 0.06]) rivet(P, [u, 1.09, s * (x.front(x.tbl, 1.09, 0.036) - Math.abs(u) * 0.2)], 0.017, m.trim, [0, 0, s], IRONS);
    }
    collar(P, m.strap, 0.085, 0.104);
    for (let i = -3; i <= 3; i++) { const a = i * 0.45; rivet(P, [Math.sin(a) * 0.118, 1.555, Math.cos(a) * 0.112 - 0.008], 0.014, m.trim, [Math.sin(a), 0, Math.cos(a)], IRONS); }
    belt(P, x, m.strap, 0.042, m.trim, 0.08);
  },
  (P, m, w, x) => { // wolfpelt: a great collar of fur over a bone-barred coat
    cuirass(P, x, m.hide);
    ruff(P, m, 16, x.female ? 0.19 : 0.225, 0.145, 1.465, 0.078);
    ruff(P, m, 8, 0.11, 0.1, 1.53, 0.055);
    for (const y of [1.31, 1.22, 1.13]) for (const s of SIDES) P.tube([[s * 0.13, y + 0.018, depth(x, y) - 0.03, 0.012], [s * 0.06, y, depth(x, y) + 0.016, 0.022], [-s * 0.012, y - 0.008, depth(x, y) + 0.01, 0.006]], 5, m.trim, HARD);
    for (const [u, len] of [[-0.11, 0.34], [0, 0.44], [0.11, 0.32]]) piece(P, [[u - 0.07, 1.42], [u + 0.07, 1.42], [u + 0.045, 1.42 - len * 0.8], [u, 1.42 - len], [u - 0.05, 1.42 - len * 0.7]], chest(x, -1), 0.018, u ? m.fur2 : m.fur, m.fur, { surf: PELT, edgeSurf: PELT, centre: [u, 1.3] });
    belt(P, x, m.strap, 0.042, m.trim, 0.075);
    for (const u of [-0.1, 0.1]) P.lump([u, 0.95, x.front(x.tbl, 0.99, 0.04) - 0.02], 0.045, 0.06, 0.03, m.fur, PELT, 0.45, u > 0 ? 6 : 8);
  },
  (P, m, w, x) => { // basilisk: armoured all round in great scutes, a ridge of spines behind
    cuirass(P, x, m.deep);
    for (const s of [1, -1]) for (let row = 0; row < 4; row++) for (const u of row % 2 ? [-0.15, -0.05, 0.05, 0.15] : [-0.1, 0, 0.1]) {
      piece(P, scale(0.064, 0.074), (a, v, t) => chest(x, s)(a + u, v + 1.42 - row * 0.092, t + 0.016 - row * 0.002 - v * 0.12), 0.012, (row + (u > 0 ? 1 : 0)) % 2 ? m.alt : m.hide, m.edge, { surf: HARD });
    }
    spine(P, x, m.trim, 5, 1.45, 0.085, 0.11, 0.058);
    collar(P, m.alt, 0.07, 0.1);
    belt(P, x, m.strap, 0.044, m.trim, 0.07);
  },
  (P, m, w, x) => { // wyvern: ribs of horn across wing leather, a keel down the breast
    cuirass(P, x, m.alt);
    for (const s of [1, -1]) piece(P, [[-0.17, 1.47], [0, 1.43], [0.17, 1.47], [0.12, 1.2], [0, 1.08], [-0.12, 1.2]], chest(x, s), 0.012, m.hide, m.edge, { centre: [0, 1.31] });
    for (const y of [1.37, 1.27, 1.17]) for (const s of SIDES) P.tube([[s * 0.008, y - 0.028, depth(x, y) + 0.022, 0.02], [s * 0.095, y + 0.012, depth(x, y) + 0.004, 0.019], [s * 0.19, y + 0.062, depth(x, y) - 0.065, 0.004]], 5, m.trim, HARD);
    P.tube([[0, 1.46, 0.15, 0.018], [0, 1.32, 0.212, 0.026], [0, 1.16, depth(x, 1.16) + 0.024, 0.018], [0, 1.08, depth(x, 1.08) + 0.006, 0.004]], 4, m.trim, HARD);
    spine(P, x, m.trim, 3, 1.42, 0.11, 0.09, 0.055);
    collar(P, m.hide, 0.085, 0.102);
    belt(P, x, m.strap, 0.044, m.trim, 0.075);
  },
  (P, m, w, x) => { // shadowpelt: layer on torn layer, wrapped tight at the middle
    cuirass(P, x, m.alt, 0.94);
    for (const [y, g, n, len, col] of [[1.49, 0.085, 11, 0.21, m.hide], [1.53, 0.05, 9, 0.13, m.cloth]]) for (let i = 0; i < n; i++) {
      const a = (i + (col === m.cloth ? 0.5 : 0)) / n * Math.PI * 2;
      tongue(P, around(x, a, y, g, 0.28), 0.068, 0.05, len + (i % 3) * 0.055 + (Math.cos(a) < -0.3 ? 0.14 : 0), col, m.edge, 0.011);
    }
    for (const y of [1.07, 1.125, 1.18]) { const r = over(x, y, 0.04); loft(P, [[y - 0.022, r[1], r[2], r[3]], [y + 0.02, r[1] - 0.008, r[2] - 0.008, r[3]]], y === 1.125 ? m.hide : m.cloth, RAGS, 10); }
    collar(P, m.cloth, 0.095, 0.11, -0.008, RAGS);
    belt(P, x, m.strap, 0.05, m.trim);
    piece(P, [[-0.07, 0.98], [0.07, 0.98], [0.1, 0.62], [0.02, 0.7], [-0.03, 0.55], [-0.09, 0.68]], (u, v, t) => [u, v, 0.15 + (0.98 - v) * 0.06 + t], 0.008, m.cloth, m.edge, { surf: RAGS, edgeSurf: RAGS, centre: [0, 0.8] });
  },
  (P, m, w, x) => { // gloomscale: rounded shell plates stacked down the trunk, like a beetle's back
    cuirass(P, x, m.deep);
    for (const s of [1, -1]) {
      for (const d of SIDES) piece(P, [[d * 0.006, 1.485], [d * 0.13, 1.49], [d * 0.235, 1.41], [d * 0.2, 1.29], [d * 0.085, 1.245], [d * 0.006, 1.29]], chest(x, s), 0.022, m.hide, m.edge, { dome: 0.016, surf: HARD, centre: [d * 0.1, 1.38] });
      for (let i = 0; i < 3; i++) { const y = 1.245 - i * 0.068, wd = 0.15 - i * 0.012; piece(P, [[-wd, y], [0, y + 0.014], [wd, y], [wd * 0.75, y - 0.052], [0, y - 0.085], [-wd * 0.75, y - 0.052]], chest(x, s), 0.012 - i * 0.002, i % 2 ? m.hide : m.alt, m.edge, { surf: HARD, centre: [0, y - 0.03] }); }
    }
    P.tube([1.47, 1.35, 1.2].map((y) => [0, y, depth(x, y) + 0.02, 0.012]), 4, m.trim, HARD);
    spine(P, x, m.trim, 4, 1.43, 0.095, 0.075, 0.06);
    collar(P, m.alt, 0.085, 0.106);
    belt(P, x, m.strap, 0.044, m.trim, 0.07);
  },
  (P, m, w, x) => { // voidhide: two halves of black plate that never meet, light in the split
    cuirass(P, x, m.deep);
    for (const d of SIDES) for (const s of [1, -1]) {
      piece(P, [[d * 0.022, 1.49], [d * 0.2, 1.5], [d * 0.25, 1.37], [d * 0.12, 1.22], [d * 0.016, 1.19], [d * 0.045, 1.33]], chest(x, s), 0.02, m.hide, m.edge, { surf: HARD, centre: [d * 0.11, 1.37] });
      for (let i = 0; i < 2; i++) piece(P, [[d * 0.014, 0.025], [d * (0.15 - i * 0.015), 0.055], [d * (0.12 - i * 0.015), -0.025], [d * 0.014, -0.045]], (u, v, t) => chest(x, s)(u, v + 1.16 - i * 0.075, t), 0.012, i ? m.hide : m.alt, m.edge, { surf: HARD });
    }
    for (const s of [1, -1]) seam(P, [[0.005, 1.485], [-0.014, 1.4], [0.012, 1.31], [-0.006, 1.22], [0.006, 1.09]].map(([u, v]) => [u, v, s * (depth(x, v) + 0.006) - (s < 0 ? 0.012 : 0)]), m.glow, 0.007);
    for (const d of SIDES) piece(P, [[0.06, 0], [-0.08, 0.0], [-0.07, 0.19], [-0.01, 0.07]], (u, v, t) => [d * (0.13 - v * 0.15) + t * d, 1.49 + v, u - 0.01], 0.014, m.alt, m.edge, { surf: HARD });
    belt(P, x, m.strap, 0.042, m.trim, 0.065);
  },
];

export function body(P, w, x) {
  const m = hideOf(w.tier, w.dye);
  (w.heavy ? HEAVY_BODY : LIGHT_BODY)[w.tier](P, m, w, x);
  if (w.tier !== 8) return;
  // voidhide only: horns sweeping up off the back of the shoulders, cracked with the same light
  const k = x.female ? 0.9 : 1, size = w.heavy ? 1.15 : 1;
  for (const s of SIDES) for (const [bx, by, mx, my, tx, ty, r] of [[0.13, 1.49, 0.25, 1.64, 0.23, 1.83, 0.036], [0.19, 1.45, 0.33, 1.54, 0.39, 1.68, 0.03]]) {
    const a = [s * bx * k, by, -0.12, r * size], b = [s * mx * k * size, by + (my - by) * size, -0.19, r * 0.65 * size], c = [s * tx * k * size, by + (ty - by) * size, -0.17, 0.002];
    horn(P, [a, b, c], m.alt, 4);
    seam(P, [[a[0], a[1], a[2] - r], [b[0], b[1], b[2] - r * 0.7]], m.glow, 0.0055);
  }
}

/* ---------- hips: tails and tassets ride the thighs, so they part with the stride ---------- */
/* The hanging piece on each leg, [u, y] with +u outwards: the second thing that tells the kits apart from afar. */
const TAIL = [null,
  [[-0.072, 0.99], [0.075, 0.99], [0.098, 0.77], [-0.07, 0.79]],
  [[-0.072, 0.99], [0.08, 0.99], [0.09, 0.75], [-0.066, 0.75]],
  [[-0.07, 0.99], [0.082, 0.99], [0.11, 0.8], [0.06, 0.68], [0.035, 0.76], [-0.01, 0.7], [-0.065, 0.81]],
  [[-0.07, 0.99], [0.082, 0.99], [0.09, 0.82], [0.01, 0.69], [-0.064, 0.82]],
  [[-0.072, 0.99], [0.09, 0.99], [0.135, 0.68], [0.07, 0.77], [0.01, 0.7], [-0.062, 0.82]],
  [[-0.07, 0.99], [0.085, 0.99], [0.12, 0.62], [0.07, 0.72], [0.035, 0.55], [-0.01, 0.73], [-0.065, 0.66]],
  [[-0.07, 0.99], [0.085, 0.99], [0.11, 0.87], [0.02, 0.73], [-0.06, 0.86]],
  [[-0.068, 0.99], [0.085, 0.99], [0.15, 0.6], [0.04, 0.78], [-0.055, 0.86]],
];
export function hips(T, w, s, x) {
  const m = hideOf(w.tier, w.dye), cx = s * 0.095, t = w.tier, pts = TAIL[t].map(([u, v]) => [u * s, v]), soft = !w.heavy && (t === 3 || t === 6);
  const front = (u, v, q) => [cx + u, v, (w.heavy ? 0.135 : 0.118) - Math.abs(u) * 0.28 + (0.99 - v) * 0.11 + q];
  const rear = (u, v, q) => [cx + u, v, -0.112 + Math.abs(u) * 0.25 - (0.99 - v) * 0.11 - q];
  const col = t === 3 ? (w.heavy ? m.fur2 : m.fur) : w.heavy ? m.hide : m.alt;
  for (const at of [front, rear]) piece(T, pts, at, w.heavy ? 0.012 : 0.007, col, t === 3 ? m.fur : m.edge, { centre: [s * 0.01, 0.87], surf: t === 3 ? PELT : soft ? RAGS : TAN });
  if (!w.heavy) return;
  // a second, shorter layer over the hip
  piece(T, pts.map(([u, v]) => [u * 0.95, 0.995 - (0.995 - v) * 0.68]), faceX(cx + s * 0.122, 0, 0, s), 0.014, m.alt, m.edge, { centre: [0.01, 0.9] });
  if (t === 1) strapTube(T, [[cx - 0.07, 0.86, 0.165], [cx + s * 0.01, 0.855, 0.172], [cx + 0.07, 0.86, 0.165]], m.strap, 0.018);
  if (t === 2) for (const u of [-0.035, 0.045]) for (const v of [0.93, 0.83]) rivet(T, front(s * u, v, 0.02), 0.018, m.trim, [0, 0, 1], IRONS);
  if (t === 4 || t === 7) for (const [u, v] of [[-0.035, 0.91], [0.045, 0.91], [0.005, 0.82]]) piece(T, scale(0.04, 0.052), (a, b, q) => front(s * u + a, v + b, q + 0.02), 0.01, m.hide, m.edge, { one: true, surf: HARD });
  if (t === 5) for (const u of [-0.03, 0.04]) T.spike(front(s * u, 0.93, 0.012), front(s * u * 1.3, 0.77, 0.05), 0.02, m.trim);
  if (t === 8) seam(T, [front(s * -0.02, 0.97, 0.022), front(s * 0.03, 0.85, 0.024), front(s * 0.11, 0.66, 0.02)], m.glow, 0.004);
}

/* ---------- shoulders and arms ---------- */
export function arm(U, F, w, s, ax, x, gloved) {
  const m = hideOf(w.tier, w.dye), Y = x.SHOULDER_Y, E = Y - x.ELBOW, t = w.tier, k = x.female ? 0.9 : 1;
  const flat = (pts, th, col, y, z, o = {}) => piece(U, pts.map(([u, v]) => [u * s * k, v]), (u, v, q) => [ax + u, y + v, z + q], th, col, m.edge, o);
  /* a flap lying over the top of the shoulder, rising (lift > 0) or falling towards the outside */
  const roof = (pts, col, y, lift, th = 0.016, o = {}) => piece(U, pts.map(([u, v]) => [u * s * k, v * k]), (u, v, q) => [ax + u, y + u * s * lift + q - v * v * 1.4, v], th, col, m.edge, { ...o, centre: o.centre && [o.centre[0] * s * k, o.centre[1] * k] });
  const cap = (dx, dy, r, col, sides = 8, surf = TAN) => U.tube([[ax - s * 0.012, Y + dy + 0.065 * k, 0, r * 0.45, r * 0.52], [ax + s * dx, Y + dy + 0.032, 0, r * 0.93, r], [ax + s * (dx + 0.012), Y + dy - 0.042, 0, r, r * 1.08]], sides, col, surf, { capB: false });
  const sleeveBand = (y, r, col) => loft(U, [[y - 0.014, r, r, 0, ax], [y + 0.014, r + 0.003, r + 0.003, 0, ax]], col, [0.9, 0, 0.06], 8);
  if (!w.heavy) {
    loft(U, [[E + 0.015, 0.053 * k, 0.055 * k, 0, ax], [Y - 0.1, 0.064 * k, 0.067 * k, 0, ax]], m.hide, TAN, 8);
    sleeveBand(E + 0.04, 0.058 * k, m.strap);
    if (s > 0 && t > 1) { // one small guard on the bow shoulder
      cap(0.012, -0.004, 0.072 * k, t === 3 ? m.fur2 : m.alt, 8, t === 3 ? PELT : TAN);
      if (t === 2) for (const z of [-0.035, 0.035]) rivet(U, [ax + s * 0.075 * k, Y + 0.025, z], 0.016, m.trim, [s, 0.6, 0], IRONS);
      if (t === 3) U.lump([ax + s * 0.04, Y + 0.035, 0], 0.07, 0.05, 0.075, m.fur, PELT, 0.45, 11);
      if (t === 4 || t === 7) for (let i = 0; i < 2; i++) piece(U, scale(0.045 - i * 0.006, 0.048), faceX(ax + s * (0.086 + i * 0.006) * k, Y - i * 0.055, 0, s), 0.009, i ? m.alt : m.hide, m.edge, { surf: HARD });
      if (t === 5) horn(U, [[ax + s * 0.04, Y + 0.075, 0, 0.026], [ax + s * 0.12 * k, Y + 0.11, -0.02, 0.018], [ax + s * 0.165 * k, Y + 0.155, -0.04, 0.002]], m.trim, 4);
      if (t === 6) for (const z of [-0.045, 0.01, 0.055]) tongue(U, faceX(ax + s * 0.084 * k, Y - 0.01, z, s), 0.028, 0.02, 0.14 + z * 0.6, m.cloth, m.edge);
      if (t === 8) { roof([[-0.02, -0.06], [0.14, -0.015], [0.04, 0.06], [-0.03, 0.045]], m.hide, Y + 0.075, 0.25, 0.012, { centre: [0.02, 0] }); seam(U, [[ax - s * 0.01, Y + 0.095, 0], [ax + s * 0.1 * k, Y + 0.108, -0.008]], m.glow, 0.004); }
    }
    return;
  }
  // heavy: padded upper arm, an elbow cop, and shoulders that carry the outline
  loft(U, [[E + 0.02, 0.062 * k, 0.064 * k, 0, ax], [Y - 0.1, 0.075 * k, 0.078 * k, 0, ax]], m.hide, TAN, 8);
  piece(U, ngon(6, 0.045, 0.052), faceX(ax + s * 0.066 * k, E + 0.008, 0, s), 0.012, m.alt, m.edge, { dome: 0.012, one: true });
  if (!gloved) loft(F, [[E - 0.21, 0.044 * k, 0.046 * k, 0.004, ax], [E - 0.04, 0.062 * k, 0.064 * k, 0, ax]], m.alt, TAN, 8);
  if (t === 1) { // two broad stacked flaps with a strap
    roof([[-0.06, -0.1], [0.12, -0.105], [0.165, 0], [0.12, 0.105], [-0.06, 0.1]], m.hide, Y + 0.085, -0.25, 0.018, { centre: [0.04, 0] });
    roof([[0.02, -0.11], [0.155, -0.1], [0.19, 0], [0.155, 0.1], [0.02, 0.11]], m.alt, Y + 0.04, -0.55, 0.014, { centre: [0.09, 0] });
    for (const z of [-0.085, 0.085]) flat([[-0.04, 0.085], [0.12, 0.05], [0.13, -0.075], [-0.02, -0.05]], 0.012, m.alt, Y, z);
    strapTube(U, [[ax - s * 0.03, Y + 0.11, 0], [ax + s * 0.08 * k, Y + 0.095, 0], [ax + s * 0.165 * k, Y + 0.048, 0]], m.strap, 0.022);
  } else if (t === 2) { // square quilted boxes, studded at every corner
    roof([[-0.05, -0.11], [0.17, -0.11], [0.17, 0.11], [-0.05, 0.11]], m.hide, Y + 0.095, -0.16, 0.028, { centre: [0.06, 0] });
    flat([[0.04, 0.08], [0.18, 0.055], [0.18, -0.06], [0.06, -0.06]], 0.014, m.alt, Y, 0.1);
    flat([[0.04, 0.08], [0.18, 0.055], [0.18, -0.06], [0.06, -0.06]], 0.014, m.alt, Y, -0.1);
    piece(U, [[-0.1, 0.055], [0.1, 0.055], [0.1, -0.065], [-0.1, -0.065]], faceX(ax + s * 0.16 * k, Y + 0.004, 0, s), 0.014, m.alt, m.edge);
    for (const [u, z] of [[0.0, -0.075], [0.0, 0.075], [0.13, -0.075], [0.13, 0.075]]) rivet(U, [ax + s * u * k, Y + 0.125 - u * 0.16, z], 0.022, m.trim, [0, 1, 0], IRONS);
    for (const z of [-0.06, 0, 0.06]) rivet(U, [ax + s * 0.18 * k, Y - 0.02, z], 0.019, m.trim, [s, 0, 0], IRONS);
  } else if (t === 3) { // a heap of pelt pinned with a bone
    for (const [dx, dy, z, r, col] of [[0.04, 0.07, 0, 0.11, m.fur], [0.11, 0.025, 0.05, 0.075, m.fur2], [0.11, 0.025, -0.05, 0.075, m.fur2], [0.12, -0.035, 0, 0.065, m.fur], [0.0, 0.09, -0.05, 0.065, m.fur2]]) U.lump([ax + s * dx * k, Y + dy, z], r * k, r * 0.66, r * k, col, PELT, 0.4, (dx * 100 + z * 50) | 0);
    horn(U, [[ax - s * 0.01, Y + 0.155, 0.07, 0.014], [ax + s * 0.09 * k, Y + 0.15, 0.04, 0.026], [ax + s * 0.2 * k, Y + 0.13, -0.02, 0.003]], m.trim);
  } else if (t === 4) { // three great scales laid over each other, a spine on top
    for (let i = 0; i < 3; i++) roof([[-0.05 + i * 0.045, -0.1 + i * 0.008], [0.08 + i * 0.05, -0.095], [0.13 + i * 0.055, 0], [0.08 + i * 0.05, 0.095], [-0.05 + i * 0.045, 0.1 - i * 0.008]], i % 2 ? m.alt : m.hide, Y + 0.108 - i * 0.042, -0.15 - i * 0.2, 0.016, { surf: HARD, centre: [0.03 + i * 0.048, 0] });
    for (const z of [-0.085, 0.085]) flat(scale(0.065, 0.08).map(([u, v]) => [u + 0.07, v]), 0.012, m.alt, Y - 0.005, z, { surf: HARD });
    U.spike([ax + s * 0.03, Y + 0.11, 0], [ax + s * 0.09 * k, Y + 0.23, -0.04], 0.034, m.trim);
    U.spike([ax + s * 0.1 * k, Y + 0.08, 0], [ax + s * 0.19 * k, Y + 0.155, -0.03], 0.028, m.trim);
  } else if (t === 5) { // a horn cap drawn out into two claws
    cap(0.042, 0.008, 0.112 * k, m.hide, 7);
    roof([[-0.05, -0.085], [0.11, -0.1], [0.19, 0], [0.11, 0.1], [-0.05, 0.085]], m.alt, Y + 0.1, -0.1, 0.018, { centre: [0.05, 0] });
    horn(U, [[ax + s * 0.07 * k, Y + 0.09, 0, 0.04], [ax + s * 0.17 * k, Y + 0.13, -0.02, 0.028], [ax + s * 0.23 * k, Y + 0.23, -0.05, 0.003]], m.trim, 6);
    for (const z of [-0.075, 0.075]) horn(U, [[ax + s * 0.1 * k, Y + 0.02, z, 0.022], [ax + s * 0.19 * k, Y - 0.04, z * 1.15, 0.015], [ax + s * 0.18 * k, Y - 0.13, z * 1.2, 0.002]], m.trim, 4);
  } else if (t === 6) { // torn layers falling from the shoulder to the elbow
    cap(0.035, 0.004, 0.1 * k, m.hide, 8, RAGS);
    cap(0.05, -0.058, 0.092 * k, m.cloth, 8, RAGS);
    for (const [z, len] of [[-0.075, 0.19], [-0.02, 0.27], [0.035, 0.17], [0.085, 0.23]]) tongue(U, faceX(ax + s * 0.145 * k, Y - 0.06, z, s), 0.036, 0.025, len, z > 0 ? m.hide : m.alt, m.edge, 0.009);
    for (const z of [-0.085, 0.085]) tongue(U, faceZ(ax + s * 0.075, Y - 0.04, z), 0.055, 0.03, 0.17, m.alt, m.edge, 0.009);
  } else if (t === 7) { // a domed shell, ridged, with a lip
    cap(0.045, 0.02, 0.13 * k, m.hide, 12, HARD);
    U.tube([[ax + s * 0.059, Y - 0.012, 0, 0.132 * k, 0.142 * k], [ax + s * 0.061, Y - 0.04, 0, 0.136 * k, 0.146 * k]], 12, m.edge, LIP, { capA: false, capB: false });
    cap(0.07, -0.068, 0.092 * k, m.alt, 10, HARD);
    U.tube([[ax - s * 0.03, Y + 0.14, 0, 0.012, 0.02], [ax + s * 0.075 * k, Y + 0.155, 0, 0.022, 0.03], [ax + s * 0.175 * k, Y + 0.075, 0, 0.012, 0.018]], 4, m.trim, HARD);
  } else { // two black shards raked up and out, a thread of light under them
    cap(0.02, -0.004, 0.092 * k, m.deep, 6, HARD);
    roof([[-0.05, -0.1], [0.11, -0.11], [0.27, -0.02], [0.13, 0.015], [-0.04, 0.0]], m.hide, Y + 0.082, 0.34, 0.016, { surf: HARD, centre: [0.06, -0.04] });
    roof([[-0.04, 0.02], [0.1, 0.03], [0.21, 0.085], [0.06, 0.11], [-0.05, 0.08]], m.alt, Y + 0.072, 0.16, 0.016, { surf: HARD, centre: [0.04, 0.06] });
    flat([[0.02, 0.05], [0.15, 0.08], [0.17, -0.09], [0.09, -0.04]], 0.016, m.alt, Y, 0.09, { surf: HARD });
    seam(U, [[ax - s * 0.01, Y + 0.1, 0.012], [ax + s * 0.1 * k, Y + 0.118, 0.014], [ax + s * 0.2 * k, Y + 0.15, -0.006]], m.glow, 0.005);
  }
}

/** Vambraces. Light ones go over the bare glove figure.js has drawn; heavy ones bring their own fist. */
export function hands(F, g, s, ax, x) {
  const m = hideOf(g.tier, g.dye), t = g.tier, E = x.SHOULDER_Y - x.ELBOW, k = x.female ? 0.9 : 1;
  const r = g.heavy ? 0.066 : 0.055;
  loft(F, [[E - 0.232, 0.038 * k, 0.04 * k, 0.004, ax], [E - 0.06, r * k, (r + 0.003) * k, 0, ax]], t === 3 ? m.hide : m.alt, TAN, 8);
  for (const y of [-0.085, -0.195]) loft(F, [[E + y - 0.012, (r + (y + 0.06) * 0.11 + 0.005) * k, (r + (y + 0.06) * 0.11 + 0.008) * k, 0, ax], [E + y + 0.012, (r + (y + 0.06) * 0.11 + 0.006) * k, (r + (y + 0.06) * 0.11 + 0.009) * k, 0, ax]], m.strap, [0.9, 0, 0.06], 8);
  const guard = (pts, col, out = 0, surf = TAN) => piece(F, pts, faceX(ax + s * (r * k + out), E - 0.14, 0.003, s), 0.01, col, m.edge, { surf, centre: [0, 0] });
  if (t === 1) guard([[-0.03, 0.07], [0.03, 0.07], [0.022, -0.06], [-0.022, -0.06]], m.hide);
  else if (t === 2) { guard([[-0.036, 0.075], [0.036, 0.075], [0.03, -0.065], [-0.03, -0.065]], m.hide); for (const y of [-0.1, -0.15, -0.195]) rivet(F, [ax + s * (r * k + 0.016 + y * 0.03), E + y, 0.004], 0.015, m.trim, [s, 0, 0], IRONS); }
  else if (t === 3) for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; F.lump([ax + Math.sin(a) * r * k, E - 0.058, Math.cos(a) * r * k], 0.024, 0.03, 0.024, i % 2 ? m.fur : m.fur2, PELT, 0.45, i + 2); }
  else if (t === 4) for (let i = 0; i < 3; i++) piece(F, scale(0.032, 0.035), faceX(ax + s * (r * k + 0.008 - i * 0.008), E - 0.09 - i * 0.047, 0, s), 0.008, m.hide, m.edge, { surf: HARD });
  else if (t === 5) { guard([[-0.032, 0.075], [0.03, 0.075], [0.014, -0.07], [-0.018, -0.07]], m.hide); for (const y of [-0.09, -0.145]) horn(F, [[ax + s * r * k, E + y, -0.012, 0.016], [ax + s * (r * k + 0.038), E + y + 0.035, -0.035, 0.002]], m.trim, 4); }
  else if (t === 6) { for (const [y, d] of [[-0.1, 1], [-0.14, -1], [-0.175, 1]]) loft(F, [[E + y - 0.012 * d, r * k + 0.001, r * k + 0.004, 0, ax + 0.004 * d], [E + y + 0.012 * d, r * k - 0.001, r * k + 0.002, 0, ax - 0.004 * d]], m.cloth, RAGS, 8); tongue(F, faceX(ax + s * (r * k + 0.006), E - 0.07, -0.015, s), 0.02, 0.012, 0.11, m.cloth, m.edge); }
  else if (t === 7) { guard([[-0.042, 0.085], [0.042, 0.085], [0.036, -0.02], [0, -0.075], [-0.036, -0.02]], m.hide, 0.006, HARD); horn(F, [[ax + s * (r * k + 0.012), E - 0.07, 0, 0.013], [ax + s * (r * k + 0.03), E - 0.02, -0.02, 0.002]], m.trim, 4); }
  else { guard([[-0.035, 0.09], [0.03, 0.06], [0.012, -0.075], [-0.028, -0.03]], m.hide, 0.004, HARD); seam(F, [[ax + s * (r * k + 0.018), E - 0.07, 0.012], [ax + s * (r * k + 0.014), E - 0.19, -0.008]], m.glow, 0.0035); }
  if (!g.heavy) return;
  const col = handTone(g);
  F.box(0.05, 0.074, 0.072, [ax, E - 0.268, 0.008], col, TAN, null, 1.0, 0.85);
  F.box(0.047, 0.044, 0.05, [ax - s * 0.006, E - 0.318, 0.02], tone(col, 0.86), TAN, [-0.35, 0, 0]);
  F.box(0.026, 0.056, 0.028, [ax - s * 0.022, E - 0.272, 0.046], col, TAN, [0.35, 0, -s * 0.2]);
  F.box(0.018, 0.05, 0.075, [ax + s * 0.028, E - 0.268, 0.008], m.hide, TAN);
  if (t === 2) rivet(F, [ax + s * 0.04, E - 0.262, 0.008], 0.016, m.trim, [s, 0, 0], IRONS);
  if (t === 5 || t === 8) F.spike([ax + s * 0.032, E - 0.285, 0.026], [ax + s * 0.052, E - 0.335, 0.056], 0.012, m.trim);
}

/* ---------- legs and feet ---------- */
export function legs(T, S, w, s, x, k) {
  const m = hideOf(w.tier, w.dye), t = w.tier, cx = s * 0.095, Y = x.HIP_Y, K = x.HIP_Y - x.KNEE, g = w.heavy ? 0.012 : 0;
  const hideCol = t === 3 ? m.hide : w.heavy ? m.hide : m.alt, legSurf = w.heavy ? TAN : [0.82, 0, 0.26, 2];
  // chaps: the outer thigh and the front, bound above and below
  T.tube([[cx, Y - 0.05, 0.004, 0.087 * k + g], [cx, Y - 0.22, 0.005, 0.082 * k + g], [cx, K + 0.04, 0.003, 0.064 * k + g]], 8, hideCol, legSurf);
  for (const [y, r] of [[Y - 0.13, 0.089], [K + 0.07, 0.07]]) loft(T, [[y - 0.012, r * k + g, r * k + g, 0.005, cx], [y + 0.012, r * k + g + 0.002, r * k + g + 0.002, 0.005, cx]], m.strap, [0.9, 0, 0.06], 8);
  const side = faceX(cx + s * (0.086 * k + g), 0, 0, s);
  if (t === 1) strapTube(T, [[cx + s * (0.092 * k + g), Y - 0.08, 0], [cx + s * (0.083 * k + g), Y - 0.25, 0.004], [cx + s * (0.068 * k + g), K + 0.04, 0.004]], m.edge, 0.012, 0.008);
  if (t === 2) for (const [dy, r] of [[0.08, 0.095], [0.19, 0.09], [0.3, 0.08]]) rivet(T, [cx + s * (r * k + g), Y - dy, 0.004], 0.017, m.trim, [s, 0, 0], IRONS);
  if (t === 3) for (let i = 0; i < 3; i++) piece(T, [[-0.035, 0.03], [0.035, 0.03], [-0.005, -0.075]], (u, v, q) => side(u - 0.015, Y - 0.14 - i * 0.1 + v, q - i * 0.007 + 0.006), 0.009, m.fur2, m.fur, { surf: PELT });
  if (t === 4) for (let i = 0; i < 3; i++) piece(T, scale(0.045, 0.052), (u, v, q) => side(u, Y - 0.13 - i * 0.095 + v, q - i * 0.008), 0.01, i % 2 ? m.alt : m.hide, m.edge, { one: true, surf: HARD });
  if (t === 6) { // crossed wrappings with two long torn ends
    for (const [y, d] of [[0.17, 1], [0.24, -1], [0.31, 1]]) loft(T, [[Y - y - 0.016 * d, 0.084 * k + g, 0.086 * k + g, 0.005, cx - 0.004 * d], [Y - y + 0.016 * d, 0.086 * k + g, 0.088 * k + g, 0.005, cx + 0.004 * d]], m.cloth, RAGS, 8);
    for (const [u, len] of [[-0.035, 0.24], [0.03, 0.17]]) tongue(T, faceX(cx + s * (0.094 * k + g), Y - 0.17, u, s), 0.022, 0.012, len, m.cloth, m.edge);
  }
  if (t === 7) for (let i = 0; i < 3; i++) { // curved chitin bands stacked down the thigh
    const y = Y - 0.12 - i * 0.085, r = (0.092 - i * 0.006) * k + g;
    T.tube([[cx, y, 0.005, r, r], [cx, y - 0.072, 0.005, r * 1.1, r * 1.1]], 7, i % 2 ? m.alt : m.hide, HARD, { capA: false, capB: false });
    loft(T, [[y - 0.082, r * 1.11, r * 1.11, 0.005, cx], [y - 0.07, r * 1.11, r * 1.11, 0.005, cx]], m.edge, LIP, 7);
  }
  if (t === 5) for (let i = 0; i < 2; i++) T.spike([cx + s * (0.085 * k + g), Y - 0.17 - i * 0.14, 0], [cx + s * (0.125 + g), Y - 0.13 - i * 0.14, -0.035], 0.018, m.trim);
  if (t === 8) seam(T, [[cx + s * (0.092 * k + g), Y - 0.1, 0.01], [cx + s * (0.082 * k + g), Y - 0.24, -0.008], [cx + s * (0.068 * k + g), K + 0.05, 0.012]], m.glow, 0.004);
  if (!w.heavy) return;
  // knee guard and shin splint
  S.tube([[cx, K - 0.03, 0.002, 0.07 * k], [cx, K - 0.2, -0.002, 0.068 * k]], 8, m.alt, TAN);
  if (t === 3) S.lump([cx, K - 0.005, 0.05], 0.066, 0.062, 0.045, m.fur, PELT, 0.45, 3);
  else {
    const pts = t === 4 || t === 7 ? scale(0.062, 0.07) : t === 5 || t === 8 ? [[0, 0.1], [0.06, 0.02], [0.03, -0.07], [-0.03, -0.07], [-0.06, 0.02]] : t === 6 ? [[-0.055, 0.045], [0.055, 0.06], [0.02, -0.08], [-0.05, -0.04]] : ngon(t === 2 ? 4 : 7, 0.065, 0.068, t === 2 ? Math.PI / 4 : 0);
    piece(S, pts, faceZ(cx, K - 0.01, 0.072 * k, 0.05), 0.014, m.hide, m.edge, { dome: 0.014, surf: t >= 4 && t !== 6 ? HARD : TAN });
  }
  if (t === 2) rivet(S, [cx, K - 0.005, 0.1], 0.022, m.trim, [0, 0, 1], IRONS);
  if (t === 4 || t === 5) S.spike([cx, K + 0.02, 0.08], [cx, K + 0.065, 0.135], 0.024, m.trim);
}
export function feet(S, w, s, x, k) {
  const m = hideOf(w.tier, w.dye), t = w.tier, cx = s * 0.095, K = x.HIP_Y - x.KNEE, g = w.heavy ? 0.014 : 0.002, high = w.heavy ? 0.14 : 0.2;
  const col = t === 3 ? m.hide : m.alt;
  S.tube([[cx, K - high, -0.002, 0.066 * k + g], [cx, K - 0.34, 0, 0.05 * k + g], [cx, K - 0.43, 0, 0.054 * k + g]], 8, col, TAN);
  S.box(0.102 * k + g * 2, 0.064, 0.2 + g, [cx, K - 0.437, 0.04], col, TAN, null, 0.86, 0.8);
  S.box(0.112 * k + g * 2, 0.022, 0.215 + g, [cx, K - 0.469, 0.04], m.deep, TAN);
  // turned-down cuff: its outline changes with the hide
  if (t === 3) for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; S.lump([cx + Math.sin(a) * (0.064 * k + g), K - high, Math.cos(a) * (0.064 * k + g)], 0.028, 0.036, 0.028, i % 2 ? m.fur : m.fur2, PELT, 0.45, i + 1); }
  else loft(S, [[K - high - 0.045, 0.07 * k + g, 0.072 * k + g, 0, cx], [K - high + 0.02, 0.08 * k + g, 0.082 * k + g, 0, cx]], m.hide, TAN, t === 8 ? 5 : 8);
  loft(S, [[K - 0.375, 0.056 * k + g, 0.059 * k + g, 0, cx], [K - 0.348, 0.058 * k + g, 0.062 * k + g, 0, cx]], m.strap, [0.9, 0, 0.06], 8);
  if (t === 1) S.box(0.026, 0.13, 0.018, [cx, K - 0.28, 0.062 + g], m.edge, LIP, [0.1, 0, 0]);
  if (t === 2) for (const y of [K - high - 0.01, K - 0.362]) rivet(S, [cx, y, (y < K - 0.3 ? 0.06 : 0.082) + g], 0.015, m.trim, [0, 0, 1], IRONS);
  if (t === 7) for (let i = 0; i < 3; i++) loft(S, [[K - 0.25 - i * 0.05, (0.072 - i * 0.005) * k + g, (0.078 - i * 0.005) * k + g, 0, cx], [K - 0.2 - i * 0.05, (0.062 - i * 0.004) * k + g, (0.066 - i * 0.004) * k + g, 0, cx]], i % 2 ? m.alt : m.hide, HARD, 7);
  if (t === 4) for (let i = 0; i < 3; i++) piece(S, scale(0.038, 0.04), faceZ(cx, K - 0.24 - i * 0.055, 0.068 + g - i * 0.006, 0.1), 0.01, i % 2 ? m.alt : m.hide, m.edge, { one: true, surf: HARD });
  if (t === 5) for (const d of SIDES) S.spike([cx + d * 0.026, K - 0.45, 0.13], [cx + d * 0.034, K - 0.475, 0.205], 0.018, m.trim);
  if (t === 6) for (const [y, d] of [[K - 0.25, 1], [K - 0.29, -1]]) loft(S, [[y - 0.018 * d, 0.062 * k + g, 0.066 * k + g, 0, cx], [y + 0.018 * d, 0.064 * k + g, 0.068 * k + g, 0, cx]], m.cloth, RAGS, 8);
  if (t === 8) seam(S, [[cx, K - high - 0.02, 0.085 + g], [cx - s * 0.01, K - 0.29, 0.068 + g], [cx, K - 0.37, 0.068 + g]], m.glow, 0.004);
  if (w.heavy) { // a toe cap
    piece(S, [[-0.058, -0.02], [-0.03, 0.055], [0.03, 0.055], [0.058, -0.02], [0, -0.042]], (u, v, q) => [cx + u, K - 0.4 + q - v * 0.35, 0.115 + v], 0.014, m.hide, m.edge, { surf: t >= 4 ? HARD : TAN });
    if (t === 2 || t === 8) rivet(S, [cx, K - 0.392, 0.13], 0.016, m.trim, [0, 1, 0.3], IRONS);
  }
}

/* ---------- shields ---------- */
const BUCKLER = [null,
  ngon(9, 0.14), ngon(8, 0.145, 0.145, Math.PI / 8),
  [[0, 0.155], [0.075, 0.18], [0.085, 0.11], [0.145, 0.03], [0.11, -0.11], [0, -0.155], [-0.11, -0.11], [-0.145, 0.03], [-0.085, 0.11], [-0.075, 0.18]],
  [[0, 0.175], [0.13, 0.11], [0.14, -0.06], [0, -0.19], [-0.14, -0.06], [-0.13, 0.11]],
  [[0, 0.1], [0.11, 0.185], [0.145, 0.02], [0.09, -0.02], [0.11, -0.1], [0, -0.175], [-0.11, -0.1], [-0.09, -0.02], [-0.145, 0.02], [-0.11, 0.185]],
  [[0.03, 0.19], [0.13, 0.07], [0.09, -0.02], [0.14, -0.14], [0.02, -0.11], [-0.07, -0.19], [-0.08, -0.07], [-0.15, 0.0], [-0.08, 0.14]],
  [[0, 0.17], [0.1, 0.14], [0.155, 0.03], [0.12, -0.11], [0, -0.18], [-0.12, -0.11], [-0.155, 0.03], [-0.1, 0.14]],
  [[0, 0.21], [0.07, 0.07], [0.15, 0.05], [0.07, -0.07], [0.02, -0.21], [-0.11, -0.04], [-0.14, 0.1], [-0.05, 0.08]],
];
export function shield(P, w, ax, x) {
  const m = hideOf(w.tier, w.dye), t = w.tier, E = x.SHOULDER_Y - x.ELBOW, cx = ax - 0.09, cy = E - 0.13, z = 0.03, heavy = w.heavy;
  const k = heavy ? 1.3 : 1, tall = heavy ? 1.3 : 1, o = BUCKLER[t].map(([u, v]) => [u * k * 0.95, v * tall]);
  const at = (d) => (u, v, q) => [cx - d - q + Math.abs(u) * (heavy ? 0.22 : 0.08), cy + v, z + u];
  piece(P, o, at(0), 0.014, m.deep, m.strap, { rim: 0.01 });
  piece(P, o.map(([u, v]) => [u * 0.86, v * 0.86]), at(0.02), 0.012, t === 3 ? m.fur2 : m.hide, m.edge, { one: true, dome: 0.022, surf: t === 3 ? PELT : TAN });
  const F = at(0.052);
  const boss = (r, col, surf = IRONS) => P.tube([[cx - 0.04, cy, z, r], [cx - 0.07, cy, z, r * 0.7], [cx - 0.092, cy, z, 0.004]], 7, col, surf);
  if (t === 1) { boss(0.05, m.alt, TAN); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; P.box(0.014, 0.012, 0.045, [cx - 0.047, cy + Math.cos(a) * 0.095 * tall, z + Math.sin(a) * 0.095 * k], m.edge, LIP, [a, 0, 0]); } }
  else if (t === 2) { boss(0.052, m.trim); for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2; rivet(P, [cx - 0.03, cy + Math.cos(a) * 0.105 * tall, z + Math.sin(a) * 0.105 * k], 0.022, m.trim, [-1, 0, 0], IRONS); } }
  else if (t === 3) { for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; P.lump([cx - 0.02, cy + Math.cos(a) * 0.135 * tall, z + Math.sin(a) * 0.135 * k], 0.022, 0.038, 0.038, i % 2 ? m.fur : m.fur2, PELT, 0.45, i); } boss(0.042, m.trim, HARD); for (const s of SIDES) P.spike([cx - 0.05, cy - 0.01, z + s * 0.03], [cx - 0.08, cy - 0.09, z + s * 0.07], 0.018, m.trim); }
  else if (t === 4) { for (let row = 0; row < 3; row++) for (const u of row % 2 ? [-0.032, 0.032] : [-0.064, 0, 0.064]) piece(P, scale(0.034, 0.045), (a, v, q) => F((a + u) * k, (v + 0.065 - row * 0.065) * tall, q - 0.008 + row * 0.002), 0.008, m.alt, m.edge, { one: true, surf: HARD }); P.spike([cx - 0.05, cy + 0.06, z], [cx - 0.12, cy + 0.085, z], 0.022, m.trim); }
  else if (t === 5) { for (const [u, v] of [[0.1, 0.075], [0.11, -0.06], [-0.1, 0.075], [-0.11, -0.06], [0, -0.14]]) P.tube([F(0, 0, 0.008).concat(0.016), F(u * k, v * tall, -0.006).concat(0.004)], 4, m.trim, HARD); boss(0.044, m.trim, HARD); }
  else if (t === 6) { boss(0.035, m.alt, TAN); for (const d of SIDES) P.tube([F(-0.1 * k * d, 0.11 * tall, -0.01).concat(0.014, 0.006), F(0, 0, 0.022).concat(0.014, 0.006), F(0.09 * k * d, -0.11 * tall, -0.01).concat(0.014, 0.006)], 4, m.cloth, RAGS); tongue(P, faceX(cx - 0.02, cy - 0.11 * tall, z + 0.04, -1), 0.022, 0.015, 0.15, m.cloth, m.edge); }
  else if (t === 7) { for (let i = 0; i < 3; i++) piece(P, [[-0.11 + i * 0.012, 0.03], [0, 0.055], [0.11 - i * 0.012, 0.03], [0, -0.035]], (a, v, q) => F(a * k, (v + 0.065 - i * 0.075) * tall, q - 0.006), 0.012, i % 2 ? m.alt : m.hide, m.edge, { one: true, surf: HARD }); P.tube([F(0, 0.14 * tall, -0.008).concat(0.012), F(0, 0, 0.026).concat(0.018), F(0, -0.14 * tall, -0.008).concat(0.006)], 4, m.trim, HARD); }
  else { piece(P, [[0, 0.12], [0.035, 0], [0, -0.12], [-0.05, 0.02]], (a, v, q) => F(a * k, v * tall, q + 0.012), 0.012, m.alt, m.edge, { one: true, surf: HARD }); seam(P, [F(0.02 * k, 0.16 * tall, 0), F(-0.02 * k, 0.04, 0.038), F(0.03 * k, -0.04, 0.034), F(0.005, -0.16 * tall, -0.006)], m.glow, 0.005); }
}

/* ---------- cloak ---------- */
/* Per hide: half width at the hem, length, and how far each of the seven points of the hem falls or rises. */
const CLOAK = [null,
  { w: 0.27, len: 0.94, hem: [0, 0.01, 0.015, 0.02, 0.015, 0.01, 0] },
  { w: 0.28, len: 0.94, hem: [-0.08, 0, 0.02, 0.03, 0.02, 0, -0.08] },
  { w: 0.29, len: 0.86, hem: [0.02, -0.06, 0.05, -0.03, 0.09, -0.04, 0.0] },
  { w: 0.28, len: 0.98, hem: [-0.14, -0.06, 0.0, 0.1, 0.0, -0.06, -0.14] },
  { w: 0.38, len: 0.96, hem: [0.12, -0.14, 0.04, -0.12, 0.04, -0.14, 0.12] },
  { w: 0.3, len: 1.02, hem: [0.06, -0.19, 0.1, -0.08, 0.12, -0.24, 0.02] },
  { w: 0.3, len: 0.96, hem: [-0.1, -0.02, 0.0, 0.08, 0.0, -0.02, -0.1] },
  { w: 0.34, len: 1.0, hem: [0.14, 0.02, -0.14, -0.42, -0.14, 0.02, 0.14] },
];
export function cape(P, w, x) {
  const m = hideOf(w.tier, w.dye), t = w.tier, c = CLOAK[t], Y = x.CAPE_Y, cols = 6, rows = 5;
  const at = (i, j, out = 0) => {
    const u = i / cols - 0.5, v = j / rows, half = 0.19 + v * (c.w - 0.19), f = Math.floor(i), hem = c.hem[f] + ((c.hem[f + 1] ?? c.hem[f]) - c.hem[f]) * (i - f), drop = v * (c.len + hem * v * v * v);
    return [u * half * 2, Y + 0.012 - drop, hang(u, v, i, c.len) - out];
  };
  const soft = t === 6 ? RAGS : TAN, body = t === 3 ? m.hide : t === 5 ? m.alt : m.hide;
  drape(P, at, cols, [0, 1, 2, 3, 4, 4.78, 5], { th: 0.024, face: (i, k) => (k === rows ? (t === 3 ? m.fur2 : m.edge) : tone(body, i % 2 ? 0.9 : 1.02)), lining: tone(body, 0.64), edge: tone(body, 0.74), surf: soft });
  capeCollar(P, Y, t === 3 ? m.fur2 : m.alt, t === 3 ? m.fur : m.edge, t === 3 ? PELT : TAN, t === 3 ? PELT : LIP);
  const rib = (i, col, r = 0.016) => P.tube([0, 1.6, 3.2, 5].map((j) => [...at(i, j, 0.012), r * (1 - j * 0.14)]), 4, col, HARD);
  // shoulder yoke
  P.tube([[-0.2, Y + 0.02, -0.115, 0.026], [0, Y + 0.035, -0.172, 0.034], [0.2, Y + 0.02, -0.115, 0.026]], 6, t === 3 ? m.fur2 : m.alt, TAN);
  for (const s of SIDES) rivet(P, [s * 0.18, Y + 0.036, -0.082], 0.034, m.trim, [s * 0.3, 0.2, 1], t === 2 ? IRONS : HARD);
  if (t === 1) { rib(3, m.deep, 0.01); piece(P, ngon(4, 0.07, 0.06, 0.6), (u, v, q) => { const p = at(1.7, 3.2, 0.012 + q); return [p[0] + u, p[1] + v, p[2]]; }, 0.006, m.alt, m.edge, { one: true }); }
  if (t === 2) for (let j = 1; j < 5; j++) for (const i of [1, 3, 5]) rivet(P, at(i, j, 0.012), 0.022, m.trim, [0, 0, -1], IRONS);
  if (t === 3) for (let i = 0; i < 9; i++) P.lump([(i / 8 - 0.5) * 0.46, Y - 0.005 - (i % 2) * 0.04, -0.175 + Math.abs(i - 4) * 0.012], 0.07, 0.075, 0.05, i % 2 ? m.fur : m.fur2, PELT, 0.45, i);
  if (t === 4) for (let j = 0; j < 5; j++) { const p = at(3, j + 0.6, 0.014); piece(P, scale(0.085 - j * 0.008, 0.085), (u, v, q) => [p[0] + u, p[1] + v, p[2] - q], 0.014, j % 2 ? m.alt : m.edge, m.trim, { one: true, surf: HARD }); P.spike([p[0], p[1] + 0.03, p[2]], [p[0], p[1] + 0.06, p[2] - 0.075], 0.022, m.trim); }
  if (t === 5) { for (const i of [0, 2, 4, 6]) rib(i, m.trim, 0.02); for (const s of SIDES) P.spike([s * 0.2, Y + 0.03, -0.13], [s * 0.31, Y + 0.16, -0.17], 0.035, m.trim); }
  if (t === 6) for (const [i, j, len] of [[0.8, 0.4, 0.42], [2.6, 0.2, 0.56], [4.2, 0.5, 0.36], [5.3, 0.3, 0.48]]) { const p = at(i, j, 0.02); tongue(P, (u, v, q) => [p[0] + u + v * (i - 3) * 0.02, p[1] + v, p[2] + v * 0.09 - q], 0.055, 0.04, len, i % 2 > 1 ? m.alt : m.cloth, m.edge); }
  if (t === 7) for (let j = 0; j < 4; j++) { const y = 0.25 + j; const a = at(0, y, 0.016), b = at(3, y + 0.8, 0.03), d = at(6, y, 0.016); P.tube([[...a, 0.014], [...b, 0.022], [...d, 0.014]], 4, j % 2 ? m.trim : m.edge, HARD); }
  if (t === 8) { seam(P, [0, 1.5, 3, 4.4].map((j, n) => at(3 + (n % 2 ? 0.12 : -0.12), j, 0.014)), m.glow, 0.006); for (const i of [0, 6]) rib(i, m.trim, 0.012); for (const s of SIDES) piece(P, [[0, 0], [0.1, 0.02], [0.13, 0.14]], (u, v, q) => [s * (0.13 + u), Y + v, -0.14 - q], 0.014, m.alt, m.edge, { surf: HARD }); }
}
