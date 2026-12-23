// The Sanctum's three guardians and their followers. Model space: feet at y = 0, facing +z.
import { PLATE, CLOTH, HORN, GLOW } from './kit.js';

/** A person-shaped figure in armour or robes; returns the parts so each guardian can add its own. */
function person(R, c, o = {}) {
  const T = R.part('torso', [0, 1.0, 0]);
  T.tube([[0, 0.92, 0, 0.2, 0.15], [0, 1.18, 0.01, 0.25, 0.17], [0, 1.45, 0.02, 0.33, 0.2], [0, 1.6, 0, 0.22, 0.15]], 8, c.main, o.cloth ? CLOTH : PLATE);
  T.tube([[0, 0.84, 0, 0.26, 0.2], [0, 1.0, 0, 0.21, 0.16]], 8, c.trim, PLATE);
  // tabard, front and back, to the knee
  for (const s of [1, -1]) T.box(0.24, 0.72, 0.03, [0, 0.86, s * 0.19], c.tabard, CLOTH, [s * 0.06, 0, 0], 0.75, 1);
  T.box(0.09, 0.09, 0.02, [0, 1.3, 0.215], c.trim, PLATE, [0, 0, Math.PI / 4]);
  if (o.cloak) {
    for (let i = -3; i <= 3; i++) T.box(0.1, o.ragged ? 1.05 + Math.abs(i % 2) * 0.22 : 1.25, 0.025, [i * 0.092, (o.ragged ? 0.95 - Math.abs(i % 2) * 0.1 : 0.88), -0.22 - (3 - Math.abs(i)) * 0.012], o.cloak, CLOTH, [0.12, 0, 0]);
    T.box(0.62, 0.1, 0.18, [0, 1.56, -0.12], o.cloak, CLOTH);
  }
  const arms = [];
  for (const s of [-1, 1]) {
    const A = R.part('arms', [s * 0.36, 1.48, 0]);
    A.lump([s * 0.4, 1.52, 0], 0.17, 0.13, 0.17, c.trim, PLATE, 0.05, 3, 1);
    A.tube([[s * 0.4, 1.48, 0, 0.09], [s * 0.46, 1.18, 0.02, 0.075], [s * 0.47, 0.92, 0.12, 0.065]], 6, c.main, o.cloth ? CLOTH : PLATE);
    A.lump([s * 0.47, 0.87, 0.14], 0.075, 0.08, 0.08, c.hand || c.trim, PLATE, 0.05, 5, 1);
    arms.push(A);
  }
  for (const s of [-1, 1]) {
    const L = R.part('legs', [s * 0.13, 0.9, 0]);
    L.tube([[s * 0.13, 0.9, 0, 0.11], [s * 0.15, 0.5, 0.02, 0.085], [s * 0.16, 0.12, 0, 0.07]], 7, c.main, o.cloth ? CLOTH : PLATE);
    L.lump([s * 0.15, 0.52, 0.05], 0.085, 0.085, 0.08, c.trim, PLATE, 0.05, 2, 1);
    if (o.talons) for (const k of [-1, 0, 1]) L.spike([s * 0.16 + k * 0.05, 0.12, 0.02], [s * 0.16 + k * 0.11, 0.0, 0.26], 0.035, 0xc9a040);
    else L.box(0.17, 0.13, 0.3, [s * 0.16, 0.065, 0.06], c.trim, PLATE, null, 0.8, 0.7);
  }
  return { T, left: arms[0], right: arms[1] };
}
/** A round head in a helm or hood, with lit eyes. */
function head(R, c, eye, k = 2.6) {
  const H = R.part('head', [0, 1.62, 0]);
  H.lump([0, 1.77, 0.02], 0.15, 0.17, 0.16, c, PLATE, 0.04, 4, 1);
  for (const s of [-1, 1]) H.box(0.045, 0.022, 0.02, [s * 0.055, 1.78, 0.172], eye, GLOW(k));
  return H;
}

export const SANCTUM_SPECIES = {
  aurelia(R) {
    const gold = 0xb98a2a, white = 0xd8d0bc, fire = 0xffa428;
    const { T, left, right } = person(R, { main: white, trim: gold, tabard: 0xcfc4a8 }, { cloak: 0x7a2a10 });
    T.lump([0, 1.3, 0.2], 0.08, 0.08, 0.04, fire, GLOW(2.4), 0.05, 1, 1);
    const H = head(R, gold, fire);
    // the sun behind her helm
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * Math.PI * 2, long = i % 2 ? 0.34 : 0.45;
      H.spike([Math.cos(a) * 0.22, 1.82 + Math.sin(a) * 0.22, -0.08], [Math.cos(a) * long, 1.82 + Math.sin(a) * long, -0.1], 0.028, i % 2 ? gold : fire, i % 2 ? PLATE : GLOW(1.6));
    }
    H.box(0.03, 0.2, 0.3, [0, 1.96, 0], gold, PLATE, null, 0.6, 0.7);
    // the sun shield, carried on the left
    left.tube([[-0.56, 1.05, 0.14, 0.36, 0.36], [-0.56, 1.05, 0.2, 0.3, 0.3]], 12, gold, PLATE);
    left.lump([-0.56, 1.05, 0.23], 0.25, 0.25, 0.04, white, PLATE, 0.02, 2, 1);
    left.lump([-0.56, 1.05, 0.27], 0.1, 0.1, 0.05, fire, GLOW(2), 0.02, 3, 1);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; left.spike([-0.56 + Math.cos(a) * 0.1, 1.05 + Math.sin(a) * 0.1, 0.27], [-0.56 + Math.cos(a) * 0.33, 1.05 + Math.sin(a) * 0.33, 0.23], 0.025, gold); }
    // the burning sword
    right.box(0.05, 0.22, 0.05, [0.47, 0.85, 0.18], 0x4a2a18, CLOTH, [1.2, 0, 0]);
    right.box(0.3, 0.05, 0.07, [0.47, 0.9, 0.3], gold, PLATE);
    right.box(0.11, 0.035, 1.0, [0.47, 0.98, 0.82], 0xffc848, GLOW(1.9), [-0.16, 0, 0], 0.55, 1);
    return { scale: 1.42 };
  },
  vaelen(R) {
    const black = 0x221e2a, iron = 0x5a5268, violet = 0xa050ff;
    const { T, left, right } = person(R, { main: black, trim: iron, tabard: 0x2a1c3c }, { cloak: 0x120e18, ragged: true });
    T.lump([0, 1.3, 0.2], 0.07, 0.07, 0.04, violet, GLOW(2.6), 0.05, 1, 1);
    const H = head(R, black, violet, 3.4);
    for (const s of [-1, 1]) {
      H.tube([[s * 0.11, 1.86, 0, 0.055], [s * 0.3, 1.98, -0.04, 0.04], [s * 0.34, 2.2, -0.02, 0.022], [s * 0.26, 2.34, 0.04, 0.003]], 5, 0x4a4252, HORN);
      T.spike([s * 0.42, 1.6, 0], [s * 0.66, 1.92, -0.06], 0.08, iron);
    }
    // the crescent halberd, upright in his right hand
    right.tube([[0.52, 0.02, 0.18, 0.028], [0.52, 2.3, 0.18, 0.028]], 6, 0x241c18, HORN);
    const arc = [];
    for (let i = 0; i <= 8; i++) { const a = -1.25 + i / 8 * 2.5; arc.push([0.52 + Math.cos(a) * 0.38, 2.14 + Math.sin(a) * 0.38, 0.18]); }
    for (let i = 0; i < 8; i++) { right.tri([0.54, 2.14, 0.19], arc[i], arc[i + 1], 0x5a5266, PLATE); right.spike(arc[i], arc[i + 1], 0.018, violet, GLOW(2.4)); }
    right.spike([0.52, 2.3, 0.18], [0.52, 2.68, 0.18], 0.05, violet, GLOW(1.8));
    left.lump([-0.47, 0.8, 0.2], 0.07, 0.07, 0.07, violet, GLOW(2.6), 0.2, 7, 1);
    return { scale: 1.45 };
  },
  caelor(R) {
    const silver = 0x9aa2ac, blue = 0x23406c, gold = 0xb89038, white = 0xd6d8dc, spark = 0x8adcff;
    const { T, left, right } = person(R, { main: silver, trim: gold, tabard: blue, hand: 0x6a5a30 }, { talons: true });
    // an eagle's head, hooked beak and swept crest
    const H = R.part('head', [0, 1.62, 0]);
    H.lump([0, 1.77, 0.02], 0.15, 0.16, 0.17, white, CLOTH, 0.1, 6, 1);
    H.tube([[0, 1.77, 0.14, 0.075, 0.07], [0, 1.76, 0.27, 0.045, 0.045], [0, 1.7, 0.34, 0.012]], 5, gold, HORN);
    for (const s of [-1, 1]) { H.box(0.05, 0.028, 0.02, [s * 0.095, 1.82, 0.135], spark, GLOW(3), [0, s * 0.6, 0]); for (let i = 0; i < 3; i++) H.spike([s * 0.07, 1.86 - i * 0.04, -0.05], [s * (0.14 + i * 0.03), 1.98 - i * 0.08, -0.36], 0.035, white, CLOTH); }
    // great white wings: an arm of bone and rows of long feathers
    for (const s of [-1, 1]) {
      const W = R.part('wings', [s * 0.18, 1.45, -0.16]);
      W.tube([[s * 0.18, 1.45, -0.18, 0.07], [s * 0.62, 2.02, -0.26, 0.05], [s * 1.22, 2.16, -0.3, 0.02]], 5, white, CLOTH);
      for (let i = 0; i < 11; i++) {
        const k = i / 10, x = s * (0.22 + k * 1.0), y = 1.48 + Math.min(1, k * 1.7) * 0.6 + k * 0.06, len = 0.55 + Math.sin(k * 2.6) * 0.34 + (i % 2) * 0.05;
        W.box(0.11, len, 0.018, [x + s * len * k * 0.22, y - len / 2, -0.25 - k * 0.05 - (i % 2) * 0.012], i % 3 ? white : 0xaab2bc, CLOTH, [0, 0, s * k * 0.45], 1, 1);
        W.box(0.11, 0.26, 0.02, [x, y - 0.14, -0.22 - k * 0.05], 0xc4c8ce, CLOTH, [0, 0, s * k * 0.3]);
      }
    }
    // the trident, lightning between its tines
    right.tube([[0.54, 0.05, 0.2, 0.028], [0.54, 2.2, 0.2, 0.028]], 6, silver, PLATE);
    right.box(0.4, 0.06, 0.07, [0.54, 2.2, 0.2], gold, PLATE);
    for (const dx of [-0.17, 0, 0.17]) right.spike([0.54 + dx, 2.2, 0.2], [0.54 + dx * 1.15, 2.68 - Math.abs(dx) * 0.8, 0.2], 0.035, silver, PLATE);
    const bolt = [[0.37, 2.42], [0.47, 2.52], [0.44, 2.6], [0.58, 2.5], [0.63, 2.62], [0.71, 2.44]];
    for (let i = 0; i < bolt.length - 1; i++) right.spike([bolt[i][0], bolt[i][1], 0.22], [bolt[i + 1][0], bolt[i + 1][1], 0.22], 0.016, spark, GLOW(3));
    left.lump([-0.47, 0.8, 0.2], 0.06, 0.06, 0.06, spark, GLOW(2.4), 0.3, 9, 1);
    T.lump([0, 1.3, 0.2], 0.07, 0.07, 0.04, spark, GLOW(2), 0.05, 1, 1);
    return { scale: 1.45 };
  },
  solari_zealot(R) {
    const { right } = person(R, { main: 0x6a3418, trim: 0x9a7428, tabard: 0xb8a074, hand: 0x8a5a3a }, { cloth: true });
    const H = head(R, 0x6a3418, 0xffb040, 1.8);
    H.box(0.34, 0.06, 0.3, [0, 1.9, -0.01], 0x9a7428, PLATE);
    right.tube([[0.5, 0.2, 0.18, 0.022], [0.5, 1.9, 0.18, 0.022]], 5, 0x3a2416, HORN);
    right.spike([0.5, 1.9, 0.18], [0.5, 2.22, 0.18], 0.06, 0xffa428, GLOW(1.6));
  },
  umbral_zealot(R) {
    const { right, left } = person(R, { main: 0x1c1628, trim: 0x3c3448, tabard: 0x3a2458, hand: 0x6a6478 }, { cloth: true, cloak: 0x140f1c, ragged: true });
    const H = head(R, 0x0e0a14, 0xb070ff, 3);
    H.tube([[0, 1.72, -0.03, 0.2, 0.19], [0, 1.9, -0.04, 0.17, 0.18], [0, 2.04, -0.14, 0.01]], 7, 0x1c1628, CLOTH);
    for (const [A, x] of [[right, 0.47], [left, -0.47]]) A.spike([x, 0.86, 0.2], [x, 0.8, 0.62], 0.04, 0x6a5a80, PLATE);
  },
  tempest_zealot(R) {
    const { right, left } = person(R, { main: 0x4a5866, trim: 0x8a929c, tabard: 0x23406c, hand: 0x8a6a52 }, {});
    const H = head(R, 0x8a929c, 0x8adcff, 2);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) H.spike([s * 0.14, 1.8 + i * 0.05, -0.02], [s * 0.3, 1.9 + i * 0.09, -0.22], 0.025, 0xd6d8dc, CLOTH);
    right.tube([[0.5, 0.3, 0.18, 0.022], [0.5, 1.95, 0.18, 0.022]], 5, 0x6a707a, PLATE);
    right.spike([0.5, 1.95, 0.18], [0.5, 2.3, 0.18], 0.055, 0xb8c4d0, PLATE);
    left.lump([-0.55, 1.05, 0.16], 0.22, 0.26, 0.05, 0x4a5866, PLATE, 0.04, 11, 1);
  },
};
