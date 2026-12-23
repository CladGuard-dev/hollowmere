// The four whips. Each is a handle (one static geometry, held like any weapon) and a lash: one more geometry
// whose vertices are laid along a curve every frame, so a lash of seventeen segments is still a single draw call.
// This file is their shapes; how they hang, move and strike is whippose.js.
// A handle stands along +y with the grip at the hand (y = 0); its guard is wide along z, thin along x.
// A lash segment is authored once with its length along +y, its wide side along z and its thickness along x.
import { pack, modelMat, tone, GLOW } from '../kit.js';

export const WHIP_KINDS = ['bonespine', 'blightthorn', 'riftfang', 'stormrune'];
/** Segments in a lash, their length, and where on the handle the first one starts. */
export const SEGMENTS = 17, SEG = 0.095, TOP = 0.17;
export const LENGTH = SEGMENTS * SEG;

const LEATHER = [0.85, 0, 0.05], WOOD = [0.9, 0, 0.05], BONE_S = [0.7, 0, 0.1], VINE = [0.75, 0, 0.14], METAL = [0.45, 0.6, 0.05], GOLD = [0.4, 0.75, 0.16], STONE = [0.7, 0.2, 0.06], WET = [0.25, 0.1, 0.5];
const BONE = 0xab9b7a, BONE_D = 0x786850, SINEW = 0x8a1c16, SINEW_L = 0xa82a20, SINEW_D = 0x4a0e0e, HIDE_D = 0x2c1b12;
const VINE_G = 0x35502a, VINE_P = 0x3b2340, THORN = 0x6a3c60, SAP = 0x8fb04a, BARK = 0x4a3220, BARK_D = 0x2c1d12;
const IRON = 0x23262f, IRON_L = 0x3a404c, TEAL = 0x2fd6cc, TEAL_D = 0x14807c;
const BLACK = 0x15131a, GILT = 0xb58a32, GILT_D = 0x7c5a1e, SLATE = 0x2c2f36, SLATE_L = 0x444953, BOLT = 0x3fe6e0;

const TAU = Math.PI * 2;
const ringAt = (cx, y, cz, r, n, turn = 0) => Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * TAU; return [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]; });
const band = (P, y, h, r, col, surf, n = 6) => P.skin([ringAt(0, y - h / 2, 0, r, n), ringAt(0, y + h / 2, 0, r, n)], col, surf);
const rod = (P, stops, col, surf, n = 6, caps = true) => P.skin(stops.map(([y, r]) => ringAt(0, y, 0, r, n)), col, surf, { capA: caps, capB: caps });
/** A tapered spike from a, through bend b, to the point c. */
const claw = (P, a, b, c, r, col, surf, n = 3, caps = false) => { P.tube([[...a, r], [...b, r * 0.6], [...c, 0.002]], n, col, surf, { capA: caps, capB: false }); };
/** Cords wound round the y axis from angle `start`: each turns `turn` radians between y0 and y1. */
function cords(P, n, y0, y1, out, r, turn, cols, surf, steps = 2, sides = 3, start = 0) {
  for (let k = 0; k < n; k++) {
    const rings = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, a = start + (k / n) * TAU + t * turn;
      rings.push(ringAt(Math.cos(a) * out, y0 + (y1 - y0) * t, Math.sin(a) * out, r, sides, a));
    }
    P.skin(rings, cols[k % cols.length], surf, { capA: false, capB: false });
  }
}
/** A flat plate of outline [[z, y]] with thickness along x, fanned from (z0, y0); `bevel` thins its edge. */
function slab(P, pts, th, face, edge, surf, z0 = 0, y0 = 0, bevel = 0.45) {
  const n = pts.length;
  for (const s of [-1, 1]) {
    const inner = pts.map(([z, y]) => [s * th, y0 + (y - y0) * (1 - bevel * 0.5), z0 + (z - z0) * (1 - bevel)]);
    const rim = pts.map(([z, y]) => [s * th * 0.25, y, z]);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      P.tri([s * th, y0, z0], inner[i], inner[j], face, surf, [0, y0, z0]);
      P.quad(inner[i], rim[i], rim[j], inner[j], edge, surf, [0, y0, z0]);
    }
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = pts[i], b = pts[j];
    P.quad([-th * 0.25, a[1], a[0]], [th * 0.25, a[1], a[0]], [th * 0.25, b[1], b[0]], [-th * 0.25, b[1], b[0]], edge, surf, [0, y0, z0]);
  }
}
/** Strokes [[z, y, z, y]] lying just proud of both faces of a slab: a lit rune. */
function rune(P, strokes, x, w, col, k) {
  for (const s of [-1, 1]) for (const [az, ay, bz, by] of strokes) {
    const dz = bz - az, dy = by - ay, l = Math.hypot(dz, dy) || 1, oz = (-dy / l) * w, oy = (dz / l) * w;
    P.quad([s * x, ay + oy, az + oz], [s * x, by + oy, bz + oz], [s * x, by - oy, bz - oz], [s * x, ay - oy, az - oz], col, GLOW(k));
  }
}
/** An eight-faced crystal standing from y0 to y1, widest at `mid`. */
function crystal(P, y0, mid, y1, rx, rz, col, k, cx = 0, cz = 0) {
  const e = [[cx + rx, mid, cz], [cx, mid, cz + rz], [cx - rx, mid, cz], [cx, mid, cz - rz]];
  for (let i = 0; i < 4; i++) {
    const a = e[i], b = e[(i + 1) % 4], c = i % 2 ? tone(col, 0.7) : col;
    P.tri([cx, y1, cz], a, b, c, GLOW(k), [cx, mid, cz]);
    P.tri([cx, y0, cz], b, a, c, GLOW(k * 0.8), [cx, mid, cz]);
  }
}

/* ---------- handles ---------- */
const HANDLE = {
  bonespine(P) { // dark leather bound crosswise, a bone knuckle below, a spurred vertebra at the mouth
    rod(P, [[-0.115, 0.021], [-0.05, 0.026], [0.02, 0.022], [0.11, 0.025]], HIDE_D, LEATHER, 7);
    for (const s of [1, -1]) {
      const pts = [];
      for (let i = 0; i <= 10; i++) { const y = -0.105 + i * 0.02, a = s * i * 1.35; pts.push([Math.cos(a) * 0.027, y, Math.sin(a) * 0.027, 0.0055]); }
      P.tube(pts, 3, SINEW_D, LEATHER);
    }
    band(P, -0.118, 0.022, 0.03, BONE_D, BONE_S, 7);
    P.lump([0.0, -0.15, 0.022], 0.025, 0.03, 0.025, BONE, BONE_S, 0.12, 2);
    P.lump([0.0, -0.16, -0.022], 0.024, 0.028, 0.024, BONE, BONE_S, 0.12, 5);
    rod(P, [[0.105, 0.03], [0.135, 0.046], [0.175, 0.03]], BONE, BONE_S, 6);
    for (const s of [-1, 1]) {
      claw(P, [0, 0.13, s * 0.035], [0, 0.135, s * 0.085], [0, 0.19, s * 0.11], 0.02, BONE, BONE_S);
      claw(P, [s * 0.035, 0.13, 0], [s * 0.065, 0.11, 0], [s * 0.07, 0.07, 0], 0.014, BONE_D, BONE_S);
    }
    P.lump([0.034, 0.138, 0], 0.012, 0.018, 0.014, SINEW, [0.5, 0, 0.3], 0, 1);
  },
  blightthorn(P) { // a knotted stick bound in creeper
    P.tube([[0.004, -0.15, 0, 0.032], [0.002, -0.11, 0.004, 0.025], [-0.006, -0.03, 0, 0.023], [0.008, 0.05, -0.004, 0.028], [-0.002, 0.12, 0, 0.024], [0, 0.175, 0, 0.033]], 6, BARK, WOOD);
    P.lump([0.014, -0.146, 0.006], 0.026, 0.02, 0.026, BARK_D, WOOD, 0.4, 3);
    P.lump([-0.012, 0.06, 0.016], 0.018, 0.028, 0.018, BARK_D, WOOD, 0.4, 7);
    claw(P, [0, 0.1, -0.02], [0, 0.13, -0.065], [0, 0.175, -0.082], 0.016, BARK, WOOD, 5);
    claw(P, [0, -0.11, 0.02], [0, -0.135, 0.05], [0, -0.17, 0.052], 0.012, BARK_D, WOOD);
    const pts = [];
    for (let i = 0; i <= 14; i++) { const y = -0.09 + i * 0.019, a = i * 0.95; pts.push([Math.cos(a) * 0.031, y, Math.sin(a) * 0.031, 0.0075]); }
    P.tube(pts, 4, VINE_G, VINE);
    for (const [y, a] of [[-0.05, 1.2], [0.04, 3.9], [0.12, 0.3], [0.14, 2.8]]) claw(P, [Math.cos(a) * 0.03, y, Math.sin(a) * 0.03], [Math.cos(a) * 0.05, y + 0.008, Math.sin(a) * 0.05], [Math.cos(a) * 0.066, y + 0.026, Math.sin(a) * 0.066], 0.009, THORN, VINE);
    cords(P, 2, 0.13, 0.19, 0.022, 0.014, 2.2, [VINE_G, VINE_P], VINE);
  },
  riftfang(P) { // a dark rune-cut hilt, pointed quillons, teal stone in the guard and in the pommel
    rod(P, [[-0.12, 0.024], [-0.03, 0.02], [0.085, 0.025]], IRON, METAL, 6);
    for (const s of [-1, 1]) rune(P, [[-0.006, -0.09, 0.008, -0.06], [0.008, -0.06, -0.008, -0.03], [-0.008, -0.03, 0.006, 0.005], [0.006, 0.005, -0.003, 0.04]].map((q) => q.map((v, i) => (i % 2 ? v : v * s))), 0.0255, 0.0045, TEAL, 2.2);
    for (const y of [-0.122, 0.066]) band(P, y, 0.02, 0.031, IRON_L, METAL);
    crystal(P, -0.235, -0.165, -0.125, 0.03, 0.03, TEAL, 1.6);
    for (const s of [-1, 1]) claw(P, [0, -0.125, s * 0.026], [0, -0.155, s * 0.046], [0, -0.195, s * 0.028], 0.011, IRON_L, METAL);
    slab(P, [[-0.05, 0.09], [-0.135, 0.08], [-0.155, 0.04], [-0.095, 0.078], [-0.03, 0.055], [0.03, 0.055], [0.095, 0.078], [0.155, 0.04], [0.135, 0.08], [0.05, 0.09], [0.075, 0.15], [0.02, 0.12], [-0.02, 0.12], [-0.075, 0.15]], 0.024, IRON, IRON_L, METAL, 0, 0.09);
    slab(P, [[-0.028, 0.095], [0, 0.063], [0.028, 0.095], [0, 0.127]], 0.034, TEAL, TEAL_D, GLOW(1.7), 0, 0.095, 0.55);
    rod(P, [[0.11, 0.028], [0.175, 0.02]], IRON, METAL, 6);
    band(P, 0.15, 0.018, 0.027, TEAL_D, GLOW(1.5));
  },
  stormrune(P) { // black leather set with gold, a broad gilt cross, a crowned pommel
    rod(P, [[-0.135, 0.022], [-0.04, 0.026], [0.055, 0.022]], BLACK, LEATHER, 8);
    for (const y of [-0.098, -0.048, 0.002]) for (const s of [-1, 1]) {
      const d = 0.023, x = s * 0.0268;
      P.quad([x, y - d, 0], [x, y, d * 0.6], [x, y + d, 0], [x, y, -d * 0.6], GILT, GOLD, [0, y, 0]);
      P.quad([x * 1.012, y - d * 0.5, 0], [x * 1.012, y, d * 0.28], [x * 1.012, y + d * 0.5, 0], [x * 1.012, y, -d * 0.28], BLACK, LEATHER, [0, y, 0]);
      P.quad([0, y - d, x], [d * 0.6, y, x], [0, y + d, x], [-d * 0.6, y, x], GILT_D, GOLD, [0, y, 0]);
    }
    for (const y of [-0.136, 0.052]) band(P, y, 0.024, 0.031, GILT, GOLD, 8);
    rod(P, [[-0.175, 0.02], [-0.15, 0.033]], GILT_D, GOLD, 8);
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) claw(P, [x * 0.022, -0.165, z * 0.022], [x * 0.044, -0.2, z * 0.044], [x * 0.03, -0.245, z * 0.03], 0.013, GILT, GOLD);
    crystal(P, -0.215, -0.185, -0.155, 0.014, 0.014, GILT_D, 0.2);
    for (const s of [-1, 1]) { // each arm sweeps out and flares into two hooked points
      slab(P, [[s * 0.03, 0.065], [s * 0.085, 0.078], [s * 0.14, 0.035], [s * 0.185, 0.03], [s * 0.162, 0.075], [s * 0.19, 0.155], [s * 0.14, 0.145], [s * 0.09, 0.122], [s * 0.03, 0.135]], 0.022, GILT, GILT_D, GOLD, s * 0.075, 0.1, 0.3);
      slab(P, [[s * 0.072, 0.1], [s * 0.1, 0.085], [s * 0.135, 0.103], [s * 0.1, 0.115]], 0.025, GILT_D, GILT, GOLD, s * 0.1, 0.1, 0.4);
    }
    slab(P, [[-0.052, 0.1], [0, 0.042], [0.052, 0.1], [0, 0.158]], 0.03, GILT, GILT_D, GOLD, 0, 0.1, 0.2);
    slab(P, [[-0.033, 0.1], [0, 0.064], [0.033, 0.1], [0, 0.136]], 0.042, TEAL, TEAL_D, GLOW(1.8), 0, 0.1, 0.55);
    for (const s of [-1, 1]) {
      claw(P, [0, 0.14, s * 0.034], [0, 0.185, s * 0.056], [0, 0.23, s * 0.042], 0.015, GILT, GOLD);
      claw(P, [s * 0.02, 0.14, 0], [s * 0.03, 0.175, 0], [s * 0.016, 0.2, 0], 0.01, GILT_D, GOLD);
    }
    rod(P, [[0.14, 0.022], [0.175, 0.014]], SLATE, STONE, 6);
  },
};

/* ---------- segments ---------- */
// S takes what stretches with the segment (y from 0 to 1), R what keeps its shape (y in units about the middle),
// D is small detail left out at a distance.
const RUNES = [
  [[0, -0.028, 0, 0.03], [0, 0.03, 0.02, 0.012], [0, 0.004, 0.02, -0.014]],
  [[-0.016, -0.026, -0.016, 0.028], [0.016, -0.026, 0.016, 0.028], [-0.016, 0.028, 0.016, -0.006]],
  [[0, -0.03, 0, 0.03], [-0.02, 0.006, 0, 0.03], [0.02, 0.006, 0, 0.03]],
  [[-0.018, -0.02, 0.018, 0.024], [0.018, -0.02, -0.018, 0.024], [0, -0.03, 0, -0.012]],
];
const VINE_TURN = 1.75;
const SEGMENT = {
  bonespine(S, R, D, i) { // three cords of red sinew threaded through every other vertebra's hooked spur
    cords(S, 3, 0, 1, 0.02, 0.0135, TAU / 3, [SINEW, SINEW_L, SINEW_D], [0.55, 0, 0.34], 2, 3, (i * TAU) / 3);
    if (i % 2) return;
    R.skin([ringAt(0, -0.032, 0, 0.032, 6, 0.5), ringAt(0, -0.004, 0, 0.026, 6, 0.5), ringAt(0, 0.034, 0, 0.042, 6, 0.5)], BONE, BONE_S);
    claw(R, [0, 0.0, 0.02], [0, 0.004, 0.082], [0, -0.058, 0.108], 0.024, BONE, BONE_S, 4);
    claw(D, [0, 0.014, -0.022], [0, 0.03, -0.052], [0, 0.022, -0.068], 0.014, BONE_D, BONE_S);
    for (const s of [-1, 1]) claw(D, [s * 0.02, 0.006, -0.006], [s * 0.052, 0.012, -0.014], [s * 0.06, -0.016, -0.026], 0.012, BONE_D, BONE_S);
  },
  blightthorn(S, R, D, i) { // two vines, one green and one bruised purple, wound together and thorned
    // each segment takes up the twist where the last one left it, so the two vines run unbroken to the tip
    cords(S, 2, 0, 1, 0.021, 0.024, VINE_TURN, [VINE_G, VINE_P], VINE, 3, 5, i * VINE_TURN);
    const a = i * 2.4; // a hooked thorn to a segment, working its way round
    const cx = Math.cos(a) * 0.6, cz = Math.sin(a), l = Math.hypot(cx, cz), x = cx / l, z = cz / l, long = i % 3 ? 0.066 : 0.084;
    claw(R, [x * 0.034, -0.006, z * 0.034], [x * long * 0.82, 0.002, z * long * 0.82], [x * long, 0.03, z * long], 0.0145, THORN, VINE, 4);
    const b = a + 2.6;
    claw(D, [Math.cos(b) * 0.032, 0.026, Math.sin(b) * 0.032], [Math.cos(b) * 0.048, 0.03, Math.sin(b) * 0.048], [Math.cos(b) * 0.058, 0.046, Math.sin(b) * 0.058], 0.009, tone(THORN, 0.8), VINE);
  },
  riftfang(S, R, D, i) { // links of lit chain between angular plates of dark iron
    if (i % 2 === 0) {
      slab(R, [[0, -0.056], [0.05, -0.028], [0.076, -0.05], [0.05, 0.01], [0.056, 0.036], [0, 0.056], [-0.038, 0.03], [-0.048, -0.02]], 0.02, IRON, IRON_L, METAL, 0.004, 0);
      rune(R, [[0, -0.026, 0.02, 0], [0.02, 0, 0, 0.026], [0, 0.026, -0.015, 0.004], [-0.015, 0.004, 0, -0.026]], 0.023, 0.0055, TEAL, 2.1);
      rod(S, [[0, 0.008], [1, 0.008]], TEAL_D, GLOW(1.4), 3, false);
      return;
    }
    for (const [j, y] of [-0.026, 0.026].entries()) {
      const at = (w, v) => (j ? [w, y + v, 0] : [0, y + v, w]), pts = [[0, -0.043], [0.036, -0.022], [0.036, 0.022], [0, 0.043], [-0.036, 0.022], [-0.036, -0.022]];
      pts.forEach((p, n) => { const q = pts[(n + 1) % 6]; R.tube([[...at(...p), 0.0105], [...at(...q), 0.0105]], 3, n % 2 ? TEAL : TEAL_D, GLOW(n % 2 ? 1.35 : 1.0), { capA: false, capB: false }); });
    }
  },
  stormrune(S, R, D, i) { // blocks of dark stone pointing at the tip, cut with runes, strung on light
    rod(S, [[0, 0.014], [1, 0.014]], TEAL, GLOW(2.0), 4, false);
    slab(R, [[0, -0.018], [0.062, -0.047], [0.062, 0.022], [0, 0.052], [-0.062, 0.022], [-0.062, -0.047]], 0.025, SLATE, SLATE_L, STONE, 0, 0.008, 0.3);
    rune(R, RUNES[i % 4].map(([a, b, c, d]) => [a, b * 0.72 + 0.008, c, d * 0.72 + 0.008]), 0.0275, 0.0056, TEAL, 2.4);
    for (const s of [-1, 1]) D.tube([[0, -0.052, s * 0.048, 0.004], [0, -0.024, 0, 0.007]], 3, TEAL, GLOW(1.8), { capA: false, capB: false });
  },
};
/* the business end, from y = 0 where the last segment stops */
const TIP = {
  bonespine(P) { // a barbed blade of bone, bound on with sinew
    band(P, 0.01, 0.03, 0.022, SINEW, [0.55, 0, 0.3]);
    slab(P, [[0.014, 0.02], [0.03, 0.08], [0.06, 0.07], [0.036, 0.13], [0.022, 0.175], [-0.03, 0.23], [-0.016, 0.15], [-0.03, 0.09], [-0.066, 0.06], [-0.022, 0.05], [-0.018, 0.02]], 0.016, BONE, BONE_D, BONE_S, 0, 0.09);
  },
  blightthorn(P) { // the vine forks
    P.tube([[0, 0, 0, 0.022], [0, 0.06, 0.02, 0.014], [0, 0.13, 0.062, 0.008], [0, 0.17, 0.056, 0.002]], 4, VINE_G, VINE);
    P.tube([[0, 0, 0, 0.018], [0, 0.055, -0.018, 0.012], [0, 0.105, -0.05, 0.007], [0, 0.14, -0.088, 0.002]], 4, VINE_P, VINE);
    claw(P, [0, 0.05, 0.016], [0, 0.055, 0.055], [0, 0.038, 0.072], 0.01, THORN, VINE);
    claw(P, [0, 0.07, -0.022], [0.035, 0.08, -0.035], [0.048, 0.072, -0.052], 0.008, THORN, VINE);
  },
  riftfang(P) { // a teal crystal spearhead in an iron collar
    rod(P, [[-0.01, 0.018], [0.045, 0.032]], IRON, METAL, 6);
    for (const s of [-1, 1]) claw(P, [0, 0.03, s * 0.025], [0, 0.04, s * 0.07], [0, -0.008, s * 0.092], 0.016, IRON_L, METAL);
    crystal(P, 0.035, 0.1, 0.27, 0.03, 0.064, TEAL, 1.9);
  },
  stormrune(P) { // an arrowhead: dark stone shoulders about a lit crystal
    rod(P, [[-0.01, 0.016], [0.035, 0.028]], GILT, GOLD, 6);
    for (const s of [-1, 1]) slab(P, [[s * 0.018, 0.03], [s * 0.082, 0.02], [s * 0.05, 0.1], [s * 0.008, 0.21], [s * 0.022, 0.1]], 0.016, SLATE, SLATE_L, STONE, s * 0.035, 0.08, 0.3);
    crystal(P, 0.025, 0.09, 0.29, 0.026, 0.036, TEAL, 2.4);
  },
};
const THICK = { bonespine: 1.08, blightthorn: 1.05, riftfang: 1.05, stormrune: 1.05 };

const STOUT = 1.22;
const handles = new Map(), parts = new Map();
/** The handle of whip `kind`, shared for good; userData.whip says which lash goes with it. */
export function whipGeo(kind) {
  if (!HANDLE[kind]) return null;
  if (!handles.has(kind)) {
    const P = pack([0, 0, 0], 0.08);
    HANDLE[kind](P);
    const g = P.build();
    // stouter than drawn, so that it shows round the fist at play distance
    const a = g.attributes.position.array;
    for (let i = 0; i < a.length; i += 3) { a[i] *= STOUT; a[i + 2] *= STOUT; }
    g.userData.whip = kind;
    handles.set(kind, g);
  }
  return handles.get(kind);
}

/** The template a lash is written from: flat arrays, core pieces first so that detail can be dropped. */
function template(kind) {
  if (parts.has(kind)) return parts.get(kind);
  const pos = [], col = [], srf = [], list = [];
  const take = (P, seg, stretch) => {
    if (P.empty) return;
    const g = P.build(), a = g.attributes.position.array, from = pos.length / 3;
    for (let i = 0; i < a.length; i += 3) pos.push(a[i], a[i + 1], a[i + 2]);
    col.push(...g.attributes.color.array);
    srf.push(...g.attributes.surf.array);
    g.dispose();
    list.push({ seg, stretch, from, to: pos.length / 3 });
  };
  const writer = () => pack([0, 0, 0], 0.08);
  const drawn = Array.from({ length: SEGMENTS }, (_, i) => {
    const three = [writer(), writer(), writer()];
    SEGMENT[kind](...three, i);
    return three;
  });
  drawn.forEach(([S, R], i) => { take(S, i, true); take(R, i, false); });
  const tip = writer();
  TIP[kind](tip);
  take(tip, SEGMENTS, false);
  const core = pos.length / 3;
  drawn.forEach(([, , D], i) => take(D, i, false));
  const t = { pos: Float32Array.from(pos), col: Float32Array.from(col), srf: Float32Array.from(srf), list, core, count: pos.length / 3 };
  parts.set(kind, t);
  return t;
}

// Stormrune's crawling arcs and Blightthorn's hanging sap are written into the same geometry, after the rest.
const ARCS = 4, ZIGS = 5, DRIPS = 5;
const EXTRA = { stormrune: ARCS * ZIGS * 6, blightthorn: DRIPS * 8, bonespine: 0, riftfang: 0 };
const EXTRA_COL = { stormrune: BOLT, blightthorn: SAP };

/** An empty lash of `kind`: its geometry has everything but positions, which `lay` writes. */
export function lashGeometry(kind) {
  const t = template(kind), extra = EXTRA[kind] * 3, n = t.count + extra;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), srf = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  col.set(t.col);
  srf.set(t.srf);
  if (extra) {
    const c = new THREE.Color(EXTRA_COL[kind]).convertSRGBToLinear(), s = kind === 'stormrune' ? GLOW(1.7) : [0.3, 0, 0.55];
    for (let i = t.count; i < n; i++) { col.set([c.r, c.g, c.b], i * 3); srf.set(s, i * 3); }
  }
  for (let i = 1; i < nor.length; i += 3) nor[i] = 1; // shading is flat; the shadow pass only needs a normal that is not nothing
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('surf', new THREE.Float32BufferAttribute(srf, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.userData = { core: t.core, full: n, kind };
  return g;
}

/* ---------- laying the lash along a curve ---------- */
const N1 = SEGMENTS + 1;
const F = new Float64Array(N1 * 10); // per node: along (3), thickness side u (3), wide side v (3), length
const fract = (v) => v - Math.floor(v);
const noise = (a, b) => fract(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);

/** A frame for each segment of the curve `p`, carried along it from (ux, uy, uz) so that nothing flips. */
function frames(p, ux, uy, uz) {
  let dx = 0, dy = -1, dz = 0;
  for (let i = 0; i <= SEGMENTS; i++) {
    let len = SEG;
    if (i < SEGMENTS) {
      const x = p[i * 3 + 3] - p[i * 3], y = p[i * 3 + 4] - p[i * 3 + 1], z = p[i * 3 + 5] - p[i * 3 + 2], l = Math.hypot(x, y, z);
      if (l > 1e-6) { dx = x / l; dy = y / l; dz = z / l; len = l; }
    }
    let k = ux * dx + uy * dy + uz * dz;
    let x = ux - dx * k, y = uy - dy * k, z = uz - dz * k, l = Math.hypot(x, y, z);
    if (l < 1e-4) { // the curve runs straight along the old side: take another
      x = dz; y = 0; z = -dx; l = Math.hypot(x, z);
      if (l < 1e-4) { x = 1; z = 0; l = 1; }
    }
    ux = x / l; uy = y / l; uz = z / l;
    F.set([dx, dy, dz, ux, uy, uz, uy * dz - uz * dy, uz * dx - ux * dz, ux * dy - uy * dx, len], i * 10);
  }
}

/**
 * Writes the lash whose nodes are `p` (18 of them, xyz) into `out`. `u` is the side its thickness starts
 * toward, `scale` widens it, `arcs` (0..1) and `seed` drive the lightning.
 */
export function lay(kind, out, p, u, scale = 1, arcs = 0, seed = 0, down = -1) {
  const t = template(kind), a = t.pos;
  frames(p, u[0], u[1], u[2]);
  for (const part of t.list) {
    const i = part.seg, n = Math.min(i, SEGMENTS) * 3, f = i * 10;
    const thick = THICK[kind] * scale * (i >= SEGMENTS ? 1 : 1.08 - 0.34 * (i / SEGMENTS));
    const len = i >= SEGMENTS ? 0 : F[f + 9];
    // ornaments follow the lash's own length when it is stretched or drawn up, but only so far
    const size = Math.min(1.25, Math.max(0.8, len / SEG)) * thick;
    for (let v = part.from * 3; v < part.to * 3; v += 3) {
      const x = a[v] * thick, z = a[v + 2] * thick, along = part.stretch ? a[v + 1] * len : len / 2 + a[v + 1] * (i >= SEGMENTS ? thick : size);
      out[v] = p[n] + F[f] * along + F[f + 3] * x + F[f + 6] * z;
      out[v + 1] = p[n + 1] + F[f + 1] * along + F[f + 4] * x + F[f + 7] * z;
      out[v + 2] = p[n + 2] + F[f + 2] * along + F[f + 5] * x + F[f + 8] * z;
    }
  }
  let w = t.count * 3;
  const put = (x, y, z) => { out[w++] = x; out[w++] = y; out[w++] = z; };
  if (kind === 'blightthorn') for (let d = 0; d < DRIPS; d++) { // beads of sap hanging under the vine, slowly swelling
    const i = 2 + d * 3, grow = 0.55 + 0.45 * fract(seed * 0.035 + d * 0.37), r = 0.011 * grow * scale;
    const x = p[i * 3], y = p[i * 3 + 1] + down * 0.028 * scale, z = p[i * 3 + 2], tail = down * 0.05 * grow * scale;
    const e = [[x + r, y + tail, z], [x, y + tail, z + r], [x - r, y + tail, z], [x, y + tail, z - r]];
    for (let q = 0; q < 4; q++) {
      const A = e[q], B = e[(q + 1) % 4];
      put(x, y, z); put(...A); put(...B);
      put(x, y + tail + down * r * 1.4, z); put(...B); put(...A);
    }
  }
  if (kind === 'stormrune') for (let arc = 0; arc < ARCS; arc++) { // jagged threads leaping from stone to stone
    const beat = Math.floor(seed + arc * 0.27), on = noise(beat, arc + 3) < arcs;
    const from = Math.floor(noise(beat, arc) * (SEGMENTS - 5)), span = 3 + Math.floor(noise(beat, arc + 9) * 3);
    let px = 0, py = 0, pz = 0;
    for (let j = 0; j <= ZIGS; j++) {
      const at = from + (span * j) / ZIGS, i = Math.floor(at), r = at - i, f = i * 10;
      const bow = Math.sin((j / ZIGS) * Math.PI) * 0.12 * scale, side = (noise(beat + j * 7, arc) - 0.5) * 2, lift = (noise(beat + j * 13, arc + 5) - 0.35) * 2;
      const x = p[i * 3] * (1 - r) + p[i * 3 + 3] * r + (F[f + 6] * side + F[f + 3] * lift) * bow;
      const y = p[i * 3 + 1] * (1 - r) + p[i * 3 + 4] * r + (F[f + 7] * side + F[f + 4] * lift) * bow;
      const z = p[i * 3 + 2] * (1 - r) + p[i * 3 + 5] * r + (F[f + 8] * side + F[f + 5] * lift) * bow;
      if (j) {
        const s = 0.0095 * scale;
        if (!on) for (let q = 0; q < 6; q++) put(px, py, pz);
        else {
          put(px + F[f + 3] * s, py + F[f + 4] * s, pz + F[f + 5] * s); put(px - F[f + 3] * s, py - F[f + 4] * s, pz - F[f + 5] * s); put(x, y, z);
          put(px + F[f + 6] * s, py + F[f + 7] * s, pz + F[f + 8] * s); put(px - F[f + 6] * s, py - F[f + 7] * s, pz - F[f + 8] * s); put(x, y, z);
        }
      }
      px = x; py = y; pz = z;
    }
  }
}

/**
 * A whip that is not in anyone's hand, for icons and the floor: a finished geometry of the handle and the lash
 * lying along `nodes`, all in the x-y plane, facing +z. `grip` is where the hand would be and `dir` which way
 * the handle runs from there.
 */
export function whipStill(kind, nodes, grip, dir, scale = 1) {
  const lash = lashGeometry(kind), pos = lash.attributes.position.array;
  lay(kind, pos, nodes, [0, 0, 1], scale, 0, 0);
  const h = whipGeo(kind), a = h.attributes.position.array, out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i += 3) {
    // handle: +y along dir, +z across it in the plane, +x toward the eye
    const x = a[i] * scale, y = a[i + 1] * scale, z = a[i + 2] * scale;
    out[i] = grip[0] + dir[0] * y - dir[1] * z;
    out[i + 1] = grip[1] + dir[1] * y + dir[0] * z;
    out[i + 2] = x;
  }
  // only the parts that have shape: a still whip carries no empty arcs
  const t = template(kind), n = (kind === 'blightthorn' ? lash.userData.full : t.count) * 3;
  const join = (first, second) => { const all = new Float32Array(first.length + n); all.set(first); all.set(second.subarray(0, n), first.length); return all; };
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(join(out, pos), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(join(h.attributes.color.array, lash.attributes.color.array), 3));
  g.setAttribute('surf', new THREE.Float32BufferAttribute(join(h.attributes.surf.array, lash.attributes.surf.array), 3));
  return g;
}

/* ---------- the components a whip is made from ---------- */
// Each is pieces of its own whip, so that the two are plainly kin: no handle, and laid out differently from the
// coiled whip so that the two cannot be taken for one another in a pack.
const PART = {
  bonespine: { // the spine on its own, wound flat on itself like a stored rope and seen from above
    nodes(i) { const a = i * 0.64, r = 0.2 - i * 0.0062, y = i * 0.0125, z = Math.sin(a) * r; return [Math.cos(a) * r, y * 0.6 - z * 0.8, y * 0.8 + z * 0.6]; },
    keep: (seg) => seg < SEGMENTS,
  },
  blightthorn: { // a cut length of the two vines in a tight S, forked at the end, drawn stout
    scale: 2.1,
    nodes(i) { const t = i / SEGMENTS, a = -0.42 + t * 0.84, b = Math.sin(t * TAU) * 0.27; return [(a - b) * 0.72, (a + b) * 0.72, 0]; },
    keep: () => true,
  },
  riftfang: { // the crystal spearhead, broken from its chain
    nodes(i) { return [i * SEG * 0.62, i * SEG * 0.78, 0]; },
    keep: (seg) => seg === SEGMENTS,
  },
  stormrune: { // six of the rune stones ringed about a lit crystal
    nodes(i) { const a = (i / 6) * TAU; return [Math.cos(a) * 0.118, Math.sin(a) * 0.118, 0]; },
    keep: (seg) => seg < 6,
    heart(P) { crystal(P, -0.085, 0, 0.085, 0.05, 0.05, TEAL, 2.4); },
  },
};

/** The component of whip `kind` as a finished geometry facing +z. */
export function partStill(kind) {
  const part = PART[kind], scale = part.scale ?? 1.2, t = template(kind), lash = lashGeometry(kind);
  const nodes = new Float64Array(N1 * 3);
  for (let i = 0; i < N1; i++) nodes.set(part.nodes(i), i * 3);
  lay(kind, lash.attributes.position.array, nodes, [0, 0, 1], scale, 0, 0);
  let heart = null;
  if (part.heart) { const P = pack([0, 0, 0], 0.08); part.heart(P); heart = P.build(); }
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'color', 'surf']) {
    const all = [];
    for (const p of t.list) if (part.keep(p.seg)) for (let v = p.from * 3; v < p.to * 3; v++) all.push(lash.attributes[name].array[v]);
    if (heart) for (const v of heart.attributes[name].array) all.push(v);
    g.setAttribute(name, new THREE.Float32BufferAttribute(Float32Array.from(all), 3));
  }
  lash.dispose();
  heart?.dispose();
  return g;
}
