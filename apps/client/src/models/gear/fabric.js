// Mage clothing, one design per fabric (the order of METAL-like tiers: linen first, voidweave last), in two builds:
//   light: the caster's long closed robe, hat or hood, wide sleeves, satchels and books, and a spellbook;
//   heavy: the battlemage's robe split open over quilted and plated legs, helm, armoured mantle and arms, a sigil.
// Same interface as metal.js. Colours live here, not in the item dye, so every tier stays readable.
// Robe skirts are written into the thigh and shin bones, one half each, so they open with the stride.
import { loft, band, bevel as solid, faceZ, faceX, faceY, ngon, rivet, OCT } from './forge.js';
import { GLOW, tone, hash3, recolour } from '../kit.js';
import { oneFaced } from './cape.js';

/* [roughness, metalness, emissive floor, wear]: the floor keeps dark cloth from crushing to black at night. */
// Trim and edges wear by direction (wear 1): bright only where the sky catches them, broken along their length.
const CL = [0.95, 0, 0.12, 2], TRIM = [0.86, 0.03, 0.07, 1], PL = [0.64, 0.24, 0.1, 2], ED = [0.62, 0.28, 0.13, 1], HID = [0.85, 0, 0.12, 2], VOID = [0.95, 0, 0.15, 2];
/** Legs sit in their own shadow: a higher floor keeps dark cloth from going black at night. */
const LEG = [0.95, 0, 0.22, 2];
const bevel = (P, pts, at, th, o) => solid(P, pts, at, th, { edgeSurf: ED, ...o });
const SIDES = [-1, 1], SHADOW = 0x120e0c;

/* cloth / its fold shade / trim / under-layer / leather / a second colour / the battlemage's plates and their edge */
const DYES = [
  null,
  { cloth: 0x6e6048, fold: 0x554934, trim: 0x3e3324, under: 0x4a4032, leather: 0x35261a, accent: 0x7d6e50, plate: 0x4c3423, edge: 0x7a6448 },
  { cloth: 0x514a30, fold: 0x3c3825, trim: 0x8a7d60, under: 0x3a3a2a, leather: 0x3a281a, accent: 0x47533a, plate: 0x6a5c44, edge: 0x9a8a68 },
  { cloth: 0x2b3f63, fold: 0x1f2f4c, trim: 0x838a96, under: 0x3a3440, leather: 0x2a2024, accent: 0x6a2f2c, plate: 0x59626f, edge: 0x929baa },
  { cloth: 0x1d4b4a, fold: 0x143737, trim: 0x93793f, under: 0x3a2a2a, leather: 0x2e2018, accent: 0x54222a, plate: 0x6a5730, edge: 0xa58c4c },
  { cloth: 0x521f1d, fold: 0x3b1515, trim: 0x9a7b36, under: 0x2c2428, leather: 0x2a1a14, accent: 0x2a2226, plate: 0x7a6130, edge: 0xb0924a },
  { cloth: 0x3a3848, fold: 0x282633, trim: 0x7a7f92, under: 0x2c2a34, leather: 0x262228, accent: 0x6c6c7e, plate: 0x55525a, edge: 0x928d86 },
  { cloth: 0x2a1f3e, fold: 0x1d152d, trim: 0x6a5690, under: 0x231e2c, leather: 0x211a22, accent: 0x4a2c4c, plate: 0x454056, edge: 0x78709a },
  { cloth: 0x282b3a, fold: 0x1c1f2c, trim: 0x555c74, under: 0x3a3f52, leather: 0x1e1d26, accent: 0x30354a, plate: 0x383d4e, edge: 0x666f8a, glow: 0x25a6a6 },
];
/** Every dye is dulled toward old grime and dimmed, the pale ones most: nothing here is new cloth. */
function worn(hex) {
  const c = [hex >> 16 & 255, hex >> 8 & 255, hex & 255], l = c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15, k = l > 100 ? 0.74 : l > 60 ? 0.82 : 0.92;
  const [r, g, b] = c.map((v, i) => Math.round((v + (l * [1.06, 0.98, 0.86][i] - v) * 0.24) * k));
  return r << 16 | g << 8 | b;
}
export const LOOK = DYES.map((d) => d && Object.fromEntries(Object.entries(d).map(([key, hex]) => [key, key === 'glow' ? hex : worn(hex)])));
export const fabricOf = (tier, dyed) => recolour(LOOK[Math.max(1, Math.min(8, tier || 1))], dyed);

export function under(w, part) {
  const m = fabricOf(w.tier, w.dye);
  return { col: part === 'leg' ? tone(m.under, 1.12) : w.heavy ? m.under : m.cloth, surf: part === 'leg' ? LEG : CL };
}
export const handTone = (g) => { const m = fabricOf(g.tier, g.dye); return g.heavy ? m.plate : tone(m.leather, 1.35); };

/* ---------- shared cloth shapes ---------- */
/** Half width and depth of the trunk plus a margin, as a loft row. */
const over = (x, y, gx, gz = gx) => { const [rx, rz, z] = x.girth(x.tbl, y); return [y, rx + gx, rz + gz, z]; };
const onChest = (x, y, g, u = 0) => [u, y, x.front(x.tbl, y, g) - Math.abs(u) * 0.22];
const onBack = (x, y, g, u = 0) => { const [, rz, z] = x.girth(x.tbl, y); return [u, y, z - rz - g + Math.abs(u) * 0.2]; };
/** A lit seam: a thin, broken thread that shows only in stretches, never a piped outline. */
const glowLine = (P, pts, col, r = 0.0065) => {
  for (let i = 0; i + 1 < pts.length; i++) {
    const at = (t) => [...pts[i].map((v, k) => v + (pts[i + 1][k] - v) * t), r * 0.5];
    P.tube([at(0.04), at(0.96)], 3, col, GLOW(1.7), { capA: false, capB: false });
  }
};
/** A closed cloth body over the trunk. */
const shirt = (P, x, col, g, y0 = 1.0, sides = 10) => loft(P, [y0, 1.12, 1.25, 1.38, 1.47].map((y) => over(x, y, g)).concat([[1.53, 0.076, 0.072, -0.004]]), col, CL, sides);
function belt(P, x, col, g, h = 0.05, y = 0.99) {
  const [, rx, rz, z] = over(x, 1.0, g);
  loft(P, [[y - h / 2, rx + 0.004, rz + 0.004, z], [y + h / 2, rx, rz, z]], col, HID, 10);
}
/** A flat strip of cloth along a path of [x, y, z, half width]. */
const ribbon = (P, pts, col, surf = CL, th = 0.008) => P.tube(pts.map(([a, b, c, wd]) => [a, b, c, wd, th]), 4, col, surf);
/** A hanging panel on the front (side 1) or back (-1): y0 top, y1 hem, half widths, pointed or square. */
function panel(P, side, y0, y1, w0, w1, z0, z1, col, hem, point = 0.05) {
  const at = (u, v, t) => [u, v, side * (z0 + (z1 - z0) * Math.max(0, Math.min(1, (y0 - v) / (y0 - y1 || 1)))) + t];
  bevel(P, [[-w0, y0], [w0, y0], [w1, y1 + point], [0, y1], [-w1, y1 + point]], at, 0.006, { face: col, edge: hem, surf: CL, edgeSurf: TRIM, inset: 0.16, centre: [0, (y0 + y1) / 2] });
}
/** A satchel or pouch hung on the hip. */
function satchel(P, x, m, side, y, s = 1, col = m.leather) {
  const [, rx, , z] = over(x, 1.0, 0.012), cx = side * (rx + 0.04 * s);
  P.box(0.075 * s, 0.12 * s, 0.13 * s, [cx, y, z + 0.035], tone(col, 1.25), HID, [0, side * 0.35, side * 0.1], 0.82);
  P.box(0.085 * s, 0.05 * s, 0.14 * s, [cx + side * 0.004, y + 0.05 * s, z + 0.038], col, HID, [0, side * 0.35, side * 0.1], 0.7);
  rivet(P, [cx + side * 0.045 * s, y + 0.025 * s, z + 0.055], 0.012, m.edge, [side, 0, 0.5], ED);
}
/** A rolled scroll with end caps. */
function scroll(P, a, b, r, m) {
  P.tube([[...a, r], [...b, r]], 7, 0x8d7f60, CL);
  for (const [p, q] of [[a, b], [b, a]]) P.tube([[...p, r * 1.25], [p[0] + (q[0] - p[0]) * 0.1, p[1] + (q[1] - p[1]) * 0.1, p[2] + (q[2] - p[2]) * 0.1, r * 1.2]], 7, m.leather, HID);
}
/** A stitched mark, one of four: bar, chevron, fork and lozenge. Original shapes, sewn flat. */
function mark(P, at, k, col, s = 1) {
  const bar = (a, b, c, d) => P.tube([[...at(a * s, b * s), 0.0055], [...at(c * s, d * s), 0.0055]], 3, col, TRIM);
  if (k % 4 === 0) { bar(0, -0.026, 0, 0.026); bar(-0.018, 0.008, 0.018, -0.004); }
  else if (k % 4 === 1) { bar(-0.02, -0.014, 0, 0.022); bar(0, 0.022, 0.02, -0.014); bar(-0.012, -0.026, 0.012, -0.026); }
  else if (k % 4 === 2) { bar(0, -0.026, 0, 0.004); bar(0, 0.004, -0.019, 0.024); bar(0, 0.004, 0.019, 0.024); }
  else { bar(-0.018, 0, 0, 0.024); bar(0, 0.024, 0.018, 0); bar(0.018, 0, 0, -0.024); bar(0, -0.024, -0.018, 0); }
}

/** A collar of cloth over the shoulders. `drop` per point: how far each of `n` points of its edge hangs. */
function capelet(P, x, col, col2, hemCol, { r = 0.27, rz = 0.16, y = 1.37, n = 12, drop = () => 0, lip = 0.022 } = {}) {
  const k = x.female ? 0.88 : 1;
  const ring = (ry, a1, a2, dy) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, f = i % 2 ? 1.05 : 0.95; return [Math.sin(a) * a1 * (dy ? f : 1), ry - (dy ? drop(i, a) : 0), Math.cos(a) * a2 * (dy ? f : 1) - 0.008]; });
  const top = ring(1.55, 0.07, 0.07), mid = ring(1.49, 0.19 * k, 0.122), end = ring(y, r * k, rz, true);
  P.skin([top, mid], col, CL, { capA: false, capB: false });
  P.skin([mid, end], (s, i) => (i % 2 ? col : col2), CL, { capA: false, capB: false });
  if (hemCol) P.skin([end.map(([a, b, c]) => [a * 0.985, b + lip, c * 0.985]), end.map(([a, b, c]) => [a * 1.02, b - 0.004, c * 1.02])], hemCol, TRIM, { capA: false, capB: false });
}

/* ---------- heads ---------- */
const hoodShell = (P, H, x, col, grow, f, s, b, top = 0.31) => x.shell(P, x.edge(f, s, b), grow, col, CL, { top, n: 12 });
/** The dark under a hood: a shaded half mask over nose and mouth. */
const mask = (P, H, x, col, top = 0.125, g = 0.012) => x.shell(P, x.edge(0.035, 0.05, 0.06), g, col, CL, { top, a0: -1.7, a1: 1.7, n: 8 });
/** An uneven brim: n points, each with its own radius and droop. */
function brim(P, H, y, r, col, col2, edge, droop, wob) {
  const n = 12, ring = (rad, dy, k) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, j = 1 + (hash3(i, 3, wob) - 0.5) * 0.16 * k; return [Math.sin(a) * rad * j, H + y + dy - (k ? droop(a) : 0), Math.cos(a) * rad * j - 0.006]; });
  const inner = ring(0.1, 0.02, 0), outer = ring(r, -0.004, 1);
  P.skin([inner, outer], (s, i) => (i % 3 ? col : col2), CL, { capA: false, capB: false });
  P.skin([ring(r * 0.93, 0.004, 1), ring(r * 1.01, -0.012, 1)], edge, TRIM, { capA: false, capB: false });
}

const LIGHT_HEAD = [null,
  (P, m, H, x) => { // linen: a slouch hat with a torn brim and a flopped crown, patched
    brim(P, H, 0.224, 0.215, m.cloth, m.fold, m.trim, (a) => 0.045 * Math.max(0, -Math.cos(a - 0.5)) + 0.016 * Math.sin(a * 2 + 1), 7);
    P.tube([[0, H + 0.23, -0.008, 0.112, 0.118], [0.004, H + 0.31, -0.02, 0.09], [-0.02, H + 0.365, -0.055, 0.062], [-0.09, H + 0.375, -0.105, 0.04], [-0.165, H + 0.3, -0.13, 0.016]], 7, m.cloth, CL);
    band(P, H + 0.243, 0.032, 0.113, 0.119, m.leather, { z: -0.01, surf: HID, sides: 10 });
    bevel(P, [[-0.035, -0.022], [0.032, -0.03], [0.038, 0.028], [-0.028, 0.034]], faceZ(0.045, H + 0.3, 0.078, 0.2), 0.006, { face: m.accent, edge: m.trim, surf: CL, edgeSurf: CL });
  },
  (P, m, H, x) => { // woolweave: a deep knitted cowl with a thick rolled edge and a bobbed point
    hoodShell(P, H, x, m.accent, 0.036, 0.236, -0.03, -0.06, 0.315);
    x.shell(P, x.edge(0.236, -0.03, -0.06), 0.05, m.under, CL, { top: 0.262, a0: -2.2, a1: 2.2, n: 10 });
    x.shell(P, x.edge(0.248, -0.02, -0.05), 0.054, m.accent, CL, { top: 0.318, n: 12 });
    P.tube([[0, H + 0.27, -0.08, 0.085], [0, H + 0.2, -0.17, 0.055], [0, H + 0.08, -0.19, 0.024]], 7, tone(m.accent, 0.75), CL);
    P.lump([0, H + 0.06, -0.19], 0.034, 0.04, 0.034, m.trim, TRIM, 0.3, 3);
  },
  (P, m, H, x) => { // arcane silk: a soft worn scholar's cap, its slack crown fallen to one side
    x.shell(P, x.edge(0.232, 0.19, 0.15), 0.014, m.fold, CL, { top: 0.3 });
    P.tube([[0, H + 0.232, -0.008, 0.116, 0.125], [-0.012, H + 0.285, -0.014, 0.148, 0.14], [0.035, H + 0.325, -0.035, 0.128, 0.12], [0.11, H + 0.318, -0.055, 0.078, 0.082], [0.168, H + 0.272, -0.065, 0.03, 0.04]], 7, m.cloth, CL);
    band(P, H + 0.226, 0.028, 0.118, 0.127, m.leather, { z: -0.008, sides: 10, surf: HID });
    ribbon(P, [[0.11, H + 0.235, -0.07, 0.018], [0.13, H + 0.12, -0.13, 0.016], [0.12, H + 0.02, -0.15, 0.004]], m.accent);
    rivet(P, [0.05, H + 0.244, 0.11], 0.012, m.trim, [0.4, 0, 1], TRIM);
  },
  (P, m, H, x) => { // runed velvet: a heavy hood with a stitched face band and a long tail down the back
    hoodShell(P, H, x, m.cloth, 0.034, 0.24, -0.05, -0.09, 0.32);
    x.shell(P, x.edge(0.228, -0.04, -0.08), 0.041, m.accent, CL, { top: 0.262, a0: -1.9, a1: 1.9, n: 12 });
    x.shell(P, x.edge(0.246, -0.03, -0.07), 0.046, m.cloth, CL, { top: 0.322, n: 12 });
    P.tube([[0, H + 0.3, -0.07, 0.07, 0.05], [0, H + 0.26, -0.19, 0.05, 0.035], [0, H + 0.08, -0.24, 0.034, 0.02], [0.02, H - 0.16, -0.21, 0.022, 0.012], [0.035, H - 0.34, -0.2, 0.012, 0.008]], 6, m.fold, CL);
    P.lump([0.036, H - 0.365, -0.2], 0.024, 0.03, 0.024, m.trim, TRIM, 0.2, 2);
    for (let i = -1; i <= 1; i++) mark(P, (u, v) => [i * 0.052 + u * 0.7, H + 0.285 + v * 0.55, 0.142 - Math.abs(i) * 0.016], i + 1, m.trim, 0.8);
  },
  (P, m, H, x) => { // aethercloth: a ceremonial peak, gilt circlet and two stiff upswept wings of cloth
    x.shell(P, x.edge(0.228, 0.16, 0.1), 0.018, m.fold, CL, { top: 0.3 });
    loft(P, [[H + 0.235, 0.108, 0.116, -0.008], [H + 0.33, 0.076, 0.08, -0.022], [H + 0.46, 0.03, 0.032, -0.038], [H + 0.55, 0.004, 0.004, -0.05]], m.cloth, CL, 6);
    band(P, H + 0.228, 0.034, 0.116, 0.125, m.trim, { z: -0.006, surf: TRIM });
    bevel(P, [[-0.036, 0], [0, 0.11], [0.036, 0], [0, -0.028]], faceZ(0, H + 0.245, 0.122, 0.22), 0.01, { face: m.plate, edge: m.edge, surf: PL });
    for (const s of SIDES) bevel(P, [[s * 0.0, 0.2], [s * 0.055, 0.34], [s * 0.15, 0.45], [s * 0.1, 0.27], [s * 0.085, 0.17], [s * 0.02, 0.1]], (u, v, t) => [s * 0.1 + u, H + v + 0.02, -0.035 - Math.abs(u) * 0.3 + t], 0.011, { face: m.cloth, edge: m.trim, surf: CL, edgeSurf: TRIM, centre: [s * 0.055, 0.24] });
    x.shell(P, x.edge(-0.03, -0.04, -0.09), 0.028, m.accent, CL, { top: 0.23, a0: 1.6, a1: 4.68, flare: 0.1 });
  },
  (P, m, H, x) => { // wraithsilk: a thin ragged hood, veiled to the eyes, strips of gauze trailing
    hoodShell(P, H, x, m.cloth, 0.022, 0.236, -0.05, -0.1, 0.305);
    mask(P, H, x, m.accent, 0.122, 0.017);
    for (let i = 0; i < 5; i++) { const u = (i - 2) * 0.034; ribbon(P, [[u * 1.2, H + 0.07, 0.112 - Math.abs(u) * 0.55, 0.019], [u * 1.5, H - 0.03 - (i % 2) * 0.05, 0.118 - Math.abs(u) * 0.4, 0.008]], i % 2 ? m.cloth : m.accent); }
    for (const s of SIDES) ribbon(P, [[s * 0.11, H + 0.23, -0.01, 0.028], [s * 0.15, H + 0.03, -0.07, 0.03], [s * 0.185, H - 0.2, -0.14, 0.014], [s * 0.2, H - 0.36, -0.19, 0.003]], m.fold);
    ribbon(P, [[0, H + 0.28, -0.1, 0.05], [0.02, H + 0.14, -0.19, 0.04], [-0.03, H - 0.12, -0.23, 0.026], [0.02, H - 0.34, -0.25, 0.004]], m.cloth);
    P.tube([[-0.1, H + 0.245, 0.07, 0.006], [0, H + 0.262, 0.11, 0.006], [0.1, H + 0.245, 0.07, 0.006]], 3, m.trim, TRIM);
  },
  (P, m, H, x) => { // gloomweave: a hard-cornered hood jutting over the brow, the face lost under it
    mask(P, H, x, SHADOW, 0.15, 0.008);
    x.shell(P, x.edge(0.215, -0.04, -0.09), 0.034, m.cloth, CL, { top: 0.31, n: 6, a0: Math.PI / 6, a1: Math.PI / 6 + Math.PI * 2 });
    const R = [[-0.15, H + 0.05, 0.075], [-0.14, H + 0.25, 0.1], [-0.08, H + 0.33, 0.12], [0, H + 0.34, 0.16], [0.08, H + 0.33, 0.12], [0.14, H + 0.25, 0.1], [0.15, H + 0.05, 0.075]];
    const B = [[-0.135, H + 0.04, -0.03], [-0.125, H + 0.26, -0.05], [-0.07, H + 0.33, -0.07], [0, H + 0.36, -0.09], [0.07, H + 0.33, -0.07], [0.125, H + 0.26, -0.05], [0.135, H + 0.04, -0.03]];
    P.skin([B, R], (s, i) => (i % 2 ? m.cloth : m.fold), CL, { capA: false, capB: false, loop: false });
    for (let i = 0; i < R.length - 1; i++) P.tube([[...R[i], 0.011], [...R[i + 1], 0.011]], 3, m.trim, TRIM);
    P.tube([[0, H + 0.33, -0.07, 0.09, 0.05], [0, H + 0.31, -0.2, 0.035, 0.02], [0, H + 0.2, -0.31, 0.004]], 4, m.fold, CL);
    for (const s of SIDES) P.box(0.024, 0.008, 0.006, [s * 0.035, H + 0.152, 0.108], 0x8a78c0, [1, 0, 0.7]);
  },
  (P, m, H, x) => { // voidweave: a low cowl split over the crown, its two halves swept back into a flat crest
    hoodShell(P, H, x, m.cloth, 0.022, 0.234, -0.02, -0.06, 0.305);
    for (const s of SIDES) {
      bevel(P, [[0.1, 0.27], [0.03, 0.345], [-0.09, 0.355], [-0.23, 0.29], [-0.12, 0.27], [-0.02, 0.265]], (u, v, t) => [s * (0.03 + Math.max(0, -u) * 0.16) + t, H + v, u], 0.012, { face: m.fold, edge: m.trim, surf: VOID, edgeSurf: TRIM, centre: [-0.05, 0.305] });
      ribbon(P, [[s * 0.11, H + 0.17, -0.06, 0.03], [s * 0.13, H + 0.02, -0.11, 0.028], [s * 0.15, H - 0.14, -0.17, 0.004]], m.cloth, VOID);
    }
    glowLine(P, [[0, H + 0.318, 0.09], [0, H + 0.335, 0.01], [0, H + 0.31, -0.11]], m.glow, 0.006);
    P.box(0.012, 0.012, 0.008, [0, H + 0.236, 0.132], m.glow, GLOW(0.9), [0, 0, 0.78]);
  },
];

const slit = (P, H, y, z, wd, h = 0.018) => P.box(wd, h, 0.014, [0, H + y, z], SHADOW, CL);
const HEAVY_HEAD = [null,
  (P, m, H, x) => { // linen: a boiled leather cap laced down to the jaw, a quilted roll at the brow
    x.shell(P, x.edge(0.212, 0.09, 0.07), 0.024, m.plate, PL, { top: 0.31 });
    for (const s of SIDES) bevel(P, [[0.075, 0.2], [0.07, 0.07], [0.035, 0.015], [-0.035, 0.05], [-0.05, 0.19]], faceX(s * 0.122, H, 0, s), 0.011, { face: m.plate, edge: m.edge, surf: PL });
    band(P, H + 0.205, 0.045, 0.118, 0.128, m.cloth, { surf: CL, sides: 10 });
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; rivet(P, [Math.sin(a) * 0.126, H + 0.226, Math.cos(a) * 0.136], 0.01, m.edge, [Math.sin(a), 0, Math.cos(a)], ED); }
    P.tube([[0, H + 0.262, 0.11, 0.014], [0, H + 0.325, 0, 0.018], [0, H + 0.262, -0.12, 0.014]], 4, m.leather, HID);
    P.box(0.026, 0.085, 0.014, [0, H + 0.17, 0.132], m.plate, PL);
  },
  (P, m, H, x) => { // woolweave: a round helm of horn strips over a wool wrap that covers throat and chin
    x.shell(P, x.edge(0.21, 0.14, 0.11), 0.022, m.plate, PL, { top: 0.305 });
    for (const a of [-1.2, -0.4, 0.4, 1.2]) P.tube([[Math.sin(a) * 0.122, H + 0.22, Math.cos(a) * 0.132, 0.012], [Math.sin(a) * 0.075, H + 0.315, Math.cos(a) * 0.08, 0.012], [0, H + 0.338, -0.012, 0.01]], 4, m.edge, ED);
    band(P, H + 0.19, 0.038, 0.118, 0.128, m.leather, { surf: HID, sides: 10 });
    P.tube([[0, H + 0.33, -0.012, 0.022], [0, H + 0.385, -0.012, 0.004]], 6, m.edge, ED);
    loft(P, [[H - 0.02, 0.135, 0.13, -0.01], [H + 0.05, 0.11, 0.124, 0.012], [H + 0.1, 0.106, 0.118, 0.008]], m.cloth, CL, 10);
    for (const s of SIDES) ribbon(P, [[s * 0.108, H + 0.19, 0.01, 0.026], [s * 0.112, H + 0.07, 0.01, 0.03]], m.cloth);
    P.box(0.026, 0.09, 0.016, [0, H + 0.17, 0.13], m.edge, ED);
  },
  (P, m, H, x) => { // arcane silk: a pointed silvered helm with a face bar and a blue silk curtain behind
    loft(P, [[H + 0.2, 0.122, 0.132], [H + 0.28, 0.1, 0.108, -0.006], [H + 0.36, 0.045, 0.05, -0.012], [H + 0.45, 0.004, 0.004, -0.016]], m.plate, PL, 8, { capA: false, capB: false });
    band(P, H + 0.19, 0.035, 0.128, 0.138, m.edge, { surf: ED });
    x.shell(P, x.edge(0.21, 0.12, 0.08), 0.016, m.plate, PL, { top: 0.22 });
    for (const s of SIDES) bevel(P, [[0.012, 0.135], [0.1, 0.15], [0.085, 0.05], [0.03, 0.02]].map(([u, v]) => [u * s, v]), (u, v, t) => [u, H + v, 0.14 - Math.abs(u) * 0.45 + t], 0.009, { face: m.plate, edge: m.edge, surf: PL });
    P.box(0.018, 0.085, 0.018, [0, H + 0.162, 0.136], m.edge, ED);
    x.shell(P, x.edge(-0.04, -0.06, -0.12), 0.03, m.cloth, CL, { top: 0.21, a0: 1.35, a1: 4.93, flare: 0.14, n: 12 });
  },
  (P, m, H, x) => { // runed velvet: a flat-topped great helm crossed with gilt straps, a velvet mantle hood
    loft(P, [[H + 0.03, 0.112, 0.122], [H + 0.16, 0.128, 0.14], [H + 0.33, 0.12, 0.132, -0.006]], m.cloth, CL, 8, { capA: false, capB: true });
    band(P, H + 0.315, 0.026, 0.126, 0.138, m.plate, { z: -0.006, surf: PL });
    band(P, H + 0.175, 0.028, 0.134, 0.146, m.plate, { surf: PL });
    band(P, H + 0.028, 0.024, 0.116, 0.126, m.edge, { surf: ED });
    P.box(0.03, 0.32, 0.018, [0, H + 0.18, 0.138], m.plate, PL);
    for (const s of SIDES) { slit(P, H, 0.16, 0.13, 0.001); P.box(0.062, 0.018, 0.014, [s * 0.048, H + 0.158, 0.134 - 0.008], SHADOW, CL, [0, s * 0.3, 0]); for (const y of [0.06, 0.09, 0.12]) rivet(P, [s * 0.04, H + y, 0.128], 0.009, m.edge, [s * 0.3, 0, 1], ED); }
    P.box(0.022, 0.035, 0.32 * 0.8, [0, H + 0.345, -0.006], m.plate, PL, null, 0.7);
  },
  (P, m, H, x) => { // aethercloth: an open gilt helm with cheek blades and a tall fan crest of red
    x.shell(P, x.edge(0.205, 0.14, 0.08), 0.024, m.plate, PL, { top: 0.305 });
    band(P, H + 0.19, 0.035, 0.12, 0.13, m.edge, { surf: ED });
    for (const s of SIDES) bevel(P, [[0.095, 0.2], [0.11, 0.07], [0.055, -0.025], [0.035, 0.085], [-0.03, 0.17]], faceX(s * 0.12, H, 0.004, s), 0.011, { face: m.plate, edge: m.edge, surf: PL });
    bevel(P, [[0.12, 0.25], [0.16, 0.41], [0.07, 0.47], [-0.06, 0.48], [-0.16, 0.42], [-0.19, 0.3], [-0.1, 0.27]], (u, v, t) => [t, H + v, u], 0.012, { face: m.cloth, edge: m.edge, surf: CL, edgeSurf: ED, centre: [-0.01, 0.34] });
    P.tube([[0, H + 0.27, 0.12, 0.018], [0, H + 0.33, 0.04, 0.02], [0, H + 0.32, -0.08, 0.018]], 4, m.plate, PL);
    P.box(0.024, 0.07, 0.016, [0, H + 0.185, 0.134], m.edge, ED);
    loft(P, [[H - 0.02, 0.13, 0.132, -0.03], [H + 0.09, 0.11, 0.115, -0.012]], m.accent, CL, 8);
  },
  (P, m, H, x) => { // wraithsilk: a narrow bone-pale helm with swept-back horns over a hanging face cloth
    loft(P, [[H + 0.14, 0.116, 0.128], [H + 0.26, 0.108, 0.118, -0.006], [H + 0.34, 0.05, 0.06, -0.02]], m.plate, PL, 8, { capA: false, capB: true });
    P.tube([[0, H + 0.19, 0.132, 0.012], [0, H + 0.28, 0.11, 0.016], [0, H + 0.36, -0.02, 0.012], [0, H + 0.3, -0.12, 0.008]], 4, m.edge, ED);
    for (const s of SIDES) {
      P.box(0.064, 0.016, 0.014, [s * 0.045, H + 0.164, 0.128], SHADOW, CL, [0, s * 0.38, s * 0.22]);
      P.tube([[s * 0.1, H + 0.23, 0.03, 0.024], [s * 0.17, H + 0.3, -0.07, 0.017], [s * 0.19, H + 0.33, -0.2, 0.01], [s * 0.18, H + 0.29, -0.3, 0.002]], 5, m.edge, ED);
    }
    for (let i = 0; i < 6; i++) { const u = (i - 2.5) * 0.036; ribbon(P, [[u, H + 0.145, 0.128 - Math.abs(u) * 0.45, 0.02], [u * 1.35, H - 0.03 - (i % 2) * 0.06, 0.135 - Math.abs(u) * 0.5, 0.01]], i % 2 ? m.cloth : m.accent); }
    x.shell(P, x.edge(-0.03, -0.05, -0.11), 0.03, m.fold, CL, { top: 0.2, a0: 1.45, a1: 4.83, flare: 0.12 });
  },
  (P, m, H, x) => { // gloomweave: a faceted closed helm under a sharp peak, one tine to each side
    loft(P, [[H + 0.02, 0.09, 0.105, 0.015], [H + 0.15, 0.13, 0.142], [H + 0.28, 0.126, 0.132, -0.008], [H + 0.345, 0.05, 0.06, -0.025]], m.plate, PL, 6, { capA: false, capB: true });
    bevel(P, [[-0.15, -0.02], [0, -0.035], [0.15, -0.02], [0.09, 0.05], [-0.09, 0.05]], (u, v, t) => [u, H + 0.215 + v * 0.3 + t, 0.165 - Math.abs(u) * 0.45 - v], 0.012, { face: m.plate, edge: m.edge, surf: PL });
    for (const s of SIDES) {
      P.box(0.07, 0.014, 0.012, [s * 0.045, H + 0.172, 0.13], SHADOW, CL, [0, s * 0.45, s * -0.16]);
      P.tube([[s * 0.12, H + 0.2, 0, 0.034, 0.02], [s * 0.19, H + 0.3, -0.02, 0.022, 0.014], [s * 0.185, H + 0.43, -0.04, 0.003]], 4, m.edge, ED);
      bevel(P, [[s * 0.01, 0.13], [s * 0.09, 0.11], [s * 0.01, -0.01]], (u, v, t) => [u, H + v, 0.155 - Math.abs(u) * 0.6 + t], 0.008, { face: m.cloth, edge: m.edge, surf: CL });
    }
    x.shell(P, x.edge(-0.02, -0.02, -0.06), 0.02, m.fold, CL, { top: 0.1, flare: 0.1 });
  },
  (P, m, H, x) => { // voidweave: a split narrow helm with two upright blades and a lit slot each side
    loft(P, [[H + 0.02, 0.086, 0.1, 0.012], [H + 0.15, 0.124, 0.138], [H + 0.27, 0.108, 0.12], [H + 0.325, 0.03, 0.05, -0.02]], m.plate, PL, 6, { capA: false, capB: true });
    for (const s of SIDES) {
      bevel(P, [[0.06, 0.21], [0.0, 0.3], [-0.04, 0.54], [-0.11, 0.36], [-0.1, 0.19]], (u, v, t) => [s * (0.108 + v * 0.07) + t, H + v, u], 0.014, { face: m.plate, edge: m.edge, surf: PL, centre: [-0.045, 0.29] });
      P.box(0.052, 0.011, 0.012, [s * 0.046, H + 0.162, 0.128], m.glow, GLOW(1.8), [0, s * 0.5, s * 0.28]);
      bevel(P, [[s * 0.008, 0.31], [s * 0.045, 0.19], [s * 0.06, 0.04], [s * 0.012, 0.09]], (u, v, t) => [u, H + v, 0.148 - Math.abs(u) * 0.55 - Math.max(0, v - 0.2) * 0.35 + t], 0.008, { face: m.plate, edge: m.edge, surf: PL });
    }
    x.shell(P, x.edge(-0.03, -0.05, -0.1), 0.028, m.cloth, VOID, { top: 0.17, a0: 1.5, a1: 4.78, flare: 0.14 });
  },
];

export function head(P, w, x) {
  (w.heavy ? HEAVY_HEAD : LIGHT_HEAD)[w.tier](P, fabricOf(w.tier, w.dye), x.H, x);
}

/* ---------- trunk: the caster ---------- */
const LIGHT_BODY = [null,
  (P, m, x) => { // linen: a baggy patched smock, rope belt, a fat satchel on a cross strap
    shirt(P, x, m.cloth, 0.02);
    ribbon(P, [[...onChest(x, 1.5, 0.026, -0.05), 0.014], [...onChest(x, 1.36, 0.03), 0.014], [...onChest(x, 1.5, 0.026, 0.05), 0.014]], m.trim, TRIM);
    for (const [u, y, a, b, col] of [[-0.08, 1.25, 0.05, 0.045, m.accent], [0.075, 1.12, 0.04, 0.038, m.fold], [0.085, 1.37, 0.032, 0.04, m.under]]) {
      bevel(P, [[-a, -b], [a * 0.9, -b * 0.8], [a, b], [-a * 0.8, b * 0.9]], faceZ(u, y, x.front(x.tbl, y, 0.028) - Math.abs(u) * 0.2, 0.04), 0.006, { face: col, edge: m.trim, surf: CL, edgeSurf: CL, inset: 0.18 });
    }
    belt(P, x, 0x7c6a48, 0.03, 0.034);
    ribbon(P, [[0.04, 0.99, x.front(x.tbl, 1, 0.046), 0.012], [0.07, 0.86, 0.17, 0.012], [0.06, 0.74, 0.18, 0.016]], 0x7c6a48);
    ribbon(P, [[...onChest(x, 1.46, 0.028, 0.13), 0.018], [...onChest(x, 1.25, 0.034), 0.018], [...onChest(x, 1.03, 0.04, -0.14), 0.018]], m.leather, HID);
    ribbon(P, [[...onBack(x, 1.46, 0.02, 0.13), 0.018], [...onBack(x, 1.25, 0.026), 0.018], [...onBack(x, 1.03, 0.032, -0.14), 0.018]], m.leather, HID);
    satchel(P, x, m, -1, 0.93, 1.35);
  },
  (P, m, x) => { // woolweave: thick layers under a fringed capelet, charms on a cord and herbs at the belt
    shirt(P, x, m.under, 0.026);
    capelet(P, x, m.cloth, m.fold, m.trim, { r: 0.285, rz: 0.175, y: 1.33, drop: (i) => (i % 2) * 0.02 });
    loft(P, [[1.485, 0.14, 0.12, 0], [1.56, 0.1, 0.1, -0.006]], m.accent, CL, 10);
    for (let i = 0; i <= 8; i++) { const u = i / 8 - 0.5, y = 1.37 - (0.25 - u * u) * 0.5; P.box(0.022, 0.03, 0.018, [u * 0.24, y, x.front(x.tbl, y, 0.04) - Math.abs(u) * 0.03], i === 4 ? 0x9a8c6c : i % 2 ? m.trim : 0x6a4a30, HID, [0, 0, u * 2]); }
    P.spike([0, 1.245, x.front(x.tbl, 1.245, 0.042)], [0.01, 1.14, x.front(x.tbl, 1.14, 0.05)], 0.022, 0x9a8c6c, CL);
    loft(P, [[0.96, 0.175, 0.14, 0], [1.09, ...over(x, 1.09, 0.036).slice(1)]], m.cloth, CL, 10);
    belt(P, x, m.leather, 0.052, 0.055);
    for (const [u, col] of [[0.14, 0x55603a], [0.1, 0x6a5a34], [-0.15, 0x4a5636]]) { const z = x.front(x.tbl, 1, 0.052) - Math.abs(u) * 0.35; P.tube([[u, 0.975, z, 0.008], [u, 0.92, z + 0.012, 0.018]], 5, m.trim, HID); P.lump([u, 0.875, z + 0.016], 0.032, 0.058, 0.026, col, CL, 0.5, Math.abs(u) * 40); }
    satchel(P, x, m, -1, 0.89, 0.85);
  },
  (P, m, x) => { // arcane silk: a fitted scholar's coat, a tall flared collar, a long sash and a scroll case
    shirt(P, x, m.cloth, 0.01);
    for (let i = 0; i < 12; i++) { // standing collar, open at the throat
      const a0 = 0.5 + i / 12 * (Math.PI * 2 - 1), a1 = 0.5 + (i + 1) / 12 * (Math.PI * 2 - 1), h = (a) => 1.585 + 0.085 * Math.sin(a / 2) ** 2;
      const p = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r * 0.92 - 0.01];
      P.quad(p(a0, 0.105, 1.485), p(a1, 0.105, 1.485), p(a1, 0.142, h(a1)), p(a0, 0.142, h(a0)), i % 2 ? m.cloth : m.fold, CL);
      P.tube([[...p(a0, 0.142, h(a0)), 0.009], [...p(a1, 0.142, h(a1)), 0.009]], 3, m.trim, TRIM);
    }
    P.tube([1.04, 1.2, 1.33, 1.46].map((y) => [0.016, y, x.front(x.tbl, y, 0.016), 0.008]), 3, m.trim, TRIM);
    for (const y of [1.1, 1.18, 1.26, 1.34, 1.42]) rivet(P, [-0.018, y, x.front(x.tbl, y, 0.016)], 0.012, m.trim, [0, 0, 1], TRIM);
    belt(P, x, m.accent, 0.016, 0.09, 1.02);
    ribbon(P, [[0.08, 1.0, x.front(x.tbl, 1, 0.03), 0.03], [0.1, 0.8, 0.158, 0.032], [0.095, 0.58, 0.17, 0.038]], m.accent);
    P.tube([[0.095, 0.585, 0.17, 0.04, 0.01], [0.095, 0.555, 0.17, 0.038, 0.01]], 4, m.trim, TRIM);
    const a = onBack(x, 1.04, 0.06, 0.12), b = onBack(x, 1.5, 0.055, -0.1);
    P.tube([[...a, 0.045], [...b, 0.045]], 8, m.leather, HID);
    scroll(P, [b[0] - 0.015, b[1] + 0.0, b[2]], [b[0] - 0.045, b[1] + 0.085, b[2] + 0.004], 0.022, m);
    ribbon(P, [[...onChest(x, 1.45, 0.016, -0.13), 0.012], [...onChest(x, 1.24, 0.022, 0), 0.012], [...onChest(x, 1.07, 0.022, 0.12), 0.012]], m.leather, HID);
    scroll(P, [0.19, 0.99, 0.02], [0.215, 0.86, 0.1], 0.024, m);
  },
  (P, m, x) => { // runed velvet: a broad drape, two stiff stoles stitched with marks, a wide belt
    shirt(P, x, m.cloth, 0.022);
    capelet(P, x, m.fold, m.cloth, m.trim, { r: 0.3, rz: 0.165, y: 1.385, n: 10, drop: (i, a) => Math.abs(Math.sin(a)) * 0.03 });
    for (const s of SIDES) {
      const u = s * 0.072, at = (du, y) => [u + du, y, x.front(x.tbl, Math.max(1.02, y), 0.05) - (y < 1.02 ? -0.012 - (1.02 - y) * 0.06 : 0)];
      ribbon(P, [[...at(0, 1.45), 0.04], [...at(0, 1.25), 0.042], [...at(0, 1.02), 0.044], [...at(0, 0.8), 0.048], [...at(0, 0.56), 0.052]], m.accent);
      for (const d of [-1, 1]) P.tube([1.43, 1.25, 1.02, 0.8, 0.56].map((y, i) => [...at(d * (0.041 + i * 0.003), y), 0.0065]), 3, m.trim, TRIM);
      [1.34, 1.21, 0.9, 0.77, 0.64].forEach((y, i) => mark(P, (du, dv) => { const p = at(du, y + dv); p[2] += 0.012; return p; }, i + (s > 0 ? 2 : 0), m.trim));
    }
    belt(P, x, m.leather, 0.036, 0.085);
    bevel(P, ngon(4, 0.052, 0.046, 0), faceZ(0, 0.99, x.front(x.tbl, 1, 0.062)), 0.012, { face: m.plate, edge: m.edge, surf: PL });
    bevel(P, [[-0.085, 1.43], [0.085, 1.43], [0.07, 1.14], [0, 1.08], [-0.07, 1.14]], (u, v, t) => [u, v, onBack(x, v, 0.034, u)[2] + t], 0.006, { face: m.accent, edge: m.trim, surf: CL, edgeSurf: TRIM });
    mark(P, (du, dv) => [du, 1.28 + dv, onBack(x, 1.28, 0.052, du)[2]], 3, m.trim, 2.2);
    satchel(P, x, m, 1, 0.9, 0.9, m.accent);
  },
  (P, m, x) => { // aethercloth: a ceremonial mantle drawn to sharp shoulder points, gilt collar, pointed tabard
    shirt(P, x, m.cloth, 0.012);
    const k = x.female ? 0.88 : 1;
    for (const s of SIDES) {
      bevel(P, [[s * 0.02, 1.53], [s * 0.2 * k, 1.53], [s * 0.4 * k, 1.63], [s * 0.3 * k, 1.44], [s * 0.19 * k, 1.36], [s * 0.04, 1.29]], (u, v, t) => [u, v, 0.158 - Math.abs(u) * 0.22 - Math.max(0, v - 1.45) * 0.75 + t], 0.012, { face: m.cloth, edge: m.trim, surf: CL, edgeSurf: TRIM, centre: [s * 0.16 * k, 1.46] });
      bevel(P, [[s * 0.02, 1.54], [s * 0.2 * k, 1.53], [s * 0.4 * k, 1.63], [s * 0.3 * k, 1.42], [s * 0.04, 1.2]], (u, v, t) => [u, v, -0.165 + Math.abs(u) * 0.2 + Math.max(0, v - 1.45) * 0.75 + t], 0.012, { face: m.fold, edge: m.trim, surf: CL, edgeSurf: TRIM, centre: [s * 0.14 * k, 1.44] });
    }
    loft(P, [[1.475, 0.15, 0.125, 0], [1.545, 0.085, 0.085, -0.006]], m.plate, PL, 10);
    bevel(P, ngon(6, 0.05), faceZ(0, 1.34, x.front(x.tbl, 1.34, 0.05)), 0.012, { face: m.plate, edge: m.edge, surf: PL, dome: 0.012 });
    belt(P, x, m.accent, 0.02, 0.07);
    panel(P, 1, 1.02, 0.42, 0.075, 0.092, 0.15, 0.19, m.accent, m.trim, 0.14);
    mark(P, (du, dv) => [du, 0.8 + dv, 0.182], 2, m.trim, 1.9);
    panel(P, -1, 1.02, 0.5, 0.085, 0.11, 0.135, 0.185, m.accent, m.trim, 0.12);
  },
  (P, m, x) => { // wraithsilk: thin wound layers, a torn shawl, long rags trailing from shoulder and waist
    shirt(P, x, m.fold, 0.008);
    capelet(P, x, m.cloth, m.accent, null, { r: 0.27, rz: 0.17, y: 1.38, n: 14, drop: (i) => (i % 2 ? 0.13 + hash3(i, 1, 1) * 0.1 : 0) });
    for (let i = 0; i < 4; i++) { const y = 1.06 + i * 0.075, s = i % 2 ? 1 : -1; ribbon(P, [[...onChest(x, y - 0.04, 0.016, -s * 0.12), 0.018], [...onChest(x, y, 0.02), 0.02], [...onChest(x, y + 0.04, 0.016, s * 0.12), 0.018]], m.accent); }
    belt(P, x, m.leather, 0.02, 0.035);
    for (let i = 0; i < 7; i++) {
      const a = -2.4 + i * 0.8, [, rx, rz, z] = over(x, 1.0, 0.022), sx = Math.sin(a), cz = Math.cos(a), len = 0.28 + hash3(i, 5, 2) * 0.26;
      ribbon(P, [[sx * rx, 0.99, z + cz * rz, 0.028], [sx * 0.22, 0.99 - len * 0.55, cz * 0.18, 0.022], [sx * 0.25, 0.99 - len, cz * 0.21, 0.003]], i % 2 ? m.cloth : m.fold);
    }
    for (const s of SIDES) ribbon(P, [[...onBack(x, 1.46, 0.05, s * 0.11), 0.05], [s * 0.17, 1.1, -0.21, 0.045], [s * 0.19, 0.72, -0.27, 0.024], [s * 0.23, 0.46, -0.29, 0.003]], m.accent);
    P.lump([0, 1.36, x.front(x.tbl, 1.36, 0.045)], 0.028, 0.04, 0.018, 0x9a9484, TRIM, 0.15, 4);
  },
  (P, m, x) => { // gloomweave: an angular overlap wrap under a pointed shoulder cape, knotted cord
    shirt(P, x, m.cloth, 0.016, 1.0, 6);
    bevel(P, [[-0.13, 1.47], [0.05, 1.45], [0.13, 1.02], [-0.02, 1.02]], (u, v, t) => [u, v, x.front(x.tbl, v, 0.032) - Math.abs(u) * 0.2 + t], 0.008, { face: m.fold, edge: m.trim, surf: CL, edgeSurf: TRIM, centre: [0, 1.25] });
    capelet(P, x, m.fold, m.cloth, m.trim, { r: 0.305, rz: 0.185, y: 1.4, n: 8, drop: (i) => [0.19, 0, 0.0, 0, 0.23, 0, 0.0, 0][i] ?? 0 });
    for (const s of SIDES) P.spike([s * 0.24 * (x.female ? 0.88 : 1), 1.44, -0.01], [s * 0.34, 1.55, -0.03], 0.035, m.accent, CL);
    belt(P, x, m.leather, 0.028, 0.05);
    belt(P, x, m.trim, 0.038, 0.014, 1.0);
    for (const u of [-0.05, 0.02]) { const z = x.front(x.tbl, 1, 0.046); ribbon(P, [[u, 0.98, z, 0.01], [u * 1.3, 0.84, z + 0.025, 0.008]], m.trim, TRIM); P.lump([u * 1.3, 0.81, z + 0.027], 0.022, 0.028, 0.022, m.plate, PL, 0.1, 3); }
    panel(P, 1, 0.99, 0.6, 0.06, 0.03, 0.148, 0.185, m.accent, m.trim, 0.16);
  },
  (P, m, x) => { // voidweave: a fitted black coat, two hard lapels, long split panels edged with a thread of light
    shirt(P, x, m.fold, 0.012);
    const k = x.female ? 0.9 : 1;
    for (const s of SIDES) {
      bevel(P, [[s * 0.015, 1.3], [s * 0.04, 1.52], [s * 0.17 * k, 1.58], [s * 0.2 * k, 1.42], [s * 0.1, 1.08]], (u, v, t) => [u, v, 0.168 - Math.abs(u) * 0.3 - Math.max(0, v - 1.42) * 0.6 + t], 0.012, { face: m.cloth, edge: m.trim, surf: VOID, edgeSurf: TRIM, centre: [s * 0.1 * k, 1.4] });
      glowLine(P, [[s * 0.022, 1.31, 0.178], [s * 0.096, 1.13, 0.16], [s * 0.11, 1.02, x.front(x.tbl, 1.02, 0.04) - 0.02]], m.glow, 0.0045);
      bevel(P, [[s * 0.05, 1.02], [s * 0.17, 1.0], [s * 0.26, 0.5], [s * 0.19, 0.36], [s * 0.09, 0.56]], (u, v, t) => [u, v, -0.14 - (1.02 - v) * 0.17 + t], 0.007, { face: m.cloth, edge: m.trim, surf: VOID, edgeSurf: TRIM, centre: [s * 0.15, 0.75] });
    }
    belt(P, x, m.leather, 0.022, 0.06);
    bevel(P, ngon(3, 0.045, 0.045, Math.PI), faceZ(0, 0.99, x.front(x.tbl, 1, 0.046)), 0.01, { face: m.plate, edge: m.edge, surf: PL });
    P.box(0.015, 0.015, 0.01, [0, 0.997, x.front(x.tbl, 1, 0.066)], m.glow, GLOW(1.5), [0, 0, 0.78]);
  },
];

/* ---------- trunk: the battlemage ---------- */
/** A breastplate and backplate over the quilting: rows of [y, grow]. */
const cuirass = (P, x, col, rows, sides = 8, surf = PL) => loft(P, rows.map(([y, g]) => over(x, y, g, g * 1.15)), col, surf, sides);
const gorget = (P, m, col, y = 1.47, h = 0.085, r = 0.145) => loft(P, [[y, r, r * 0.84, 0], [y + h, r * 0.62, r * 0.62, -0.008]], col, PL, 8);
/** Quilting: sewn channels down the front and back. */
function quilt(P, x, col, g, y0 = 1.02, y1 = 1.46) {
  for (const u of [-0.11, -0.055, 0, 0.055, 0.11]) {
    P.tube([y0, 1.18, 1.32, y1].map((y) => [...onChest(x, y, g + 0.004, u), 0.007]), 3, col, CL);
    P.tube([y0, 1.18, 1.32, y1].map((y) => [...onBack(x, y, g + 0.002, u), 0.007]), 3, col, CL);
  }
}
const HEAVY_BODY = [null,
  (P, m, x) => { // linen: a quilted jack with leather breast patches, crossed straps and a buckled collar
    shirt(P, x, m.cloth, 0.03);
    quilt(P, x, m.trim, 0.03);
    for (const s of SIDES) bevel(P, [[s * 0.02, 1.43], [s * 0.15, 1.44], [s * 0.13, 1.27], [s * 0.03, 1.24]], (u, v, t) => [u, v, x.front(x.tbl, v, 0.048) - Math.abs(u) * 0.22 + t], 0.011, { face: m.plate, edge: m.edge, surf: PL });
    for (const s of SIDES) { ribbon(P, [[...onChest(x, 1.47, 0.052, s * 0.13), 0.02], [...onChest(x, 1.25, 0.06), 0.02], [...onChest(x, 1.04, 0.05, -s * 0.13), 0.02]], m.leather, HID); ribbon(P, [[...onBack(x, 1.47, 0.04, s * 0.13), 0.02], [...onBack(x, 1.04, 0.04, -s * 0.13), 0.02]], m.leather, HID); }
    rivet(P, [0, 1.25, x.front(x.tbl, 1.25, 0.07)], 0.028, m.edge, [0, 0, 1], ED);
    gorget(P, m, m.plate);
    belt(P, x, m.leather, 0.05, 0.075);
  },
  (P, m, x) => { // woolweave: rows of horn scales on leather over thick wool, a heavy rolled collar
    shirt(P, x, m.cloth, 0.028);
    for (let row = 0; row < 5; row++) for (let i = 0; i < 5; i++) {
      const y = 1.4 - row * 0.072, u = (i - 2 + (row % 2) * 0.35 - 0.17) * 0.062;
      for (const [p, s] of [[onChest(x, y, 0.042, u), 1], [onBack(x, y, 0.036, u), -1]]) bevel(P, [[-0.03, 0.04], [0.03, 0.04], [0.026, -0.01], [0, -0.045], [-0.026, -0.01]], (a, b, t) => [p[0] + a, p[1] + b, p[2] + s * (t - b * 0.18)], 0.006, { face: (row + i) % 3 ? m.plate : m.edge, edge: m.edge, surf: PL, one: true });
    }
    loft(P, [[1.45, 0.165, 0.14, 0], [1.52, 0.15, 0.13, 0], [1.575, 0.095, 0.098, -0.006]], m.fold, CL, 10);
    belt(P, x, m.leather, 0.052, 0.06);
    for (const u of [-0.13, 0.13]) P.spike([u, 0.97, x.front(x.tbl, 1, 0.06) - 0.03], [u * 1.1, 0.83, x.front(x.tbl, 1, 0.07) - 0.02], 0.024, m.edge, ED);
  },
  (P, m, x) => { // arcane silk: a silvered V breastplate over blue silk, a tall guard behind the neck
    shirt(P, x, m.cloth, 0.022);
    cuirass(P, x, m.plate, [[1.16, 0.034], [1.3, 0.045], [1.42, 0.034]]);
    for (const s of SIDES) P.tube([[...onChest(x, 1.45, 0.056, s * 0.13), 0.013], [...onChest(x, 1.2, 0.068, s * 0.01), 0.013]], 4, m.edge, ED);
    bevel(P, ngon(4, 0.034, 0.05), faceZ(0, 1.33, x.front(x.tbl, 1.33, 0.072)), 0.01, { face: m.accent, edge: m.edge, surf: PL, dome: 0.012 });
    for (const y of [1.12, 1.07]) { const r = over(x, y, 0.038 + (y - 1.07) * 0.1); loft(P, [[y - 0.026, r[1] + 0.006, r[2] + 0.006, r[3]], [y + 0.022, r[1], r[2], r[3]]], m.plate, PL, 8); }
    gorget(P, m, m.plate, 1.46, 0.1, 0.16);
    bevel(P, [[-0.15, 1.5], [0.15, 1.5], [0.12, 1.66], [0, 1.63], [-0.12, 1.66]], (u, v, t) => [u, v, -0.11 - (v - 1.5) * 0.25 + Math.abs(u) * 0.2 + t], 0.01, { face: m.cloth, edge: m.edge, surf: CL, edgeSurf: ED, centre: [0, 1.56] });
    belt(P, x, m.accent, 0.05, 0.07);
    panel(P, 1, 0.99, 0.55, 0.07, 0.085, 0.17, 0.2, m.cloth, m.trim, 0.08);
  },
  (P, m, x) => { // runed velvet: gilt hoops round a velvet body and a square rune plate on chest and back
    shirt(P, x, m.cloth, 0.03);
    for (const y of [1.08, 1.165]) { const r = over(x, y, 0.044); loft(P, [[y - 0.026, r[1], r[2], r[3]], [y + 0.026, r[1] - 0.004, r[2] - 0.004, r[3]]], m.plate, PL, 10); }
    for (const [f, g] of [[onChest, 1], [onBack, -1]]) {
      const z = f(x, 1.34, 0.056)[2];
      bevel(P, [[-0.12, -0.1], [0.12, -0.1], [0.135, 0.09], [0, 0.12], [-0.135, 0.09]], (u, v, t) => [u, 1.34 + v, z + g * (t - Math.abs(u) * 0.2)], 0.012, { face: m.plate, edge: m.edge, surf: PL });
      mark(P, (du, dv) => [du, 1.335 + dv, z + g * 0.02], g > 0 ? 3 : 2, m.accent, 2.6);
    }
    gorget(P, m, m.accent, 1.47, 0.11, 0.155);
    band(P, 1.57, 0.02, 0.1, 0.098, m.edge, { z: -0.008, surf: ED });
    belt(P, x, m.leather, 0.05, 0.07);
    panel(P, 1, 0.99, 0.5, 0.085, 0.085, 0.175, 0.2, m.accent, m.trim, 0.0);
    [0.86, 0.74, 0.62].forEach((y, i) => mark(P, (du, dv) => [du, y + dv, 0.175 + (0.99 - y) * 0.05 + 0.012], i, m.trim, 1.3));
  },
  (P, m, x) => { // aethercloth: three nested pointed gilt plates stepping down a red body
    shirt(P, x, m.cloth, 0.028);
    for (const [y, wd, h, g] of [[1.46, 0.19, 0.17, 0.046], [1.3, 0.15, 0.15, 0.062], [1.16, 0.11, 0.13, 0.076]]) {
      const k = x.female ? 0.9 : 1;
      bevel(P, [[-wd * k, y], [-wd * 0.4, y - 0.02], [0, y + 0.015], [wd * 0.4, y - 0.02], [wd * k, y], [wd * 0.62, y - h * 0.55], [0, y - h], [-wd * 0.62, y - h * 0.55]], (u, v, t) => [u, v, x.front(x.tbl, v, g) - Math.abs(u) * 0.3 + t], 0.01, { face: m.plate, edge: m.edge, surf: PL, centre: [0, y - h * 0.4] });
    }
    rivet(P, [0, 1.39, x.front(x.tbl, 1.39, 0.062)], 0.03, m.cloth, [0, 0, 1], TRIM);
    cuirass(P, x, m.plate, [[1.3, 0.034], [1.44, 0.032]]);
    gorget(P, m, m.plate, 1.47, 0.1, 0.16);
    belt(P, x, m.accent, 0.05, 0.08);
    panel(P, 1, 0.98, 0.46, 0.08, 0.1, 0.17, 0.215, m.cloth, m.trim, 0.16);
    panel(P, -1, 0.99, 0.5, 0.1, 0.13, 0.145, 0.2, m.cloth, m.trim, 0.1);
  },
  (P, m, x) => { // wraithsilk: pale ribs of bone lacquer strapped across dark gauze
    shirt(P, x, m.fold, 0.024);
    const k = x.female ? 0.88 : 1;
    for (let i = 0; i < 4; i++) {
      const y = 1.42 - i * 0.082, wd = (0.19 - i * 0.018) * k;
      for (const s of SIDES) {
        P.tube([[...onChest(x, y - 0.035, 0.05), 0.017, 0.013], [...onChest(x, y, 0.05, s * wd * 0.55), 0.015, 0.012], [...onChest(x, y + 0.045, 0.036, s * wd), 0.004]], 4, m.plate, PL);
        P.tube([[...onBack(x, y - 0.035, 0.042), 0.014], [...onBack(x, y + 0.03, 0.04, s * wd), 0.004]], 4, m.plate, PL);
      }
    }
    P.tube([1.1, 1.25, 1.45].map((y) => [...onChest(x, y, 0.056), 0.018]), 4, m.edge, ED);
    capelet(P, x, m.cloth, m.accent, null, { r: 0.25, rz: 0.16, y: 1.45, n: 14, drop: (i, a) => (Math.cos(a) < -0.2 && i % 2 ? 0.3 : i % 2 * 0.04) });
    belt(P, x, m.leather, 0.044, 0.065);
    for (let i = 0; i < 4; i++) { const u = -0.12 + i * 0.08, z = x.front(x.tbl, 1, 0.052) - Math.abs(u) * 0.3; ribbon(P, [[u, 0.96, z, 0.026], [u * 1.2, 0.66 - (i % 2) * 0.13, z + 0.05, 0.004]], m.accent); }
  },
  (P, m, x) => { // gloomweave: a faceted keel breast, shard collar and a slashed tabard
    shirt(P, x, m.cloth, 0.022, 1.0, 6);
    const f = x.female ? 0.88 : 1;
    for (const s of SIDES) {
      bevel(P, [[s * 0.004, 1.47], [s * 0.19 * f, 1.43], [s * 0.15 * f, 1.25], [s * 0.004, 1.13]], (u, v, t) => [u, v, x.front(x.tbl, v, 0.075) - Math.abs(u) * 0.48 + t], 0.01, { face: m.plate, edge: m.edge, surf: PL, centre: [s * 0.07 * f, 1.33] });
      bevel(P, [[s * 0.03, 1.49], [s * 0.19 * f, 1.48], [s * 0.21 * f, 1.66], [s * 0.1, 1.56]], (u, v, t) => [u, v, 0.05 - Math.abs(u) * 0.35 + t], 0.013, { face: m.plate, edge: m.edge, surf: PL });
      bevel(P, [[s * 0.008, 1.12], [s * 0.11, 1.17], [s * 0.1, 1.05], [s * 0.008, 1.02]], (u, v, t) => [u, v, x.front(x.tbl, v, 0.05) - Math.abs(u) * 0.3 + t], 0.01, { face: m.plate, edge: m.edge, surf: PL });
    }
    cuirass(P, x, m.plate, [[1.3, 0.03], [1.46, 0.026]], 6);
    belt(P, x, m.leather, 0.046, 0.07);
    panel(P, 1, 0.99, 0.52, 0.09, 0.05, 0.175, 0.21, m.accent, m.trim, 0.2);
    panel(P, -1, 0.99, 0.5, 0.1, 0.07, 0.145, 0.2, m.cloth, m.trim, 0.2);
  },
  (P, m, x) => { // voidweave: a parted breastplate with a lit cleft over black cloth, split back tails
    shirt(P, x, m.fold, 0.024);
    const f = x.female ? 0.88 : 1;
    for (const s of SIDES) {
      bevel(P, [[s * 0.022, 1.49], [s * 0.2 * f, 1.47], [s * 0.23 * f, 1.34], [s * 0.1 * f, 1.18], [s * 0.016, 1.13], [s * 0.045, 1.32]], (u, v, t) => [u, v, 0.198 - Math.abs(u) * 0.33 - Math.max(0, v - 1.4) * 0.45 + t], 0.014, { face: m.plate, edge: m.edge, surf: PL, centre: [s * 0.1 * f, 1.35] });
      bevel(P, [[s * 0.05, 1.48], [s * 0.18, 1.48], [s * 0.25, 1.68], [s * 0.12, 1.55]], (u, v, t) => [u, v, -0.09 + Math.abs(u) * -0.1 + t], 0.012, { face: m.plate, edge: m.edge, surf: PL });
      bevel(P, [[s * 0.04, 1.02], [s * 0.16, 1.0], [s * 0.23, 0.48], [s * 0.1, 0.6]], (u, v, t) => [u, v, -0.15 - (1.02 - v) * 0.15 + t], 0.007, { face: m.cloth, edge: m.trim, surf: VOID, edgeSurf: TRIM });
      glowLine(P, [[s * 0.06, 1.02, -0.165], [s * 0.11, 0.72, -0.21], [s * 0.13, 0.62, -0.225]], m.glow, 0.0045);
    }
    glowLine(P, [[0.004, 1.48, 0.172], [-0.01, 1.4, 0.2], [0.008, 1.3, 0.195], [-0.004, 1.19, 0.175]], m.glow, 0.008);
    belt(P, x, m.leather, 0.04, 0.07);
    panel(P, 1, 0.99, 0.56, 0.055, 0.03, 0.17, 0.205, m.cloth, m.trim, 0.14);
  },
];

/** Voidweave only: shards rising off the back of the shoulders, so the top tier is known by its outline. */
function blades(P, m, x, size) {
  const k = x.female ? 0.9 : 1;
  for (const s of SIDES) for (const [bx, by, tx, ty] of [[0.13, 1.5, 0.22, 1.82], [0.18, 1.47, 0.34, 1.7], [0.21, 1.42, 0.39, 1.55]]) {
    const a = [s * bx * k, by, -0.12], b = [s * tx * k * size, by + (ty - by) * size, -0.19];
    P.spike(a, b, 0.032 * size, m.plate);
    glowLine(P, [[a[0], a[1], a[2] - 0.034], [a[0] + (b[0] - a[0]) * 0.7, a[1] + (b[1] - a[1]) * 0.7, a[2] + (b[2] - a[2]) * 0.7 - 0.012]], m.glow, 0.006);
  }
}

export function body(P, w, x) {
  const m = fabricOf(w.tier, w.dye);
  (w.heavy ? HEAVY_BODY : LIGHT_BODY)[w.tier](P, m, x);
  if (w.tier === 8) blades(P, m, x, w.heavy ? 1.15 : 1);
  // without a robe below, the top still has a tail over the hips
  if (x.wear?.legs?.fam !== 'fabric') {
    const [, rx, rz] = over(x, 0.99, 0.03);
    loft(P, [[0.84, rx + 0.035, rz + 0.04], [0.99, rx, rz]], m.cloth, CL, 10);
  }
}

/* ---------- robes ---------- */
/**
 * One leg's half of a skirt, from the waist to the hem, pleated. `rows` is [[y, rx, rz]] from the top;
 * the part above the knee rides the thigh and the rest the shin. a0 = how far the front is left open.
 * Returns nothing; cloth is drawn in two shades so the folds read at a distance.
 */
function drape(T, S, s, K, rows, col, col2, { a0 = 0, a1 = Math.PI, n = 7, fold = 0.07, jag = () => 0, trim, trimW = 0.035, edgeTrim, surf = CL, seed = 0 } = {}) {
  const at = (y) => {
    let i = 0;
    while (i < rows.length - 2 && y < rows[i + 1][0]) i++;
    const a = rows[i], b = rows[i + 1], t = Math.max(0, Math.min(1, (a[0] - y) / (a[0] - b[0] || 1)));
    return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  };
  const top = rows[0][0], hem = rows[rows.length - 1][0];
  const ring = (y, ragged = 0, grow = 0) => Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1), a = a0 + (a1 - a0) * t, [rx, rz] = at(y), deep = (top - y) / (top - hem);
    const k = 1 + (i % 2 ? fold : -fold * 0.6) * deep, seam = a0 === 0 && i === 0 ? 0.004 : a1 >= 3.14 && i === n - 1 ? 0.006 : 0;
    return [s * (Math.sin(a) * (rx * k + grow) - seam), y + (ragged ? jag(i + seed) : 0), Math.cos(a) * (rz * k + grow)];
  });
  const piece = (P, ys, ragged) => P.skin(ys.map((y, j) => ring(y, ragged && j === ys.length - 1)), (seg, i) => (i % 2 ? col : col2), surf, { capA: false, capB: false, loop: false });
  const above = rows.map((r) => r[0]).filter((y) => y > K + 0.02), below = rows.map((r) => r[0]).filter((y) => y < K - 0.02);
  if (hem >= K - 0.02) piece(T, rows.map((r) => r[0]), true);
  else { piece(T, [...above, K], false); piece(S, [K + 0.022, ...below], true); }
  const P = hem >= K - 0.02 ? T : S;
  if (trim) P.skin([ring(hem + trimW, 1, 0.005), ring(hem - 0.004, 1, 0.008)], trim, TRIM, { capA: false, capB: false, loop: false });
  if (edgeTrim && a0 > 0) for (const [Q, ys] of hem >= K - 0.02 ? [[T, [top, hem]]] : [[T, [top, K]], [S, [K + 0.02, hem]]]) Q.tube(ys.map((y) => { const p = ring(y)[0]; return [p[0], p[1], p[2], 0.011]; }), 3, edgeTrim, TRIM);
  return ring;
}
/** The usual robe outline: waist, hips, knee and hem, with `flare` added at the bottom. */
const outline = (hem, flare, wide = 0) => [[0.99, 0.146 + wide, 0.108 + wide], [0.82, 0.178 + wide, 0.134 + wide], [0.5, 0.2 + wide + flare * 0.5, 0.152 + wide + flare * 0.3], [hem, 0.208 + wide + flare, 0.156 + wide + flare * 0.7]];

const LIGHT_LEGS = [null,
  (T, S, m, s, K, k) => { // linen: an uneven smock skirt, ankle bare on one side, patched at the knee
    drape(T, S, s, K, outline(s < 0 ? 0.19 : 0.24, 0.0, -0.004), m.cloth, m.fold, { jag: (i) => (hash3(i, s, 1) - 0.5) * 0.07, fold: 0.05, trim: m.trim, trimW: 0.022 });
    const P = s < 0 ? S : T, y = s < 0 ? 0.36 : 0.66, z = s < 0 ? 0.173 : 0.158;
    bevel(P, [[-0.045, -0.055], [0.04, -0.045], [0.048, 0.05], [-0.038, 0.058]], faceZ(s * 0.085, y, z, 0.05), 0.006, { face: m.accent, edge: m.trim, surf: CL, edgeSurf: CL, inset: 0.18 });
  },
  (T, S, m, s, K) => { // woolweave: two thick layers, the upper one short and banded
    drape(T, S, s, K, outline(0.15, 0.015, -0.002), m.under, tone(m.under, 0.8), { fold: 0.07, trim: m.trim, trimW: 0.04 });
    drape(T, S, s, K, [[0.99, 0.162, 0.122], [0.82, 0.2, 0.156], [0.56, 0.224, 0.176]], m.cloth, m.fold, { fold: 0.09, trim: m.trim, trimW: 0.045, jag: (i) => (i % 2) * 0.03 });
  },
  (T, S, m, s, K) => { // arcane silk: a slim fall to the floor, split at the front over a second silk
    drape(T, S, s, K, outline(0.12, -0.01, -0.012), m.accent, tone(m.accent, 0.8), { fold: 0.02 });
    drape(T, S, s, K, outline(0.14, -0.002, -0.002), m.cloth, m.fold, { a0: 0.34, fold: 0.045, trim: m.trim, trimW: 0.03, edgeTrim: m.trim });
  },
  (T, S, m, s, K) => { // runed velvet: a wide heavy bell with a deep stitched band round the foot
    const ring = drape(T, S, s, K, outline(0.13, 0.055, 0.006), m.cloth, m.fold, { n: 9, fold: 0.1, trim: m.trim, trimW: 0.03 });
    S.skin([ring(0.27, 0, 0.006), ring(0.175, 0, 0.008)], m.accent, CL, { capA: false, capB: false, loop: false });
    S.skin([ring(0.284, 0, 0.009), ring(0.27, 0, 0.01)], m.trim, TRIM, { capA: false, capB: false, loop: false });
    const R = ring(0.222, 0, 0.016);
    for (let i = 1; i < R.length - 1; i += 2) { const p = R[i], a = Math.atan2(p[0] * s, p[2]); mark(S, (u, v) => [p[0] + Math.cos(a) * u * s, p[1] + v, p[2] - Math.sin(a) * u], i >> 1, m.trim, 1.25); }
  },
  (T, S, m, s, K) => { // aethercloth: open at the front over black, two long pointed layers edged in gilt
    drape(T, S, s, K, outline(0.14, 0.0, -0.012), m.accent, tone(m.accent, 1.3), { fold: 0.03, trim: m.trim, trimW: 0.02 });
    drape(T, S, s, K, outline(0.19, 0.045, 0.002), m.cloth, m.fold, { a0: 0.55, n: 9, fold: 0.085, trim: m.trim, trimW: 0.04, edgeTrim: m.trim, jag: (i) => -(i % 4 === 2 ? 0.085 : 0) });
  },
  (T, S, m, s, K) => { // wraithsilk: layer on torn layer, long points dragging the ground
    drape(T, S, s, K, outline(0.2, -0.012, -0.012), m.fold, tone(m.fold, 0.8), { fold: 0.03, jag: (i) => (i % 2 ? -0.06 : 0.05) });
    drape(T, S, s, K, outline(0.17, 0.05, -0.004), m.cloth, m.fold, { n: 9, fold: 0.11, jag: (i) => (i % 2 ? 0.14 * hash3(i, s, 7) + 0.03 : -0.11 - 0.04 * hash3(i, s, 9)) });
    drape(T, S, s, K, [[0.99, 0.158, 0.118], [0.82, 0.196, 0.15], [0.6, 0.214, 0.168]], m.accent, m.cloth, { a0: 0.5, n: 9, fold: 0.1, seed: 3, jag: (i) => (i % 2 ? 0.1 : -0.12 * hash3(i, s, 11)) });
  },
  (T, S, m, s, K) => { // gloomweave: stiff angular panels, the hem cut to a slant and a point
    drape(T, S, s, K, outline(0.13, 0.03, -0.006), m.cloth, m.fold, { n: 5, fold: 0.13, trim: m.trim, trimW: 0.035, jag: (i) => [0.02, 0.13, -0.03, 0.09, -0.02][i % 5] });
    drape(T, S, s, K, [[0.99, 0.162, 0.122], [0.8, 0.205, 0.162], [0.62, 0.225, 0.178]], m.fold, tone(m.fold, 0.8), { a0: 0.62, n: 5, fold: 0.04, trim: m.trim, trimW: 0.028, edgeTrim: m.trim, jag: (i) => [0.14, 0.08, 0, -0.08, -0.16][i] ?? 0 });
  },
  (T, S, m, s, K) => { // voidweave: separate black panels over a slate under-robe, light along the splits
    drape(T, S, s, K, outline(0.17, -0.015, -0.016), m.under, tone(m.under, 0.85), { fold: 0.03 });
    for (const [a0, a1, hem] of [[0.3, 1.05, 0.13], [1.22, 2.0, 0.22], [2.18, Math.PI, 0.12]]) {
      const ring = drape(T, S, s, K, outline(hem, 0.04, 0.006), m.cloth, m.fold, { a0, a1, n: 4, fold: 0.04, surf: VOID, trim: m.trim, trimW: 0.025, jag: (i) => (i === 1 || i === 2 ? -0.02 : 0.04) });
      if (a0 < 2) for (const [P, ys] of [[T, [0.97, 0.82, K + 0.01]], [S, [K, hem + 0.06]]]) glowLine(P, ys.map((y) => ring(y, 0, 0.006)[0]), m.glow, 0.0042);
    }
  },
];

/** A shin guard and knee for the battlemage, shaped by the outline given. */
function greave(S, m, cx, K, k, knee, shin, face = m.plate) {
  bevel(S, shin, (u, v, t) => [cx + u, K + v, 0.072 * k - Math.abs(u) * 0.34 + t], 0.011, { face, edge: m.edge, surf: PL, dome: 0.01 });
  bevel(S, knee, faceZ(cx, K, 0.082 * k), 0.013, { face: m.plate, edge: m.edge, surf: PL, dome: 0.018 });
}
/* [knee outline, shin outline] per tier, and the hem and flare of the split skirt */
const GREAVE = [null,
  [[[-0.05, 0.04], [0.05, 0.035], [0.045, -0.045], [-0.045, -0.04]], [[-0.045, -0.06], [0.045, -0.06], [0.036, -0.2], [-0.036, -0.2]], 0.3, 0.0],
  [ngon(6, 0.062), [[-0.05, -0.06], [0.05, -0.06], [0.044, -0.24], [0, -0.28], [-0.044, -0.24]], 0.28, 0.02],
  [[[-0.055, 0.02], [0, 0.085], [0.055, 0.02], [0, -0.055]], [[-0.048, -0.05], [0, -0.075], [0.048, -0.05], [0.03, -0.31], [-0.03, -0.31]], 0.25, 0.0],
  [[[-0.062, 0.05], [0.062, 0.05], [0.062, -0.05], [-0.062, -0.05]], [[-0.052, -0.06], [0.052, -0.06], [0.046, -0.32], [-0.046, -0.32]], 0.2, 0.05],
  [[[-0.055, 0.01], [-0.03, 0.06], [0, 0.11], [0.03, 0.06], [0.055, 0.01], [0, -0.06]], [[-0.05, -0.05], [0.05, -0.05], [0.04, -0.3], [0, -0.34], [-0.04, -0.3]], 0.22, 0.045],
  [[[-0.045, 0.035], [0, 0.065], [0.045, 0.035], [0, -0.05]], [[-0.038, -0.055], [0.038, -0.055], [0.014, -0.34], [-0.014, -0.34]], 0.19, 0.035],
  [[[-0.066, 0.075], [-0.01, 0.03], [0.066, 0.075], [0.05, -0.045], [0, -0.075], [-0.05, -0.045]], [[-0.055, -0.07], [0, -0.05], [0.055, -0.07], [0.025, -0.2], [0.042, -0.24], [0, -0.33], [-0.042, -0.24], [-0.025, -0.2]], 0.22, 0.035],
  [[[-0.05, 0.02], [-0.07, 0.11], [0, 0.04], [0.07, 0.11], [0.05, -0.04], [0, -0.065]], [[-0.048, -0.05], [0.048, -0.05], [0.02, -0.2], [0.035, -0.33], [-0.035, -0.33], [-0.02, -0.2]], 0.2, 0.04],
];

export function legs(T, S, w, s, x, k) {
  const m = fabricOf(w.tier, w.dye), K = x.HIP_Y - x.KNEE, cx = s * 0.095, t = w.tier;
  T.mud = S.mud = 0.5;
  if (!w.heavy) { LIGHT_LEGS[t](T, S, m, s, K, k); return; }
  const [knee, shin, hem, flare] = GREAVE[t];
  // quilted thighs inside the open front, then a skirt split wide and short of the ankle
  for (const y of [-0.13, -0.29]) loft(T, [[x.HIP_Y + y - 0.012, 0.085 * k, 0.085 * k, 0.003, cx], [x.HIP_Y + y + 0.012, 0.087 * k, 0.087 * k, 0.003, cx]], m.leather, HID);
  greave(S, m, cx, K, k, knee, shin, t === 1 ? m.plate : undefined);
  for (const y of [-0.1, -0.24]) loft(S, [[K + y - 0.01, 0.064 * k, 0.066 * k, -0.002, cx], [K + y + 0.01, 0.066 * k, 0.068 * k, -0.002, cx]], m.leather, HID);
  const jag = t === 6 ? (i) => (i % 2 ? 0.1 : -0.06) : t === 1 ? (i) => (hash3(i, s, 3) - 0.5) * 0.06 : t === 7 ? (i) => [0.1, -0.02, 0.07, -0.06, 0.02, -0.04, 0][i] ?? 0 : t === 5 ? (i) => (i === 0 ? -0.07 : 0) : () => 0;
  drape(T, S, s, K, outline(hem, flare, 0.012), m.cloth, m.fold, { a0: t === 8 ? 0.9 : 0.72, n: 8, fold: t === 4 || t === 5 ? 0.09 : 0.06, jag, surf: t === 8 ? VOID : CL, trim: m.trim, trimW: t === 4 ? 0.06 : 0.035, edgeTrim: m.trim });
  if (t === 8) glowLine(T, [[s * 0.135, 0.95, 0.095], [s * 0.155, 0.8, 0.115], [s * 0.165, 0.62, 0.122]], m.glow, 0.0045);
}

/** The battlemage's hip plates, hung on the thigh over the split skirt. */
const TASSET = [null,
  [[-0.055, 0.985], [0.055, 0.985], [0.05, 0.86], [-0.045, 0.85]],
  [[-0.06, 0.985], [0.06, 0.985], [0.055, 0.82], [0, 0.78], [-0.055, 0.82]],
  [[-0.06, 0.985], [0.06, 0.985], [0, 0.76]],
  [[-0.065, 0.985], [0.065, 0.985], [0.065, 0.8], [-0.065, 0.8]],
  [[-0.06, 0.985], [0.06, 0.985], [0.075, 0.84], [0, 0.68], [-0.075, 0.84]],
  [[-0.045, 0.985], [0.045, 0.985], [0.025, 0.72], [-0.01, 0.82]],
  [[-0.07, 0.985], [0.07, 0.985], [0.09, 0.82], [0.02, 0.86], [-0.02, 0.72], [-0.06, 0.84]],
  [[-0.055, 0.985], [0.06, 0.985], [0.11, 0.7], [0.01, 0.83], [-0.05, 0.86]],
];
export function hips(T, w, s, x) {
  if (!w.heavy) return;
  const m = fabricOf(w.tier, w.dye), [, rx] = over(x, 0.99, 0);
  bevel(T, TASSET[w.tier].map(([u, v]) => [u * s, v]), (u, v, t) => [s * (rx + 0.05 + (0.99 - v) * 0.22 + t), v, u + 0.01], 0.011, { face: m.plate, edge: m.edge, surf: PL, centre: [0, 0.89] });
  rivet(T, [s * (rx + 0.072), 0.94, 0.01], 0.016, m.edge, [s, 0, 0], ED);
  if (w.tier === 8) glowLine(T, [[s * (rx + 0.068), 0.96, 0.02], [s * (rx + 0.1), 0.8, 0.075]], m.glow, 0.004);
}

/* ---------- arms ---------- */
/** A hanging sleeve: rows of [drop below elbow, rx, rz, back shift]; the cloth sags behind the wrist. */
function sleeve(F, ax, E, rows, col, col2, { sides = 8, hem, jag, surf = CL, fold = 0.08 } = {}) {
  const rings = rows.map(([d, rx, rz = rx, back = 0, sag = 0], j) => Array.from({ length: sides }, (_, i) => {
    const a = i / sides * Math.PI * 2, c = Math.cos(a), k = 1 + (i % 2 ? fold : -fold) * (j / rows.length);
    const tail = c < 0 ? -c * sag : 0, ragged = jag && j === rows.length - 1 ? jag(i) : 0;
    return [ax + Math.sin(a) * rx * k, E - d - tail - ragged, c * rz * k - back];
  }));
  F.skin(rings, (seg, i) => (i % 2 ? col : col2), surf, { capA: false, capB: false });
  if (hem) {
    const last = rings[rings.length - 1], prev = rings[rings.length - 2];
    F.skin([last.map((p, i) => p.map((v, n) => v + (prev[i][n] - v) * 0.18)), last.map((p, i) => p.map((v, n) => v - (prev[i][n] - v) * 0.03))], hem, TRIM, { capA: false, capB: false });
  }
}
const LIGHT_ARM = [null,
  (U, F, m, s, ax, E, Y, k) => { // linen: loose sleeves, rolled back, one elbow patched
    sleeve(F, ax, E, [[-0.02, 0.058 * k], [0.08, 0.068 * k], [0.14, 0.072 * k]], m.cloth, m.fold, { fold: 0.05 });
    loft(F, [[E - 0.165, 0.07 * k, 0.07 * k, 0, ax], [E - 0.11, 0.08 * k, 0.08 * k, 0, ax]], m.under, CL);
    if (s < 0) F.box(0.05, 0.06, 0.02, [ax - 0.055 * k, E - 0.03, -0.02], m.accent, CL, [0, 1.4, 0.1]);
    U.tube([[ax, Y - 0.01, 0, 0.074 * k], [ax + s * 0.004, Y - 0.19, 0, 0.066 * k]], OCT, m.cloth, CL, { capA: false, capB: false });
  },
  (U, F, m, s, ax, E, Y, k) => { // woolweave: fat doubled sleeves with a deep ribbed cuff
    U.tube([[ax, Y - 0.01, 0, 0.08 * k], [ax + s * 0.004, Y - 0.24, 0, 0.072 * k]], OCT, m.cloth, CL, { capA: false, capB: false });
    sleeve(F, ax, E, [[-0.02, 0.064 * k], [0.09, 0.09 * k, 0.092 * k, 0.008], [0.165, 0.074 * k, 0.076 * k, 0.008]], m.cloth, m.fold);
    loft(F, [[E - 0.2, 0.064 * k, 0.064 * k, -0.004, ax], [E - 0.155, 0.08 * k, 0.082 * k, -0.008, ax]], m.trim, TRIM, 10);
    U.tube([[ax, Y - 0.19, 0, 0.083 * k], [ax, Y - 0.215, 0, 0.083 * k]], OCT, m.trim, TRIM, { capA: false, capB: false });
  },
  (U, F, m, s, ax, E, Y, k) => { // arcane silk: close upper sleeve, long pointed silver-edged bells
    U.tube([[ax, Y - 0.03, 0, 0.074 * k], [ax + s * 0.004, Y - 0.1, 0, 0.064 * k]], OCT, m.cloth, CL, { capA: false, capB: false });
    sleeve(F, ax, E, [[-0.01, 0.052 * k], [0.1, 0.062 * k, 0.066 * k, 0.008], [0.19, 0.078 * k, 0.094 * k, 0.026, 0.15]], m.cloth, m.fold, { hem: m.trim, fold: 0.04 });
    sleeve(F, ax, E, [[0.1, 0.048 * k], [0.215, 0.044 * k]], m.accent, m.accent, { fold: 0 });
  },
  (U, F, m, s, ax, E, Y, k) => { // runed velvet: huge square-hung sleeves with a stitched band
    U.tube([[ax, Y - 0.01, 0, 0.078 * k], [ax + s * 0.004, Y - 0.26, 0, 0.07 * k]], OCT, m.cloth, CL, { capA: false, capB: false });
    sleeve(F, ax, E, [[-0.01, 0.062 * k], [0.09, 0.082 * k, 0.094 * k, 0.012], [0.18, 0.1 * k, 0.122 * k, 0.036, 0.17]], m.cloth, m.fold, { hem: m.trim });
    U.tube([[ax, Y - 0.14, 0, 0.082 * k], [ax, Y - 0.19, 0, 0.082 * k]], OCT, m.accent, CL, { capA: false, capB: false });
    for (const y of [-0.137, -0.193]) U.tube([[ax, Y + y, 0, 0.086 * k], [ax, Y + y - 0.01, 0, 0.086 * k]], OCT, m.trim, TRIM, { capA: false, capB: false });
  },
  (U, F, m, s, ax, E, Y, k) => { // aethercloth: a slashed puff at the shoulder, flaring bells drawn to a point
    U.lump([ax + s * 0.012, Y - 0.065, 0], 0.092 * k, 0.085, 0.092 * k, m.cloth, CL, 0.14, 3);
    U.tube([[ax, Y - 0.14, 0, 0.072 * k], [ax, Y - 0.17, 0, 0.07 * k]], OCT, m.trim, TRIM, { capA: false, capB: false });
    sleeve(F, ax, E, [[-0.01, 0.052 * k], [0.1, 0.074 * k, 0.08 * k, 0.01], [0.18, 0.108 * k, 0.108 * k, 0.022]], m.cloth, m.fold, { hem: m.trim, jag: (i) => (i === 4 ? 0.14 : i === 3 || i === 5 ? 0.06 : 0) });
    sleeve(F, ax, E, [[0.1, 0.05 * k], [0.21, 0.046 * k]], m.accent, m.accent, { fold: 0 });
  },
  (U, F, m, s, ax, E, Y, k) => { // wraithsilk: thin sleeves coming apart into long rags
    sleeve(F, ax, E, [[-0.01, 0.052 * k], [0.09, 0.062 * k, 0.07 * k, 0.008], [0.16, 0.08 * k, 0.09 * k, 0.02]], m.cloth, m.fold, { jag: (i) => (i % 2 ? 0.09 * hash3(i, s, 2) : -0.03) });
    for (const [a, len] of [[2.5, 0.3], [3.5, 0.38], [4.3, 0.22]]) { const px = ax + Math.sin(a) * 0.065 * k, pz = Math.cos(a) * 0.075 * k; ribbon(F, [[px, E - 0.11, pz, 0.022], [px * 1.02, E - 0.13 - len * 0.55, pz - 0.05, 0.016], [px * 1.04, E - 0.11 - len, pz - 0.07, 0.002]], m.accent); }
    for (const d of [0.05, 0.11]) U.tube([[ax, Y - d - 0.08, 0, 0.066 * k], [ax, Y - d - 0.1, 0, 0.065 * k]], OCT, m.accent, CL, { capA: false, capB: false });
  },
  (U, F, m, s, ax, E, Y, k) => { // gloomweave: four-cornered sleeves with hard edges and a corner trailing
    U.tube([[ax, Y - 0.02, 0, 0.078 * k], [ax + s * 0.004, Y - 0.22, 0, 0.066 * k]], 4, m.cloth, CL, { capA: false, capB: false });
    sleeve(F, ax, E, [[-0.01, 0.062 * k], [0.19, 0.11 * k, 0.12 * k, 0.026, 0.14]], m.cloth, m.fold, { sides: 4, hem: m.trim, fold: 0 });
    sleeve(F, ax, E, [[0.1, 0.05 * k], [0.215, 0.046 * k]], SHADOW, m.under, { fold: 0 });
  },
  (U, F, m, s, ax, E, Y, k) => { // voidweave: fitted sleeves with one long blade of cloth behind the forearm
    sleeve(F, ax, E, [[-0.01, 0.054 * k], [0.09, 0.06 * k], [0.19, 0.07 * k, 0.074 * k, 0.008]], m.cloth, m.fold, { hem: m.trim, fold: 0.03, surf: VOID });
    bevel(F, [[-0.04, 0.02], [-0.09, -0.14], [-0.13, -0.36], [-0.055, -0.19], [-0.035, -0.17]], (u, v, t) => [ax + s * 0.035 + t, E + v, u], 0.007, { face: m.cloth, edge: m.trim, surf: VOID, edgeSurf: TRIM, centre: [-0.065, -0.12] });
    glowLine(F, [[ax + s * 0.072 * k, E - 0.03, 0], [ax + s * 0.078 * k, E - 0.175, -0.008]], m.glow, 0.0045);
    U.tube([[ax, Y - 0.19, 0, 0.074 * k], [ax, Y - 0.23, 0, 0.073 * k]], 6, m.trim, TRIM, { capA: false, capB: false });
  },
];

/* battlemage shoulders: U is the upper arm, F the forearm */
function heavyArm(U, F, m, t, s, ax, E, Y, k, gloved) {
  const flat = (pts, col, z, th = 0.012) => bevel(U, pts.map(([u, v]) => [u * s * k, v]), (u, v, q) => [ax + u, Y + v, z + q], th, { face: col, edge: m.edge, surf: PL });
  const roof = (pts, col, y, lift, th = 0.014) => bevel(U, pts.map(([u, v]) => [u * s * k, v * k]), (u, v, q) => [ax + u, Y + y + u * s * lift + q - v * v * 1.1, v], th, { face: col, edge: m.edge, surf: PL });
  U.tube([[ax, Y - 0.01, 0, 0.076 * k], [ax + s * 0.004, Y - 0.24, 0, 0.064 * k]], OCT, m.cloth, CL, { capA: false, capB: false });
  // vambrace: a plated forearm over a short turned-back sleeve
  loft(F, [[E - 0.205, 0.048, 0.05, 0.004, ax], [E - 0.04, 0.07 * k, 0.072 * k, 0, ax]], m.plate, PL, t >= 7 ? 6 : 8);
  loft(F, [[E - 0.052, 0.076 * k, 0.078 * k, 0, ax], [E - 0.03, 0.074 * k, 0.076 * k, 0, ax]], m.edge, ED, t >= 7 ? 6 : 8);
  sleeve(F, ax, E, [[-0.035, 0.066 * k], [0.035, 0.092 * k, 0.096 * k, 0.012, 0.07]], m.cloth, m.fold, { hem: m.trim });
  if (t === 1) { // a leather roll each side, the left one layered
    roof([[-0.05, -0.085], [0.11, -0.075], [0.13, 0.07], [-0.05, 0.085]], m.plate, 0.078, -0.35, 0.022);
    if (s < 0) roof([[0.02, -0.09], [0.14, -0.07], [0.15, 0.06], [0.03, 0.09]], m.leather, 0.04, -0.55, 0.016);
    for (const z of [-0.05, 0.045]) rivet(U, [ax + s * 0.05, Y + 0.09, z], 0.013, m.edge, [0, 1, 0], ED);
  } else if (t === 2) { // round horn boss on a wool roll
    U.lump([ax + s * 0.04, Y + 0.035, 0], 0.115 * k, 0.07, 0.11 * k, m.fold, CL, 0.2, 5);
    bevel(U, ngon(9, 0.082), (u, v, q) => [ax + s * (0.075 + u * 0.55) + s * q * 0.7, Y + 0.085 - s * 0 - u * 0.7 + q, v], 0.014, { face: m.plate, edge: m.edge, surf: PL, dome: 0.03 });
    rivet(U, [ax + s * 0.098, Y + 0.12, 0], 0.024, m.edge, [s * 0.6, 1, 0], ED);
  } else if (t === 3) { // a silver plate turned up at the outer edge
    roof([[-0.06, -0.095], [0.11, -0.1], [0.165, -0.06], [0.165, 0.06], [0.11, 0.1], [-0.06, 0.095]], m.plate, 0.072, -0.12);
    flat([[0.11, 0.07], [0.21, 0.155], [0.175, 0.03]], m.plate, 0);
    for (const z of [-0.09, 0.09]) flat([[-0.04, 0.08], [0.15, 0.045], [0.1, -0.05], [-0.02, -0.035]], m.cloth, z, 0.008);
  } else if (t === 4) { // square stacked boards with velvet falls
    roof([[-0.06, -0.11], [0.15, -0.11], [0.15, 0.11], [-0.06, 0.11]], m.plate, 0.09, -0.16, 0.022);
    roof([[-0.03, -0.125], [0.18, -0.125], [0.18, 0.125], [-0.03, 0.125]], m.accent, 0.05, -0.22, 0.014);
    for (const z of [-0.06, 0, 0.06]) bevel(U, [[-0.022, 0.02], [0.022, 0.02], [0.022, -0.11], [0, -0.14], [-0.022, -0.11]], (u, v, q) => [ax + s * (0.172 * k - v * 0.08 + q), Y + v + 0.012, z + u], 0.007, { face: m.cloth, edge: m.trim, surf: CL, edgeSurf: TRIM });
  } else if (t === 5) { // swept gilt wings in three blades
    roof([[-0.05, -0.095], [0.11, -0.1], [0.16, 0], [0.11, 0.1], [-0.05, 0.095]], m.plate, 0.07, 0.06, 0.018);
    [[0.0, 0.22], [-0.052, 0.17], [0.052, 0.17]].forEach(([z, h], i) => flat([[0.06, 0.08], [0.16, 0.11], [0.2 + h * 0.3, 0.08 + h], [0.19, 0.06], [0.11, 0.035]], i ? m.plate : m.edge, z));
    roof([[0.02, -0.11], [0.15, -0.09], [0.16, 0.09], [0.02, 0.11]], m.cloth, 0.015, -0.55, 0.01);
  } else if (t === 6) { // narrow curved bone tines, rags between
    for (const [z, out, up] of [[-0.06, 0.18, 0.13], [0, 0.23, 0.19], [0.06, 0.18, 0.13]]) U.tube([[ax - s * 0.02, Y + 0.075, z * 0.7, 0.026], [ax + s * 0.11 * k, Y + 0.085, z, 0.02], [ax + s * out * k, Y + up, z * 1.4, 0.003]], 5, m.plate, PL);
    roof([[-0.055, -0.09], [0.1, -0.085], [0.1, 0.085], [-0.055, 0.09]], m.fold, 0.055, -0.3, 0.012);
    for (const z of [-0.055, 0.01, 0.065]) ribbon(U, [[ax + s * 0.1 * k, Y + 0.05, z, 0.022], [ax + s * 0.15 * k, Y - 0.1 - Math.abs(z), z, 0.003]], m.accent);
  } else if (t === 7) { // a faceted hex block, raised point, the left one greater
    const g = s < 0 ? 1.22 : 0.95;
    loft(U, [[Y - 0.015, 0.105 * g * k, 0.11 * g * k, 0, ax + s * 0.04], [Y + 0.075, 0.092 * g * k, 0.096 * g * k, 0, ax + s * 0.05], [Y + 0.11, 0.035 * g, 0.04 * g, 0, ax + s * 0.075]], m.plate, PL, 6, { capA: false, capB: true });
    flat([[0.06, 0.08], [0.14 * g, 0.21 * g], [0.16 * g, 0.04]], m.plate, 0, 0.02);
    band(U, Y - 0.015, 0.022, 0.11 * g * k, 0.115 * g * k, m.edge, { x: ax + s * 0.04, sides: 6, surf: ED });
  } else { // a floating-edged black slab with a lit seam, a fin beneath
    roof([[-0.05, -0.1], [0.1, -0.12], [0.25, -0.02], [0.2, 0.09], [0.02, 0.11], [-0.05, 0.07]], m.plate, 0.076, 0.2, 0.018);
    roof([[0.02, -0.1], [0.19, -0.06], [0.16, 0.08], [0.02, 0.09]], m.cloth, 0.012, -0.3, 0.012);
    flat([[0.15, 0.08], [0.29, 0.2], [0.24, 0.07]], m.plate, -0.02);
    glowLine(U, [[ax + s * 0.0, Y + 0.098, 0.06], [ax + s * 0.12 * k, Y + 0.12, 0.072], [ax + s * 0.235 * k, Y + 0.125, -0.01]], m.glow, 0.0055);
  }
}

export function arm(U, F, w, s, ax, x, gloved) {
  const m = fabricOf(w.tier, w.dye), Y = x.SHOULDER_Y, E = Y - x.ELBOW, k = x.female ? 0.88 : 1;
  if (w.heavy) heavyArm(U, F, m, w.tier, s, ax, E, Y, k, gloved);
  else LIGHT_ARM[w.tier](U, F, m, s, ax, E, Y, k);
}

/* ---------- hands ---------- */
const CUFF = [null, [0.05, 0.052], [0.055, 0.064], [0.05, 0.06], [0.06, 0.066], [0.062, 0.07], [0.048, 0.054], [0.058, 0.064], [0.056, 0.06]];
export function hands(F, g, s, ax, x) {
  const m = fabricOf(g.tier, g.dye), E = x.SHOULDER_Y - x.ELBOW, t = g.tier, k = x.female ? 0.9 : 1;
  if (!g.heavy) { // a soft glove: cuff, and each cloth its own wrapping
    const [, r] = CUFF[t];
    loft(F, [[E - 0.232, 0.038 * k, 0.038 * k, 0.004, ax], [E - 0.13, r * k, r * k, 0, ax]], t === 1 ? m.accent : m.leather, HID);
    for (const y of t === 1 || t === 6 ? [0.15, 0.18, 0.21] : t === 2 ? [0.14, 0.17] : [0.14]) loft(F, [[E - y - 0.012, (r - (y - 0.13) * 0.22 + 0.006) * k, (r - (y - 0.13) * 0.22 + 0.006) * k, 0, ax], [E - y, (r - (y - 0.13) * 0.22 + 0.006) * k, (r - (y - 0.13) * 0.22 + 0.006) * k, 0, ax]], t === 1 || t === 6 ? m.cloth : m.trim, TRIM);
    if (t >= 3) bevel(F, ngon(t === 4 ? 4 : t === 7 ? 6 : t === 8 ? 3 : 8, 0.022, 0.028), faceX(ax + s * 0.028, E - 0.27, 0.008, s), 0.007, { face: m.plate, edge: m.edge, surf: PL });
    if (t === 8) F.box(0.008, 0.016, 0.016, [ax + s * 0.038, E - 0.27, 0.008], m.glow, GLOW(1.7), [0.78, 0, 0]);
    return;
  }
  // runed gauntlet: a plated glove with a flared cuff and a mark on the back of the hand
  F.box(0.052, 0.075, 0.074, [ax, E - 0.268, 0.008], m.plate, PL, null, 1.0, 0.86);
  F.box(0.048, 0.046, 0.052, [ax - s * 0.007, E - 0.318, 0.022], tone(m.plate, 0.82), PL, [-0.35, 0, 0]);
  F.box(0.028, 0.056, 0.028, [ax - s * 0.022, E - 0.272, 0.048], m.edge, ED, [0.35, 0, -s * 0.2]);
  const flare = 0.062 + (t % 3) * 0.008;
  loft(F, [[E - 0.235, 0.042 * k, 0.042 * k, 0.005, ax], [E - 0.15, flare * k, flare * k, 0, ax]], m.plate, PL, t >= 7 ? 6 : 8);
  loft(F, [[E - 0.158, (flare + 0.004) * k, (flare + 0.004) * k, 0, ax], [E - 0.138, (flare + 0.003) * k, (flare + 0.003) * k, 0, ax]], m.edge, ED, t >= 7 ? 6 : 8);
  mark(F, (u, v) => [ax + s * 0.031, E - 0.268 + v * 0.8, 0.008 + u * 0.8], t, t === 8 ? m.glow : m.trim, 0.9);
  if (t === 5 || t === 6) F.spike([ax + s * 0.04, E - 0.16, -0.02], [ax + s * 0.085, E - 0.1, -0.05], 0.018, m.edge, ED);
}

/* ---------- feet ---------- */
export function feet(S, F, s, x, k) {
  S.mud = 0.45;
  const m = fabricOf(F.tier, F.dye), K = x.HIP_Y - x.KNEE, t = F.tier, cx = s * 0.095, floor = K - 0.48, hv = F.heavy;
  const lea = t === 1 ? m.plate : t === 8 ? m.plate : m.leather, high = hv ? 0.2 : [0, 0.31, 0.24, 0.26, 0.23, 0.22, 0.3, 0.25, 0.21][t], g = hv ? 0.012 : 0;
  S.tube([[cx, K - high, -0.002, 0.064 * k + g], [cx, K - 0.34, 0, 0.052 * k + g], [cx, K - 0.43, 0, 0.056 * k + g]], OCT, tone(lea, 1.2), HID);
  loft(S, [[K - high - 0.03, 0.07 * k + g, 0.072 * k + g, -0.002, cx], [K - high + 0.016, 0.076 * k + g, 0.078 * k + g, -0.002, cx]], hv ? m.plate : t === 1 || t === 2 ? m.cloth : m.trim, hv ? PL : CL, t >= 7 ? 6 : 8);
  S.box(0.104 * k + g * 2, 0.062, 0.2 + g, [cx, K - 0.44, 0.038], lea, HID, null, 0.86, 0.8);
  S.box(0.112 * k + g * 2, 0.022, 0.214 + g, [cx, floor + 0.011, 0.038], SHADOW, HID);
  if (!hv) {
    if (t === 1 || t === 6) for (const y of [-0.34, -0.39]) loft(S, [[K + y - 0.01, 0.062 * k, 0.065 * k, 0, cx], [K + y + 0.01, 0.063 * k, 0.066 * k, 0, cx]], m.trim, CL);
    if (t === 2) S.lump([cx, K - high, 0], 0.082, 0.03, 0.084, m.trim, CL, 0.35, 3);
    if (t >= 3) S.spike([cx, K - 0.45, 0.125], [cx, K - (t === 6 ? 0.38 : 0.43), 0.19 + (t % 3) * 0.012], 0.03, t === 8 ? m.trim : lea, HID);
    if (t >= 3 && t !== 6) bevel(S, [[-0.022, 0], [0.022, 0], [0, t === 5 ? 0.075 : 0.05]], faceZ(cx, K - high - 0.005, 0.078 * k, 0.04), 0.007, { face: m.plate, edge: m.edge, surf: PL });
    if (t === 8) glowLine(S, [[cx, K - 0.26, 0.068], [cx, K - 0.38, 0.062]], m.glow, 0.0042);
    return;
  }
  const toe = [null,
    [[-0.058, 0.07], [0.058, 0.07], [0.052, 0.15], [-0.052, 0.15]], [[-0.058, 0.07], [0.058, 0.07], [0.04, 0.15], [0, 0.17], [-0.04, 0.15]], [[-0.058, 0.07], [0.058, 0.07], [0, 0.205]],
    [[-0.064, 0.07], [0.064, 0.07], [0.064, 0.155], [-0.064, 0.155]], [[-0.06, 0.07], [0.06, 0.07], [0.045, 0.14], [0, 0.22], [-0.045, 0.14]], [[-0.045, 0.07], [0.045, 0.07], [0.008, 0.23]],
    [[-0.066, 0.07], [0.066, 0.07], [0.05, 0.18], [0, 0.145], [-0.05, 0.18]], [[-0.06, 0.07], [0.06, 0.07], [0.03, 0.2], [-0.03, 0.2]],
  ][t];
  bevel(S, toe, faceY(cx, K - 0.408, 0.002), 0.016, { face: m.plate, edge: m.edge, surf: PL, dome: 0.008 });
  bevel(S, [[-0.04, -0.05], [0.04, -0.05], [0.032, 0.09], [0, t >= 5 ? 0.15 : 0.11], [-0.032, 0.09]], faceZ(cx, K - 0.32, 0.066 * k + 0.008, 0.02), 0.012, { face: m.plate, edge: m.edge, surf: PL });
  if (t === 8) glowLine(S, [[cx, K - 0.2, 0.09], [cx, K - 0.36, 0.084]], m.glow, 0.0042);
}

/* ---------- offhand: a book (light) or a sigil (heavy), on the left forearm facing out (-x) ---------- */
/** A closed book hung by the hand: size, cover, and pages showing at three edges. */
function book(P, cx, cy, wd, h, th, cover, m) {
  P.box(th * 0.62, h - 0.02, wd - 0.016, [cx, cy, 0.052], 0x9d8e6c, CL);
  for (const s of SIDES) P.box(th * 0.24, h, wd, [cx + s * th * 0.4, cy, 0.05], cover, HID);
  P.box(th, h, 0.022, [cx, cy, 0.05 - wd / 2], tone(cover, 0.8), HID);
}
const face = (cx, cy) => (u, v, t) => [cx - t, cy + v, 0.05 + u];
const BOOK = [null,
  (P, m, cx, cy) => { // a stitched bundle of loose leaves tied with cord
    book(P, cx, cy, 0.15, 0.19, 0.055, m.accent, m);
    for (let i = 0; i < 4; i++) P.box(0.03, 0.006, 0.17, [cx - 0.004, cy - 0.066 + i * 0.043 + (i % 2) * 0.01, 0.062], i % 2 ? 0x8a7a58 : 0xa59678, CL, [(i - 1.5) * 0.09, 0, 0]);
    for (const y of [-0.04, 0.045]) P.box(0.066, 0.011, 0.158, [cx, cy + y, 0.05], m.trim, CL, [0.12, 0, 0]);
  },
  (P, m, cx, cy) => { // a fat herbal wrapped in wool, a sprig marking the page
    book(P, cx, cy, 0.165, 0.2, 0.085, m.cloth, m);
    P.box(0.092, 0.04, 0.172, [cx, cy + 0.02, 0.05], m.leather, HID);
    rivet(P, [cx - 0.05, cy + 0.02, 0.05], 0.018, m.edge, [-1, 0, 0], ED);
    P.tube([[cx, cy + 0.08, 0.05, 0.006], [cx - 0.01, cy + 0.17, 0.07, 0.004]], 3, m.leather, HID);
    P.lump([cx - 0.012, cy + 0.175, 0.072], 0.022, 0.036, 0.024, 0x55603a, CL, 0.5, 2);
  },
  (P, m, cx, cy) => { // a tall slim folio with silver corners and an inset stone
    book(P, cx, cy, 0.15, 0.27, 0.05, m.cloth, m);
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) bevel(P, [[u * 0.07, v * 0.13], [u * 0.026, v * 0.13], [u * 0.07, v * 0.082]], face(cx - 0.027, cy), 0.006, { face: m.trim, edge: m.trim, surf: TRIM, one: true });
    bevel(P, ngon(4, 0.034, 0.055), face(cx - 0.027, cy), 0.01, { face: m.accent, edge: m.trim, surf: TRIM, one: true, dome: 0.012 });
  },
  (P, m, cx, cy) => { // a great square tome, gilt-banded, with a hanging marker
    book(P, cx, cy, 0.22, 0.24, 0.088, m.accent, m);
    for (const y of [-0.085, 0.085]) P.box(0.098, 0.03, 0.228, [cx, cy + y, 0.05], m.plate, PL);
    mark(P, (u, v) => [cx - 0.05, cy + v, 0.05 + u], 3, m.trim, 2.1);
    ribbon(P, [[cx, cy - 0.11, 0.1, 0.018], [cx - 0.02, cy - 0.24, 0.12, 0.022]], m.cloth);
  },
  (P, m, cx, cy) => { // a ceremonial codex with a gilt sunburst clasp of eight points
    book(P, cx, cy, 0.18, 0.25, 0.07, m.cloth, m);
    const star = Array.from({ length: 16 }, (_, i) => { const a = i / 16 * Math.PI * 2, r = i % 2 ? 0.038 : 0.092; return [Math.sin(a) * r, Math.cos(a) * r]; });
    bevel(P, star, face(cx - 0.042, cy), 0.008, { face: m.plate, edge: m.edge, surf: PL, one: true });
    rivet(P, [cx - 0.05, cy, 0.05], 0.028, m.accent, [-1, 0, 0], TRIM);
    for (const s of SIDES) P.spike([cx, cy + s * 0.12, -0.03], [cx - 0.01, cy + s * 0.17, -0.06], 0.02, m.edge, ED);
  },
  (P, m, cx, cy) => { // a skin-bound book torn at the foot, hung on a chain with trailing gauze
    book(P, cx, cy, 0.165, 0.22, 0.062, 0x7c776a, m);
    bevel(P, [[-0.05, 0.07], [0.05, 0.075], [0.02, -0.02], [0, -0.07], [-0.03, -0.01]], face(cx - 0.038, cy), 0.007, { face: m.fold, edge: m.trim, surf: CL, one: true });
    for (const z of [-0.01, 0.06, 0.11]) ribbon(P, [[cx, cy - 0.11, z, 0.016], [cx - 0.015, cy - 0.23 - z * 0.6, z - 0.02, 0.002]], m.accent);
    for (let i = 0; i < 4; i++) P.box(0.016, 0.028, 0.016, [cx + 0.01, cy + 0.125 + i * 0.026, 0.05 - (i % 2) * 0.006], m.trim, TRIM, [0, i * 1.57, 0]);
  },
  (P, m, cx, cy) => { // a six-sided grimoire locked with crossed iron
    const hex = ngon(6, 0.125, 0.15);
    for (const s of SIDES) bevel(P, hex, face(cx + s * 0.03, cy), 0.008, { face: m.cloth, edge: m.plate, surf: CL, edgeSurf: PL });
    bevel(P, ngon(6, 0.108, 0.133), face(cx, cy), 0.026, { face: 0x8a7c60, edge: 0x8a7c60, surf: CL, inset: 0.02 });
    for (const a of [0.7, -0.7]) P.box(0.012, 0.29, 0.024, [cx - 0.044, cy, 0.05], m.plate, PL, [a, 0, 0]);
    rivet(P, [cx - 0.05, cy, 0.05], 0.03, m.trim, [-1, 0, 0], TRIM);
  },
  (P, m, cx, cy) => { // two black boards held apart round a lit core of leaves
    for (const s of SIDES) bevel(P, [[-0.085, -0.13], [0.06, -0.14], [0.11, -0.03], [0.085, 0.15], [-0.085, 0.12]], face(cx + s * 0.044, cy), 0.011, { face: m.cloth, edge: m.trim, surf: VOID, edgeSurf: TRIM });
    P.box(0.04, 0.2, 0.11, [cx, cy - 0.005, 0.042], m.plate, PL);
    for (const z of [-0.018, 0.102]) glowLine(P, [[cx, cy - 0.09, z], [cx, cy + 0.085, z]], m.glow, 0.009);
    bevel(P, ngon(3, 0.045), face(cx - 0.058, cy), 0.007, { face: m.plate, edge: m.edge, surf: PL, one: true });
  },
];
/** A ring of bar through [[z, y]] points, closed. */
function frame(P, cx, cy, pts, r, col, surf) {
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; P.tube([[cx, cy + a[1], 0.04 + a[0], r], [cx, cy + b[1], 0.04 + b[0], r]], 4, col, surf); }
}
const spoke = (P, cx, cy, a, r0, r1, rad, col, surf) => P.tube([[cx, cy + Math.cos(a) * r0, 0.04 + Math.sin(a) * r0, rad], [cx, cy + Math.cos(a) * r1, 0.04 + Math.sin(a) * r1, rad * 0.35]], 4, col, surf);
const stone = (P, cx, cy, col, ry = 0.052, rz = 0.04) => P.lump([cx - 0.004, cy, 0.04], 0.03, ry, rz, col, TRIM, 0.18, 2);
const SIGIL = [null,
  (P, m, cx, cy) => { // a bent willow hoop strung with cord, bone charms hanging
    frame(P, cx, cy, ngon(9, 0.13, 0.14, 0.2), 0.016, m.plate, PL);
    for (const a of [0.3, 1.87, 3.44, 5.0]) spoke(P, cx, cy, a, 0, 0.13, 0.006, m.accent, CL);
    stone(P, cx, cy, m.edge, 0.04, 0.035);
    for (const z of [-0.06, 0.01, 0.075]) { P.tube([[cx, cy - 0.125, 0.04 + z, 0.004], [cx, cy - 0.2, 0.04 + z, 0.004]], 3, m.leather, HID); P.spike([cx, cy - 0.19, 0.04 + z], [cx, cy - 0.265, 0.04 + z], 0.018, 0x9a8c6c, CL); }
  },
  (P, m, cx, cy) => { // a three-lobed woven knot of horn and wool
    for (let i = 0; i < 3; i++) { const a = i * 2.094, c = [Math.sin(a) * 0.066, Math.cos(a) * 0.066]; frame(P, cx + (i - 1) * 0.007, cy, ngon(8, 0.078).map(([u, v]) => [u + c[0], v + c[1]]), 0.015, i ? m.plate : m.edge, PL); }
    stone(P, cx, cy, m.cloth, 0.038, 0.038);
  },
  (P, m, cx, cy) => { // a silver triangle round a blue stone, a ring below
    frame(P, cx, cy, ngon(3, 0.175), 0.015, m.plate, PL);
    frame(P, cx - 0.012, cy - 0.01, ngon(3, 0.09, 0.09, Math.PI), 0.01, m.edge, ED);
    stone(P, cx, cy - 0.01, m.accent, 0.04, 0.032);
    for (const a of [0, 2.094, 4.189]) spoke(P, cx, cy, a, 0.175, 0.23, 0.014, m.edge, ED);
  },
  (P, m, cx, cy) => { // a gilt square set on edge, marks at its corners
    frame(P, cx, cy, ngon(4, 0.17), 0.02, m.plate, PL);
    frame(P, cx, cy, ngon(4, 0.1, 0.1, Math.PI / 4), 0.011, m.edge, ED);
    stone(P, cx, cy, m.cloth, 0.044, 0.044);
    for (const [u, v] of ngon(4, 0.17)) mark(P, (a, b) => [cx - 0.03, cy + v * 1.0 + b, 0.04 + u + a], 3, m.trim, 0.9);
    for (const a of [0.785, 2.356, 3.927, 5.498]) spoke(P, cx, cy, a, 0.07, 0.12, 0.008, m.accent, CL);
  },
  (P, m, cx, cy) => { // a half sun of gilt blades over a red heart
    frame(P, cx, cy, ngon(10, 0.092), 0.017, m.plate, PL);
    for (let i = -3; i <= 3; i++) spoke(P, cx, cy, i * 0.52, 0.09, i % 2 ? 0.18 : 0.245, 0.02, i % 2 ? m.plate : m.edge, PL);
    for (const i of [-1, 1]) spoke(P, cx, cy, Math.PI + i * 0.3, 0.09, 0.17, 0.018, m.plate, PL);
    stone(P, cx, cy, m.cloth, 0.05, 0.048);
  },
  (P, m, cx, cy) => { // a broken bone crescent with a pale stone caught in threads
    const arc = Array.from({ length: 8 }, (_, i) => { const a = 0.75 + i * 0.68; return [Math.sin(a) * 0.15, Math.cos(a) * 0.17]; });
    for (let i = 0; i < arc.length - 1; i++) P.tube([[cx, cy + arc[i][1], 0.04 + arc[i][0], 0.006 + 0.022 * Math.sin((i + 0.3) / 7 * Math.PI)], [cx, cy + arc[i + 1][1], 0.04 + arc[i + 1][0], 0.006 + 0.022 * Math.sin((i + 1.3) / 7 * Math.PI)]], 5, m.plate, PL);
    stone(P, cx, cy, m.trim, 0.048, 0.034);
    for (const a of [0.9, 2.6, 4.0, 5.3]) spoke(P, cx, cy, a, 0.02, 0.15, 0.004, m.accent, CL);
    ribbon(P, [[cx, cy - 0.16, 0.04, 0.02], [cx - 0.01, cy - 0.3, 0.02, 0.002]], m.accent);
  },
  (P, m, cx, cy) => { // a hooked hexagon of black iron
    frame(P, cx, cy, ngon(6, 0.14, 0.16), 0.022, m.plate, PL);
    for (let i = 0; i < 6; i++) { const a = i * 1.047; P.tube([[cx, cy + Math.cos(a) * 0.15, 0.04 + Math.sin(a) * 0.14, 0.02], [cx, cy + Math.cos(a + 0.35) * 0.23, 0.04 + Math.sin(a + 0.35) * 0.2, 0.002]], 4, m.edge, ED); }
    bevel(P, [[0, 0.11], [0.045, 0], [0, -0.11], [-0.045, 0]], (u, v, t) => [cx + t, cy + v, 0.04 + u], 0.022, { face: m.trim, edge: m.edge, surf: TRIM });
  },
  (P, m, cx, cy) => { // two parted black crescents, a sliver of light between
    for (const s of SIDES) {
      bevel(P, [[s * 0.03, 0.2], [s * 0.15, 0.12], [s * 0.17, -0.04], [s * 0.035, -0.2], [s * 0.095, -0.03], [s * 0.085, 0.08]], (u, v, t) => [cx + t, cy + v, 0.04 + u], 0.015, { face: m.plate, edge: m.edge, surf: PL, centre: [s * 0.11, 0.03] });
    }
    for (const [a, b] of [[[0.085, 0.03], [0.012, -0.005]], [[0.012, -0.005], [-0.008, 0.06]], [[0.012, -0.005], [-0.03, -0.075]], [[-0.095, -0.01], [-0.045, 0.02]]])
      for (const side of [-0.011, 0.091]) P.tube([[cx + side - 0.04, cy + a[1], 0.04 + a[0], 0.0035], [cx + side - 0.04, cy + b[1], 0.04 + b[0], 0.0015]], 3, m.glow, GLOW(0.8));
  },
];
/** The Wickman's lantern, hung by its ring from the left hand: a smoked iron cage round a tall wick-flame. */
function lantern(P, x, y) {
  const iron = 0x2c2824, brass = 0x8a6a2c, IRON = [0.55, 0.4, 0.14];
  P.tube([[x, y + 0.34, 0.03, 0.012], [x, y + 0.24, 0.03, 0.012]], 5, iron, IRON);
  P.tube([[x, y + 0.25, 0.03, 0.035], [x, y + 0.2, 0.03, 0.105], [x, y + 0.17, 0.03, 0.115]], 6, brass, IRON);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, px = x + Math.cos(a) * 0.095, pz = 0.03 + Math.sin(a) * 0.095; P.tube([[px, y + 0.18, pz, 0.01], [px, y - 0.09, pz, 0.01]], 4, iron, IRON); }
  P.tube([[x, y - 0.08, 0.03, 0.115], [x, y - 0.14, 0.03, 0.08]], 6, brass, IRON);
  P.tube([[x, y - 0.08, 0.03, 0.04], [x, y + 0.02, 0.03, 0.035]], 6, 0xc4b488, [0.6, 0, 0.1]);
  P.tube([[x, y + 0.02, 0.03, 0.045], [x, y + 0.07, 0.03, 0.055], [x, y + 0.17, 0.03, 0.003]], 6, 0xffa030, GLOW(3));
}

export function shield(P, w, ax, x) {
  const E = x.SHOULDER_Y - x.ELBOW, m = fabricOf(w.tier, w.dye);
  if (w.dye) lantern(P, ax - 0.15, E - 0.34);
  else if (w.heavy) SIGIL[w.tier](P, m, ax - 0.115, E - 0.17);
  else BOOK[w.tier](P, m, ax - 0.085, E - 0.22);
}

/* ---------- capes ---------- */
/** How far each column of the hem drops below the cloak's length. */
const CUT = [null,
  [0.03, -0.09, 0.02, -0.05, 0.05, -0.11, 0.0, -0.04, 0.02], [0, 0.03, 0, 0.03, 0, 0.03, 0, 0.03, 0], [-0.08, -0.03, 0.03, 0.08, 0.11, 0.08, 0.03, -0.03, -0.08], [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0.11, 0.0, -0.04, 0.0, 0.11, 0.0, -0.04, 0.0, 0.11], [0.14, -0.12, 0.08, -0.04, 0.17, -0.1, 0.05, -0.14, 0.12], [-0.02, -0.06, -0.1, -0.02, 0.08, 0.14, 0.04, -0.04, -0.08], [0.13, 0.09, 0.02, -0.1, -0.3, -0.1, 0.02, 0.09, 0.13],
];
export function cape(P, w, x) {
  const m = fabricOf(w.tier, w.dye), hv = w.heavy, t = w.tier, len = hv ? 1.08 : 0.86, cols = 8, rows = 5, Y = x.CAPE_Y, TH = 0.02;
  const lerp = (f, i) => { const a = f(Math.floor(i)); return a + (f(Math.ceil(i)) - a) * (i % 1); };
  const cut = (i) => lerp((n) => CUT[t][n], i);
  // deep standing folds, alternate columns pushed back, closing up toward the shoulders
  const fold = (i) => lerp((n) => (n % 2 ? 0.055 : -0.018) * (0.75 + hash3(n, t, 3) * 0.5), i);
  const at = (i, j, lift = 0) => {
    const u = i / cols - 0.5, v = j / rows, width = (hv ? 0.4 : 0.3) + v * (hv ? 0.3 : 0.22);
    return [u * width, Y + 0.015 - v * (len + cut(i)), -0.17 - v * 0.1 - fold(i) * (0.25 + v * 0.9) + u * u * 0.16 - lift];
  };
  const lining = (i, j) => { const p = at(i, j); return [p[0], p[1], p[2] + TH]; };
  P.mud = 0.62;
  const base = t === 6 ? m.accent : m.cloth, inner = tone(m.fold, 0.82), gap = (i, j) => t === 8 && j >= 2 && (i === 3 || i === 4);
  const outside = oneFaced(CL), sheet = (a, b, c, d, col, front) => { const q = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2 + front]; P.tri(a, b, c, col, outside, q); P.tri(a, c, d, col, outside, q); };
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    if (gap(i, j)) continue; // split to the middle of the back
    const hem = j === rows - 1 && t >= 2 && t !== 6, col = hem ? (t === 4 ? m.accent : tone(m.trim, 0.72)) : i % 2 ? tone(base, 1.12) : tone(base, 0.74);
    sheet(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), col, 0.2);
    sheet(lining(i, j), lining(i + 1, j), lining(i + 1, j + 1), lining(i, j + 1), inner, -0.2);
    // the cloth's thickness, shown wherever it ends: the hem and both sides of any opening
    if (j === rows - 1 || gap(i, j + 1)) P.quad(at(i, j + 1), at(i + 1, j + 1), lining(i + 1, j + 1), lining(i, j + 1), m.fold, CL);
    for (const [e, out] of [[i, i - 1], [i + 1, i + 1]]) if (out < 0 || out >= cols || gap(out, j)) P.quad(at(e, j), at(e, j + 1), lining(e, j + 1), lining(e, j), m.trim, TRIM);
  }
  if (t === 1) for (const [i, j, col] of [[1.6, 1.6, m.accent], [4.8, 3.2, m.fold], [3.2, 2.4, m.under]]) P.quad(at(i, j, 0.012), at(i + 1.3, j - 0.1, 0.012), at(i + 1.2, j + 0.8, 0.012), at(i + 0.1, j + 0.9, 0.012), col, CL);
  if (t === 4) for (let i = 1; i < 8; i += 2) mark(P, (u, v) => { const p = at(i, rows - 0.5, 0.012); return [p[0] + u, p[1] + v, p[2]]; }, i >> 1, m.trim, 1.1);
  if (t === 5) { const c = at(4, 1.9, 0.014); bevel(P, ngon(8, 0.1).map(([u, v], i) => [u * (i % 2 ? 0.5 : 1), v * (i % 2 ? 0.5 : 1)]), (u, v, q) => [u, c[1] + v, c[2] - 0.005 + q], 0.006, { face: m.plate, edge: m.edge, surf: PL }); }
  if (t === 7) for (const i of [2, 6]) P.tube([at(i, 0.3, 0.012), at(i, 2.4, 0.012), at(4, 4.1, 0.012)].map((p) => [...p, 0.011]), 3, m.trim, TRIM);
  if (t === 8) for (const i of [3, 5]) glowLine(P, [2, 3, 4, 4.9].map((j) => at(i, j, 0.006)), m.glow, 0.0045);
  P.tube([[-0.19, Y + 0.02, -0.125, 0.026], [0, Y + 0.035, -0.172, 0.034], [0.19, Y + 0.02, -0.125, 0.026]], 6, hv ? m.plate : m.fold, hv ? PL : CL);
  if (hv) for (const s of SIDES) bevel(P, ngon(t === 4 ? 4 : t === 7 ? 6 : t === 8 ? 3 : 8, 0.04), faceZ(s * 0.175, Y + 0.025, -0.09), 0.011, { face: m.plate, edge: m.edge, surf: PL, dome: 0.012 });
}
