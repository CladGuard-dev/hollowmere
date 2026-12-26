// Ore rocks and outcrops. Each ore differs in outline as well as colour, so it can be told apart on a
// phone: lumps, slabs, blocks, stacked seams, prisms, nuggets, spires and floating shards.
import { builder, lodGeometry, proto, rnd } from './natkit.js';

export const ORE = {
  // worked out: a low dark socket with the broken rim of the rock round it, and no colour anywhere
  rockx(b) {
    b.blob(0, 0, 0, 0.56, 0.055, 0.52, 0x2a241e, 3, 0.2);
    b.blob(0.02, 0.04, 0, 0.3, 0.035, 0.27, 0x0e0c0b, 5, 0.2, 0);
    for (let k = 0; k < 7; k++) {
      const a = k * 0.9, h = 0.1 + rnd(k, 8) * 0.14;
      b.spike(Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4, Math.cos(a) * 0.47, h, Math.sin(a) * 0.47, 0.13, 4, k % 2 ? 0x3d3934 : 0x35312d, k);
    }
    for (let k = 0; k < 5; k++) b.blob(Math.cos(k * 2.1) * (0.18 + k * 0.08), 0.06, Math.sin(k * 2.1) * (0.18 + k * 0.08), 0.07, 0.045, 0.06, 0x47423c, 50 + k, 0.35);
  },
  tin(b) { // low pale dome studded with silver plates
    b.blob(0, 0.26, 0, 0.55, 0.4, 0.5, 0x5f5e59, 2, 0.2);
    b.blob(0.42, 0.14, 0.22, 0.28, 0.22, 0.26, 0x56554f, 3);
    for (let k = 0; k < 6; k++) {
      const a = k * 1.1, r = k ? 0.36 : 0;
      b.blob(Math.cos(a) * r, k ? 0.44 + rnd(k, 1) * 0.12 : 0.66, Math.sin(a) * r, 0.17, 0.07, 0.14, 0xa3acab, 10 + k, 0.25, 0.35);
    }
  },
  copper(b) { // brown boulder split by tilted orange slabs, green where the weather got in
    b.blob(-0.08, 0.3, 0, 0.5, 0.44, 0.48, 0x5a4436, 4, 0.22);
    b.blob(0.4, 0.16, -0.18, 0.26, 0.24, 0.26, 0x4e3c30, 5);
    b.box(0.16, 0.5, 0.08, 0.2, 0.66, 0.5, 0xc06a30, 0.4, 0.24, 0, 0.55);
    b.box(-0.26, 0.42, 0.18, 0.14, 0.5, 0.36, 0xd07c3a, 1.7, -0.14, 0.12, 0.5);
    b.box(0.02, 0.36, -0.36, 0.34, 0.4, 0.14, 0xb45f2c, -0.3, 0, -0.14, 0.6);
    for (let k = 0; k < 5; k++) b.blob(Math.cos(k * 1.4) * 0.4, 0.22 + rnd(k, 2) * 0.3, Math.sin(k * 1.4) * 0.4, 0.11, 0.07, 0.1, 0x4f8a72, 20 + k);
  },
  iron(b) { // hard rust-red blocks
    const C = [0x6a3526, 0x7c3f2a, 0x55302a];
    b.box(-0.08, 0.28, 0, 0.56, 0.58, 0.5, C[0], 0.3, 0.06, 0, 0.84);
    b.box(0.34, 0.2, 0.2, 0.34, 0.4, 0.34, C[1], 0.8, 0.02, 0.03, 0.82);
    b.box(-0.32, 0.14, -0.3, 0.34, 0.28, 0.3, C[2], 1.2, 0, 0, 0.8);
    b.box(-0.04, 0.66, 0, 0.3, 0.24, 0.28, C[1], 1.0, 0.04, -0.02, 0.7);
    for (let k = 0; k < 6; k++) b.blob(Math.cos(k * 1.2) * 0.34, 0.2 + rnd(k, 3) * 0.38, Math.sin(k * 1.2) * 0.3, 0.09, 0.08, 0.09, 0xb0673c, 30 + k, 0.3);
  },
  coal(b) { // stacked black seams with a cold gloss
    const C = [0x141519, 0x1d1f27, 0x2a2d38];
    for (let k = 0; k < 5; k++) b.box((rnd(k, 4) - 0.5) * 0.18, 0.06 + k * 0.135, (rnd(k, 5) - 0.5) * 0.14, 0.92 - k * 0.14, 0.125, 0.7 - k * 0.09, C[k % 3], k * 0.5, 0.04, 0, 0.9);
    b.box(0.44, 0.1, 0.3, 0.28, 0.2, 0.24, C[2], 0.9, 0, 0, 0.6);
    b.blob(-0.42, 0.1, 0.34, 0.16, 0.13, 0.15, C[1], 40, 0.35, 0.6);
    b.blob(0.3, 0.08, -0.42, 0.13, 0.11, 0.12, C[2], 41, 0.35, 0.6);
  },
  cobalt(b) { // tall blue prisms out of pale grey stone
    b.blob(0, 0.16, 0, 0.55, 0.27, 0.5, 0x55595f, 6, 0.2);
    [[0, 0, 0.02, 1.05, 0.15], [0.26, 0.12, 0.2, 0.74, 0.11], [-0.27, 0.08, -0.14, 0.82, 0.12], [-0.12, 0.3, -0.34, 0.54, 0.09], [0.24, -0.24, 0.18, 0.62, 0.09]]
      .forEach(([x, z, lean, h, r], i) => {
        const tx = x + x * 0.5 + lean * 0.2, tz = z + z * 0.5, c = i % 2 ? 0x2f62c4 : 0x3f7ad6;
        b.tube([[x, 0.14, z], [x + (tx - x) * 0.72, h * 0.76, z + (tz - z) * 0.72]], [r, r * 0.85], 4, c);
        b.spike(x + (tx - x) * 0.72, h * 0.76, z + (tz - z) * 0.72, tx, h, tz, r * 0.85, 4, 0x78a8ee);
      });
  },
  gold(b) { // dark slate veined and heaped with bright nuggets
    b.blob(-0.05, 0.3, 0, 0.5, 0.46, 0.46, 0x34302e, 7, 0.22);
    b.blob(0.38, 0.14, 0.2, 0.28, 0.2, 0.26, 0x3c3733, 8);
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4, e = 0.1 + rnd(k, 6) * 1.2;
      b.blob(Math.cos(a) * 0.45 * Math.cos(e) - 0.05, 0.3 + Math.sin(e) * 0.4, Math.sin(a) * 0.42 * Math.cos(e), 0.12, 0.1, 0.11, k % 3 ? 0xe0ac2a : 0xf4cd52, 50 + k, 0.35, 0.3);
    }
    for (let k = 0; k < 3; k++) b.blob(0.3 - k * 0.3, 0.05, 0.48 - k * 0.04, 0.07, 0.05, 0.07, 0xe0ac2a, 60 + k);
  },
  gloomstone(b) { // a claw of violet-black spires
    b.blob(0, 0.14, 0, 0.52, 0.24, 0.5, 0x2b2533, 9, 0.25);
    for (let k = 0; k < 6; k++) {
      const a = k * 1.05 + 0.3, r = k ? 0.3 : 0, h = k ? 0.6 + rnd(k, 7) * 0.45 : 1.3;
      b.spike(Math.cos(a) * r, 0.1, Math.sin(a) * r, Math.cos(a) * r * 2.1, h, Math.sin(a) * r * 2.1, k ? 0.13 : 0.2, 4, k % 2 ? 0x56397a : 0x6f4aa0, a);
      if (k % 2) b.spike(Math.cos(a) * r * 1.4, h * 0.45, Math.sin(a) * r * 1.4, Math.cos(a) * r * 2.6, h * 0.7, Math.sin(a) * r * 2.6, 0.06, 3, 0xa884d8);
    }
  },
  void(b) { // a cracked black base, shards lifted clean off it, a cold light in the gap
    b.blob(0, 0.16, 0, 0.54, 0.27, 0.52, 0x14161d, 11, 0.3);
    b.disc(0, 0.44, 0, 0.26, 7, 0x3fd8d0, 2);
    for (let k = 0; k < 5; k++) b.box(Math.cos(k * 1.26) * 0.42, 0.21, Math.sin(k * 1.26) * 0.4, 0.3, 0.045, 0.05, 0x3fd8d0, -k * 1.26);
    b.spike(0, 0.72, 0, 0.04, 1.34, 0, 0.19, 4, 0x1b1e29);
    b.spike(0, 0.72, 0, 0, 0.55, 0, 0.19, 4, 0x3fb8c0);
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1, x = Math.cos(a) * 0.4, z = Math.sin(a) * 0.4, y = 0.62 + k * 0.1;
      b.spike(x, y, z, x * 1.15, y + 0.28, z * 1.15, 0.09, 4, 0x222634);
      b.spike(x, y, z, x, y - 0.1, z, 0.09, 4, 0x3fb8c0);
    }
  },
  marrow(b) { // old bone-pale stone, split, with something red in the grain
    b.blob(0, 0.2, 0, 0.56, 0.34, 0.5, 0x3a322e, 13, 0.24);
    b.spike(-0.16, 0.1, 0.04, -0.34, 1.04, 0.1, 0.22, 5, 0xbdb29a, 1);
    b.spike(0.18, 0.12, -0.08, 0.3, 0.82, -0.14, 0.19, 5, 0xa89c84, 2);
    b.spike(0.06, 0.1, 0.26, 0.12, 0.56, 0.42, 0.13, 4, 0xbdb29a, 3);
    for (let k = 0; k < 7; k++) b.blob(Math.cos(k * 2.3) * 0.36, 0.24 + rnd(k, 13) * 0.34, Math.sin(k * 2.3) * 0.34, 0.07, 0.05, 0.065, 0x8a2a22, 90 + k, 0.3, 0.3);
  },
  chalk(b) { // a bed of bone-white chalk broken out of black soil, the ends of old bones in it
    b.blob(0, 0.12, 0, 0.6, 0.2, 0.54, 0x24211d, 21, 0.2);
    for (const [x, z, r, h] of [[-0.18, 0.02, 0.26, 0.34], [0.2, -0.1, 0.2, 0.28], [0.08, 0.24, 0.17, 0.22]]) b.blob(x, 0.2, z, r, h, r * 0.9, 0xcfc8b4, 30 + h * 100, 0.3);
    for (let k = 0; k < 5; k++) { const a = k * 1.4, x = Math.cos(a) * 0.3, z = Math.sin(a) * 0.3, y = 0.34 + rnd(k, 21) * 0.2; b.spike(x, y, z, x * 1.6, y + 0.16, z * 1.6, 0.045, 4, 0xb4a888, k); }
  },
  aether(b) { // dark stone split by leaning violet crystals, motes hanging above
    b.blob(0, 0.14, 0, 0.5, 0.24, 0.46, 0x26222e, 12, 0.26);
    [[0, 0, 0, 0, 0.98, 0.14], [0.22, 0.14, 0.5, 0.3, 0.66, 0.1], [-0.24, 0.08, -0.55, 0.14, 0.72, 0.11], [0.02, -0.26, 0.12, -0.5, 0.5, 0.09], [-0.1, 0.28, -0.2, 0.52, 0.46, 0.08]]
      .forEach(([x, z, lx, lz, h, r], i) => b.spike(x, 0.1, z, x + lx * 0.5, h, z + lz * 0.5, r, 4, i % 2 ? 0x8a5ad0 : 0xa878f0, i));
    for (let k = 0; k < 5; k++) b.blob(Math.cos(k * 1.3) * 0.34, 0.72 + rnd(k, 12) * 0.5, Math.sin(k * 1.3) * 0.34, 0.035, 0.05, 0.035, 0xd8c0ff, 70 + k, 0.2, 0);
  },
  // the three older ores of the first quarries
  rust(b) {
    ORE.tin.base(b, 0x5f5a54, 0x9a5028, 1);
  },
  grey(b) {
    ORE.tin.base(b, 0x4c4b4a, 0x9cb4c6, 2);
  },
  dusk(b) {
    ORE.tin.base(b, 0x2f2e38, 0x5668b8, 3);
  },
};
ORE.tin.base = (b, rock, ore, s) => {
  b.blob(0, 0.3, 0, 0.52, 0.42, 0.48, rock, s, 0.22);
  b.blob(0.4, 0.15, 0.18, 0.28, 0.22, 0.26, rock, s + 9);
  for (let k = 0; k < 6; k++) {
    const a = k * 1.7 + s, e = 0.2 + rnd(k, s) * 0.9;
    b.blob(Math.cos(a) * 0.44 * Math.cos(e), 0.3 + Math.sin(e) * 0.36, Math.sin(a) * 0.44 * Math.cos(e), 0.13, 0.11, 0.12, ore, s * 7 + k, 0.3, 0.3);
  }
};
/* what each ore looks like from across a field: its bulk, height and the colour of the seam */
const FAR = {
  tin: [0x5f5e59, 0xc3c9c6, 0.6], copper: [0x5a4436, 0xc06a30, 0.75], iron: [0x6a3526, 0x7c3f2a, 0.7], coal: [0x17181d, 0x2a2d38, 0.65],
  cobalt: [0x55595f, 0x3f7ad6, 1.0], gold: [0x34302e, 0xe0ac2a, 0.75], gloomstone: [0x2b2533, 0x6f4aa0, 1.25], void: [0x14161d, 0x3fb8c0, 1.3],
  aether: [0x26222e, 0xa878f0, 1.0], chalk: [0x2e2a26, 0xcfc8b4, 0.6], marrow: [0x3a322e, 0xbdb29a, 1.0], rockx: [0x3d3934, 0x35312d, 0.22], rust: [0x5f5a54, 0x9a5028, 0.65], grey: [0x4c4b4a, 0x9cb4c6, 0.65], dusk: [0x2f2e38, 0x5668b8, 0.65],
};

export function makeOres(THREE) {
  const geo = {}, counts = {};
  for (const k in FAR) {
    const [rock, seam, h] = FAR[k];
    const far = proto((f) => {
      f.spike(0, 0, 0, 0.1, h * 0.62, 0.05, 0.62, 5, rock);
      f.spike(-0.1, 0.12, -0.05, -0.02, h, 0, 0.26, 4, seam, 0.7);
      f.spike(0.2, 0.1, 0.14, 0.32, h * 0.66, 0.24, 0.18, 3, seam);
    });
    const l = lodGeometry(THREE, proto(ORE[k]), far);
    geo[k] = l.geo;
    counts[k] = l.counts;
  }
  return { geo, counts };
}

/* ---------- outcrops: what stands on the boulder tiles, which nobody can walk through ---------- */
const crag = (b, s, cols, tall) => {
  // weathered strata: rough beds of alternating stone, each set a little off the one below, then a broken tooth
  let y = 0, w = 0.74;
  const beds = 4;
  for (let k = 0; k < beds; k++) {
    const h = (tall / beds) * (1.15 - k * 0.08), x = (rnd(s, k) - 0.5) * 0.3, z = (rnd(s, k, 1) - 0.5) * 0.3;
    b.blob(x, y + h * 0.45, z, w, h * 0.74, w * 0.86, cols[k % 2], s * 13 + k, 0.3, 0.3);
    b.box(x * 1.3, y + h * 0.9, z * 1.3, w * 1.25, 0.09, w * 1.05, cols[2], rnd(s, k, 2) * 3, (rnd(s, k, 3) - 0.5) * 0.2, 0, 0.86);
    if (k % 2) b.blob(x + w * 0.6, y + h, z, w * 0.34, 0.06, w * 0.28, k > 1 ? 0x77724e : 0x454c2c, s * 7 + k, 0.4);
    y += h * 0.86;
    w *= 0.84;
  }
  b.spike((rnd(s, 9) - 0.5) * 0.3, y - 0.12, 0, (rnd(s, 10) - 0.5) * 0.7, y + tall * 0.34, (rnd(s, 11) - 0.5) * 0.4, w * 0.6, 4, cols[1], s);
  b.spike(0.3, y - 0.2, 0.15, 0.55, y + tall * 0.14, 0.25, w * 0.4, 3, cols[0], s);
  b.blob(0.56, 0.14, 0.38, 0.32, 0.25, 0.3, cols[2], s * 3);
  b.blob(-0.52, 0.1, -0.34, 0.26, 0.2, 0.26, cols[0], s * 5);
};
const basalt = (b, s) => {
  b.blob(0.1, 0.2, 0.2, 0.62, 0.42, 0.56, 0x2a282e, s * 9, 0.4);
  for (let k = 0; k < 6; k++) {
    if (k && rnd(s, k, 6) < 0.2) continue;
    const a = k * 1.05 + s, r = k ? 0.4 : 0, h = (k ? 0.35 + rnd(s, k) * rnd(s, k, 7) * 2.6 : [3.0, 1.3, 2.1][s % 3]) * (0.75 + rnd(s, 8) * 0.5);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    b.tube([[x, -0.1, z], [x * 1.12, h, z * 1.12]], [0.25, 0.21], 6, k % 2 ? 0x25232a : 0x302e36);
    b.spike(x * 1.12, h, z * 1.12, x * 1.2, h + 0.1 + rnd(s, k, 2) * 0.35, z * 1.2, 0.21, 6, 0x3d3a44);
  }
};
/* the bones of something enormous, half sunk */
const ribs = (b, s) => {
  const bone = 0x9a9078, old = 0x6e6656;
  b.tube([[-0.9, 0.12, 0], [-0.3, 0.42, 0], [0.4, 0.34, 0], [0.95, 0.08, 0]], [0.09, 0.12, 0.11, 0.07], 5, old);
  for (let k = 0; k < 4; k++) {
    const x = -0.55 + k * 0.36, h = 1.55 - Math.abs(k - 1.4) * 0.28;
    for (const d of [-1, 1]) {
      if (rnd(s, k, d + 2) < 0.16) continue; // some have broken away
      b.tube([[x, 0.3, 0], [x - 0.04, h * 0.66, d * 0.46], [x - 0.02, h, d * 0.4], [x + 0.04, h * 1.08, d * 0.16]], [0.075, 0.06, 0.045, 0.012], 4, bone);
    }
  }
  b.blob(1.05, 0.2, 0.05, 0.3, 0.22, 0.24, bone, s * 2, 0.15);
  b.spike(1.2, 0.2, 0.05, 1.6, 0.04, 0.05, 0.13, 4, bone);
};
const stones = (b, s, moss) => {
  b.blob(0, 0.45, 0, 0.66, 0.72, 0.6, 0x55524c, s, 0.26);
  b.blob(0.42, 0.2, 0.3, 0.36, 0.3, 0.34, 0x4a4843, s + 1);
  b.blob(-0.4, 0.16, -0.28, 0.3, 0.26, 0.3, 0x5f5c55, s + 2);
  if (moss) b.blob(-0.06, 1.0, 0.02, 0.45, 0.14, 0.4, moss, s + 3, 0.35);
};

const variants = (n, fn) => Array.from({ length: n }, (_, i) => proto((b) => fn(b, i + 1)));
/** Outcrop prototypes by country. */
export function makeOutcrops() {
  return {
    highland: variants(3, (b, s) => crag(b, s, [0x595048, 0x7a6c5c, 0x433c36], 1.6 + s * 0.55)),
    basalt: variants(3, (b, s) => basalt(b, s)),
    ash: variants(2, (b, s) => crag(b, s + 20, [0x57534f, 0x67625c, 0x45423f], 0.9 + s * 0.4)),
    ribs: variants(2, (b, s) => ribs(b, s)),
    mossy: variants(3, (b, s) => stones(b, s * 4, 0x354024)),
  };
}
