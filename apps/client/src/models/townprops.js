// Street dressing: market stalls, paving, and the working clutter round houses. None of it blocks a tile,
// so it is kept low, against walls or in back yards, and off doorways and roads.
import { painter, mute, shadeHex } from './paint.js';

const BEAM = 0x34261a, WOOD = 0x6e4c2e, WOOD2 = 0x87623c, DARKWOOD = 0x4a3322, IRON = 0x2e2c2e, STRAW = 0xa8904e, CANVAS = 0x8a7c60;

export function townProps(env) {
  const { mats, hash, hW, tl, obj, W, pigment, barrel } = env;
  const free = (x, y, ways) => { const t = tl(x, y); return (t === 0 || t === 3 || t === 8 || (ways && (t === 2 || t === 11))) && !obj[y * W + x]; };

  /* a market stall, painted about its own spot facing +z */
  function stall(home, seed, sells) {
    const P = painter(), dye = pigment(home, 0.5, 0.66);
    for (const [x, z, h] of [[-0.85, -0.55, 2.22], [0.85, -0.55, 2.22], [-0.85, 0.6, 1.88], [0.85, 0.6, 1.88]]) P.box(x, h / 2, z, 0.085, h, 0.085, DARKWOOD, { grime: 0.3, rz: (hash(seed, x > 0 ? 1 : 0, 991) - 0.5) * 0.04 });
    /* counter of rough boards */
    for (let k = 0; k < 8; k++) P.box(-0.8 + k * 0.23, 0.48, 0.43, 0.21, 0.82, 0.46, shadeHex(WOOD, 0.8 + hash(seed, k, 992) * 0.35), { grime: 0.3 });
    P.box(0, 0.92, 0.45, 1.86, 0.07, 0.6, WOOD2);
    P.box(0, 0.8, -0.48, 1.7, 0.06, 0.34, WOOD);
    for (const [x, c] of [[-0.55, 0x8c5c3c], [-0.2, 0x5c6a5a], [0.3, 0x74572f]]) P.cyl(x, 0.83, -0.48, 0.1, 0.07, 1.05, 7, c);
    /* wares: what this one sells */
    const kind = (sells + seed) % 4;
    for (let k = 0; k < 5; k++) {
      const x = -0.68 + k * 0.34, q = hash(seed, k, 993);
      if (kind === 0) { /* roots and greens in baskets */
        P.cyl(x, 0.955, 0.45, 0.11, 0.15, 1.07, 8, 0x7c5c34, { open: true });
        for (let i = 0; i < 4; i++) P.lump(x + (i % 2 - 0.5) * 0.1, 1.06 + (i === 3 ? 0.05 : 0), 0.45 + ((i >> 1) - 0.5) * 0.1, 0.065, 0.06, 0.065, [0x7a2e26, 0x55702e, 0x9a6a2a, 0x8a7a50, 0x5a2e4a][k], k + i);
      } else if (kind === 1) { /* bolts of cloth */
        const c = mute([0x8a3a30, 0x2e5a70, 0x6a7a34, 0x9a7a30, 0x5a3a6a][k], 0.6, 0.85);
        P.box(x, 1.03, 0.45, 0.24, 0.13, 0.46, c, { ry: (q - 0.5) * 0.4 }); P.box(x, 1.12, 0.42, 0.2, 0.07, 0.4, shadeHex(c, 1.25), { ry: (q - 0.5) * 0.7 });
      } else if (kind === 2) { /* pots and crocks */
        P.cyl(x, 0.955, 0.45, 0.07, 0.12, 1.08, 8, k % 2 ? 0x8c5c3c : 0x6a6458, { open: true }); P.cyl(x, 1.08, 0.45, 0.12, 0.055, 1.17, 8, k % 2 ? 0x8c5c3c : 0x6a6458); P.cyl(x, 1.17, 0.45, 0.055, 0.075, 1.21, 8, 0x4a3424);
      } else { /* loaves and cheeses */
        if (k % 2) { P.cyl(x, 0.955, 0.45, 0.13, 0.13, 1.05, 10, 0xa88c3c); P.cyl(x, 1.05, 0.45, 0.11, 0.11, 1.12, 10, 0xb89a48); }
        else for (let i = 0; i < 3; i++) P.lump(x + (i - 1) * 0.07, 1.0 + (i === 1 ? 0.07 : 0), 0.45 + (i === 1 ? 0 : 0.06), 0.11, 0.065, 0.08, 0x8a5c2c, k + i);
      }
    }
    P.box(-0.6, 0.2, 0.86, 0.34, 0.4, 0.32, 0x74572f, { ry: 0.25 }); P.lump(0.62, 0.17, 0.86, 0.2, 0.22, 0.18, 0x8d7c5c, seed);
    /* sagging, patched canvas with a ragged edge; the colour has weathered to the undyed weave in places */
    const nx = 7, nz = 3, at = (i, j) => [-1.0 + i * 2.0 / nx, 2.27 - j * 0.14 - Math.sin(i / nx * Math.PI) * 0.09 - Math.sin(j / nz * Math.PI) * 0.05 + (hash(seed + i, j, 994) - 0.5) * 0.04, -0.72 + j * 1.55 / nz];
    const both = (q, c) => { P.face(q, c, 0.05); P.face(q.slice().reverse(), shadeHex(c, 0.55), 0.05); };
    for (let i = 0; i < nx; i++) {
      const stripe = i % 2 ? CANVAS : dye;
      for (let j = 0; j < nz; j++) both([at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j)], shadeHex(stripe, 0.86 + hash(seed + i, j + 9, 995) * 0.24));
      const a = at(i, nz), b = at(i + 1, nz), drop = 0.09 + hash(seed, i, 996) * 0.16;
      both([[a[0], a[1], a[2]], [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - drop, a[2] + 0.02], [b[0], b[1], b[2]]], shadeHex(stripe, 0.8));
    }
    for (let k = 0; k < 3; k++) {
      const i = hash(seed, k, 997) * (nx - 1) | 0, j = hash(k, seed, 998) * (nz - 0.01) | 0, lift = (p) => [p[0], p[1] + 0.012, p[2]];
      const a = at(i + 0.15, j + 0.2), b = at(i + 0.95, j + 0.15), c = at(i + 0.9, j + 0.8), d = at(i + 0.2, j + 0.75);
      P.face([d, c, b, a].map(lift), [0x6a5a44, 0x9a8c70, 0x54463a][k], 0.04);
    }
    P.beam([-0.95, 1.9, 0.62], [0.95, 1.9, 0.62], 0.06, BEAM);
    return P.mesh(mats.plain);
  }

  /* flagstones on a settlement's paved tiles, cobbles here and there on its roads */
  function paving(P, x, y, sort) {
    const t = tl(x, y), h = hW(x + 0.5, y + 0.5), base = sort === 'court' ? 0x4a4844 : sort === 'capital' ? 0x625e58 : sort === 'city' ? 0x6c665d : 0x70675a;
    if (t === 11) {
      /* two courses of slabs, their joints staggered tile by tile */
      for (let j = 0; j < 2; j++) {
        const cut = 0.3 + hash(x, y * 2 + j, 1001) * 0.4;
        for (const [a, b, k] of [[0, cut, 0], [cut, 1, 1]]) {
          const q = hash(x * 2 + k, y * 2 + j, 1002), c = shadeHex(base, 0.78 + q * 0.4), top = h + 0.045 + q * 0.012;
          P.quad([x + a + 0.02, top, y + j / 2 + 0.48], [x + b - 0.02, top, y + j / 2 + 0.48], [x + b - 0.02, top, y + j / 2 + 0.02], [x + a + 0.02, top, y + j / 2 + 0.02], c, 0.03);
        }
      }
    } else if (t === 10) {
      for (let k = 0; k < 7; k++) {
        const a = x + hash(x * 9 + k, y, 1003) * 0.82, b = y + hash(x, y * 9 + k, 1004) * 0.82, s = 0.12 + hash(k, x, y) * 0.1, top = h + 0.04;
        P.quad([a, top, b + s], [a + s * 1.2, top, b + s * 0.9], [a + s, top, b], [a - s * 0.1, top, b + s * 0.1], shadeHex(base, 0.82 + hash(k, y, x) * 0.34), 0.03);
      }
    }
  }

  /* ---------- clutter ---------- */
  const wheel = (P, x, y, z, r) => {
    for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5; P.box(x, y + Math.sin(a) * r, z + Math.cos(a) * r, 0.07, r * 0.64, 0.07, DARKWOOD, { rx: -a }); }
    for (let k = 0; k < 4; k++) P.box(x, y, z, 0.035, r * 1.9, 0.04, WOOD, { rx: k * Math.PI / 4 });
    P.box(x, y, z, 0.13, 0.11, 0.11, IRON);
  };
  const YARD = {
    cart(P, seed) {
      P.box(0, 0.5, 0, 0.62, 0.07, 1.15, WOOD);
      for (const x of [-0.3, 0.3]) { P.box(x, 0.66, 0, 0.05, 0.26, 1.15, WOOD2); for (const z of [-0.52, 0, 0.52]) P.box(x, 0.66, z, 0.07, 0.32, 0.07, DARKWOOD); }
      P.box(0, 0.64, -0.56, 0.6, 0.22, 0.05, WOOD2);
      wheel(P, -0.37, 0.34, -0.15, 0.33); wheel(P, 0.37, 0.34, -0.15, 0.33);
      for (const x of [-0.22, 0.22]) P.beam([x, 0.47, 0.55], [x, 0.04, 1.15], 0.055, DARKWOOD);
      if (seed % 2) { P.lump(0, 0.68, -0.1, 0.3, 0.2, 0.42, STRAW, seed); P.lump(0.05, 0.66, 0.25, 0.24, 0.16, 0.25, shadeHex(STRAW, 0.85), seed + 1); }
      else { P.lump(-0.08, 0.68, -0.2, 0.19, 0.2, 0.19, 0x8d7c5c, seed); P.box(0.08, 0.66, 0.22, 0.32, 0.26, 0.32, WOOD2, { ry: 0.3 }); }
    },
    hay(P, seed) {
      for (const [x, y, z, ry] of [[-0.24, 0.17, 0, 0.1], [0.3, 0.17, 0.05, -0.25], [0.0, 0.48, 0.02, 0.45]]) {
        P.box(x, y, z, 0.52, 0.32, 0.36, shadeHex(STRAW, 0.85 + hash(seed, x * 9 | 0, 1005) * 0.25), { ry, grime: 0.3 });
        for (const q of [-0.13, 0.13]) P.box(x + q * Math.cos(ry), y, z - q * Math.sin(ry), 0.03, 0.335, 0.375, 0x6a5630, { ry });
      }
      P.box(0.5, 0.55, -0.14, 0.035, 1.1, 0.035, WOOD, { rz: 0.22 }); for (let k = -1; k <= 1; k++) P.box(0.39 + k * 0.05, 1.12, -0.14, 0.016, 0.2, 0.016, IRON, { rz: 0.22 });
    },
    trough(P) {
      for (const [x, z, w, d] of [[0, -0.17, 1.1, 0.06], [0, 0.17, 1.1, 0.06], [-0.53, 0, 0.06, 0.3], [0.53, 0, 0.06, 0.3]]) P.box(x, 0.3, z, w, 0.24, d, WOOD);
      P.box(0, 0.2, 0, 1.04, 0.04, 0.32, DARKWOOD); P.box(0, 0.36, 0, 1.0, 0.012, 0.28, 0x243438, { jit: 0.02 });
      for (const x of [-0.42, 0.42]) P.box(x, 0.09, 0, 0.1, 0.2, 0.42, DARKWOOD);
    },
    woodpile(P, seed) {
      for (let row = 0; row < 3; row++) for (let k = 0; k < 5 - row; k++) {
        const x = -0.36 + k * 0.18 + row * 0.09, y = 0.09 + row * 0.15, lean = hash(k, row + seed, 1006) - 0.5;
        P.box(x, y, 0, 0.165, 0.155, 0.48, 0x4c3524, { rz: lean });
        for (const z of [-0.243, 0.243]) P.box(x, y, z, 0.105, 0.1, 0.008, 0xa68a5e, { rz: lean });
      }
      for (const x of [-0.52, 0.52]) P.box(x, 0.24, 0, 0.06, 0.48, 0.08, BEAM);
    },
    sawhorse(P, seed) {
      for (const x of [-0.32, 0.32]) for (const d of [-1, 1]) P.beam([x, 0, d * 0.2], [x, 0.52, -d * 0.06], 0.06, WOOD);
      P.box(0, 0.54, 0, 0.95, 0.13, 0.13, 0x5c4028); for (const x of [-0.48, 0.48]) P.box(x, 0.54, 0, 0.008, 0.09, 0.09, 0xa68a5e);
      P.box(0.1, 0.65, 0, 0.3, 0.12, 0.015, 0x8a9096, { rz: 0.2 }); P.box(0.28, 0.73, 0, 0.09, 0.1, 0.04, DARKWOOD);
      P.cyl(-0.55, 0, 0.3, 0.15, 0.17, 0.28, 8, 0x5c4028, { cap: 0xa68a5e }); P.box(-0.55, 0.45, 0.3, 0.035, 0.36, 0.035, WOOD2, { rz: 0.5 }); P.box(-0.54, 0.31, 0.3, 0.14, 0.09, 0.04, IRON, { rz: 0.5 });
      for (let k = 0; k < 9; k++) P.box(-0.2 + hash(seed, k, 1007) * 0.6, 0.012, 0.12 + hash(k, seed, 1008) * 0.35, 0.05, 0.02, 0.035, 0xb89a68, { ry: k });
    },
    barrels(P, seed) {
      barrel(P, -0.2, -0.05); barrel(P, 0.22, 0.06, 0.48, 0.17);
      P.box(0.05, 0.16, 0.38, 0.34, 0.32, 0.32, 0x74572f, { ry: 0.4 + seed % 3 });
    },
    washing(P, seed) {
      for (const x of [-0.95, 0.95]) { P.box(x, 0.9, 0, 0.075, 1.8, 0.075, DARKWOOD, { rz: x * 0.03 }); P.box(x, 1.77, 0, 0.07, 0.05, 0.22, WOOD); }
      P.beam([-0.95, 1.77, 0], [0, 1.66, 0], 0.018, 0x9a8a6a); P.beam([0, 1.66, 0], [0.95, 1.77, 0], 0.018, 0x9a8a6a);
      let x = -0.8;
      for (let k = 0; k < 4; k++) {
        const w = 0.22 + hash(seed, k, 1009) * 0.2, h = 0.28 + hash(k, seed, 1010) * 0.34, y = 1.66 + Math.abs(x + w / 2) * 0.11, c = [0xa89e86, 0x6e5a56, 0x56665e, 0x8c7a56, 0x9a948a][(seed + k) % 5];
        const q = [[x, y - h, 0.05], [x + w, y - h + 0.04, 0.07], [x + w, y, 0], [x, y, 0]];
        P.face(q, c); P.face(q.slice().reverse(), c);
        x += w + 0.08;
      }
      P.cyl(0.55, 0, 0.3, 0.13, 0.17, 0.2, 8, 0x7c5c34, { cap: 0x8a8070 });
    },
    board(P, seed) {
      for (const x of [-0.42, 0.42]) P.box(x, 0.75, 0, 0.08, 1.5, 0.08, DARKWOOD);
      P.box(0, 1.14, 0, 0.92, 0.62, 0.045, WOOD);
      for (let k = 0; k < 5; k++) {
        const x = -0.3 + (k % 3) * 0.29 + (k > 2 ? 0.12 : 0), y = k > 2 ? 0.98 : 1.28, ry = (hash(seed, k, 1011) - 0.5) * 0.3;
        P.box(x, y, 0.027, 0.22, 0.25, 0.006, 0xb8aa86, { rz: ry }); for (let l = 0; l < 3; l++) P.box(x, y + 0.05 - l * 0.055, 0.032, 0.15, 0.012, 0.004, 0x4a3a2a, { rz: ry });
      }
      P.box(0, 1.52, 0, 1.08, 0.06, 0.2, 0x4f3a26);
    },
  };

  /* a bed of turned earth with rows of something, and a broken low fence on two sides */
  function plot(P, x, y, seed) {
    const h = hW(x + 0.5, y + 0.5);
    P.box(x + 0.5, h + 0.02, y + 0.5, 0.94, 0.06, 0.94, 0x3e2e20, { jit: 0.02 });
    const crop = seed % 3;
    for (let r = 0; r < 3; r++) {
      const z = y + 0.2 + r * 0.3;
      P.box(x + 0.5, h + 0.065, z, 0.86, 0.05, 0.13, 0x4a3726);
      for (let k = 0; k < 4; k++) {
        const cx = x + 0.17 + k * 0.22 + (hash(x + k, y + r, 1012) - 0.5) * 0.06;
        if (crop === 0) P.lump(cx, h + 0.15, z, 0.09, 0.08, 0.09, 0x4e6434, k + r * 5);
        else if (crop === 1) for (let i = -1; i <= 1; i++) P.box(cx + i * 0.03, h + 0.18, z + i * 0.02, 0.018, 0.22, 0.018, 0x6a7436, { rz: i * 0.35 });
        else { P.lump(cx, h + 0.12, z, 0.07, 0.05, 0.07, 0x45592c, k); if (k % 2) P.lump(cx + 0.03, h + 0.14, z + 0.03, 0.05, 0.05, 0.05, 0x8a5a26, k + r); }
      }
    }
  }
  function fence(P, a, b, seed) {
    const n = 3;
    for (let k = 0; k <= n; k++) {
      const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n, h = hW(x, z);
      P.box(x, h + 0.22, z, 0.07, 0.46, 0.07, DARKWOOD, { rz: (hash(seed, k, 1013) - 0.5) * 0.16 });
      if (k === n) break;
      const x2 = a[0] + (b[0] - a[0]) * (k + 1) / n, z2 = a[1] + (b[1] - a[1]) * (k + 1) / n;
      for (const y of [0.18, 0.36]) if (hash(seed + k, y * 100 | 0, 1014) > 0.12) P.beam([x, h + y, z], [x2, hW(x2, z2) + y + (hash(seed, k, 1015) - 0.5) * 0.08, z2], 0.035, WOOD);
    }
  }
  function graves(P, x, y) {
    for (let k = 0; k < 2; k++) {
      const gx = x + 0.28 + k * 0.45, gz = y + 0.25, h = hW(gx, gz), q = hash(x + k, y, 1016), lean = (q - 0.5) * 0.2;
      if (q < 0.65) { P.box(gx, h + 0.22, gz, 0.26, 0.44, 0.08, 0x77736a, { rz: lean, grime: 0.3 }); P.cyl(gx - Math.sin(lean) * 0.44, h + 0.41, gz, 0.13, 0.05, h + 0.52, 7, 0x77736a); }
      else { P.box(gx, h + 0.25, gz, 0.07, 0.52, 0.06, 0x5c4630, { rz: lean }); P.box(gx - lean * 0.1, h + 0.37, gz, 0.26, 0.065, 0.055, 0x5c4630, { rz: lean }); }
      P.lump(gx, h + 0.03, gz + 0.35, 0.16, 0.08, 0.3, 0x4a4030, k + x);
    }
  }

  /**
   * What lies about one house: `P` paints into the chunk's mesh; only tiles inside `box` are dressed here,
   * so each is done once, by the chunk it stands in.
   */
  function yard(P, rect, door, style, kind, box) {
    const [x0, y0, x1, y1] = rect, inBox = (x, y) => x >= box[0] && x < box[2] && y >= box[1] && y < box[3];
    const nearDoor = (x, y) => door && Math.abs(x - door.x) + Math.abs(y - door.y) < 3 && (x - door.x) * door.nx + (y - door.y) * door.ny > -1;
    /* the ring one tile out from the walls, and the ring beyond it, keeping clear of the doorway */
    const spots = (d) => {
      const out = [];
      for (let x = x0 - d; x <= x1 + d; x++) for (const y of [y0 - d, y1 + d]) out.push({ x, y, along: Math.PI / 2 });
      for (let y = y0 - d + 1; y <= y1 + d - 1; y++) for (const x of [x0 - d, x1 + d]) out.push({ x, y, along: 0 });
      return out.filter((s) => !nearDoor(s.x, s.y)).map((s) => ({ ...s, q: hash(s.x, s.y, 1017 + d) })).sort((a, b) => a.q - b.q);
    };
    const used = new Set(), mark = (x, y) => used.add(x + ':' + y), taken = (x, y) => used.has(x + ':' + y);
    const put = (name, s, seed) => {
      mark(s.x, s.y);
      if (!inBox(s.x, s.y)) return;
      /* pushed up against whichever side the house is on */
      const px = s.along === 0 ? (s.x < x0 ? 0.24 : -0.24) : 0, pz = s.along ? (s.y < y0 ? 0.2 : -0.2) : 0;
      P.at(s.x + 0.5 + px, hW(s.x + 0.5 + px, s.y + 0.5 + pz), s.y + 0.5 + pz, s.along, () => YARD[name](P, seed));
    };
    const want = {
      smithy: ['woodpile', 'barrels', 'cart'], inn: ['board', 'cart', 'barrels', 'woodpile'], shop: ['cart', 'barrels'],
      bank: ['board'], elder: ['woodpile'], house: style === 'village' ? ['woodpile', 'hay', 'trough', 'cart', 'sawhorse', 'barrels'] : ['woodpile', 'sawhorse', 'barrels', 'cart'],
    }[kind] || [];
    const seed = x0 * 31 + y0 * 17;
    const ring = spots(1);
    const count = kind === 'house' ? (style === 'village' ? 2 : 1 + (hash(x0, y0, 1018) > 0.6 ? 1 : 0)) : Math.min(2, want.length);
    for (let n = 0, made = 0; n < ring.length && made < count; n++) {
      const s = ring[n];
      /* long things need their neighbours along the wall clear too */
      const dx = s.along ? 1 : 0, dy = s.along ? 0 : 1;
      if (!free(s.x, s.y) || taken(s.x, s.y) || taken(s.x - dx, s.y - dy) || taken(s.x + dx, s.y + dy)) continue;
      /* nor where a cart or a woodpile would reach into something standing on the next tile */
      if (obj[(s.y - dy) * W + s.x - dx] || obj[(s.y + dy) * W + s.x + dx]) continue;
      put(want[(made + (kind === 'house' ? seed : 0)) % want.length], s, seed + made);
      made++;
    }
    /* back yards: washing, beds of vegetables, the odd grave behind the elder's */
    const back = spots(2);
    if (kind === 'house' || kind === 'inn') for (const s of back) {
      const dx = s.along ? 1 : 0, dy = s.along ? 0 : 1;
      if (hash(x0, y0, 1019) < 0.3 || !free(s.x, s.y) || !free(s.x - dx, s.y - dy) || !free(s.x + dx, s.y + dy)) continue;
      mark(s.x, s.y);
      if (inBox(s.x, s.y)) P.at(s.x + 0.5, hW(s.x + 0.5, s.y + 0.5), s.y + 0.5, s.along ? 0 : Math.PI / 2, () => YARD.washing(P, seed));
      break;
    }
    if (style !== 'city' && (kind === 'house' || kind === 'elder') && hash(x0, y0, 1020) < (style === 'village' ? 0.75 : 0.35)) {
      let made = 0;
      for (const s of back) {
        if (made >= 2 || !free(s.x, s.y) || taken(s.x, s.y)) continue;
        const next = [[s.x + (s.along ? 1 : 0), s.y + (s.along ? 0 : 1)]].find(([x, y]) => free(x, y) && !taken(x, y));
        for (const [x, y] of [[s.x, s.y], ...(next ? [next] : [])]) {
          mark(x, y); made++;
          if (!inBox(x, y)) continue;
          if (kind === 'elder') graves(P, x, y);
          else {
            plot(P, x, y, seed);
            /* rails on the two sides away from the house */
            const fz = y < y0 ? y + 0.02 : y + 0.98, fx = x < x0 ? x + 0.02 : x + 0.98;
            if (s.along) fence(P, [x + 0.02, fz], [x + 0.98, fz], seed + x);
            else fence(P, [fx, y + 0.02], [fx, y + 0.98], seed + y);
          }
        }
      }
    }
  }

  return { stall, paving, yard };
}
