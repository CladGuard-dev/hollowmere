// The Revel Hall, Hollowmere's drop party hall: what hangs on the outside of its walls, the whole of the
// room inside, and the two things players use there, the chest and the winch. The walls and roof themselves
// are the town's own (models/buildings.js), so the hall sits with its neighbours.
import { paints, shadeHex } from './paint.js';
import { CUT } from './buildings.js';

const BEAM = 0x34261a, WOOD = 0x6e4e30, WOOD2 = 0x84603a, DARKWOOD = 0x452e1e, IRON = 0x2e2c30, STONE = 0x7d766b;
const GOLD = 0xc09a3c, BRASS = 0xa8812e, PLASTER = 0xa29272, LINEN = 0xb4a484;
const RED = 0x8a2620, GREEN = 0x2c5a34, BLUE = 0x27477a, PLUM = 0x52285c, OCHRE = 0xb8862c;
/** Bunting and paper chain colours: deep, never pastel. */
export const FESTIVE = [RED, GREEN, OCHRE, BLUE, PLUM];
/** The stage stands this high; its players stand on it. */
export const STAGE_H = 0.36;

export function hallModels(env) {
  const { mats, hash, tl, obj, W, houses } = env;
  const rect = houses.find((h) => h[5] === 'hall');
  const id = (x, y) => y * W + x;

  /* ---------- strings of things ---------- */
  const sagAt = (a, b, sag, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  /* pennants on a cord from a to b; drawn from both sides */
  function bunting(P, a, b, sag, seed = 0) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(2, Math.round(len / 0.34));
    let prev = a;
    for (let i = 1; i <= n; i++) {
      const next = sagAt(a, b, sag, i / n);
      P.beam(prev, next, 0.016, DARKWOOD);
      const l = sagAt(a, b, sag, (i - 0.86) / n), r = sagAt(a, b, sag, (i - 0.14) / n);
      const tip = [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2 - 0.23, (l[2] + r[2]) / 2], col = FESTIVE[(i + seed) % FESTIVE.length];
      P.tri(l, tip, r, col); P.tri(r, tip, l, col);
      prev = next;
    }
  }
  /* a swag of linked paper rings */
  function chain(P, a, b, sag, seed = 0) {
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(6, Math.round(len / 0.1));
    const along = Math.atan2(b[0] - a[0], b[2] - a[2]);
    for (let i = 0; i <= n; i++) {
      const p = sagAt(a, b, sag, i / n), flat = i % 2;
      P.box(p[0], p[1], p[2], flat ? 0.085 : 0.03, flat ? 0.03 : 0.085, 0.12, FESTIVE[(Math.floor(i / 2) + seed) % FESTIVE.length], { ry: along });
    }
  }
  const barrel = (P, x, y, z, h = 0.6, r = 0.22) => {
    P.cyl(x, y, z, r * 0.84, r, y + h / 2, 10, WOOD, { open: true }); P.cyl(x, y + h / 2, z, r, r * 0.84, y + h, 10, WOOD, { cap: DARKWOOD });
    for (const q of [h * 0.14, h * 0.8]) P.cyl(x, y + q, z, r * 0.99, r * 0.99, y + q + 0.04, 10, IRON, { open: true });
  };
  const candle = (P, E, x, y, z) => { P.cyl(x, y, z, 0.045, 0.035, y + 0.025, 6, BRASS); P.cyl(x, y + 0.025, z, 0.018, 0.018, y + 0.15, 5, 0xd8ccac); E.cyl(x, y + 0.15, z, 0.024, 0.001, y + 0.23, 4, 0xffb040); };
  const mug = (P, x, y, z) => { P.cyl(x, y, z, 0.042, 0.042, y + 0.1, 7, WOOD2); P.cyl(x, y + 0.08, z, 0.045, 0.045, y + 0.1, 7, IRON, { open: true }); P.box(x + 0.055, y + 0.05, z, 0.02, 0.06, 0.02, IRON); };
  const dishes = [
    (P, x, y, z, s) => P.lump(x, y + 0.055, z, 0.14, 0.075, 0.1, 0x9a6a30, s),
    (P, x, y, z) => { P.cyl(x, y, z, 0.12, 0.12, y + 0.09, 6, 0xb8902c, { cap: 0xc8a23c }); P.box(x + 0.05, y + 0.095, z, 0.04, 0.012, 0.04, 0x8a6a1c); },
    (P, x, y, z) => { P.cyl(x, y, z, 0.15, 0.17, y + 0.025, 9, 0x6a6258); P.cyl(x, y + 0.025, z, 0.13, 0.13, y + 0.1, 9, 0xbca886, { cap: 0x7a1e26 }); P.cyl(x, y + 0.1, z, 0.085, 0.085, y + 0.18, 9, 0xbca886, { cap: 0x7a1e26 }); for (let k = 0; k < 3; k++) P.lump(x + Math.cos(k * 2.1) * 0.04, y + 0.195, z + Math.sin(k * 2.1) * 0.04, 0.02, 0.02, 0.02, RED, k); },
    (P, x, y, z, s) => { P.cyl(x, y, z, 0.13, 0.15, y + 0.02, 9, WOOD2); for (let k = 0; k < 5; k++) P.lump(x + (hash(s, k, 41) - 0.5) * 0.16, y + 0.06, z + (hash(k, s, 42) - 0.5) * 0.14, 0.045, 0.045, 0.045, [RED, OCHRE, 0x5a7a2a, 0x6a2a4a][k % 4], k + s); },
    (P, x, y, z) => { P.cyl(x, y, z, 0.11, 0.13, y + 0.055, 9, 0x8a5a2c, { cap: 0xa8762e }); P.box(x, y + 0.062, z, 0.2, 0.012, 0.028, 0x6a4020); P.box(x, y + 0.064, z, 0.028, 0.012, 0.2, 0x6a4020); },
  ];

  /* ---------- furniture, drawn about its own tile: +z is into the room ---------- */
  function table(P, E, seed) {
    /* the trestle runs the full width of its tile, so a row of them makes one long board */
    for (const s of [-0.34, 0.34]) { P.box(s, 0.24, -0.16, 0.07, 0.48, 0.34, DARKWOOD); P.box(s, 0.03, -0.16, 0.1, 0.06, 0.42, DARKWOOD); }
    P.box(0, 0.51, -0.16, 1.0, 0.065, 0.56, WOOD2);
    P.box(0, 0.548, -0.16, 1.0, 0.012, 0.22, seed % 2 ? RED : GREEN);
    for (const z of [-0.07, -0.25]) P.box(0, 0.557, z, 1.0, 0.008, 0.016, GOLD);
    for (const s of [-0.36, 0.36]) P.box(s, 0.13, 0.3, 0.07, 0.26, 0.2, DARKWOOD);
    P.box(0, 0.285, 0.3, 1.0, 0.055, 0.24, WOOD);
    const d = (k) => dishes[Math.floor(hash(seed, k, 43) * dishes.length)];
    d(1)(P, -0.22, 0.555, -0.18, seed); d(2)(P, 0.24, 0.555, -0.2, seed + 5);
    mug(P, -0.36, 0.555, 0.0); mug(P, 0.1, 0.555, 0.02);
    if (seed % 2) candle(P, E, 0.02, 0.555, -0.2);
  }
  function kegs(P, seed) {
    barrel(P, -0.2, 0, -0.18); barrel(P, 0.22, 0, -0.14, 0.66, 0.23); barrel(P, seed % 2 ? 0.2 : -0.18, 0, 0.26, 0.5, 0.18);
    barrel(P, 0.0, 0.62, -0.16, 0.48, 0.18);
  }

  /* ---------- the room ---------- */
  function floor(P, x, y) {
    P.flat(x + 0.5, 0.1, y + 0.5, 1, 1, 0x1c140e, 0);
    for (let k = 0; k < 4; k++) {
      const q = hash(x + k * 31, y * 4 + k, 982), cut = 0.25 + hash(k, y, 983) * 0.5, c = shadeHex(0x72532f, 0.82 + q * 0.3);
      P.flat(x + cut / 2, 0.12, y + 0.125 + k * 0.25, cut - 0.012, 0.232, c, 0.03);
      P.flat(x + cut + (1 - cut) / 2, 0.12, y + 0.125 + k * 0.25, 1 - cut - 0.012, 0.232, shadeHex(c, 0.9), 0.03);
    }
  }
  function room(ox, oz, glows) {
    const [x0, y0, x1, y1] = rect;
    const set = paints({ plain: mats.plain, ember: mats.ember }, ox, oz), P = set.plain, E = set.ember;
    const ax = x0 + 1, az = y0 + 1, bx = x1, bz = y1; /* the inner space runs from ax to bx */
    for (let y = az; y < bz; y++) for (let x = ax; x < bx; x++) floor(P, x, y);
    floor(P, x0, y0 + 7);
    /* panelling to the cut: dark boards below, plaster and timber above */
    for (let y = az; y < bz; y++) for (let x = ax; x < bx; x++) for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      if (tl(x + dx, y + dy) !== 5) continue;
      P.at(x + 0.5 + dx * 0.5, 0, y + 0.5 + dy * 0.5, Math.atan2(-dx, -dy), () => {
        P.plate(0, CUT / 2, 0.012, 1, CUT - 0.03, PLASTER, 0.04);
        P.plate(0, 0.33, 0.018, 1, 0.66, DARKWOOD, 0.05);
        for (const k of [-0.25, 0.25]) P.box(k, 0.33, 0.026, 0.03, 0.6, 0.02, WOOD);
        P.box(0, 0.68, 0.035, 1, 0.07, 0.06, BEAM); P.box(0, CUT - 0.02, 0.035, 1, 0.08, 0.06, BEAM);
        P.box(-0.5, CUT / 2, 0.035, 0.1, CUT, 0.06, BEAM);
      });
    }
    /* the dance floor: inlaid squares inside a brass edge */
    const fx0 = ax + 4, fx1 = ax + 12, fz0 = az + 4, fz1 = az + 10;
    for (let x = fx0; x < fx1; x++) for (let z = fz0; z < fz1; z++) {
      const dark = (x + z) & 1;
      P.flat(x + 0.5, 0.14, z + 0.5, 0.98, 0.98, dark ? 0x3c1612 : 0x17301f, 0.05);
      P.flat(x + 0.5, 0.143, z + 0.5, 0.42, 0.42, dark ? 0x6a241c : 0x6e5424, 0.04, Math.PI / 4);
    }
    for (const z of [fz0, fz1]) P.box((fx0 + fx1) / 2, 0.14, z, fx1 - fx0 + 0.16, 0.03, 0.1, BRASS);
    for (const x of [fx0, fx1]) P.box(x, 0.14, (fz0 + fz1) / 2, 0.1, 0.03, fz1 - fz0 + 0.16, BRASS);

    /* the stage, along the north wall */
    const sx0 = ax + 3, sx1 = ax + 13, front = az + 2, h = STAGE_H;
    P.box((sx0 + sx1) / 2, h / 2, az + 1, sx1 - sx0, h, 2, DARKWOOD, { noTop: true });
    for (let k = 0; k < 10; k++) P.flat((sx0 + sx1) / 2, h + 0.002, az + 0.1 + k * 0.2, sx1 - sx0, 0.19, shadeHex(0x7a5630, 0.86 + hash(k, 7, 44) * 0.26), 0.02);
    for (let k = 0; k < (sx1 - sx0) * 4; k++) P.box(sx0 + 0.125 + k * 0.25, h / 2 - 0.02, front + (k % 2 ? 0.012 : 0.035), 0.24, h - 0.06, 0.04, k % 2 ? shadeHex(RED, 0.72) : RED);
    P.box((sx0 + sx1) / 2, h - 0.02, front + 0.03, sx1 - sx0 + 0.08, 0.06, 0.09, GOLD);
    for (const x of [sx0 - 0.02, sx1 + 0.02]) { P.box(x, h / 2, az + 1, 0.08, h + 0.02, 2.02, BEAM); }
    /* cloths behind the players, each with a gilt device */
    const back = az + 0.06;
    for (const [i, x] of [sx0 + 1.4, (sx0 + sx1) / 2, sx1 - 1.4].entries()) {
      const col = [GREEN, RED, BLUE][i], top = i === 1 ? 2.75 : 2.45, w = i === 1 ? 2.1 : 1.5;
      for (const s of [-1, 1]) { P.box(x + s * (w / 2 + 0.07), (top + h) / 2, back + 0.02, 0.09, top - h, 0.09, BEAM); P.lump(x + s * (w / 2 + 0.07), top + 0.06, back + 0.02, 0.08, 0.08, 0.08, GOLD, i); }
      P.box(x, top, back + 0.03, w + 0.14, 0.07, 0.07, BEAM);
      for (let k = 0; k < 5; k++) P.plate(x - w / 2 + (k + 0.5) * w / 5, (top + 0.95) / 2, back + 0.04 + (k % 2) * 0.012, w / 5 + 0.01, top - 0.95, k % 2 ? shadeHex(col, 0.8) : col, 0.02);
      for (let k = 0; k < 5; k++) { const u = x - w / 2 + (k + 0.5) * w / 5; P.tri([u - w / 10, 0.95, back + 0.05], [u, 0.72, back + 0.05], [u + w / 10, 0.95, back + 0.05], k % 2 ? shadeHex(col, 0.8) : col); }
      /* a crown of five points, a star either side */
      const y = (top + 1.05) / 2 + 0.05, z = back + 0.07;
      if (i === 1) {
        P.plate(x, y - 0.14, z, 0.62, 0.11, GOLD);
        for (let k = -2; k <= 2; k++) P.tri([x + k * 0.124 - 0.062, y - 0.09, z], [x + k * 0.124 + 0.062, y - 0.09, z], [x + k * 0.155, y + 0.24 - Math.abs(k) * 0.04, z], GOLD);
      } else for (let k = 0; k < 4; k++) { const a = k * Math.PI / 4; P.box(x, y, z, 0.52 - (k % 2) * 0.22, 0.055, 0.012, GOLD, { rz: a }); }
    }
    for (const x of [sx0 + 0.25, sx1 - 0.25]) { P.cyl(x, h, front - 0.25, 0.07, 0.05, h + 0.55, 6, IRON); E.box(x, h + 0.66, front - 0.25, 0.14, 0.18, 0.14, 0xe8a038); P.cyl(x, h + 0.76, front - 0.25, 0.13, 0.01, h + 0.88, 4, IRON); glows.push([x, front - 0.2]); }

    /* tables, barrels: where the world has them */
    for (let y = az; y < bz; y++) for (let x = ax; x < bx; x++) {
      const o = obj[id(x, y)];
      if (o?.t !== 'revel' || (o.k !== 'table' && o.k !== 'keg')) continue;
      const yaw = o.face || 0;
      P.at(x + 0.5, 0.12, y + 0.5, yaw, () => E.at(x + 0.5, 0.12, y + 0.5, yaw, () => (o.k === 'table' ? table(P, E, x * 7 + y) : kegs(P, x + y))));
    }

    /* posts round the walls carry the bunting and the chains */
    const posts = (xs, z) => xs.map((x) => [x, 2.45, z]);
    const north = posts([ax + 0.1, ax + 3, bx - 3, bx - 0.1], az + 0.1), south = posts([ax + 0.1, ax + 4, ax + 8, ax + 12, bx - 0.1], bz - 0.1);
    const side = (x) => [az + 0.1, az + 4, az + 8, bz - 0.1].map((z) => [x, 2.45, z]);
    const west = side(ax + 0.1), east = side(bx - 0.1);
    for (const p of [...south, ...west.slice(1, -1), ...east.slice(1, -1), north[0], north[3]]) {
      P.box(p[0], 1.3, p[2], 0.13, 2.45, 0.13, BEAM); P.box(p[0], 2.56, p[2], 0.19, 0.08, 0.19, GOLD);
    }
    let s = 0;
    for (const run of [west, east, south]) for (let i = 1; i < run.length; i++, s++) {
      bunting(P, run[i - 1], run[i], 0.3, s);
      chain(P, [run[i - 1][0], 1.75, run[i - 1][2]], [run[i][0], 1.75, run[i][2]], 0.42, s);
    }
    bunting(P, north[0], [ax + 3, 2.6, az + 0.1], 0.3, 2); bunting(P, [bx - 3, 2.6, az + 0.1], north[3], 0.3, 4);
    /* across the hall, high enough to walk and see under */
    for (const i of [1, 2]) bunting(P, [west[i][0], 2.55, west[i][2]], [east[i][0], 2.55, east[i][2]], 0.5, i * 2);

    /* lamps on the side walls, each with a pool of light */
    for (const z of [az + 2, az + 6, az + 10]) for (const [x, out] of [[ax + 0.03, 1], [bx - 0.03, -1]]) {
      P.box(x + out * 0.08, 1.3, z, 0.16, 0.035, 0.05, IRON);
      E.box(x + out * 0.16, 1.45, z, 0.1, 0.16, 0.1, 0xe8a038);
      P.cyl(x + out * 0.16, 1.54, z, 0.11, 0.01, 1.66, 4, IRON); P.box(x + out * 0.16, 1.34, z, 0.13, 0.04, 0.13, IRON);
      glows.push([x + out * 0.5, z]);
    }
    return set.group();
  }

  /* ---------- outside ---------- */
  /** Banners by the door and pennants under the eaves, added to the hall's own walls. */
  function dressing(ox, oz, wallH) {
    const [x0, y0, x1, y1] = rect, door = y0 + 7.5;
    const low = paints({ plain: mats.plain, ember: mats.ember }, ox, oz), high = paints({ plain: mats.plain }, ox, oz);
    const P = low.plain, E = low.ember, H = high.plain;
    for (const s of [-1.5, 1.5]) {
      const z = door + s, col = s < 0 ? RED : GREEN;
      P.box(x0 - 0.2, 1.25, z, 0.1, 2.5, 0.1, BEAM); P.lump(x0 - 0.2, 2.58, z, 0.09, 0.09, 0.09, GOLD, 3);
      P.box(x0 - 0.3, 2.34, z, 0.28, 0.05, 0.05, IRON);
      P.at(x0 - 0.31, 0, z, -Math.PI / 2, () => {
        P.plate(0, 1.85, 0, 0.5, 0.94, col); P.tri([-0.25, 1.38, 0], [0, 1.1, 0], [0.25, 1.38, 0], col);
        for (let k = 0; k < 4; k++) P.box(0, 1.85, 0.012, 0.3 - (k % 2) * 0.13, 0.04, 0.008, GOLD, { rz: k * Math.PI / 4 });
      });
      E.box(x0 - 0.16, 1.62, door + s * 0.52, 0.13, 0.2, 0.13, 0xe8a038); P.box(x0 - 0.08, 1.76, door + s * 0.52, 0.18, 0.04, 0.05, IRON); P.cyl(x0 - 0.16, 1.72, door + s * 0.52, 0.12, 0.01, 1.84, 4, IRON);
    }
    /* a gilt crown over the door, to say what the place is for */
    H.at(x0 - 0.12, 0, door, -Math.PI / 2, () => {
      H.box(0, 2.38, 0, 1.1, 0.62, 0.07, DARKWOOD);
      H.box(0, 2.24, 0.05, 0.66, 0.11, 0.03, GOLD);
      for (let k = -2; k <= 2; k++) { H.tri([k * 0.132 - 0.066, 2.29, 0.06], [k * 0.132 + 0.066, 2.29, 0.06], [k * 0.16, 2.62 - Math.abs(k) * 0.045, 0.06], GOLD); H.lump(k * 0.16, 2.63 - Math.abs(k) * 0.045, 0.06, 0.03, 0.03, 0.03, k % 2 ? GREEN : RED, k + 3); }
    });
    /* the gable over the door: a long banner of the house, and pennants swagged across the face */
    H.at(x0 - 0.2, 0, door, -Math.PI / 2, () => {
      H.box(0, 4.82, 0, 1.5, 0.09, 0.09, BEAM); for (const u of [-0.75, 0.75]) H.lump(u, 4.82, 0, 0.09, 0.09, 0.09, GOLD, 4);
      for (let k = 0; k < 5; k++) { const u = -0.52 + k * 0.26, col = k % 2 ? shadeHex(RED, 0.78) : RED; H.plate(u, 4.05, 0.04, 0.265, 1.5, col, 0.02); H.tri([u - 0.13, 3.3, 0.04], [u, 3.04, 0.04], [u + 0.13, 3.3, 0.04], col); }
      H.plate(0, 3.9, 0.07, 0.8, 0.13, GOLD);
      for (let k = -2; k <= 2; k++) H.tri([k * 0.16 - 0.08, 3.96, 0.07], [k * 0.16 + 0.08, 3.96, 0.07], [k * 0.2, 4.44 - Math.abs(k) * 0.07, 0.07], GOLD);
      bunting(H, [-4.6, 3.35, 0], [-0.8, 4.75, 0], 0.4, 1); bunting(H, [0.8, 4.75, 0], [4.6, 3.35, 0], 0.4, 3);
    });
    /* pennants under the eaves, all the way round */
    const y = Math.min(wallH - 0.12, 2.75), m = 0.22, corners = [[x0 - m, y, y0 - m], [x1 + 1 + m, y, y0 - m], [x1 + 1 + m, y, y1 + 1 + m], [x0 - m, y, y1 + 1 + m]];
    for (let i = 0; i < 4; i++) {
      const a = corners[i], b = corners[(i + 1) % 4], n = 3;
      for (let k = 0; k < n; k++) bunting(H, sagAt(a, b, 0, k / n), sagAt(a, b, 0, (k + 1) / n), 0.22, i + k);
    }
    return { still: low.group(), upper: high.group() };
  }

  /* ---------- the chest and the winch, drawn about their own tile ---------- */
  function chest() {
    const set = paints({ plain: mats.plain, ember: mats.ember }, 0, 0), P = set.plain;
    const w = 0.92, d = 0.56, h = 0.44;
    P.box(0, h / 2 + 0.02, 0, w, h - 0.04, d, 0x5a3418, { grime: 0.25, noTop: true });
    P.box(0, 0.035, 0, w + 0.07, 0.07, d + 0.07, BRASS);
    for (const x of [-w / 2 + 0.03, -0.2, 0.2, w / 2 - 0.03]) P.box(x, h / 2 + 0.02, 0, 0.07, h, d + 0.035, BRASS);
    for (const z of [-d / 2 - 0.005, d / 2 + 0.005]) P.box(0, h - 0.02, z, w + 0.04, 0.07, 0.03, GOLD);
    for (const x of [-w / 2, w / 2]) P.box(x, h - 0.02, 0, 0.03, 0.07, d, GOLD);
    P.box(0, 0.27, d / 2 + 0.035, 0.17, 0.2, 0.025, GOLD); P.box(0, 0.29, d / 2 + 0.052, 0.04, 0.05, 0.008, 0x17120e); P.box(0, 0.25, d / 2 + 0.052, 0.018, 0.05, 0.008, 0x17120e);
    /* the domed lid, thrown back on its hinges */
    P.at(0, h, -d / 2, 0, () => {
      const steps = 6, r = d / 2;
      for (let i = 0; i < steps; i++) {
        const a = Math.PI * i / steps, b = Math.PI * (i + 1) / steps, y = (t) => Math.sin(t) * r * 0.7, z = (t) => r - Math.cos(t) * r;
        const q = [[-w / 2, y(a), z(a)], [w / 2, y(a), z(a)], [w / 2, y(b), z(b)], [-w / 2, y(b), z(b)]];
        P.quad(q[3], q[2], q[1], q[0], 0x6a3e1c); P.quad(q[0], q[1], q[2], q[3], 0x341c0c);
        for (const x of [-w / 2 + 0.03, -0.2, 0.2, w / 2 - 0.03]) P.beam([x, y(a) + 0.008, z(a)], [x, y(b) + 0.008, z(b)], 0.055, BRASS);
        for (const s of [-1, 1]) { P.tri([s * w / 2, 0, r], [s * w / 2, y(a), z(a)], [s * w / 2, y(b), z(b)], 0x4a2812); P.tri([s * w / 2, 0, r], [s * w / 2, y(b), z(b)], [s * w / 2, y(a), z(a)], 0x4a2812); }
      }
    }, -1.95);
    /* heaped to the brim */
    for (let k = 0; k < 46; k++) {
      const u = (hash(k, 3, 51) - 0.5) * (w - 0.16), v = (hash(3, k, 52) - 0.5) * (d - 0.14), up = h - 0.04 + 0.13 * (1 - Math.abs(u) / (w / 2)) * (1 - Math.abs(v) / (d / 2)) + hash(k, k, 53) * 0.03;
      P.cyl(u, up, v, 0.055, 0.055, up + 0.018, 7, k % 3 ? 0xc8a23c : 0x9a7a28);
    }
    for (const [u, v, c] of [[-0.2, 0.06, RED], [0.16, -0.08, BLUE], [0.27, 0.1, GREEN], [-0.04, -0.1, PLUM]]) P.lump(u, h + 0.1, v, 0.055, 0.06, 0.055, c, 7, 0.08);
    return set.group();
  }

  /* brass wheels, a rope, a long handle, and the board that counts down, on its two chains */
  function winch(boardMat) {
    const g = new THREE.Group();
    const set = paints({ plain: mats.plain, ember: mats.ember }, 0, 0), P = set.plain;
    P.box(0, 0.06, 0, 0.92, 0.12, 0.7, shadeHex(STONE, 0.75)); P.box(0, 0.22, 0, 0.74, 0.2, 0.52, STONE, { grime: 0.3 }); P.box(0, 0.35, 0, 0.8, 0.07, 0.58, shadeHex(STONE, 1.12));
    const wheel = (x, y, z, r, teeth, col) => {
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; P.box(x + Math.cos(a) * r, y + Math.sin(a) * r, z, r * 0.56, 0.05, 0.06, col, { rz: a + Math.PI / 2 }); }
      for (let i = 0; i < 3; i++) P.box(x, y, z, r * 2, 0.032, 0.04, shadeHex(col, 0.85), { rz: i * Math.PI / 3 });
      for (let i = 0; i < teeth; i++) { const a = i * Math.PI * 2 / teeth; P.box(x + Math.cos(a) * (r + 0.045), y + Math.sin(a) * (r + 0.045), z, 0.045, 0.045, 0.05, col, { rz: a }); }
      P.box(x, y, z + 0.04, 0.08, 0.08, 0.06, GOLD);
    };
    for (const x of [-0.3, 0.02]) P.box(x, 0.56, -0.05, 0.05, 0.4, 0.09, DARKWOOD);
    wheel(-0.14, 0.72, 0.03, 0.22, 0, BRASS); wheel(0.14, 0.58, 0.09, 0.11, 8, GOLD);
    for (let i = 0; i < 4; i++) P.cyl(-0.34, 0.39 + i * 0.022, 0.16, 0.11 - (i % 2) * 0.012, 0.11 - (i % 2) * 0.012, 0.41 + i * 0.022, 9, 0x8a744a, { open: true });
    for (const x of [-0.56, 0.56]) { P.box(x, 1.18, -0.3, 0.09, 2.36, 0.09, BEAM); P.box(x, 0.04, -0.3, 0.2, 0.08, 0.3, DARKWOOD); P.lump(x, 2.42, -0.3, 0.08, 0.09, 0.08, GOLD, 5); }
    P.box(0, 2.28, -0.3, 1.24, 0.1, 0.11, BEAM);
    P.beam([-0.14, 0.94, 0.03], [-0.14, 2.24, -0.28], 0.022, 0x8a744a);
    for (const x of [-0.34, 0.34]) for (let i = 0; i < 4; i++) P.box(x, 2.18 - i * 0.085, -0.26, i % 2 ? 0.05 : 0.018, 0.075, i % 2 ? 0.018 : 0.05, IRON);
    P.box(0, 1.64, -0.275, 1.02, 0.5, 0.05, DARKWOOD);
    for (const [bx, by, bw, bh] of [[0, 1.89, 1.06, 0.045], [0, 1.39, 1.06, 0.045], [-0.51, 1.64, 0.045, 0.54], [0.51, 1.64, 0.045, 0.54]]) P.box(bx, by, -0.25, bw, bh, 0.05, GOLD);
    g.add(set.group());
    const face = new THREE.Mesh(new THREE.PlaneBufferGeometry(0.96, 0.45), boardMat);
    face.position.set(0, 1.64, -0.245); face.userData.dyn = true; g.add(face);
    /* the handle stands up until somebody pulls it */
    const lever = new THREE.Group(); lever.position.set(0.3, 0.4, 0.08);
    const h = paints({ plain: mats.plain }, 0, 0), L = h.plain;
    L.box(0, 0.32, 0, 0.06, 0.66, 0.06, IRON); L.box(0, 0.68, 0, 0.1, 0.2, 0.1, WOOD2); L.lump(0, 0.81, 0, 0.075, 0.075, 0.075, RED, 9, 0.05);
    lever.add(h.group()); lever.traverse((c) => (c.userData.dyn = true)); lever.rotation.z = -0.42; g.add(lever);
    g.userData.lever = lever;
    return g;
  }
  /* what each bard holds, drawn about the player's own feet, facing +z */
  function instrument(kind) {
    const set = paints({ plain: mats.plain }, 0, 0), P = set.plain;
    if (kind === 'lute') {
      P.lump(0.1, 1.04, 0.25, 0.19, 0.15, 0.09, 0x9a6a2e, 3, 0.03); P.box(0.1, 1.04, 0.34, 0.07, 0.07, 0.015, 0x20140c);
      P.beam([0.02, 1.09, 0.3], [-0.36, 1.34, 0.27], 0.05, DARKWOOD); P.box(-0.39, 1.36, 0.27, 0.1, 0.06, 0.04, GOLD, { rz: -0.55 });
    } else if (kind === 'drum') {
      P.cyl(0, 0.72, 0.38, 0.2, 0.24, 1.02, 10, RED, { cap: 0xb8a882 }); for (const y of [0.74, 0.97]) P.cyl(0, y, 0.38, 0.245, 0.245, y + 0.04, 10, GOLD, { open: true });
      for (const u of [-0.17, 0.17]) P.beam([u, 0.72, 0.38], [u * 1.3, 0, 0.44], 0.04, DARKWOOD);
    } else {
      P.beam([0, 1.56, 0.14], [0.05, 1.2, 0.5], 0.04, 0x8a5a2c); P.box(0.053, 1.18, 0.52, 0.07, 0.07, 0.07, GOLD);
    }
    return set.group();
  }
  return { room, dressing, chest, winch, instrument };
}
