// What lies on the ground, country by country: composed clusters with bare ground between them,
// the road surface and what stands beside it, the water's edge, and the crags on blocked tiles.
// Rule for every piece here: a tile you can walk onto only ever carries something low.
import { proto, rnd } from './natkit.js';
import { makeOutcrops } from './rocks.js';

const TAU = 6.2832;
const CELL = 7; // one composition at most to a cell

/* ---------- prototypes ---------- */
const many = (n, fn) => Array.from({ length: n }, (_, i) => proto((b) => fn(b, i + 1)));

const flat = (b, x, z, len, w, turn, hex, y = 0.02, k = 1) => {
  const c = Math.cos(turn), s = Math.sin(turn), hx = (c * len) / 2, hz = (s * len) / 2, ox = (-s * w) / 2, oz = (c * w) / 2;
  b.quad([x - hx - ox, y, z - hz - oz], [x + hx - ox, y, z + hz - oz], [x + hx + ox, y, z + hz + oz], [x - hx + ox, y, z - hz + oz], hex, [x, y - 1, z], k);
};

const P = {
  fern: many(3, (b, s) => {
    for (let k = 0; k < 7; k++) {
      const a = k * 0.9 + s, len = 0.3 + rnd(s, k) * 0.18, hex = [0x34491f, 0x40561f, 0x2a3c1c][k % 3];
      const c = Math.cos(a), n = Math.sin(a), mid = [c * len * 0.6, 0.24 + rnd(s, k, 1) * 0.1, n * len * 0.6], tip = [c * len, 0.08, n * len];
      b.tri([0, 0.02, 0], [mid[0] - n * 0.08, mid[1], mid[2] + c * 0.08], [mid[0] + n * 0.08, mid[1], mid[2] - c * 0.08], hex, [0, -1, 0]);
      b.tri([mid[0] - n * 0.08, mid[1], mid[2] + c * 0.08], tip, [mid[0] + n * 0.08, mid[1], mid[2] - c * 0.08], hex, [0, -1, 0], 1.1);
    }
  }),
  bush: many(3, (b, s) => {
    b.blob(0, 0.11, 0, 0.19, 0.15, 0.17, 0x223018, s * 9, 0.45, 0.45);
    for (let k = 0; k < 14; k++) {
      const a = k * 2.4 + s, q = 0.25 + rnd(s, k) * 0.2, y = 0.12 + rnd(s, k, 1) * 0.3;
      b.spike(Math.cos(a) * 0.08, 0.08, Math.sin(a) * 0.08, Math.cos(a) * q, y, Math.sin(a) * q, 0.075, 3, [0x2c3b1e, 0x3a4a23, 0x273619][k % 3], a);
    }
  }),
  shroom: many(3, (b, s) => {
    for (let k = 0; k < 5; k++) {
      const a = k * 2.3 + s, r = k * 0.055, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.07 + rnd(s, k) * 0.09, c = [0x7a3a26, 0x8a6a42, 0xa89a78][s % 3];
      b.tube([[x, 0, z], [x, h, z]], [0.016, 0.012], 3, 0xb0a68c);
      b.spike(x, h, z, x, h + 0.05, z, 0.055 + rnd(s, k, 1) * 0.02, 6, c);
    }
  }),
  log: many(2, (b, s) => {
    b.tube([[-0.62, 0.1, 0], [0, 0.13, 0.05], [0.6, 0.09, -0.02]], [0.13, 0.12, 0.1], 6, 0x3c2e20);
    b.spike(-0.62, 0.1, 0, -0.64, 0.12, 0, 0.12, 6, 0x8a7250);
    b.tube([[0.14, 0.14, 0.03], [0.26, 0.3, 0.24]], [0.045, 0.012], 3, 0x3c2e20);
    for (let k = 0; k < 3; k++) b.blob(-0.35 + k * 0.34, 0.22, 0.02, 0.15, 0.05, 0.11, 0x3b4a20, s * 7 + k, 0.35);
    for (let k = 0; k < 3; k++) b.blob(-0.2 + k * 0.15, 0.09, 0.14, 0.055, 0.022, 0.05, 0xa08a5c, 30 + k, 0.2);
  }),
  litter: many(3, (b, s) => {
    for (let k = 0; k < 10; k++) flat(b, (rnd(s, k) - 0.5) * 0.9, (rnd(s, k, 1) - 0.5) * 0.9, 0.11, 0.07, rnd(s, k, 2) * TAU, [0x6a4820, 0x53381c, 0x3f3020, 0x74582a][k % 4], 0.03 + rnd(s, k, 3) * 0.015);
    for (let k = 0; k < 3; k++) flat(b, (rnd(s, k, 4) - 0.5) * 0.7, (rnd(s, k, 5) - 0.5) * 0.7, 0.42, 0.028, rnd(s, k, 6) * TAU, 0x241c12, 0.045);
  }),
  stones: many(3, (b, s) => {
    for (let k = 0; k < 4; k++) {
      const r = k ? 0.07 + rnd(s, k) * 0.07 : 0.19;
      b.blob(k ? (rnd(s, k, 1) - 0.5) * 0.8 : 0, r * 0.35, k ? (rnd(s, k, 2) - 0.5) * 0.8 : 0, r, r * 0.66, r * 0.9, [0x625e56, 0x56534c, 0x6e695f][k % 3], s * 11 + k, 0.34);
    }
  }),
  scree: many(3, (b, s) => {
    for (let k = 0; k < 7; k++) {
      const x = (rnd(s, k, 1) - 0.5) * 0.9, z = (rnd(s, k, 2) - 0.5) * 0.9, r = 0.05 + rnd(s, k, 3) * 0.08;
      b.spike(x, -0.01, z, x + (rnd(s, k, 4) - 0.5) * 0.08, r * 0.9, z + (rnd(s, k, 5) - 0.5) * 0.08, r, 4, [0x6e685e, 0x5a554e, 0x7b7468][k % 3], k);
    }
  }),
  heather: many(3, (b, s) => {
    for (let k = 0; k < 6; k++) {
      const a = k * 2.4 + s, r = Math.sqrt(k / 6) * 0.42, x = Math.cos(a) * r, z = Math.sin(a) * r;
      b.blob(x, 0.08, z, 0.18, 0.11, 0.18, 0x343520, s * 5 + k, 0.45, 0.35);
      for (let j = 0; j < 3; j++) b.spike(x + (j - 1) * 0.08, 0.12, z + (j % 2) * 0.05, x + (j - 1) * 0.14, 0.25 + rnd(s, k, j) * 0.08, z + (j % 2) * 0.1, 0.045, 3, [0x7a4272, 0x8c5280, 0x5e3458][(k + j) % 3]);
    }
  }),
  bloom: many(4, (b, s) => {
    const c = [0xb8b49a, 0xb89234, 0x7c4a78, 0x8c3a30][s - 1];
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4, r = Math.sqrt(k / 9) * 0.4, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.14 + rnd(s, k) * 0.16;
      b.spike(x, 0, z, x + 0.02, h, z, 0.012, 3, 0x435226);
      b.spike(x + 0.02, h - 0.01, z, x + 0.02, h + 0.035, z, 0.04, 4, c);
    }
    for (let k = 0; k < 5; k++) b.spike(Math.cos(k * 1.3) * 0.2, 0, Math.sin(k * 1.3) * 0.2, Math.cos(k * 1.3) * 0.4, 0.1, Math.sin(k * 1.3) * 0.4, 0.06, 3, 0x3d4c24);
  }),
  bramble: many(3, (b, s) => {
    for (let k = 0; k < 7; k++) {
      const a = k * 0.9 + s, q = 0.3 + rnd(s, k) * 0.24;
      const p1 = [Math.cos(a) * q * 0.4, 0.3 + rnd(s, k, 1) * 0.12, Math.sin(a) * q * 0.4], p2 = [Math.cos(a + 0.5) * q, 0.04, Math.sin(a + 0.5) * q];
      b.tube([[Math.cos(a + 3) * 0.1, 0, Math.sin(a + 3) * 0.1], p1, p2], [0.022, 0.016, 0.006], 3, 0x33261c);
      b.blob(p1[0], p1[1] - 0.05, p1[2], 0.11, 0.08, 0.11, [0x2b3a1c, 0x3a3a1e, 0x34261c][k % 3], s * 3 + k, 0.5);
    }
  }),
  thorn: many(3, (b, s) => {
    for (let k = 0; k < 8; k++) {
      const a = k * 0.8 + s, q = 0.36 + rnd(s, k) * 0.3, hex = [0x1c1613, 0x2a201a][k % 2];
      const p1 = [Math.cos(a) * q * 0.35, 0.34 + rnd(s, k, 1) * 0.16, Math.sin(a) * q * 0.35], p2 = [Math.cos(a + 0.7) * q, 0.02, Math.sin(a + 0.7) * q];
      b.tube([[Math.cos(a + 2.6) * 0.18, 0, Math.sin(a + 2.6) * 0.18], p1, p2], [0.035, 0.022, 0.004], 3, hex);
      for (let j = 0; j < 2; j++) {
        const t = 0.35 + j * 0.3, x = p1[0] + (p2[0] - p1[0]) * t, y = p1[1] + (p2[1] - p1[1]) * t, z = p1[2] + (p2[2] - p1[2]) * t;
        b.spike(x, y, z, x + (j ? 0.09 : -0.08), y + 0.1, z + 0.05, 0.016, 3, 0x4a3a2c);
      }
    }
  }),
  skull: many(2, (b, s) => {
    b.blob(0, 0.11, 0, 0.14, 0.12, 0.13, 0xb3a98e, s, 0.1, 0.2, 0);
    b.box(0.12, 0.05, 0, 0.12, 0.08, 0.13, 0xa3997f, 0);
    for (const d of [-1, 1]) {
      b.spike(0.085, 0.12, d * 0.055, 0.145, 0.12, d * 0.06, 0.035, 4, 0x15100c);
      if (s === 2) b.tube([[0, 0.18, d * 0.09], [-0.05, 0.3, d * 0.22], [0.08, 0.38, d * 0.24]], [0.035, 0.025, 0.004], 4, 0x8a806a);
    }
  }),
  bones: many(3, (b, s) => {
    for (let k = 0; k < 4; k++) {
      const x = (rnd(s, k) - 0.5) * 0.8, z = (rnd(s, k, 1) - 0.5) * 0.8, a = rnd(s, k, 2) * TAU, dx = Math.cos(a) * 0.2, dz = Math.sin(a) * 0.2;
      b.tube([[x - dx, 0.04, z - dz], [x + dx, 0.05, z + dz]], [0.028, 0.026], 4, [0xa89e84, 0x8e8570][k % 2]);
      for (const d of [-1, 1]) b.blob(x + dx * d, 0.05, z + dz * d, 0.055, 0.04, 0.05, 0xa89e84, k, 0.2);
    }
  }),
  cage: many(2, (b, s) => {
    for (let k = 0; k < 5; k++) {
      const x = -0.36 + k * 0.18, h = 0.4 - Math.abs(k - 2) * 0.06;
      for (const d of [-1, 1]) if (rnd(s, k, d + 1) > 0.15) b.tube([[x, -0.02, d * 0.34], [x + 0.02, h * 0.8, d * 0.24], [x + 0.03, h, d * 0.04]], [0.032, 0.026, 0.008], 4, 0x9c937c);
    }
    b.tube([[-0.45, 0.04, 0], [0.45, 0.06, 0]], [0.05, 0.04], 5, 0x857c68);
  }),
  banner: many(2, (b, s) => {
    const cloth = s === 1 ? 0x571a15 : 0x2e2a33;
    b.tube([[-0.75, 0.06, -0.1], [0.55, 0.24, 0.1]], [0.028, 0.025], 4, 0x3a2c1e);
    b.spike(0.55, 0.24, 0.1, 0.76, 0.27, 0.13, 0.05, 4, 0x6a625a);
    const y = 0.05;
    b.tri([-0.1, 0.14, 0], [0.45, 0.22, 0.09], [0.38, y, 0.52], cloth, [0, -1, 0]);
    b.tri([-0.1, 0.14, 0], [0.38, y, 0.52], [-0.02, y, 0.36], cloth, [0, -1, 0], 0.85);
    b.tri([-0.02, y, 0.36], [0.1, y, 0.44], [-0.16, y, 0.66], cloth, [0, -1, 0], 0.8);
    b.tri([0.38, y, 0.52], [0.2, y, 0.46], [0.24, y, 0.74], cloth, [0, -1, 0], 0.9);
    b.disc(0.18, 0.16, 0.24, 0.09, 5, 0x9a8a5a, 2);
  }),
  arms: many(2, (b, s) => {
    b.tube([[0, -0.05, 0], [0.09, 0.4, 0.02]], [0.02, 0.018], 4, 0x3a3230);
    b.box(0.075, 0.33, 0.015, 0.2, 0.035, 0.05, 0x56382a, 0.2);
    b.blob(0.3, 0.07, 0.18, 0.11, 0.09, 0.11, s === 1 ? 0x4a3226 : 0x3c3c40, s, 0.14);
    b.disc(-0.24, 0.04, 0.14, 0.17, 7, 0x3a241a, s);
    b.disc(-0.24, 0.055, 0.14, 0.06, 5, 0x5a5450, s);
  }),
  sink: many(2, (b, s) => {
    b.disc(0, 0.035, 0, 0.55, 9, 0x1b1613, s);
    b.disc(0.03, 0.045, 0.02, 0.34, 8, 0x0b0908, s + 3);
    for (let k = 0; k < 9; k++) {
      const a = k * 0.7 + s;
      b.spike(Math.cos(a) * 0.52, 0, Math.sin(a) * 0.52, Math.cos(a) * 0.45, 0.07 + rnd(s, k) * 0.09, Math.sin(a) * 0.45, 0.09, 4, [0x2e2723, 0x3a322c][k % 2], k);
    }
  }),
  drift: many(2, (b, s) => {
    b.disc(0, 0.035, 0, 0.55, 8, 0x3f3a36, s);
    b.disc(0.1, 0.045, -0.06, 0.3, 7, 0x48423d, s + 2);
    for (let k = 0; k < 5; k++) flat(b, (rnd(s, k) - 0.5) * 0.9, (rnd(s, k, 1) - 0.5) * 0.9, 0.2, 0.025, rnd(s, k, 2) * TAU, 0x1d1917, 0.06);
  }),
  shards: many(3, (b, s) => {
    for (let k = 0; k < 6; k++) {
      const x = (rnd(s, k) - 0.5) * 0.75, z = (rnd(s, k, 1) - 0.5) * 0.75;
      b.spike(x, -0.02, z, x + (rnd(s, k, 2) - 0.5) * 0.22, 0.12 + rnd(s, k, 3) * (k ? 0.2 : 0.32), z + (rnd(s, k, 4) - 0.5) * 0.22, 0.06 + rnd(s, k, 5) * 0.06, 4, [0x1b1a20, 0x2b2931, 0x38343d][k % 3], k);
    }
  }),
  puddle: many(4, (b, s) => {
    // two or three ragged lobes run together, black water with a dull gleam
    for (let k = 0; k < 2 + (s % 2); k++) {
      const x = (rnd(s, k) - 0.5) * 0.6, z = (rnd(s, k, 1) - 0.5) * 0.6, r = 0.28 + rnd(s, k, 2) * 0.28;
      b.disc(x, 0.022 + k * 0.001, z, r * 1.25, 9, 0x0c0d08, s * 7 + k);
      b.disc(x, 0.034 + k * 0.001, z, r, 8, 0x162226, s * 11 + k);
    }
    flat(b, (rnd(s, 9) - 0.5) * 0.4, (rnd(s, 8) - 0.5) * 0.4, 0.3, 0.025, rnd(s, 7), 0x49636a, 0.046);
    if (s > 2) for (let k = 0; k < 3; k++) b.disc(-0.25 + k * 0.18, 0.05, 0.16 - k * 0.11, 0.06, 6, 0x2c3b1c, s + k);
  }),
  sedge: many(3, (b, s) => {
    for (let k = 0; k < 11; k++) {
      const a = k * 2.4 + s, r = rnd(s, k) * 0.2, x = Math.cos(a) * r, z = Math.sin(a) * r, l = 0.12 + rnd(s, k, 1) * 0.18;
      b.spike(x, 0, z, x + Math.cos(a) * l, 0.24 + rnd(s, k, 2) * 0.22, z + Math.sin(a) * l, 0.025, 3, [0x4a4f26, 0x67602e, 0x39401f][k % 3]);
    }
  }),
  reeds: many(3, (b, s) => {
    for (let k = 0; k < 9; k++) {
      const x = (rnd(s, k) - 0.5) * 0.6, z = (rnd(s, k, 1) - 0.5) * 0.6, h = 0.7 + rnd(s, k, 2) * 0.55;
      b.spike(x, -0.1, z, x + (rnd(s, k, 3) - 0.5) * 0.22, h, z + (rnd(s, k, 4) - 0.5) * 0.22, 0.022, 3, [0x6a6434, 0x55592a, 0x7a6c3c][k % 3]);
      if (k < 3) b.tube([[x, h * 0.68, z], [x, h * 0.68 + 0.17, z]], [0.028, 0.028], 4, 0x3e2818);
    }
  }),
  pads: many(3, (b, s) => {
    for (let k = 0; k < 4; k++) b.disc((rnd(s, k) - 0.5) * 0.75, 0.008 + k * 0.004, (rnd(s, k, 1) - 0.5) * 0.75, 0.13 + rnd(s, k, 2) * 0.07, 8, [0x25391f, 0x31431f, 0x3c4522][k % 3], s + k);
    if (s === 1) b.spike(0.1, 0.01, 0.05, 0.1, 0.11, 0.05, 0.055, 6, 0xb4ab92);
  }),
  posts: many(2, (b, s) => {
    for (let k = 0; k < 3; k++) {
      const x = -0.3 + k * 0.3, h = 0.25 + rnd(s, k) * 0.35;
      b.tube([[x, -0.6, 0], [x + (rnd(s, k, 1) - 0.5) * 0.12, h, 0]], [0.075, 0.062], 5, 0x342718);
      b.spike(x, h - 0.02, 0, x + 0.02, h + 0.08, 0.02, 0.062, 5, 0x4a3a24);
    }
  }),
  cracks: many(4, (b, s) => {
    // dried ground split open: a crooked black line with a spur or two
    let x = -0.5, z = (rnd(s, 1) - 0.5) * 0.5;
    for (let k = 0; k < 4; k++) {
      const nx = x + 0.27, nz = z + (rnd(s, k, 2) - 0.5) * 0.45, a = Math.atan2(nz - z, nx - x);
      flat(b, (x + nx) / 2, (z + nz) / 2, Math.hypot(nx - x, nz - z) + 0.04, 0.05 - k * 0.006, a, 0x110e0e, 0.04);
      if (k & 1) flat(b, x + Math.cos(a + 1.3) * 0.13, z + Math.sin(a + 1.3) * 0.13, 0.26, 0.026, a + 1.3, 0x110e0e, 0.042);
      x = nx; z = nz;
    }
  }),
  cobbles: many(4, (b, s) => {
    for (let k = 0; k < 8; k++) {
      const x = ((k % 3) - 1) * 0.33 + (rnd(s, k) - 0.5) * 0.14, z = (((k / 3) | 0) - 1) * 0.33 + (rnd(s, k, 1) - 0.5) * 0.14;
      if (rnd(s, k, 2) < 0.18) continue;
      b.disc(x, 0.02 + rnd(s, k, 3) * 0.012, z, 0.15, 5, [0x6e675c, 0x5d574e, 0x7a7266, 0x514c44][(k + s) % 4], s * 13 + k);
    }
  }),
  seeds: many(4, (b, s) => {
    for (let k = 0; k < 7; k++) {
      const a = k * 2.4 + s, r = rnd(s, k) * 0.24, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.24 + rnd(s, k, 1) * 0.2;
      const tx = x + Math.cos(a) * 0.08, tz = z + Math.sin(a) * 0.08;
      b.spike(x, 0, z, tx, h, tz, 0.012, 3, 0x6e6434);
      b.spike(tx, h - 0.02, tz, tx + Math.cos(a) * 0.02, h + 0.09, tz, 0.028, 3, [0x8a7a46, 0x74663a][k % 2]);
    }
  }),
  weed: many(4, (b, s) => {
    // a low rosette of broad leaves
    for (let k = 0; k < 7; k++) {
      const a = k * 0.9 + s, len = 0.13 + rnd(s, k) * 0.12, c = Math.cos(a), n = Math.sin(a);
      b.tri([0, 0.015, 0], [c * len * 0.6 - n * 0.05, 0.07, n * len * 0.6 + c * 0.05], [c * len, 0.035, n * len], [0x3c4a22, 0x47552a, 0x33401f][k % 3], [0, -1, 0]);
      b.tri([0, 0.015, 0], [c * len, 0.035, n * len], [c * len * 0.6 + n * 0.05, 0.07, n * len * 0.6 - c * 0.05], [0x3c4a22, 0x47552a, 0x33401f][k % 3], [0, -1, 0], 0.9);
    }
  }),
  pebbles: many(4, (b, s) => {
    for (let k = 0; k < 4; k++) {
      const x = (rnd(s, k) - 0.5) * 0.7, z = (rnd(s, k, 1) - 0.5) * 0.7, r = 0.035 + rnd(s, k, 2) * 0.05;
      b.spike(x, -0.005, z, x + 0.01, r * 0.8, z, r, 4, [0x6a655a, 0x57534a, 0x746e62][k % 3], k + s);
    }
  }),
  milestone: many(1, (b) => {
    b.box(0, 0.17, 0, 0.24, 0.36, 0.15, 0x76716a, 0, 0.02, 0, 0.82);
    b.blob(0.01, 0.34, 0, 0.11, 0.07, 0.07, 0x76716a, 1, 0.1);
    for (let k = 0; k < 3; k++) b.box(0.01, 0.27 - k * 0.07, 0.078, 0.11 - k * 0.02, 0.022, 0.01, 0x2a2724);
    b.blob(-0.09, 0.03, 0.08, 0.12, 0.05, 0.1, 0x3b4222, 2, 0.4);
  }),
  cart: many(1, (b) => {
    // slumped on a broken axle, one wheel flat in the grass
    b.box(0, 0.17, 0, 1.0, 0.06, 0.6, 0x4a3624, 0, 0, 0.05);
    for (const d of [-1, 1]) b.box(0, 0.27, d * 0.3, 1.0, 0.16, 0.05, 0x3c2b1c, 0, 0, d * 0.03);
    b.box(-0.5, 0.25, 0, 0.05, 0.14, 0.56, 0x3c2b1c);
    b.tube([[0.5, 0.16, 0.14], [1.15, 0.03, 0.2]], [0.028, 0.024], 4, 0x3c2b1c);
    for (const [x, z, y] of [[0.6, -0.55, 0.05], [-0.3, 0.42, 0.14]]) {
      const ring = Array.from({ length: 9 }, (_, k) => [x + Math.cos((k / 8) * TAU) * 0.3, y > 0.1 ? y + Math.sin((k / 8) * TAU) * 0.14 : y, z + Math.sin((k / 8) * TAU) * (y > 0.1 ? 0.12 : 0.3)]);
      b.tube(ring, ring.map(() => 0.032), 4, 0x2c2218);
      for (let k = 0; k < 4; k++) b.tube([ring[k], ring[k + 4]], [0.016, 0.016], 3, 0x4a3624);
    }
    b.blob(-0.15, 0.27, 0, 0.2, 0.11, 0.17, 0x6a5c40, 3, 0.2);
  }),
  shrine: many(1, (b) => {
    b.box(0, 0.08, 0, 0.5, 0.18, 0.34, 0x5a564e, 0, 0, 0, 0.9);
    b.box(0, 0.3, 0, 0.3, 0.28, 0.18, 0x6c675e);
    b.spike(0, 0.43, 0, 0, 0.58, 0, 0.21, 4, 0x4e4a43, 0.785);
    b.box(0, 0.3, 0.092, 0.14, 0.17, 0.02, 0x17130f);
    b.spike(0, 0.24, 0.11, 0, 0.33, 0.11, 0.028, 4, 0xd89a3a);
    for (let k = 0; k < 5; k++) b.spike(-0.2 + k * 0.1, 0.16, 0.15, -0.2 + k * 0.1, 0.21, 0.16, 0.03, 4, [0x8c3a30, 0xb8b49a][k % 2]);
  }),
  wall: many(3, (b, s) => {
    for (let k = 0; k < 8; k++) {
      const x = -0.42 + (k % 4) * 0.28 + (rnd(s, k) - 0.5) * 0.08, up = k > 3;
      if (up && rnd(s, k, 3) < 0.4) continue;
      b.blob(x, up ? 0.24 : 0.08, (rnd(s, k, 1) - 0.5) * 0.08, 0.17, 0.1, 0.14, [0x67635a, 0x58544c, 0x736e63][(k + s) % 3], s * 17 + k, 0.24, 0.3, rnd(s, k, 2) * 0.6);
    }
    b.blob(0.2, 0.05, 0.2, 0.14, 0.07, 0.1, 0x34401f, s, 0.4);
  }),
  stubble: many(3, (b, s) => {
    // three furrows of turned earth with the cut stalks on the ridges
    for (let j = 0; j < 3; j++) {
      const z = -0.33 + j * 0.33;
      flat(b, 0, z + 0.14, 1.04, 0.13, 0, 0x2e2416, 0.03);
      for (let k = 0; k < 4; k++) if (rnd(s, j, k + 9) > 0.3) b.spike(-0.42 + k * 0.27 + rnd(s, j, k) * 0.12, 0, z + (rnd(s, k, j + 3) - 0.5) * 0.08, -0.38 + k * 0.27, 0.08 + rnd(s, k, j) * 0.09, z + 0.03, 0.035, 3, [0x6e5e2e, 0x5a4c26][(j + k) % 2]);
    }
  }),
};

/* ---------- compositions ---------- */
/* [prototype, pieces per tile at the heart] layered in each kind of cluster */
const SCENE = {
  meadow: [['bloom', 0.75]],
  thicket: [['bramble', 0.3], ['bush', 0.4], ['fern', 0.25]],
  rocks: [['stones', 0.5], ['scree', 0.25]],
  deadfall: [['log', 0.18], ['shroom', 0.3], ['fern', 0.3], ['litter', 0.5]],
  ferns: [['fern', 0.8], ['bush', 0.2], ['litter', 0.35]],
  fungus: [['shroom', 0.55], ['litter', 0.6], ['log', 0.08]],
  brake: [['bush', 0.55], ['fern', 0.4], ['bramble', 0.2]],
  mire: [['puddle', 0.8], ['sedge', 0.45]],
  tussock: [['sedge', 0.7], ['shroom', 0.08]],
  rot: [['log', 0.2], ['shroom', 0.3], ['puddle', 0.25]],
  heath: [['heather', 0.7], ['stones', 0.1]],
  fell: [['scree', 0.7], ['stones', 0.3]],
  thorns: [['thorn', 0.9], ['bones', 0.2]],
  grave: [['bones', 0.6], ['skull', 0.4], ['arms', 0.2], ['litter', 0.3]],
  carcass: [['bones', 0.55], ['skull', 0.25], ['thorn', 0.15]],
  banner: [['bones', 0.4], ['skull', 0.3], ['scree', 0.3], ['arms', 0.25]],
  sink: [['scree', 0.5], ['bones', 0.2], ['thorn', 0.2]],
  cinders: [['drift', 0.6], ['bones', 0.3], ['skull', 0.2], ['thorn', 0.2]],
  black: [['shards', 0.85], ['scree', 0.3], ['bones', 0.1]],
  pale: [['shroom', 0.5], ['thorn', 0.25], ['litter', 0.5]],
};
/* by REGION: share of cells that hold anything, and what they may hold */
const COUNTRY = [
  [0.4, ['meadow', 'meadow', 'thicket', 'rocks', 'deadfall']],
  [0.85, ['ferns', 'ferns', 'deadfall', 'fungus', 'brake', 'thicket']],
  [0.75, ['mire', 'mire', 'tussock', 'tussock', 'rot']],
  [0.72, ['heath', 'heath', 'heath', 'fell', 'rocks']],
  [0.45, ['meadow', 'brake', 'rocks', 'tussock']],
  [0.62, ['thorns', 'thorns', 'grave', 'pale', 'sink', 'deadfall', 'banner']],
  [0.6, ['cinders', 'cinders', 'carcass', 'grave', 'sink', 'banner']],
  [0.62, ['black', 'black', 'fell', 'carcass', 'sink', 'banner']],
];
/* the one centrepiece a cluster is built round */
const CENTRE = { thorns: 'thorn', grave: 'skull', carcass: 'cage', banner: 'banner', sink: 'sink', deadfall: 'log', rot: 'log', black: 'shards', mire: 'puddle' };

export function makeWilds({ tl, objAt, hW, vn, country, deepwildY, homely, tended = () => false, burn = () => 0 }) {
  const out = makeOutcrops();
  const pick = (list, x, y, s) => list[(rnd(x, y, s) * list.length) | 0];
  const put = (b, name, x, z, seed, sc = 1, lift = 0, turn = rnd((x * 97) | 0, (z * 89) | 0, seed) * TAU) => b.stamp(pick(P[name === 'bramble' && tended(x, z) ? 'bush' : name], (x * 31) | 0, (z * 31) | 0, seed), x, hW(x, z) + lift, z, turn, sc);
  const deepness = (y) => (y < deepwildY ? Math.min(1, (deepwildY - y) / deepwildY) : -1);
  const open = (t) => t === 0 || t === 6 || t === 8;
  const way = (t) => t === 2 || t === 10 || t === 11 || t === 7;

  /* cold fires: one to some cells of the Deepwild, more of them the further north */
  const FIRE = 13;
  function coldFireIn(cx, cy) {
    const x = cx * FIRE + 3 + ((rnd(cx, cy, 401) * 7) | 0), y = cy * FIRE + 3 + ((rnd(cx, cy, 402) * 7) | 0), b = deepness(y);
    if (b < 0.04 || rnd(cx, cy, 403) > 0.12 + b * 0.3 || !open(tl(x, y)) || objAt(x, y)) return null;
    return { x: x + 0.5, z: y + 0.5 };
  }

  /** The cluster this tile belongs to, if any, and how near its heart the tile lies (0..1). */
  function clusterAt(x, y) {
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    const ax = cx * CELL + 2 + ((rnd(cx, cy, 411) * 3) | 0), ay = cy * CELL + 2 + ((rnd(cx, cy, 412) * 3) | 0);
    const reg = country(ax + 0.5, ay + 0.5), [share, kinds] = COUNTRY[reg], b = deepness(ay);
    if (rnd(cx, cy, 413) > share + Math.max(0, b) * 0.25) return null;
    const d = Math.hypot(x - ax, y - ay) / (1.9 + rnd(cx, cy, 414) * 1.3 + Math.max(0, b) * 1.4);
    return d > 1 ? null : { kind: pick(kinds, cx, cy, 415), d, heart: x === ax && y === ay };
  }

  function road(low, x, y, t) {
    if (t === 10) {
      const q = (rnd(x, y, 421) * 4) | 0;
      if (rnd(x, y, 422) < 0.85) low.stamp(P.cobbles[q], x + 0.5, hW(x + 0.5, y + 0.5) + 0.02, y + 0.5, ((rnd(x, y, 423) * 4) | 0) * 1.5708, 1);
    } else if (rnd(x, y, 424) < 0.25) put(low, 'scree', x + 0.5, y + 0.5, 425, 0.6);
  }

  /* what people have left and built beside the roads */
  function wayside(low, x, y) {
    let side = null;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (tl(x + dx, y + dy) === 10) side = [dx, dy];
    const cx = x + 0.5, cz = y + 0.5;
    if (side) {
      const turn = side[0] ? (side[0] > 0 ? 1.5708 : -1.5708) : side[1] > 0 ? 0 : Math.PI;
      const q = rnd(x, y, 441);
      if (q < 0.028) return put(low, 'milestone', cx, cz, 442, 1, 0, turn), true;
      if (q > 0.994) return put(low, 'cart', cx, cz, 443, 0.9, 0, turn + 1.3), true;
      if (q > 0.987 && q <= 0.99) return put(low, 'shrine', cx, cz, 444, 1, 0, turn), true;
    }
    // tumbled field walls two paces off the road, near places where people live
    if (homely(x, y) && !tended(x, y)) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (tl(x + 2 * dx, y + 2 * dy) !== 10 || way(tl(x + dx, y + dy))) continue;
        const stretch = rnd((x + (dx ? 0 : 1)) >> 3, (y + (dy ? 0 : 1)) >> 3, 445);
        if (stretch < 0.45 && rnd(x, y, 446) < 0.85) return put(low, 'wall', cx, cz, 447, 1, 0, dx ? 1.5708 : 0), true;
        if (stretch > 0.8) return put(low, 'bramble', cx, cz, 448, 0.95), true;
      }
    }
    return false;
  }

  function water(low, x, y) {
    let bank = null;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const t = tl(x + dx, y + dy); if (t !== 1 && t !== 7) { bank = [dx, dy]; break; } }
    const reg = country(x + 0.5, y + 0.5);
    if (bank) {
      const [dx, dy] = bank, x0 = x + 0.5 + dx * 0.3, z0 = y + 0.5 + dy * 0.3, q = rnd(x, y, 451);
      if (tl(x + dx, y + dy) === 10) return;
      const reedy = reg === 2 ? 0.7 : reg === 4 ? 0.5 : reg >= 5 ? 0.18 : 0.32;
      if (vn(x * 0.21, y * 0.21, 452) > 0.72 - reedy * 0.45 && q < reedy + 0.3) low.stamp(pick(P.reeds, x, y, 453), x0, -0.14, z0, q * 40, reg >= 5 ? 0.6 : 1);
      else if (q > 0.6) low.stamp(pick(P.stones, x, y, 454), x0 + dx * 0.16, -0.17, z0 + dy * 0.16, q * 40, 0.9);
      // old mooring posts mark where people fish
      for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (objAt(x + ax, y + ay)?.t !== 'spot' || rnd(x, y, 455) > 0.14) continue;
        low.stamp(pick(P.posts, x, y, 456), x0, -0.1, z0, dx ? 1.5708 : 0, 1);
        break;
      }
    }
    if ((reg === 2 || reg === 4 || reg === 0 || reg === 1) && !objAt(x, y) && vn(x * 0.15, y * 0.15, 461) > 0.64 && rnd(x, y, 462) < (bank ? 0.4 : 0.14)) low.stamp(pick(P.pads, x, y, 463), x + 0.5, -0.125, y + 0.5, rnd(x, y, 464) * TAU, 1);
  }

  function outcrop(tall, x, y) {
    const reg = country(x + 0.5, y + 0.5), r = rnd(x, y, 471), deep = y < deepwildY;
    let set = reg === 3 ? 'highland' : reg === 7 ? 'basalt' : reg === 6 ? 'ash' : 'mossy';
    let sc = 0.86 + rnd(x, y, 472) * 0.36;
    if (deep && (reg === 6 || reg === 5) && r < (reg === 6 ? 0.34 : 0.12)) { set = 'ribs'; sc *= 0.66; }
    tall.stamp(pick(out[set], x, y, 473), x + 0.5, hW(x + 0.5, y + 0.5) - 0.06, y + 0.5, r * TAU, sc, sc * (0.82 + rnd(x, y, 474) * 0.36));
  }

  /** Dresses one tile. `low` casts no shadow; `tall` is for blocked tiles and does. */
  function tile(low, tall, x, y, t) {
    if (t === 9) return outcrop(tall, x, y);
    if (t === 1) return water(low, x, y);
    if (t === 2 || t === 10) return road(low, x, y, t);
    if (!open(t) && t !== 3) return;
    const reg = country(x + 0.5, y + 0.5), b = deepness(y), cx = x + 0.5, cz = y + 0.5;
    if (burn(cx, cz) > 0.3) return; // the border dresses its own strip (border.js)
    if (t === 3) {
      if (rnd(x, y, 481) > 0.7) put(low, rnd(x, y, 482) > 0.6 ? 'stones' : 'scree', cx, cz, 483, 0.7);
      return;
    }
    const o = objAt(x, y);
    if (o) {
      // timber stands in its own litter and fern, so woods have a floor
      if ((o.t === 'tree' || o.t === 'deadtree') && (reg === 1 || reg === 5 || rnd(x, y, 484) < 0.4)) {
        put(low, 'litter', cx, cz, 485, 1.1);
        if (rnd(x, y, 486) < 0.6 && b < 0) put(low, rnd(x, y, 487) < 0.3 ? 'shroom' : 'fern', cx + (rnd(x, y, 488) - 0.5) * 0.7, cz + (rnd(x, y, 489) - 0.5) * 0.7, 490, 0.9);
      }
      return;
    }
    // the hearth of a cold fire: a ring of black stones
    const fire = coldFireIn(Math.floor(x / FIRE), Math.floor(y / FIRE));
    if (fire && Math.floor(fire.x) === x && Math.floor(fire.z) === y) {
      const gy = hW(cx, cz);
      low.disc(cx, gy + 0.04, cz, 0.42, 8, 0x1a1a1c, 3);
      for (let k = 0; k < 8; k++) low.blob(cx + Math.cos(k * 0.785) * 0.34, gy + 0.07, cz + Math.sin(k * 0.785) * 0.34, 0.11, 0.08, 0.1, 0x34343a, 500 + k, 0.3);
      for (let k = 0; k < 3; k++) low.tube([[cx - 0.22 + k * 0.1, gy + 0.08, cz - 0.16], [cx + 0.2 - k * 0.14, gy + 0.13, cz + 0.18]], [0.035, 0.028], 4, 0x141110);
      return;
    }
    if (t === 0 && wayside(low, x, y)) return;
    // worked strips on the edge of a village, all furrows of a field running one way
    if (t === 0 && b < 0 && reg !== 1 && homely(x, y) && vn(x * 0.085, y * 0.085, 511) > 0.7 && !way(tl(x + 1, y)) && !way(tl(x - 1, y)) && !way(tl(x, y + 1)) && !way(tl(x, y - 1))) {
      put(low, 'stubble', cx, cz, 512, 1, 0, rnd(x >> 4, y >> 4, 513) < 0.5 ? 0 : 1.5708);
      return;
    }
    if ((reg === 6 || reg === 7) && b >= 0 && vn(x * 0.11, y * 0.11, 523) > 0.56 && rnd(x, y, 524) < 0.6) put(low, 'cracks', cx, cz, 525, 1.1);
    if ((reg === 3 || reg === 7) && t === 6 && rnd(x, y, 521) < 0.5) put(low, 'scree', cx, cz, 522, 0.95);
    // wet hollows in the woods are choked with fallen leaves
    if (t === 8 && (reg === 1 || reg === 5) && rnd(x, y, 526) < 0.35) put(low, 'litter', cx, cz, 527, 1);
    // standing water lies all over the peat
    if (t === 8 && reg === 2 && vn(x * 0.27, y * 0.27, 528) > 0.66 && rnd(x, y, 529) < 0.55) return put(low, 'puddle', cx, cz, 530, 0.55 + rnd(x, y, 532) * 0.9);
    // the small stuff of open turf, in drifts: seed heads, low weeds, stones
    if (t === 0 && b < 0) {
      const thick = vn(x * 0.17, y * 0.17, 271), q = rnd(x, y, 601);
      if (thick > 0.42 && q < (thick - 0.42) * 1.6) put(low, q < 0.1 ? 'weed' : 'seeds', x + 0.2 + rnd(x, y, 602) * 0.6, y + 0.2 + rnd(x, y, 603) * 0.6, 604, 0.85 + rnd(x, y, 605) * 0.4);
      else if (q < 0.09) put(low, 'weed', x + 0.2 + rnd(x, y, 606) * 0.6, y + 0.2 + rnd(x, y, 607) * 0.6, 608, 0.9);
      else if (q > 0.86) put(low, 'pebbles', x + 0.5, y + 0.5, 609, 1);
    }
    const c = clusterAt(x, y);
    if (c) {
      const heart = 1 - c.d * 0.75;
      if (c.heart && CENTRE[c.kind]) put(low, CENTRE[c.kind], cx, cz, 531, c.kind === 'sink' ? 1.5 : 1.15);
      SCENE[c.kind].forEach(([name, rate], i) => {
        if (c.heart && CENTRE[c.kind] === name) return;
        if (rnd(x * 2, y, 540 + i) >= rate * heart) return;
        put(low, name, x + 0.18 + rnd(x, y, 550 + i) * 0.64, y + 0.18 + rnd(x, y, 560 + i) * 0.64, 570 + i, 0.8 + rnd(x, y, 580 + i) * 0.4);
      });
      return;
    }
    // between the clusters, very little: the woods keep a floor, the dead lands keep their dead
    const r = rnd(x, y, 591);
    if (reg === 1 && r < 0.32) put(low, r < 0.1 ? 'litter' : r < 0.24 ? 'fern' : r < 0.28 ? 'bush' : 'shroom', cx, cz, 592, 1);
    else if (b >= 0 && r < 0.03 + b * 0.1) put(low, r < 0.008 ? 'skull' : r < 0.02 + b * 0.04 ? 'bones' : 'thorn', cx, cz, 593, 0.9);
    else if (reg === 3 && r < 0.09) put(low, 'heather', cx, cz, 594, 0.6);
    else if (r > 0.985) put(low, 'stones', cx, cz, 595, 0.8);
  }

  return { tile, coldFireIn, FIRE };
}
