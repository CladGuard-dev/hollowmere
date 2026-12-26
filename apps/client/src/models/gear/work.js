// The work outfits of the hearthwares: clothes for a trade, not armour. Head, body, hands and feet only; each
// skill has its own colours, its own hat and its own thing worn on the body. Same interface as metal.js.
import { loft, band, ngon, bevel, faceZ, faceX, OCT } from './forge.js';
import { GLOW, tone } from '../kit.js';

const CL = [0.95, 0, 0.14, 2], HID = [0.85, 0, 0.14, 2], FUR = [1, 0, 0.14, 2], PL = [0.6, 0.3, 0.1, 2], LEG = [0.95, 0, 0.22, 2];
const SIDES = [-1, 1], STEEL_C = 0x6a6e76, BONE = 0xb7a98a, FLAME = 0xffa434;

/* cloth, trim, leather, hat, what is worn on the body */
const TRADES = {
  woodcutting: { cloth: 0x4a5a30, trim: 0x8a5a2a, lea: 0x4a3018, hat: 'hood', wear: ['fur', 'strap', 'axeloop'] },
  mining: { cloth: 0x6a5a4a, trim: 0xc8922e, lea: 0x3a2a1c, hat: 'candle', wear: ['braces', 'coil'] },
  fishing: { cloth: 0x2e5458, trim: 0x9ab0a0, lea: 0x263a3a, hat: 'brim', wear: ['coat', 'net'] },
  farming: { cloth: 0x8a7038, trim: 0x4a6a30, lea: 0x5a4020, hat: 'straw', wear: ['apron', 'sack'] },
  herblore: { cloth: 0x2e4a34, trim: 0x8a5a8a, lea: 0x3a2c22, hat: 'point', wear: ['coat', 'bunches'] },
  cooking: { cloth: 0xb8ac94, trim: 0x8a2a20, lea: 0x5a3a2a, hat: 'coif', wear: ['apron', 'cloth'] },
  firemaking: { cloth: 0x5a241a, trim: 0xe0701c, lea: 0x2a1a14, hat: 'hood', wear: ['strap', 'embers'] },
  smithing: { cloth: 0x3a3634, trim: 0xd86a1c, lea: 0x5a3418, hat: 'visor', wear: ['apron', 'braces', 'tongs'] },
  fletching: { cloth: 0x54603a, trim: 0xc8b888, lea: 0x4a3420, hat: 'cap', wear: ['feathers', 'strap'] },
  crafting: { cloth: 0x4a2e52, trim: 0xc0a860, lea: 0x3a2630, hat: 'cap', wear: ['apron', 'spools'] },
  wardenry: { cloth: 0x26262c, trim: 0x9a2a22, lea: 0x1c1814, hat: 'brim', wear: ['coat', 'strap', 'badge'] },
  taming: { cloth: 0x6a4a2a, trim: 0xc4b48e, lea: 0x3e2a18, hat: 'ears', wear: ['fur', 'cord'] },
  riding: { cloth: 0x4a2a26, trim: 0x8a8f98, lea: 0x2a1c14, hat: 'brim', wear: ['coat', 'braces'] },
  companion: { cloth: 0x3a5060, trim: 0xd0a050, lea: 0x443020, hat: 'hood', wear: ['sack', 'cord', 'badge'] },
};
const trade = (w) => TRADES[w.kind] ?? TRADES.woodcutting;

export function under(w, part) {
  const t = trade(w);
  return { col: part === 'leg' ? tone(t.cloth, 0.55) : t.cloth, surf: part === 'leg' ? LEG : CL };
}
export const handTone = (g) => tone(trade(g).lea, 1.5);

const over = (x, y, g) => { const [rx, rz, z] = x.girth(x.tbl, y); return [y, rx + g, rz + g, z]; };
const chest = (x, y, g, u = 0) => [u, y, x.front(x.tbl, y, g) - Math.abs(u) * 0.22];
const strip = (P, pts, col, surf = HID, th = 0.01) => P.tube(pts.map(([a, b, c, wd]) => [a, b, c, wd, th]), 4, col, surf);

/* ---------- heads ---------- */
const hood = (P, x, col, trim) => {
  x.shell(P, x.edge(-0.01, 0.1, 0.02), 0.04, col, CL, { top: 0.33, n: 12 });
  x.shell(P, x.edge(-0.01, 0.1, 0.02), 0.046, trim, CL, { top: 0.04, n: 12 });
};
const brim = (P, H, y, r, col, edge) => {
  P.tube([[0, H + y, -0.006, r], [0, H + y + 0.022, -0.006, 0.11]], 12, col, HID);
  P.tube([[0, H + y - 0.004, -0.006, r + 0.006], [0, H + y + 0.008, -0.006, r - 0.008]], 12, edge, HID, { capA: false, capB: false });
  P.tube([[0, H + y + 0.02, -0.006, 0.112], [0, H + y + 0.11, -0.012, 0.096], [0, H + y + 0.13, -0.014, 0.05]], 10, col, HID);
  P.tube([[0, H + y + 0.025, -0.006, 0.116], [0, H + y + 0.055, -0.008, 0.112]], 10, edge, HID, { capA: false, capB: false });
};
const HATS = {
  hood: (P, t, H, x) => hood(P, x, t.cloth, t.trim),
  point: (P, t, H, x) => { hood(P, x, t.cloth, t.trim); P.tube([[0, H + 0.27, -0.03, 0.08], [-0.01, H + 0.36, -0.1, 0.045], [-0.02, H + 0.36, -0.2, 0.008]], 8, t.cloth, CL); },
  ears: (P, t, H, x) => { hood(P, x, t.cloth, t.trim); for (const s of SIDES) { P.spike([s * 0.09, H + 0.27, -0.01], [s * 0.15, H + 0.39, -0.02], 0.05, t.cloth, FUR); P.spike([s * 0.095, H + 0.28, 0.01], [s * 0.135, H + 0.36, 0], 0.024, t.trim, FUR); } },
  candle: (P, t, H, x) => {
    x.shell(P, x.edge(0.17, 0.12, 0.08), 0.03, t.lea, HID, { top: 0.31, n: 12 });
    band(P, H + 0.2, 0.03, 0.128, 0.132, t.trim, { z: -0.006, surf: PL, sides: 10 });
    P.tube([[0, H + 0.24, 0.135, 0.022], [0, H + 0.31, 0.135, 0.02]], 7, BONE, CL);
    P.lump([0, H + 0.345, 0.135], 0.022, 0.04, 0.022, FLAME, GLOW(2), 0.15, 4, 1);
  },
  brim: (P, t, H) => brim(P, H, 0.215, 0.215, t.lea, t.trim),
  straw: (P, t, H) => { brim(P, H, 0.215, 0.26, t.cloth, t.trim); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; P.spike([Math.sin(a) * 0.24, H + 0.218, Math.cos(a) * 0.24], [Math.sin(a) * 0.3, H + 0.2, Math.cos(a) * 0.3], 0.012, t.cloth, CL); } },
  coif: (P, t, H, x) => {
    x.shell(P, x.edge(0.14, 0.04, 0.02), 0.026, t.cloth, CL, { top: 0.31, n: 12 });
    P.tube([[0, H + 0.24, -0.01, 0.11], [0, H + 0.34, -0.03, 0.145], [0, H + 0.39, -0.035, 0.09]], 10, t.cloth, CL);
    band(P, H + 0.235, 0.028, 0.118, 0.122, t.trim, { z: -0.008, surf: CL, sides: 10 });
  },
  cap: (P, t, H, x) => {
    x.shell(P, x.edge(0.18, 0.12, 0.08), 0.028, t.cloth, CL, { top: 0.31, n: 12 });
    band(P, H + 0.2, 0.026, 0.127, 0.131, t.lea, { z: -0.006, surf: HID, sides: 10 });
    strip(P, [[0.1, H + 0.22, 0.03, 0.012], [0.17, H + 0.33, -0.05, 0.028], [0.2, H + 0.43, -0.13, 0.004]], t.trim, CL);
  },
  visor: (P, t, H, x) => {
    x.shell(P, x.edge(0.17, 0.08, 0.04), 0.03, t.lea, HID, { top: 0.31, n: 12 });
    bevel(P, [[-0.11, -0.035], [0.11, -0.035], [0.095, 0.045], [-0.095, 0.045]], faceZ(0, H + 0.245, 0.145, 0.35), 0.014, { face: STEEL_C, edge: tone(STEEL_C, 1.4), surf: PL, edgeSurf: PL });
    P.box(0.13, 0.014, 0.01, [0, H + 0.238, 0.166], FLAME, GLOW(1.2));
  },
};
export function head(P, w, x) { const t = trade(w); HATS[t.hat](P, t, x.H, x); }

/* ---------- body ---------- */
const WORN = {
  apron: (P, t, x) => {
    const at = (u, v, w) => [u, v, x.front(x.tbl, Math.max(v, 0.99), 0.04) + (v < 0.99 ? (0.99 - v) * 0.12 : 0) + w];
    const col = t.hat === 'coif' ? tone(t.cloth, 0.8) : t.lea;
    bevel(P, [[-0.085, 1.36], [0.085, 1.36], [0.13, 1.0], [0.15, 0.66], [-0.15, 0.66], [-0.13, 1.0]], at, 0.008, { face: col, edge: tone(col, 0.7), surf: HID, edgeSurf: HID, centre: [0, 1.02] });
    for (const s of SIDES) strip(P, [[...chest(x, 1.36, 0.04, s * 0.075), 0.012], [s * 0.08, 1.52, 0.02, 0.012]], col);
  },
  coat: (P, t, x) => { // long skirts of the coat, open at the front
    const [, rx, rz] = over(x, 0.99, 0.03);
    for (const s of SIDES) strip(P, [[s * rx * 0.7, 0.99, rz * 0.6, 0.07], [s * (rx + 0.035), 0.78, rz * 0.6, 0.09], [s * (rx + 0.055), 0.56, rz * 0.55, 0.095]], t.cloth, CL, 0.016);
    strip(P, [[0, 0.99, -rz - 0.01, 0.15], [0, 0.74, -rz - 0.05, 0.18], [0, 0.52, -rz - 0.07, 0.2]], tone(t.cloth, 0.85), CL, 0.016);
    for (const s of SIDES) strip(P, [[...chest(x, 1.5, 0.036, s * 0.04), 0.02], [...chest(x, 1.38, 0.042, s * 0.1), 0.028], [...chest(x, 1.22, 0.038, s * 0.02), 0.01]], t.trim, CL);
    for (const y of [1.14, 1.07]) P.lump(chest(x, y, 0.045), 0.014, 0.014, 0.01, t.trim, PL, 0, 2);
  },
  fur: (P, t, x) => { for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; P.lump([Math.sin(a) * 0.17, 1.47 - Math.abs(Math.sin(a)) * 0.02, Math.cos(a) * 0.11], 0.055, 0.042, 0.048, tone(t.trim, i % 2 ? 0.9 : 0.7), FUR, 0.45, i + 3); } },
  strap: (P, t, x) => {
    strip(P, [[...chest(x, 1.47, 0.036, 0.13), 0.026], [...chest(x, 1.25, 0.048), 0.026], [...chest(x, 1.03, 0.046, -0.13), 0.026]], tone(t.lea, 1.3));
    P.lump(chest(x, 1.25, 0.06), 0.028, 0.034, 0.012, STEEL_C, PL, 0, 5);
  },
  braces: (P, t, x) => { for (const s of SIDES) strip(P, [[s * 0.1, 1.5, 0.05, 0.02], [...chest(x, 1.3, 0.044, s * 0.085), 0.02], [...chest(x, 1.01, 0.046, s * 0.07), 0.02]], tone(t.lea, 1.35)); },
  axeloop: (P, t, x) => { const [, rx] = over(x, 0.99, 0.03); P.tube([[rx + 0.02, 1.02, 0, 0.018], [rx + 0.05, 0.72, 0.03, 0.015]], 6, 0x5a3a24, HID); bevel(P, [[-0.01, -0.06], [0.08, -0.08], [0.085, 0.045], [-0.01, 0.03]], faceX(rx + 0.035, 1.01, 0, 1), 0.02, { face: STEEL_C, surf: PL }); },
  coil: (P, t, x) => { const [, rx] = over(x, 0.99, 0.03); for (const r of [0.085, 0.065]) P.tube(Array.from({ length: 11 }, (_, i) => { const a = i / 10 * Math.PI * 2; return [-rx - 0.025, 0.9 + Math.sin(a) * r, Math.cos(a) * r, 0.015]; }), 5, 0xa08a58, CL); },
  net: (P, t, x) => { for (let i = 0; i < 4; i++) { strip(P, [[...chest(x, 1.45, 0.05, -0.12 + i * 0.06), 0.005], [...chest(x, 1.15, 0.052, -0.02 + i * 0.05), 0.005]], t.trim, CL, 0.004); strip(P, [[...chest(x, 1.45, 0.052, 0.02 + i * 0.04), 0.005], [...chest(x, 1.15, 0.054, -0.11 + i * 0.05), 0.005]], t.trim, CL, 0.004); } for (const s of SIDES) P.lump(chest(x, 1.14, 0.06, s * 0.09), 0.024, 0.03, 0.02, BONE, CL, 0.1, 6); },
  sack: (P, t, x) => { const [, rx, , z] = over(x, 0.99, 0.03); for (const s of SIDES) { P.lump([s * (rx + 0.055), 0.93, z + 0.04], 0.065, 0.085, 0.075, tone(t.lea, 1.4), CL, 0.2, s + 8); band(P, 0.995, 0.02, 0.035, 0.04, t.trim, { x: s * (rx + 0.055), z: z + 0.04, sides: 7 }); } },
  bunches: (P, t, x) => { for (const [u, col] of [[-0.11, 0x6a8a3a], [-0.03, 0x8a5a8a], [0.07, 0x8a8a3a]]) { const at = chest(x, 1.0, 0.06, u); P.tube([[...at, 0.008], [at[0], 0.9, at[2] + 0.02, 0.006]], 4, 0x8a7a50, CL); P.lump([at[0], 0.86, at[2] + 0.025], 0.035, 0.055, 0.03, col, CL, 0.4, u * 90 + 11); } },
  cloth: (P, t, x) => { const at = chest(x, 0.99, 0.06, 0.12); strip(P, [[at[0], 1.0, at[2], 0.04], [at[0] + 0.02, 0.82, at[2] + 0.04, 0.055]], t.trim, CL); },
  embers: (P, t, x) => { for (const [u, y] of [[-0.09, 1.36], [0.07, 1.18], [-0.03, 1.08], [0.1, 1.33], [0.0, 1.27]]) P.lump(chest(x, y, 0.042, u), 0.014, 0.014, 0.008, FLAME, GLOW(1.6), 0.2, y * 40); },
  tongs: (P, t, x) => { const [, rx] = over(x, 0.99, 0.03); for (const d of SIDES) P.tube([[-rx - 0.03, 1.02, d * 0.01, 0.01], [-rx - 0.045, 0.82, d * 0.03, 0.009], [-rx - 0.04, 0.74, d * 0.008, 0.007]], 5, STEEL_C, PL); },
  feathers: (P, t, x) => { for (const s of SIDES) for (let i = 0; i < 4; i++) strip(P, [[s * 0.14, 1.49, -0.02 - i * 0.015, 0.014], [s * (0.23 + i * 0.012), 1.43 - i * 0.022, -0.05 - i * 0.02, 0.028], [s * (0.27 + i * 0.012), 1.34 - i * 0.03, -0.08 - i * 0.02, 0.003]], i % 2 ? t.trim : 0x6a4a2a, CL); },
  spools: (P, t, x) => { for (const [u, col] of [[-0.09, 0x8a2a22], [0.0, 0x2e5a6a], [0.09, 0xc0a860]]) { const [a, b, c] = chest(x, 0.99, 0.065, u); P.tube([[a, b - 0.035, c, 0.024], [a, b + 0.035, c, 0.024]], 8, col, CL); P.tube([[a, b + 0.035, c, 0.032], [a, b + 0.047, c, 0.032]], 8, 0x5a3a24, HID); } },
  cord: (P, t, x) => { strip(P, [[-0.1, 1.5, 0.06, 0.008], [...chest(x, 1.3, 0.05), 0.008], [0.1, 1.5, 0.06, 0.008]], t.trim, CL); const [a, b, c] = chest(x, 1.27, 0.06); P.tube([[a - 0.04, b, c, 0.014], [a + 0.04, b - 0.012, c, 0.01]], 6, BONE, HID); },
  badge: (P, t, x) => bevel(P, ngon(6, 0.042, 0.048), faceZ(-0.08, 1.34, x.front(x.tbl, 1.34, 0.046) - 0.02), 0.012, { face: t.trim, edge: tone(t.trim, 1.4), surf: PL, edgeSurf: PL }),
};
export function body(P, w, x) {
  const t = trade(w);
  loft(P, [1.0, 1.12, 1.25, 1.38, 1.47].map((y) => over(x, y, 0.026)).concat([[1.53, 0.08, 0.076, -0.004]]), t.cloth, CL, 10);
  const [, rx, rz, z] = over(x, 1.0, 0.03);
  loft(P, [[0.965, rx + 0.004, rz + 0.004, z], [1.015, rx, rz, z]], t.lea, HID, 10);
  if (!t.wear.includes('coat')) loft(P, [[0.84, rx + 0.03, rz + 0.032, z], [0.97, rx, rz, z]], tone(t.cloth, 0.88), CL, 10);
  for (const k of t.wear) WORN[k](P, t, x);
}
export function hips() {}
export function arm(U, F, w, s, ax, x) {
  const t = trade(w), Y = x.SHOULDER_Y, E = Y - x.ELBOW, k = x.female ? 0.88 : 1;
  loft(U, [[Y - 0.16, 0.069 * k, 0.072 * k, 0, ax], [Y - 0.01, 0.078 * k, 0.082 * k, 0, ax], [Y + 0.04, 0.045 * k, 0.05 * k, 0, ax - s * 0.01]], t.cloth, CL, OCT);
  loft(F, [[E - 0.09, 0.058 * k, 0.058 * k, 0, ax], [E - 0.04, 0.062 * k, 0.062 * k, 0, ax]], t.trim, CL, OCT);
}

/* ---------- hands and feet ---------- */
export function hands(F, g, s, ax, x) {
  const t = trade(g), E = x.SHOULDER_Y - x.ELBOW, k = x.female ? 0.9 : 1;
  loft(F, [[E - 0.232, 0.04 * k, 0.04 * k, 0.004, ax], [E - 0.12, 0.062 * k, 0.062 * k, 0, ax]], tone(t.lea, 1.25), HID);
  loft(F, [[E - 0.135, 0.068 * k, 0.068 * k, 0, ax], [E - 0.11, 0.066 * k, 0.066 * k, 0, ax]], t.trim, HID);
}
export function feet(S, F, s, x, k) {
  S.mud = 0.45;
  const t = trade(F), K = x.HIP_Y - x.KNEE, cx = s * 0.095, floor = K - 0.48, high = F.kind === 'fishing' ? 0.04 : 0.2;
  S.tube([[cx, K - high, -0.002, 0.066 * k], [cx, K - 0.34, 0, 0.055 * k], [cx, K - 0.43, 0, 0.058 * k]], OCT, tone(t.lea, 1.15), HID);
  loft(S, [[K - high - 0.03, 0.075 * k, 0.078 * k, -0.002, cx], [K - high + 0.02, 0.082 * k, 0.084 * k, -0.002, cx]], t.trim, CL);
  S.box(0.108 * k, 0.062, 0.2, [cx, K - 0.44, 0.038], tone(t.lea, 1.15), HID, null, 0.86, 0.8);
  S.box(0.116 * k, 0.022, 0.216, [cx, floor + 0.011, 0.038], 0x120e0c, HID);
}
