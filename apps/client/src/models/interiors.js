// What is inside: floors, wall linings and furniture, decided only by the house's own tiles and what the
// world already put there. Furniture stands against walls on free tiles, never on a chest, person, forge or
// doorway, and stays low enough to see over.
import { paints, shadeHex } from './paint.js';
import { CUT } from './buildings.js';

const BEAM = 0x34261a, WOOD = 0x5c402a, WOOD2 = 0x6e5034, DARKWOOD = 0x4a3322, IRON = 0x34343a, STONE = 0x7d766b, LINEN = 0xa89c80, GOLD = 0xc09a44;
const WALLS = [[0, -1], [0, 1], [-1, 0], [1, 0]];

export function interiors(env) {
  const { mats, hash, tl, obj, W, pigment, barrel } = env;
  const id = (x, y) => y * W + x;

  /* ---------- furniture, each drawn with its back to a wall: z = 0 is the wall face, +z into the room ---------- */
  const legs = (P, w, d, h, z, hex = DARKWOOD) => { for (const i of [-1, 1]) for (const k of [-1, 1]) P.box(i * (w / 2 - 0.04), h / 2, z + k * (d / 2 - 0.04), 0.055, h, 0.055, hex); };
  const stool = (P, x, z) => { P.cyl(x, 0.24, z, 0.13, 0.13, 0.3, 8, WOOD2); for (let k = 0; k < 3; k++) { const a = k * 2.1; P.box(x + Math.cos(a) * 0.08, 0.12, z + Math.sin(a) * 0.08, 0.035, 0.24, 0.035, DARKWOOD); } };
  const mug = (P, x, y, z) => { P.cyl(x, y, z, 0.035, 0.035, y + 0.09, 6, 0x8a7a5a); };
  const candle = (P, E, x, y, z) => { P.cyl(x, y, z, 0.05, 0.035, y + 0.02, 6, 0x8a7034); P.cyl(x, y + 0.02, z, 0.018, 0.018, y + 0.13, 5, 0xd8ccac); E.cyl(x, y + 0.13, z, 0.02, 0.001, y + 0.19, 4, 0xffb850); };
  function shelfUnit(P, n, w, h, goods) {
    for (const i of [-1, 1]) P.box(i * w / 2, h / 2, 0.14, 0.05, h, 0.26, DARKWOOD);
    P.box(0, h / 2, 0.025, w, h, 0.03, shadeHex(DARKWOOD, 0.8));
    for (let row = 0; row < 3; row++) {
      const y = 0.16 + row * (h - 0.24) / 2.3;
      P.box(0, y, 0.14, w, 0.04, 0.27, WOOD);
      for (let k = 0; k < 4; k++) goods(-w / 2 + 0.13 + k * (w - 0.26) / 3, y + 0.02, hash(n, row * 7 + k, 971));
    }
  }
  const wares = (P) => (x, y, q) => {
    if (q < 0.3) { P.cyl(x, y, 0.15, 0.07, 0.055, y + 0.15, 7, q < 0.15 ? 0x8c5c3c : 0x5c6a5a); P.cyl(x, y + 0.15, 0.15, 0.035, 0.04, y + 0.19, 6, 0x4a3424); }
    else if (q < 0.55) { P.box(x, y + 0.07, 0.15, 0.17, 0.14, 0.18, q < 0.42 ? 0x7a5c38 : 0x8a7a54, { ry: q * 2 }); }
    else if (q < 0.75) { for (let k = 0; k < 2; k++) P.box(x, y + 0.045 + k * 0.08, 0.16, 0.19, 0.075, 0.16, [0x6a2e2a, 0x2e4256, 0x8a7a52, 0x3e5236][(k + (q * 40 | 0)) % 4]); }
    else if (q < 0.92) P.lump(x, y + 0.08, 0.15, 0.09, 0.09, 0.09, 0x8f7c56, q * 90 | 0);
  };
  const books = (P) => (x, y, q) => {
    for (let k = -2; k <= 2; k++) { const h = 0.14 + ((q * 97 + k * 13) % 1 + 1) % 1 * 0.08; P.box(x + k * 0.042, y + h / 2, 0.14, 0.036, h, 0.17, [0x5e2a26, 0x27405a, 0x3a5030, 0x6a5228, 0x46304c][((q * 50 | 0) + k + 5) % 5], { rz: k === 2 && q > 0.5 ? 0.22 : 0 }); }
  };

  const ITEMS = {
    bar(P, E, n) {
      shelfUnit(P, n, 0.94, 1.35, (x, y, q) => { P.cyl(x, y, 0.14, 0.05, 0.05, y + 0.13, 6, [0x2e4a34, 0x5a3420, 0x6a6258, 0x3a3048][q * 4 | 0]); P.cyl(x, y + 0.13, 0.14, 0.018, 0.018, y + 0.2, 5, 0x2a2018); });
      P.box(0, 0.4, 0.62, 1.0, 0.8, 0.2, WOOD, { grime: 0.3 }); P.box(0, 0.83, 0.62, 1.04, 0.06, 0.3, WOOD2);
      for (const x of [-0.33, 0, 0.33]) P.box(x, 0.4, 0.725, 0.05, 0.74, 0.02, DARKWOOD);
      mug(P, -0.22, 0.86, 0.62); mug(P, 0.3, 0.86, 0.66); candle(P, E, 0.05, 0.86, 0.58);
    },
    kegs(P) {
      for (const i of [-1, 1]) P.box(i * 0.25, 0.07, 0.28, 0.08, 0.14, 0.48, DARKWOOD);
      for (const [x, y] of [[-0.23, 0.31], [0.23, 0.31], [0, 0.66]]) P.at(x, y, 0.27, 0, () => {
        P.cyl(0, -0.25, 0, 0.17, 0.205, 0, 9, WOOD, { open: true }); P.cyl(0, 0, 0, 0.205, 0.17, 0.25, 9, WOOD, { cap: 0x553a22 });
        for (const q of [-0.17, 0.14]) P.cyl(0, q, 0, 0.2, 0.2, q + 0.035, 9, IRON, { open: true });
        P.box(0, 0.28, -0.05, 0.03, 0.07, 0.03, GOLD);
      }, Math.PI / 2);
    },
    hearth(P, E) {
      for (const i of [-1, 1]) P.box(i * 0.36, 0.34, 0.16, 0.2, 0.68, 0.32, STONE, { grime: 0.3 });
      P.box(0, 0.36, 0.03, 0.56, 0.62, 0.05, 0x17120e); P.box(0, 0.75, 0.18, 0.98, 0.16, 0.38, shadeHex(STONE, 1.1));
      P.box(0, 0.98, 0.11, 0.6, 0.32, 0.22, STONE, { top: 0.7 });
      P.box(0, 0.03, 0.34, 0.9, 0.06, 0.26, shadeHex(STONE, 0.75));
      for (const a of [-0.35, 0.35]) P.box(0, 0.09, 0.19, 0.44, 0.07, 0.07, 0x3a2416, { ry: a });
      E.cyl(0, 0.1, 0.19, 0.17, 0.001, 0.42, 5, 0xd85010); E.cyl(-0.09, 0.1, 0.22, 0.09, 0.001, 0.3, 4, 0xff8a1a); E.cyl(0.08, 0.1, 0.23, 0.07, 0.001, 0.24, 4, 0xffc050);
      P.cyl(-0.3, 0.83, 0.2, 0.05, 0.04, 0.95, 6, 0x6a5a48); candle(P, E, 0.3, 0.83, 0.2);
    },
    table(P, E, n) {
      legs(P, 0.62, 0.52, 0.5, 0.45); P.box(0, 0.53, 0.45, 0.68, 0.06, 0.58, WOOD2);
      stool(P, -0.46, 0.45); if (hash(n, 3, 972) > 0.35) stool(P, 0.06, 0.88);
      mug(P, -0.14, 0.56, 0.36); P.cyl(0.13, 0.56, 0.5, 0.1, 0.11, 0.59, 8, 0x8a7a5a); P.lump(0.13, 0.62, 0.5, 0.08, 0.05, 0.06, 0x9a7038, n); candle(P, E, 0.2, 0.56, 0.3);
    },
    shelves(P, E, n) { shelfUnit(P, n, 0.94, 1.3, wares(P)); },
    bookshelf(P, E, n) { shelfUnit(P, n, 0.94, 1.35, books(P)); },
    counter(P) {
      P.box(0, 0.38, 0.45, 0.98, 0.76, 0.26, WOOD, { grime: 0.3 }); P.box(0, 0.79, 0.45, 1.04, 0.06, 0.38, WOOD2);
      P.box(-0.2, 0.92, 0.45, 0.025, 0.2, 0.025, IRON); P.box(-0.2, 1.01, 0.45, 0.38, 0.022, 0.022, IRON);
      for (const x of [-0.37, -0.03]) { P.box(x, 0.94, 0.45, 0.008, 0.13, 0.008, IRON); P.cyl(x, 0.87, 0.45, 0.07, 0.08, 0.885, 8, GOLD); }
      for (let k = 0; k < 7; k++) P.cyl(0.18 + (k % 3) * 0.07, 0.82 + (k / 3 | 0) * 0.018, 0.44 + (k % 2) * 0.05, 0.03, 0.03, 0.835 + (k / 3 | 0) * 0.018, 6, GOLD);
      P.box(0.34, 0.845, 0.48, 0.17, 0.05, 0.14, 0x5e2a26, { ry: 0.3 });
    },
    sacks(P, E, n) {
      P.lump(-0.22, 0.2, 0.24, 0.23, 0.27, 0.2, 0x8d7c5c, n); P.lump(0.2, 0.18, 0.22, 0.21, 0.24, 0.19, 0x7c6c4e, n + 1); P.lump(0, 0.52, 0.22, 0.18, 0.17, 0.16, 0x96855f, n + 2);
      for (const [x, y] of [[-0.22, 0.45], [0.2, 0.42], [0, 0.69]]) P.cyl(x, y, 0.22, 0.05, 0.075, y + 0.07, 6, 0x6a5a3c);
      for (let k = 0; k < 8; k++) P.box(0.3 + hash(n, k, 973) * 0.2, 0.014, 0.4 + hash(k, n, 974) * 0.2, 0.035, 0.022, 0.035, 0xb89a58);
    },
    crates(P, E, n) {
      const crate = (x, y, s, ry) => { P.box(x, y + s / 2, 0.24, s, s, s * 0.9, WOOD2, { ry }); for (const q of [0.08, s - 0.08]) P.box(x, y + q, 0.24, s * 1.03, 0.05, s * 0.93, DARKWOOD, { ry }); };
      crate(-0.2, 0, 0.42, 0.08); crate(0.24, 0, 0.34, -0.14); crate(-0.12, 0.42, 0.3, 0.4);
    },
    strongbox(P, E, n) {
      const box = (x, y, w, h) => {
        P.box(x, y + h / 2, 0.24, w, h, 0.34, 0x40302a);
        for (const q of [-w * 0.3, w * 0.3]) P.box(x + q, y + h / 2, 0.24, 0.05, h + 0.02, 0.36, IRON);
        P.box(x, y + h * 0.6, 0.42, 0.08, 0.1, 0.02, GOLD);
      };
      box(-0.22, 0, 0.46, 0.34); box(0.27, 0, 0.38, 0.28); box(-0.18, 0.34, 0.34, 0.24);
      for (let k = 0; k < 9; k++) P.cyl(0.2 + (k % 3) * 0.075, 0.28 + (k / 3 | 0) * 0.02, 0.22 + (k % 2) * 0.05, 0.034, 0.034, 0.295 + (k / 3 | 0) * 0.02, 6, GOLD);
    },
    grille(P) {
      for (let k = -4; k <= 4; k++) P.box(k * 0.115, CUT / 2, 0.62, 0.03, CUT, 0.03, IRON);
      for (const y of [0.12, 0.62, CUT - 0.04]) P.box(0, y, 0.62, 1.0, 0.045, 0.045, IRON);
      P.box(0.12, 0.55, 0.645, 0.1, 0.13, 0.04, GOLD);
      for (let k = 0; k < 6; k++) P.box(-0.3 + (k % 3) * 0.19, 0.05 + (k / 3 | 0) * 0.07, 0.25 + (k / 3 | 0) * 0.03, 0.17, 0.06, 0.3, k % 2 ? 0xb8923c : 0xa88434);
    },
    ledger(P, E) {
      legs(P, 0.8, 0.42, 0.66, 0.32); P.box(0, 0.68, 0.32, 0.86, 0.05, 0.48, WOOD);
      for (const [x, ry] of [[-0.12, 0.1], [0.08, -0.06]]) P.box(x, 0.73, 0.34, 0.19, 0.035, 0.27, LINEN, { ry });
      P.box(-0.02, 0.73, 0.34, 0.012, 0.042, 0.27, 0x4a3424);
      P.box(0.28, 0.76, 0.3, 0.17, 0.1, 0.23, 0x5e2a26, { ry: -0.3 }); P.cyl(-0.33, 0.705, 0.22, 0.035, 0.035, 0.77, 6, 0x1c2430); P.box(-0.3, 0.83, 0.22, 0.012, 0.15, 0.05, 0xd8ccb0, { rz: -0.4 });
      candle(P, E, 0.34, 0.705, 0.46); stool(P, 0, 0.82);
    },
    desk(P, E, n) {
      legs(P, 0.82, 0.44, 0.56, 0.3); P.box(0, 0.59, 0.3, 0.9, 0.06, 0.5, DARKWOOD); P.box(0, 0.45, 0.3, 0.8, 0.18, 0.4, WOOD);
      for (let k = 0; k < 3; k++) P.box(-0.28, 0.645 + k * 0.055, 0.27, 0.22 - k * 0.025, 0.05, 0.17, [0x5e2a26, 0x27405a, 0x3a5030][k], { ry: k * 0.25 - 0.2 });
      P.box(0.06, 0.63, 0.36, 0.3, 0.012, 0.22, LINEN, { ry: 0.15 }); P.cyl(0.3, 0.62, 0.24, 0.07, 0.07, 0.72, 8, 0x8a8a92); candle(P, E, -0.02, 0.62, 0.14); stool(P, 0.05, 0.82);
    },
    bed(P, E, n) {
      const blanket = [0x5c2e2a, 0x35473a, 0x2f3d52, 0x6a552e][hash(n, 5, 975) * 4 | 0];
      P.box(0, 0.16, 0.3, 0.98, 0.16, 0.52, DARKWOOD); for (const x of [-0.46, 0.46]) for (const z of [0.07, 0.53]) P.box(x, 0.17, z, 0.07, 0.34, 0.07, BEAM);
      P.box(-0.48, 0.4, 0.3, 0.06, 0.34, 0.56, WOOD); P.box(0.48, 0.3, 0.3, 0.05, 0.16, 0.56, WOOD);
      P.box(0, 0.29, 0.3, 0.9, 0.1, 0.48, LINEN); P.box(0.1, 0.33, 0.31, 0.7, 0.07, 0.52, blanket); P.box(-0.18, 0.37, 0.31, 0.12, 0.025, 0.525, shadeHex(blanket, 1.35));
      P.lump(-0.33, 0.39, 0.3, 0.13, 0.08, 0.2, 0xc4bb9e, n, 0.1);
    },
    coffer(P, E, n) {
      P.box(0, 0.19, 0.2, 0.74, 0.32, 0.3, WOOD, { grime: 0.25 }); P.box(0, 0.37, 0.2, 0.78, 0.05, 0.34, DARKWOOD);
      for (const x of [-0.24, 0, 0.24]) P.box(x, 0.19, 0.355, 0.04, 0.3, 0.012, DARKWOOD);
      P.box(-0.14, 0.42, 0.2, 0.3, 0.06, 0.24, 0x7c6a58); P.box(-0.14, 0.47, 0.2, 0.26, 0.045, 0.22, 0x8e8068); P.cyl(0.24, 0.395, 0.18, 0.08, 0.055, 0.52, 7, 0x8c5c3c);
    },
    washing(P, E, n) {
      P.cyl(0.18, 0, 0.3, 0.2, 0.25, 0.28, 10, WOOD, { cap: 0x46606a }); P.cyl(0.18, 0.08, 0.3, 0.225, 0.23, 0.115, 10, IRON, { open: true });
      P.box(0.05, 0.3, 0.32, 0.03, 0.3, 0.14, WOOD2, { rz: 0.45 });
      for (const x of [-0.45, 0.45]) P.box(x, 0.5, 0.09, 0.05, 1.0, 0.05, DARKWOOD);
      P.box(0, 0.98, 0.09, 0.94, 0.03, 0.03, WOOD2);
      for (const [x, w, h, c] of [[-0.24, 0.25, 0.38, 0xb0a48a], [0.1, 0.2, 0.28, 0x6e5a5a], [0.34, 0.14, 0.42, 0x6a7468]]) P.box(x, 0.98 - h / 2, 0.11, w, h, 0.035, c, { rz: (x * 0.12) });
    },
    cupboard(P, E, n) {
      P.box(0, 0.5, 0.17, 0.8, 1.0, 0.3, WOOD, { grime: 0.3 }); P.box(0, 1.03, 0.17, 0.88, 0.06, 0.36, DARKWOOD);
      for (const x of [-0.2, 0.2]) { P.box(x, 0.48, 0.325, 0.34, 0.8, 0.015, WOOD2); P.box(x * 0.2, 0.52, 0.345, 0.03, 0.08, 0.02, IRON); }
      for (let k = 0; k < 3; k++) P.cyl(-0.24 + k * 0.24, 1.06, 0.17, 0.08, 0.06, 1.14 + (k === 1 ? 0.08 : 0), 7, [0x8c5c3c, 0x8a8a92, 0x5c6a5a][k]);
    },
    bellows(P) {
      P.box(0, 0.22, 0.3, 0.34, 0.06, 0.46, WOOD2, { top: 0.9 }); P.box(0, 0.31, 0.3, 0.26, 0.12, 0.38, 0x4a2e22, { top: 0.7 }); P.box(0, 0.4, 0.3, 0.3, 0.05, 0.44, WOOD, { rx: -0.12 });
      P.cyl(0, 0.14, 0.58, 0.03, 0.05, 0.2, 6, IRON); P.box(0, 0.48, 0.04, 0.05, 0.05, 0.26, IRON); legs(P, 0.3, 0.36, 0.2, 0.3);
    },
    quench(P) {
      barrel(P, 0.1, 0.3, 0.52, 0.24); P.cyl(0.1, 0.52, 0.3, 0.19, 0.19, 0.525, 9, 0x1c2a30);
      P.box(0.16, 0.7, 0.3, 0.025, 0.42, 0.025, IRON, { rz: -0.35 }); P.box(-0.3, 0.3, 0.1, 0.03, 0.6, 0.03, IRON, { rz: 0.14 }); P.box(-0.34, 0.6, 0.1, 0.12, 0.09, 0.09, IRON);
    },
    rack(P, E, n) {
      for (const x of [-0.42, 0.42]) P.box(x, 0.5, 0.14, 0.07, 1.0, 0.09, DARKWOOD);
      for (const y of [0.2, 0.86]) P.box(0, y, 0.14, 0.9, 0.06, 0.1, WOOD);
      for (let k = 0; k < 4; k++) {
        const x = -0.3 + k * 0.2;
        if (k % 2) { P.box(x, 0.62, 0.22, 0.05, 0.7, 0.02, 0x9aa0a6, { rz: 0.03 }); P.box(x, 0.24, 0.22, 0.17, 0.04, 0.05, GOLD); P.box(x, 0.15, 0.22, 0.04, 0.16, 0.04, 0x4a2e1e); }
        else { P.box(x, 0.6, 0.21, 0.035, 1.02, 0.035, WOOD2); P.box(x, 1.14, 0.21, 0.09, 0.17, 0.025, 0x9aa0a6, { top: 0.1 }); }
      }
    },
    coal(P, E, n) {
      for (const [x, z, w, d] of [[0, 0.5, 0.8, 0.06], [-0.4, 0.27, 0.06, 0.46], [0.4, 0.27, 0.06, 0.46]]) P.box(x, 0.11, z, w, 0.22, d, DARKWOOD);
      for (let k = 0; k < 16; k++) { const q = hash(n, k, 976), s = hash(k, n, 977); P.lump(-0.3 + q * 0.6, 0.08 + (1 - Math.abs(q - 0.5) * 2) * s * 0.18, 0.1 + s * 0.32, 0.09, 0.08, 0.09, k % 4 ? 0x1c1c20 : 0x2c2c32, k + n); }
      P.box(0.3, 0.42, 0.14, 0.035, 0.6, 0.035, WOOD2, { rz: 0.35 });
    },
    ingots(P) {
      legs(P, 0.76, 0.34, 0.3, 0.24); P.box(0, 0.32, 0.24, 0.82, 0.05, 0.4, WOOD);
      for (let k = 0; k < 7; k++) { const up = k / 4 | 0; P.box(-0.27 + (k % 4) * 0.18 + up * 0.09, 0.39 + up * 0.075, 0.24, 0.13, 0.07, 0.27, k % 3 ? 0x767a82 : 0x9a5a3a, { top: 0.82 }); }
    },
  };

  /* what each kind of house holds, most important first: [item, wants a corner] */
  const WANTS = {
    inn: [['hearth'], ['bar'], ['kegs', true], ['table', true], ['table'], ['table'], ['shelves']],
    bank: [['strongbox', true], ['grille'], ['ledger'], ['strongbox'], ['shelves'], ['strongbox']],
    shop: [['counter'], ['shelves'], ['shelves'], ['sacks', true], ['crates', true], ['sacks'], ['shelves']],
    elder: [['bed', true], ['desk'], ['bookshelf'], ['bookshelf'], ['hearth'], ['coffer'], ['table']],
    house: [['bed', true], ['hearth'], ['table'], ['coffer'], ['washing', true], ['cupboard'], ['sacks']],
    smithy: [['coal', true], ['bellows'], ['quench'], ['rack'], ['ingots'], ['rack'], ['sacks', true]],
  };

  /* ---------- floors ---------- */
  function floor(P, x, y, sort, y0) {
    if (sort === 'flags' || sort === 'soot') {
      /* irregular stones in two rows over dark mortar; the forge's are black with cinders */
      const base = sort === 'soot' ? 0x2c2926 : 0x423f3b;
      P.flat(x + 0.5, y0 - 0.01, y + 0.5, 1, 1, shadeHex(base, 0.5), 0);
      for (let j = 0; j < 2; j++) {
        const cut = 0.3 + hash(x * 2 + j, y, 980) * 0.4;
        for (const [u, w, i] of [[x, cut, 0], [x + cut, 1 - cut, 1]]) P.flat(u + w / 2, y0 + 0.01, y + 0.25 + j * 0.5, w - 0.025, 0.475, shadeHex(base, 0.82 + hash(x * 2 + i, y * 2 + j, 981) * 0.32), 0.04);
      }
      if (sort === 'soot') for (let k = 0; k < 5; k++) P.flat(x + hash(x * 13 + k, y, 987), y0 + 0.016, y + hash(x, y * 13 + k, 988), 0.05, 0.04, k % 2 ? 0x141312 : 0x201c19, 0.02, k);
    } else if (sort === 'planks') for (let k = 0; k < 4; k++) {
      if (!k) P.flat(x + 0.5, y0 - 0.01, y + 0.5, 1, 1, 0x1c140e, 0);
      /* boards run east to west, their ends staggered */
      const q = hash(x + k * 31, y * 4 + k, 982), cut = 0.25 + hash(k, y, 983) * 0.5, c = shadeHex(0x47341f, 0.82 + q * 0.3);
      P.flat(x + cut / 2, y0 + 0.01, y + 0.125 + k * 0.25, cut - 0.012, 0.232, c, 0.03);
      P.flat(x + cut + (1 - cut) / 2, y0 + 0.01, y + 0.125 + k * 0.25, 1 - cut - 0.012, 0.232, shadeHex(c, 0.9), 0.03);
    } else {
      /* beaten earth strewn with rushes */
      P.flat(x + 0.5, y0 + 0.005, y + 0.5, 1, 1, 0x392f22, 0.04);
      for (let k = 0; k < 9; k++) P.flat(x + 0.1 + hash(x * 17 + k, y, 984) * 0.8, y0 + 0.012 + (k % 3) * 0.003, y + 0.1 + hash(x, y * 17 + k, 985) * 0.8, 0.028, 0.18 + hash(k, x, y) * 0.14, k % 3 ? 0x5e5232 : 0x45452a, 0.06, hash(y, k, x) * 3.1);
    }
  }
  /* a woven cloth: dark border, worn field, a few bands across and a fringe at the ends */
  const rug = (P, x, z, w, d, y, hex, along = false) => {
    if (along) { P.at(x, 0, z, Math.PI / 2, () => rug(P, 0, 0, w, d, y, hex)); return; }
    P.flat(x, y + 0.006, z, w, d, shadeHex(hex, 0.5), 0.02); P.flat(x, y + 0.01, z, w - 0.14, d - 0.14, shadeHex(hex, 0.8), 0.02);
    for (const q of [-0.36, -0.27, 0.27, 0.36]) P.flat(x + q * w, y + 0.013, z, 0.04, d - 0.16, Math.abs(q) > 0.3 ? 0x5c503a : shadeHex(hex, 0.5), 0.02);
    const m = Math.min(w, d) * 0.4;
    P.flat(x, y + 0.015, z, m, m, shadeHex(hex, 1.02), 0.02, Math.PI / 4); P.flat(x, y + 0.017, z, m * 0.5, m * 0.5, shadeHex(hex, 0.6), 0.02, Math.PI / 4);
    /* trodden bare in places */
    for (let k = 0; k < 4; k++) P.flat(x + (hash(k, x * 4 | 0, 989) - 0.5) * (w - 0.35), y + 0.019 + k * 0.001, z + (hash(z * 4 | 0, k, 990) - 0.5) * (d - 0.3), 0.16 + k * 0.04, 0.1, shadeHex(hex, k % 2 ? 0.62 : 0.92), 0.1, k * 1.9);
    for (let k = 0; k < d / 0.09 - 1; k++) for (const s of [-1, 1]) P.flat(x + s * (w / 2 + 0.035), y + 0.006, z - d / 2 + 0.06 + k * 0.09, 0.07, 0.022, 0x645844);
  };

  /**
   * One house's room as a group. `walled` is false for the open forge, whose floor runs to its edge.
   * `y0` is the floor's height; hearth positions are pushed to `glows`.
   */
  function room(ox, oz, rect, kind, style, door, settle, y0, glows) {
    const [x0, z0, x1, z1] = rect, walled = kind !== 'smithy';
    const set = paints({ plain: mats.plain, ember: mats.ember }, ox, oz), P = set.plain, E = set.ember;
    const ax = walled ? x0 + 1 : x0, az = walled ? z0 + 1 : z0, bx = walled ? x1 - 1 : x1, bz = walled ? z1 - 1 : z1;
    const sort = kind === 'smithy' ? 'soot' : kind === 'bank' || style === 'city' ? 'flags' : style === 'village' && kind === 'house' ? 'rushes' : 'planks';
    for (let y = az; y <= bz; y++) for (let x = ax; x <= bx; x++) floor(P, x, y, sort, y0);
    /* the threshold */
    if (door) floor(P, door.x, door.y, 'flags', y0 - 0.004);
    /* linings on the inner faces, up to where the wall is cut */
    if (walled) {
      const hex = style === 'village' ? 0x6e604a : style === 'town' ? 0x54402e : 0x5a5650;
      for (let y = az; y <= bz; y++) for (let x = ax; x <= bx; x++) for (const [dx, dy] of WALLS) {
        if (tl(x + dx, y + dy) !== 5) continue;
        P.at(x + 0.5 + dx * 0.5, 0, y + 0.5 + dy * 0.5, Math.atan2(-dx, -dy), () => {
          P.plate(0, CUT / 2, 0.012, 1, CUT - 0.05, hex, 0.04);
          P.plate(0, 0.3, 0.014, 1, 0.3, shadeHex(hex, 0.78), 0.06);
          P.box(0, 0.09, 0.02, 1, 0.12, 0.028, BEAM);
          if (style === 'town') for (let k = -2; k <= 2; k++) P.plate(k * 0.2, CUT / 2, 0.018, 0.018, CUT - 0.1, shadeHex(hex, 0.6));
          if (style === 'village') for (const k of [-0.5, 0.5]) P.box(k, CUT / 2, 0.025, 0.09, CUT - 0.05, 0.04, BEAM);
        });
      }
    }
    /* free places along the walls: a tile and the side its back goes to */
    const inner = door ? [door.x - door.nx, door.y - door.ny] : null;
    const keep = (x, y) => (inner && x === inner[0] && y === inner[1]) || (obj[id(x, y)] && obj[id(x, y)].t !== 'fire');
    const slots = [];
    for (let y = az; y <= bz; y++) for (let x = ax; x <= bx; x++) {
      if (keep(x, y)) continue;
      const sides = WALLS.filter(([dx, dy]) => (walled ? tl(x + dx, y + dy) === 5 : x + dx < x0 || x + dx > x1 || y + dy < z0 || y + dy > z1));
      for (const [dx, dy] of sides) slots.push({ x, y, dx, dy, corner: sides.length > 1, far: door ? Math.abs(x - door.x) + Math.abs(y - door.y) : 0, q: hash(x * 3 + dx, y * 3 + dy, 986) });
    }
    const used = new Set();
    let n = 0;
    for (const [item, corner] of WANTS[kind] || WANTS.house) {
      /* far wall first, the north one (which the camera usually faces) before the others */
      let best = null, score = -1e9;
      for (const s of slots) {
        if (used.has(s.x + ':' + s.y)) continue;
        /* a neighbour along the same wall would run its stools into this piece */
        const crowd = [...used].some((k) => { const [ux, uy] = k.split(':').map(Number); return Math.abs(ux - s.x) + Math.abs(uy - s.y) === 1; });
        const v = s.far * 0.5 + (corner && s.corner ? 3 : 0) + (s.dy < 0 ? 1.2 : s.dy > 0 ? -0.6 : 0) - (crowd ? 0.8 : 0) + s.q;
        if (v > score) { score = v; best = s; }
      }
      if (!best) break;
      used.add(best.x + ':' + best.y);
      const wx = best.x + 0.5 + best.dx * 0.49, wz = best.y + 0.5 + best.dy * 0.49, yaw = Math.atan2(-best.dx, -best.dy), seed = best.x * 7 + best.y * 13 + n++;
      P.at(wx, y0, wz, yaw, () => E.at(wx, y0, wz, yaw, () => ITEMS[item](P, E, seed)));
      if (item === 'hearth') glows.push([best.x + 0.5 - best.dx * 0.1, best.y + 0.5 - best.dy * 0.1]);
    }
    /* something soft underfoot, in the middle where nothing stands */
    const mx = (ax + bx + 1) / 2, mz = (az + bz + 1) / 2;
    if (walled && kind !== 'bank') rug(P, mx, mz, Math.min(1.9, bx - ax - 0.5), Math.min(1.25, bz - az - 0.5), y0 + 0.014, kind === 'elder' ? 0x46242c : kind === 'house' ? 0x58402e : pigment(settle, 0.4, 0.42));
    /* the bank has one long runner from its door to the counter */
    if (walled && kind === 'bank' && door) rug(P, door.x + 0.5 - door.nx * 2, door.y + 0.5 - door.ny * 2, 2.8, 0.8, y0 + 0.014, 0x4a2422, door.ny !== 0);
    /* a lamp on the wall in the corners, so rooms read at night */
    for (const s of slots.filter((s) => s.corner && s.dy < 0).slice(0, 2)) P.at(s.x + 0.5, y0, s.y + 0.02, 0, () => {
      P.box(0, 1.02, 0.06, 0.04, 0.03, 0.12, IRON);
      E.at(s.x + 0.5, y0, s.y + 0.02, 0, () => E.box(0, 1.08, 0.12, 0.06, 0.09, 0.06, 0xd89038));
      P.box(0, 1.15, 0.12, 0.1, 0.03, 0.1, IRON);
    });
    return set.group();
  }
  return { room, ITEMS };
}
