// The three Relicblades and their parts. Like every weapon here: one geometry standing along +y with the
// grip at the hand (y = 0), the blade's width across x and its thickness along z.
import { pack, GLOW, PLATE, CLOTH, HORN } from '../kit.js';

/* face and edge of the blade, the line down it, guard, its shade, grip and binding, the god's light */
const GODS = {
  sun: { face: 0xc8962c, edge: 0xffe08a, vein: 0xff8a14, guard: 0xc08a20, shade: 0x8a5a12, grip: 0x4a2a14, wrap: 0xc8962c, light: 0xff9a1a },
  shadow: { face: 0x2c2238, edge: 0x6a5a86, vein: 0x9a3cff, guard: 0x141018, shade: 0x2a2234, grip: 0x3a1c58, wrap: 0x14101c, light: 0xb060ff },
  storm: { face: 0xb8c2cc, edge: 0xf0f6ff, vein: 0x2ad0ff, guard: 0x9aa6b4, shade: 0x5a6674, grip: 0x0e4a52, wrap: 0x9aa6b4, light: 0x6ae0ff },
};
const EDGE_S = [0.3, 0.55, 0, 1], FACE_S = [0.45, 0.5, 0, 2];

/** A blade from stations [height, left half-width, right half-width], with a ridge down each face. */
function blade(P, g, st, th = 0.02) {
  const ring = ([y, l, r], i) => {
    const t = th * (i === st.length - 1 ? 0.2 : 1);
    return [[-l, y, 0], [-l * 0.62, y, t * 0.8], [0, y, t], [r * 0.62, y, t * 0.8], [r, y, 0], [r * 0.62, y, -t * 0.8], [0, y, -t], [-l * 0.62, y, -t * 0.8]];
  };
  const R = st.map(ring);
  for (let i = 0; i < R.length - 1; i++) {
    const inside = [0, (st[i][0] + st[i + 1][0]) / 2, 0];
    for (let k = 0; k < 8; k++) {
      const j = (k + 1) % 8, lip = k === 0 || k === 3 || k === 4 || k === 7;
      P.quad(R[i][k], R[i][j], R[i + 1][j], R[i + 1][k], lip ? g.edge : g.face, lip ? EDGE_S : FACE_S, inside);
    }
  }
}
/** A thin lit line across [[x, y], …] on both faces of the blade. */
function vein(P, g, pts, r = 0.009, z = 0.024) {
  for (const s of [-1, 1]) for (let i = 0; i < pts.length - 1; i++) P.tube([[pts[i][0], pts[i][1], s * z, r], [pts[i + 1][0], pts[i + 1][1], s * z, r]], 4, g.vein, GLOW(2.2));
}
/** A flat shape of triangles from a centre, with a little thickness: guards and wings. */
function plate(P, centre, pts, th, col, srf = PLATE) {
  for (const s of [-1, 1]) for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    P.tri([centre[0], centre[1], s * th], [a[0], a[1], s * th * 0.4], [b[0], b[1], s * th * 0.4], col, srf, [centre[0], centre[1], 0]);
  }
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; P.quad([a[0], a[1], -th * 0.4], [b[0], b[1], -th * 0.4], [b[0], b[1], th * 0.4], [a[0], a[1], th * 0.4], col, srf, [centre[0], centre[1], 0]); }
}
const gem = (P, at, r, col, k = 2.4) => P.lump(at, r, r * 1.15, r * 0.8, col, GLOW(k), 0.04, 3, 1);

const HILT = {
  sun(P, g) {
    // sweeping golden wings, each feather longer than the last, under a ring of rays
    for (const s of [-1, 1]) {
      plate(P, [s * 0.1, 0.1], [[s * 0.03, 0.06], [s * 0.16, 0.05], [s * 0.3, 0.1], [s * 0.36, 0.22], [s * 0.25, 0.16], [s * 0.27, 0.25], [s * 0.17, 0.16], [s * 0.15, 0.24], [s * 0.08, 0.15], [s * 0.03, 0.14]], 0.028, g.guard);
      for (let i = 0; i < 3; i++) P.spike([s * (0.09 + i * 0.07), 0.055, 0], [s * (0.14 + i * 0.09), -0.02 - i * 0.008, 0], 0.016, g.shade, PLATE);
    }
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; P.spike([Math.cos(a) * 0.05, 0.1 + Math.sin(a) * 0.05, 0], [Math.cos(a) * 0.1, 0.1 + Math.sin(a) * 0.1, 0], 0.012, g.edge, PLATE); }
    gem(P, [0, 0.1, 0.035], 0.045, g.light); gem(P, [0, 0.1, -0.035], 0.045, g.light);
  },
  shadow(P, g) {
    // bat wings in black iron, the fingers ending in points
    for (const s of [-1, 1]) {
      plate(P, [s * 0.11, 0.09], [[s * 0.03, 0.05], [s * 0.2, 0.09], [s * 0.34, 0.24], [s * 0.3, 0.08], [s * 0.34, -0.02], [s * 0.22, 0.03], [s * 0.19, -0.07], [s * 0.11, 0.02], [s * 0.06, -0.02], [s * 0.03, 0.02]], 0.026, g.guard);
      P.tube([[s * 0.03, 0.08, 0, 0.026], [s * 0.2, 0.1, 0, 0.017], [s * 0.35, 0.27, 0, 0.003]], 5, g.shade, HORN);
    }
    gem(P, [0, 0.085, 0.035], 0.048, g.light, 2.8); gem(P, [0, 0.085, -0.035], 0.048, g.light, 2.8);
  },
  storm(P, g) {
    // silver feathered wings, layered, round an orb of weather
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const y = 0.11 - i * 0.028, out = 0.34 - i * 0.055;
      plate(P, [s * out * 0.5, y], [[s * 0.03, y - 0.018], [s * out * 0.65, y - 0.012], [s * out, y + 0.1 - i * 0.022], [s * out * 0.55, y + 0.03], [s * 0.03, y + 0.02]], 0.022 - i * 0.002, i % 2 ? g.shade : g.guard);
    }
    gem(P, [0, 0.09, 0.032], 0.05, g.light); gem(P, [0, 0.09, -0.032], 0.05, g.light);
    for (const s of [-1, 1]) P.tube([[-0.07, 0.06, s * 0.05, 0.006], [0, 0.155, s * 0.065, 0.007], [0.07, 0.11, s * 0.05, 0.003]], 4, 0xe0fbff, GLOW(2.6));
  },
};
function grip(P, god, g) {
  P.tube([[0, -0.27, 0, 0.022], [0, 0.07, 0, 0.022]], 7, g.grip, CLOTH);
  for (let i = 0; i < 6; i++) { const y = -0.24 + i * 0.05; P.tube([[0, y, 0, 0.027], [0, y + 0.012, 0, 0.027]], 7, g.wrap, PLATE); }
  P.tube([[0, -0.3, 0, 0.034], [0, -0.27, 0, 0.028]], 8, g.guard, PLATE);
  gem(P, [0, -0.335, 0], 0.036, g.light, 2);
  if (god === 'shadow') P.tube([[0, -0.34, 0, 0.022], [0.06, -0.39, 0, 0.014], [0.04, -0.45, 0, 0.002]], 5, g.shade, HORN);
}

const BLADES = {
  sun(P, g) {
    blade(P, g, [[0.12, 0.066, 0.066], [0.3, 0.056, 0.056], [0.55, 0.074, 0.074], [0.86, 0.09, 0.09], [1.02, 0.064, 0.064], [1.2, 0.003, 0.003]]);
    vein(P, g, [[0, 0.16], [0, 0.98]], 0.012);
    for (const [y, s] of [[0.38, 1], [0.5, -1], [0.66, 1], [0.78, -1]]) vein(P, g, [[0, y], [s * 0.045, y + 0.09]], 0.006);
    // tongues of gold flame off the edges
    for (const [y, s] of [[0.2, -1], [0.34, 1], [0.6, -1], [0.72, 1], [0.94, -1]]) P.spike([s * 0.07, y, 0], [s * 0.14, y + 0.13, 0], 0.014, g.light, GLOW(1.5));
  },
  shadow(P, g) {
    // hooked and barbed down one side
    blade(P, g, [[0.12, 0.062, 0.062], [0.34, 0.05, 0.072], [0.4, 0.054, 0.048], [0.64, 0.062, 0.084], [0.7, 0.062, 0.052], [0.94, 0.07, 0.092], [1.02, 0.078, 0.036], [1.22, -0.05, 0.062]]);
    for (const [y, s] of [[0.34, 1], [0.64, 1], [0.94, 1]]) P.spike([s * 0.07, y, 0], [s * 0.13, y - 0.07, 0], 0.016, g.edge, PLATE);
    vein(P, g, [[0, 0.17], [-0.012, 0.42], [0.014, 0.66], [-0.006, 0.9], [0.022, 1.04]], 0.008);
  },
  storm(P, g) {
    blade(P, g, [[0.12, 0.058, 0.058], [0.26, 0.046, 0.046], [0.7, 0.056, 0.056], [0.98, 0.068, 0.068], [1.24, 0.002, 0.002]], 0.018);
    vein(P, g, [[0, 0.16], [0.026, 0.33], [-0.022, 0.46], [0.028, 0.63], [-0.02, 0.78], [0.018, 0.94], [0, 1.1]], 0.009);
    for (const [x, y, dx] of [[0.028, 0.63, 1], [-0.02, 0.78, -1], [-0.022, 0.46, -1]]) vein(P, g, [[x, y], [x + dx * 0.05, y + 0.07]], 0.005);
  },
};

const cache = new Map();
/** piece: 'relicblade', 'hilt' (grip and guard without the blade) or 'core' (the god's heart). */
export function relicGeo(piece, god) {
  const key = `${god}:${piece}`;
  let geo = cache.get(key);
  if (geo) return geo;
  const g = GODS[god], P = pack([0, 0, 0], 0.08);
  if (piece === 'key') {
    // old brass: a ring bow, a long stem and two wards
    const brass = 0x9a7a34;
    P.tube(Array.from({ length: 11 }, (_, k) => { const a = k / 10 * Math.PI * 2; return [Math.cos(a) * 0.09, 0.16 + Math.sin(a) * 0.09, 0, 0.022]; }), 6, brass, PLATE, { capA: false, capB: false });
    P.tube([[0, 0.08, 0, 0.024], [0, -0.24, 0, 0.024]], 6, brass, PLATE);
    for (const y of [-0.14, -0.22]) P.box(0.09, 0.04, 0.03, [0.055, y, 0], brass, PLATE);
    gem(P, [0, 0.16, 0], 0.035, 0xff8a30, 1.6);
  } else if (piece === 'spoilkey') {
    // black iron: a toothed bow round a blood stone, a heavy stem and three wards
    const iron = 0x55524f;
    P.tube(Array.from({ length: 9 }, (_, k) => { const a = k / 8 * Math.PI * 2; return [Math.cos(a) * 0.11, 0.16 + Math.sin(a) * 0.11, 0, 0.028]; }), 5, iron, PLATE, { capA: false, capB: false });
    for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + Math.PI / 4; P.box(0.04, 0.04, 0.03, [Math.cos(a) * 0.14, 0.16 + Math.sin(a) * 0.14, 0], iron, PLATE); }
    P.tube([[0, 0.05, 0, 0.032], [0, -0.26, 0, 0.032]], 5, iron, PLATE);
    for (const y of [-0.1, -0.17, -0.24]) P.box(0.11, 0.035, 0.035, [0.07, y, 0], iron, PLATE);
    gem(P, [0, 0.16, 0], 0.055, 0xc0261a, 1.8);
  } else if (piece === 'core') {
    gem(P, [0, 0, 0], 0.15, g.light, 2.2);
    for (let i = 0; i < 3; i++) {
      const ring = Array.from({ length: 13 }, (_, k) => { const a = k / 12 * Math.PI * 2, c = Math.cos(a) * 0.23, s = Math.sin(a) * 0.23; return i === 0 ? [c, s, 0, 0.018] : i === 1 ? [0, c, s, 0.018] : [c * 0.8, s * 0.3, s * 0.75, 0.014]; });
      P.tube(ring, 5, g.guard, PLATE, { capA: false, capB: false });
    }
  } else {
    grip(P, god, g);
    HILT[god](P, g);
    if (piece === 'relicblade') BLADES[god](P, g);
    else P.box(0.05, 0.05, 0.026, [0, 0.165, 0], g.shade, PLATE);
  }
  cache.set(key, (geo = P.build()));
  return geo;
}
