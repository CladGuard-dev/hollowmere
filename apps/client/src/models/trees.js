// The woods. Each has its own silhouette and three shapes of it, so a stand never repeats; every
// shape carries a far stand-in of the same outline, which is also what throws its shadow.
import { builder, lodGeometry, rnd } from './natkit.js';

const TAU = 6.2832;
const out = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];

/** Buttress roots that dive into the ground, so no trunk is a pole stuck in a lawn. */
function roots(b, hex, n, r, reach, seed) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + seed + rnd(seed, k) * 0.7, q = reach * (0.7 + rnd(seed, k, 2) * 0.6);
    b.tube([out(a, r * 0.5, 0.34), out(a, r * 1.5, 0.09), out(a + 0.2, q, -0.02)], [r * 0.55, r * 0.36, 0], 3, hex);
  }
}
/** A limb from the trunk that bends upward (or down) to its end. */
function limb(b, hex, from, a, len, rise, r, sides = 3) {
  const mid = [from[0] + Math.cos(a) * len * 0.55, from[1] + rise * 0.35, from[2] + Math.sin(a) * len * 0.55];
  const end = [from[0] + Math.cos(a) * len, from[1] + rise, from[2] + Math.sin(a) * len];
  b.tube([from, mid, end], [r, r * 0.6, r * 0.2], sides, hex);
  return end;
}
const mass = (b, p, r, flat, hex, seed, light = 0.3) => b.blob(p[0], p[1], p[2], r, r * flat, r, hex, seed, 0.34, light);
/* a mass of leaves: a dark core with sprays thrust out of it, so the outline is ragged, never a ball */
function clump(b, p, r, flat, hex, seed, light = 0.3, sprays = 9) {
  b.blob(p[0], p[1], p[2], r * 0.86, r * flat * 0.86, r * 0.86, hex, seed, 0.42, light);
  for (let k = 0; k < sprays; k++) {
    const y = 1 - ((k + 0.5) / sprays) * 1.7, q = Math.sqrt(Math.max(0, 1 - y * y)), a = k * 2.4 + seed;
    const dx = Math.cos(a) * q, dz = Math.sin(a) * q, len = r * (1.08 + rnd(seed, k, 9) * 0.3);
    b.spike(p[0] + dx * r * 0.42, p[1] + y * r * flat * 0.42, p[2] + dz * r * 0.42,
      p[0] + dx * len, p[1] + y * len * flat - r * 0.14, p[2] + dz * len, r * 0.36, 3, y > 0.25 ? lift(hex, 1.07) : y < -0.2 ? lift(hex, 0.72) : lift(hex, 0.9), a);
  }
}
const lift = (hex, k) => (Math.min(255, ((hex >> 16) & 255) * k) << 16) | (Math.min(255, ((hex >> 8) & 255) * k) << 8) | Math.min(255, (hex & 255) * k);

const WOOD = {
  // spruce: the common timber. Ragged drooping tiers, a bare spike at the crown.
  pine(b, f, v, s) {
    const bark = 0x32261d, needle = [0x17251c, 0x1c2b1e, 0x223222, 0x283824, 0x2e3d27];
    const h = [3.5, 3.1, 2.8][v], lean = v === 1 ? 0.16 : 0;
    b.tube([[0, -0.1, 0], [lean * 0.3, h * 0.45, 0], [lean, h * 0.97, 0]], [0.17, 0.1, 0.02], 5, bark);
    roots(b, bark, 4, 0.15, 0.48, s);
    const n = [7, 5, 6][v], y0 = [0.75, 1.05, 0.55][v];
    for (let i = 0; i < n; i++) {
      const t = i / n, y = y0 + (h - y0 - 0.45) * t, r = (v === 2 ? 1.05 : 0.9) * (1 - t * 0.74) * (0.9 + rnd(s, i) * 0.22);
      b.tier(lean * (y / h) + (rnd(s, i, 4) - 0.5) * 0.1, y, (rnd(s, i, 5) - 0.5) * 0.1, r, 0.58, 9, needle[Math.min(4, (i * 5 / n) | 0)], s + i * 2.3, 0.14);
    }
    b.spike(lean, h - 0.35, 0, lean * 1.05, h + 0.22, 0, 0.1, 4, needle[3]);
    if (v === 1) for (let k = 0; k < 3; k++) limb(b, 0x4a3c30, [0, 0.5 + k * 0.18, 0], k * 2.2 + s, 0.55, -0.08, 0.035);
    f.tube([[0, 0, 0], [lean * 0.4, h * 0.4, 0]], [0.14, 0.09], 3, bark);
    f.tier(lean * 0.4, y0, 0, 0.9, h * 0.5, 6, needle[1], s, 0.1);
    f.tier(lean * 0.8, y0 + h * 0.32, 0, 0.56, h - y0 - h * 0.32 + 0.2, 5, needle[3], s + 2, 0.06);
  },
  // ash: tall, forked, upswept limbs and an airy crown you can see sky through.
  ash(b, f, v, s) {
    const bark = 0x3d382e, leaf = [0x283320, 0x313c25, 0x3b452a];
    const fork = [0.03, 0.02, -0.02][v];
    b.tube([[0, -0.1, 0], [fork, 0.9, 0], [0, 1.55, 0.02]], [0.2, 0.12, 0.1], 5, bark, 0.4);
    roots(b, bark, 4, 0.17, 0.5, s);
    const stems = v === 1 ? 2 : 3, tips = [];
    for (let k = 0; k < stems; k++) {
      const a = (k / stems) * TAU + s, top = out(a, 0.34 + rnd(s, k) * 0.28, 2.75 + rnd(s, k, 1) * 0.55);
      b.tube([[0, 1.45, 0], out(a, 0.2, 2.05), top], [0.085, 0.055, 0.02], 4, bark);
      tips.push(top);
      const side = limb(b, bark, out(a, 0.18, 1.95), a + (k % 2 ? 1.1 : -1.1), 0.6, 0.42, 0.04);
      if (!(v === 2 && k === 0)) tips.push(side);
    }
    if (v === 2) { // one limb has died
      const e = limb(b, 0x6c665c, [0, 1.3, 0], s + 3.4, 0.95, 0.3, 0.06);
      limb(b, 0x6c665c, e, s + 4.3, 0.34, 0.26, 0.022);
    }
    tips.forEach((p, i) => {
      clump(b, p, 0.4 + rnd(s, i, 2) * 0.16, 0.66, leaf[i % 3], s * 31 + i);
      clump(b, [p[0] * 1.3 + 0.12, p[1] - 0.34, p[2] * 1.3 - 0.08], 0.28, 0.6, leaf[(i + 1) % 3], s * 37 + i, 0.3, 6);
    });
    f.tube([[0, 0, 0], [0, 2.2, 0]], [0.16, 0.07], 3, bark);
    mass(f, [0, 3.0, 0], 0.7, 0.55, leaf[1], s);
    mass(f, [-0.3, 2.4, 0.3], 0.45, 0.6, leaf[0], s + 1);
  },
  // oak: a short, enormous bole, limbs thrown out sideways, a broad low crown in separate masses.
  oak(b, f, v, s) {
    const bark = 0x3e3024, leaf = [0x22341c, 0x2b3d20, 0x354524];
    b.tube([[0, -0.1, 0], [0.02, 0.55, 0], [-0.04, 1.2, 0.03]], [0.38, 0.23, 0.22], 7, bark, 0.3);
    roots(b, bark, 5, 0.3, 0.8, s);
    const n = [5, 4, 4][v];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + s + rnd(s, k) * 0.5, len = 0.75 + rnd(s, k, 1) * 0.35;
      const e = limb(b, bark, [-0.02, 1.05 + rnd(s, k, 2) * 0.2, 0], a, len, 0.6 + rnd(s, k, 3) * 0.45, 0.14, 4);
      clump(b, [e[0], e[1] + 0.18, e[2]], 0.56 + rnd(s, k, 4) * 0.14, 0.55, leaf[k % 3], s * 41 + k);
      clump(b, [e[0] * 0.65 - e[2] * 0.3, e[1] + 0.42, e[2] * 0.65 + e[0] * 0.3], 0.36, 0.6, leaf[(k + 1) % 3], s * 43 + k);
    }
    const top = v === 1 ? [0.25, 2.55, -0.1] : [0, 2.65, 0];
    b.tube([[-0.04, 1.15, 0.03], top], [0.15, 0.04], 4, bark);
    clump(b, top, 0.6, 0.62, leaf[2], s * 47);
    if (v === 2) { // a stag-headed bough, stripped bare
      const e = limb(b, 0x6a5e50, [0, 1.25, 0], s + 1.2, 0.8, 1.6, 0.1, 4);
      limb(b, 0x6a5e50, e, s + 0.2, 0.4, 0.34, 0.03);
      limb(b, 0x6a5e50, e, s + 2.6, 0.3, 0.42, 0.025);
    }
    f.tube([[0, 0, 0], [0, 1.4, 0]], [0.3, 0.18], 3, bark);
    mass(f, [0, 2.3, 0], 1.05, 0.55, leaf[1], s);
    mass(f, [0.55, 1.95, -0.4], 0.55, 0.65, leaf[0], s + 1);
  },
  // yew: fluted red bole of many stems, and a black-green mass that hangs nearly to the ground.
  yew(b, f, v, s) {
    const bark = [0x4a2a1f, 0x3c241c, 0x552f22], leaf = [0x101f18, 0x14261c, 0x1a2d20];
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU + s;
      b.tube([out(a, 0.2, -0.1), out(a + 0.7, 0.09, 0.8), out(a + 1.4, 0.2 + 0.1 * (v === 1), 1.7)], [0.15, 0.09, 0.07], 4, bark[k % 3], 0.5);
    }
    roots(b, bark[1], 5, 0.24, 0.62, s);
    const tall = [2.5, 2.1, 2.9][v];
    for (let i = 0; i < 9; i++) {
      const t = i / 8, a = i * 2.4 + s, r = (1 - t) * [0.66, 0.86, 0.5][v];
      clump(b, out(a, r, 0.95 + t * (tall - 0.7) + rnd(s, i) * 0.2), 0.62 - t * 0.26, 0.82, leaf[i % 3], s * 53 + i, 0.42);
    }
    for (let k = 0; k < 5; k++) { // hanging sprays
      const a = k * 1.3 + s, r = 0.75 + rnd(s, k) * 0.2;
      b.spike(Math.cos(a) * r, 1.25, Math.sin(a) * r, Math.cos(a) * (r + 0.12), 0.45 + rnd(s, k, 1) * 0.3, Math.sin(a) * (r + 0.12), 0.17, 3, leaf[0], a);
    }
    f.tube([[0, 0, 0], [0, 1.2, 0]], [0.28, 0.2], 3, bark[0]);
    mass(f, [0, 1.6, 0], 1.0, 0.8, leaf[1], s, 0.35);
    f.tier(0, 1.8, 0, 0.6, tall - 1.1, 5, leaf[2], s, 0.1);
  },
  // ironwood: black, angular and hard, carrying flat shelves of blue-grey leaf.
  ironwood(b, f, v, s) {
    const bark = 0x29262a, leaf = [0x2c3a36, 0x34423c, 0x404c42];
    const kink = v === 1 ? -0.34 : 0.3;
    const pts = [[0, -0.1, 0], [kink, 0.95, 0.06], [-kink * 0.4, 1.8, -0.08], [kink * 0.5, 2.75, 0]];
    b.tube(pts, [0.24, 0.15, 0.11, 0.05], 5, bark);
    roots(b, bark, 5, 0.2, 0.7, s);
    const shelves = [[1.45, 2.6], [2.05, 0.2], [2.45, 4.1]];
    if (v === 2) shelves.push([1.15, 5.3]);
    shelves.forEach(([y, a0], i) => {
      const a = a0 + s, len = 0.72 + rnd(s, i) * 0.3, from = [pts[y > 1.8 ? 2 : 1][0], y, 0];
      const el = [from[0] + Math.cos(a) * len * 0.45, y + 0.05, Math.sin(a) * len * 0.45];
      const end = [from[0] + Math.cos(a) * len, y + 0.42, Math.sin(a) * len];
      b.tube([from, el, end], [0.075, 0.055, 0.02], 4, bark);
      b.blob(end[0], end[1] + 0.06, end[2], 0.56, 0.17, 0.48, leaf[i % 3], s * 59 + i, 0.3, 0.6);
      b.blob(end[0] * 0.8, end[1] + 0.2, end[2] * 0.8, 0.34, 0.12, 0.3, leaf[2], s * 61 + i, 0.3, 0.5);
    });
    b.blob(pts[3][0], 2.86, 0, 0.62, 0.2, 0.55, leaf[1], s * 67, 0.3, 0.6);
    for (let k = 0; k < 4; k++) b.spike(pts[1][0], 0.7 + k * 0.4, 0, pts[1][0] + Math.cos(k * 2 + s) * 0.34, 0.86 + k * 0.4, Math.sin(k * 2 + s) * 0.34, 0.035, 3, 0x17151a);
    f.tube([[0, 0, 0], [kink * 0.4, 2.7, 0]], [0.2, 0.07], 3, bark);
    f.blob(0, 2.85, 0, 0.75, 0.22, 0.7, leaf[1], s, 0.3, 0.6);
    f.blob(Math.cos(s) * 0.6, 2.1, Math.sin(s) * 0.6, 0.55, 0.2, 0.5, leaf[0], s + 1, 0.3, 0.6);
    f.blob(-Math.cos(s) * 0.6, 1.7, -Math.sin(s) * 0.6, 0.5, 0.2, 0.45, leaf[2], s + 2, 0.3, 0.6);
  },
  // silverbark: a clump of slim leaning stems with black scars and thin grey-sage crowns.
  silverbark(b, f, v, s) {
    const bark = 0x74766c, scar = 0x1f1e1c, leaf = [0x4a5848, 0x586654, 0x66735f];
    const stems = [3, 2, 3][v];
    for (let k = 0; k < stems; k++) {
      const a = (k / stems) * TAU + s, h = 3.3 - k * [0.4, 0.55, 0.62][v], lean = 0.2 + k * 0.13;
      const p = [out(a, 0.07, -0.1), out(a, lean * 0.5 + 0.06, h * 0.45), out(a + 0.25, lean + 0.12, h)];
      b.tube(p, [0.105, 0.07, 0.02], 5, bark);
      for (let j = 0; j < 4; j++) { // bark scars
        const t = 0.12 + j * 0.2 + rnd(s, k, j) * 0.08, q = t < 0.45 ? t / 0.45 : (t - 0.45) / 0.55, u = t < 0.45 ? p[0] : p[1], w = t < 0.45 ? p[1] : p[2];
        const c = [u[0] + (w[0] - u[0]) * q, u[1] + (w[1] - u[1]) * q, u[2] + (w[2] - u[2]) * q], r = 0.11 - t * 0.075;
        b.tube([c, [c[0], c[1] + 0.05, c[2]]], [r, r * 0.92], 5, scar);
      }
      for (let j = 0; j < 3; j++) {
        const y = h - j * 0.42, aa = a + j * 2.1;
        const c = [p[2][0] + Math.cos(aa) * 0.24 * j, y + 0.04, p[2][2] + Math.sin(aa) * 0.24 * j];
        clump(b, c, 0.27, 1.05, leaf[(j + k) % 3], s * 71 + k * 5 + j, 0.3, 7);
      }
    }
    roots(b, 0x5c5a50, 4, 0.14, 0.45, s);
    f.tube([[0, 0, 0], out(s, 0.3, 2.8)], [0.13, 0.04], 3, bark);
    mass(f, out(s, 0.35, 2.95), 0.5, 0.95, leaf[1], s);
    mass(f, out(s + 2.4, 0.4, 2.3), 0.4, 0.9, leaf[0], s + 1);
  },
  // ghostwood: a bone-pale, hollow-looking tree hung with grey-green rags of moss.
  ghostwood(b, f, v, s) {
    const bark = 0x6f7a76, dark = 0x252c2e, rag = [0x40595a, 0x4d6663, 0x35494d];
    const bend = v === 1 ? 0.42 : -0.24;
    const pts = [[0, -0.1, 0], [bend * 0.6, 0.85, 0.1], [bend * 0.15, 1.7, -0.08], [bend, 2.6, 0.05]];
    b.tube(pts, [0.3, 0.16, 0.12, 0.05], 6, bark, 0.55);
    b.spike(bend * 0.45, 0.42, 0.17, bend * 0.55, 1.05, 0.19, 0.09, 3, dark); // the hollow
    roots(b, bark, 6, 0.24, 0.85, s);
    const n = [4, 3, 5][v];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + s, y = 1.35 + k * 0.28;
      const e = limb(b, bark, [bend * 0.3, y, 0], a, 0.75 + rnd(s, k) * 0.35, 0.55 + rnd(s, k, 1) * 0.4, 0.085, 4);
      limb(b, bark, e, a + (k % 2 ? 1 : -1), 0.36, 0.34, 0.025);
      for (let j = 0; j < 3; j++) { // rags hang from the limb
        const t = 0.4 + j * 0.3, px = bend * 0.3 + (e[0] - bend * 0.3) * t, pz = e[2] * t, py = y + (e[1] - y) * t - 0.04;
        const len = 0.38 + rnd(s, k, j) * 0.55;
        b.spike(px, py, pz, px + (rnd(s, j, k) - 0.5) * 0.12, py - len, pz, 0.085, 3, rag[(j + k) % 3], a);
      }
      b.blob(e[0], e[1] + 0.05, e[2], 0.3, 0.19, 0.3, rag[k % 3], s * 73 + k, 0.45, 0.4);
    }
    limb(b, bark, pts[3], s + 1, 0.3, 0.55, 0.04);
    f.tube([[0, 0, 0], [bend * 0.6, 2.6, 0]], [0.24, 0.05], 3, bark);
    f.tier(bend * 0.3, 1.45, 0, 0.95, 1.0, 6, rag[1], s, 0.4);
  },
  // starwood: a black corkscrew trunk under a sharp, night-blue crown with a few cold lights in it.
  starwood(b, f, v, s) {
    const bark = 0x171420, leaf = [0x0f1130, 0x151840, 0x1e214c], star = [0xc9b778, 0x8fb4c8];
    const turn = v === 1 ? -1 : 1, pts = [];
    for (let i = 0; i <= 4; i++) pts.push(out(i * 1.5 * turn + s, i && i < 4 ? 0.17 : 0, i * 0.62 - 0.1));
    b.tube(pts, [0.27, 0.17, 0.13, 0.09, 0.05], 5, bark, 0.7 * turn);
    b.tube(pts.map((p, i) => [-p[0] * 1.2, p[1] * 0.82, -p[2] * 1.2]).slice(0, 4), [0.16, 0.1, 0.07, 0.04], 4, bark, -0.7 * turn);
    roots(b, bark, 5, 0.22, 0.75, s);
    const top = [2.95, 3.3, 2.65][v];
    b.tier(0, top - 0.75, 0, 1.0, 0.55, 11, leaf[0], s, 0.34);
    b.tier(0.08, top - 0.28, 0, 0.74, 0.55, 9, leaf[1], s + 2, 0.24);
    b.tier(-0.05, top + 0.16, 0, 0.46, 0.66, 7, leaf[2], s + 4, 0.14);
    for (let k = 0; k < 2 + (v === 2); k++) {
      const e = limb(b, bark, [0, 1.25 + k * 0.35, 0], k * 2.6 + s, 0.8, 0.4, 0.06, 4);
      b.tier(e[0], e[1] - 0.12, e[2], 0.45, 0.4, 7, leaf[k % 3], s + k, 0.2);
    }
    for (let k = 0; k < 5; k++) { // small hanging shards of light
      const a = k * 2.3 + s, r = 0.62 + rnd(s, k) * 0.24, y = top - 0.95 - rnd(s, k, 1) * 0.35, x = Math.cos(a) * r, z = Math.sin(a) * r;
      b.spike(x, y, z, x, y + 0.1, z, 0.035, 4, star[k % 2]);
      b.spike(x, y, z, x, y - 0.14, z, 0.035, 4, star[k % 2]);
    }
    f.tube([[0, 0, 0], [0, 2.3, 0]], [0.22, 0.08], 3, bark);
    f.tier(0, top - 0.75, 0, 0.98, 0.7, 7, leaf[0], s, 0.3);
    f.tier(0, top - 0.15, 0, 0.6, 0.95, 5, leaf[2], s + 3, 0.15);
  },
  // celestial bough: one great arched trunk, boughs that rise and weep, and stones that hang above it.
  celestial(b, f, v, s) {
    const bark = 0x1b2a2e, rib = 0x50737a, leaf = [0x123b40, 0x19494c, 0x245a59], shard = 0x93aeb0;
    const side = v === 1 ? -1 : 1;
    const pts = [[0, -0.1, 0], [0.3 * side, 1.0, 0], [0.22 * side, 2.0, 0], [-0.12 * side, 2.9, 0]];
    b.tube(pts, [0.34, 0.2, 0.15, 0.09], 7, bark, 0.45);
    b.tube(pts.map((p, i) => [p[0] + 0.2 - i * 0.02, p[1], p[2] + 0.17 - i * 0.02]), [0.05, 0.045, 0.035, 0.02], 3, rib, 0.45);
    roots(b, bark, 6, 0.28, 0.95, s);
    const n = [4, 5, 4][v];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + s, from = [pts[3][0], 2.45 + (k % 2) * 0.4, 0];
      const high = [from[0] + Math.cos(a) * 0.7, from[1] + 0.72, Math.sin(a) * 0.7], end = [from[0] + Math.cos(a) * 1.18, from[1] + 0.3, Math.sin(a) * 1.18];
      b.tube([from, high, end], [0.1, 0.055, 0.02], 4, bark);
      clump(b, [high[0], high[1] + 0.12, high[2]], 0.46, 0.55, leaf[k % 3], s * 79 + k, 0.45);
      for (let j = 0; j < 3; j++) { // weeping fronds
        const x = end[0] + (rnd(s, k, j) - 0.5) * 0.4, z = end[2] + (rnd(s, j, k) - 0.5) * 0.4, y = end[1] + 0.12 - j * 0.05;
        b.spike(x, y, z, x, y - 0.6 - rnd(s, k, j + 3) * 0.6, z, 0.11, 3, leaf[(j + k) % 3], a);
      }
    }
    clump(b, [pts[3][0], 3.45, 0], 0.55, 0.6, leaf[2], s * 83, 0.45);
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1 + s, x = Math.cos(a) * 0.55, z = Math.sin(a) * 0.55, y = 4.15 + k * 0.16;
      b.spike(x, y, z, x, y + 0.24, z, 0.085, 4, shard);
      b.spike(x, y, z, x, y - 0.17, z, 0.085, 4, rib);
    }
    f.tube([[0, 0, 0], [0.2 * side, 1.6, 0], [-0.1 * side, 2.9, 0]], [0.3, 0.16, 0.09], 3, bark);
    mass(f, [0, 3.3, 0], 1.0, 0.5, leaf[1], s, 0.45);
    f.tier(0, 2.0, 0, 1.15, 1.0, 6, leaf[0], s, 0.45);
  },
};

/* ---------- dead trees: every one of them stands on a blocked tile, so they may be tall ---------- */
const DEAD = {
  snag(b, f, v, s, bark = 0x473f37) {
    const h = v ? 2.4 : 3.0, tilt = v ? 0.28 : -0.1;
    b.tube([[0, -0.1, 0], [tilt * 0.3, h * 0.45, 0], [tilt, h * 0.8, 0.05], [tilt * 0.6, h, 0]], [0.22, 0.12, 0.08, 0.015], 5, bark, 0.4);
    roots(b, bark, 4, 0.18, 0.62, s);
    for (let k = 0; k < 4; k++) {
      const a = k * 1.8 + s, e = limb(b, bark, [tilt * (0.3 + k * 0.15), h * (0.38 + k * 0.13), 0], a, 0.72 - k * 0.09, 0.25 + rnd(s, k) * 0.45, 0.07 - k * 0.01);
      if (k < 3) limb(b, bark, e, a + 1.1, 0.26, 0.24, 0.018);
    }
    f.tube([[0, 0, 0], [tilt * 0.4, h * 0.5, 0], [tilt * 0.7, h, 0]], [0.18, 0.09, 0.01], 3, bark);
    f.tube([[tilt * 0.4, h * 0.5, 0], [tilt * 0.4 + Math.cos(s) * 0.6, h * 0.66, Math.sin(s) * 0.6]], [0.06, 0.01], 3, bark);
  },
  /* a gallows tree: one long bough with an empty iron cage swinging from it, and crows above */
  gibbet(b, f, v, s) {
    const bark = 0x2c2621, iron = 0x34302e, rust = 0x4a2e22;
    b.tube([[0, -0.1, 0], [-0.12, 1.3, 0], [0.05, 2.7, 0], [-0.15, 3.5, 0]], [0.3, 0.17, 0.12, 0.02], 6, bark, 0.5);
    roots(b, bark, 6, 0.24, 0.9, s);
    b.tube([[0, 2.55, 0], [0.55, 2.95, 0], [1.25, 2.82, 0]], [0.11, 0.075, 0.04], 4, bark);
    b.tube([[-0.04, 2.0, 0], [0.62, 2.9, 0]], [0.06, 0.04], 3, bark);
    limb(b, bark, [-0.05, 1.8, 0], 2.6, 0.8, 0.6, 0.07);
    limb(b, bark, [0, 3.0, 0], 4.4, 0.6, 0.55, 0.05);
    const cx = 1.1, top = 2.28;
    b.tube([[cx, 2.82, 0], [cx, top + 0.22, 0]], [0.018, 0.018], 3, iron);
    b.spike(cx, top, 0, cx, top + 0.25, 0, 0.23, 6, iron);
    for (let k = 0; k < 6; k++) {
      const a = k * 1.047, x = cx + Math.cos(a) * 0.21, z = Math.sin(a) * 0.21;
      b.tube([[x, top, z], [x * 1.0, top - 0.68, z]], [0.017, 0.017], 3, k % 2 ? rust : iron);
    }
    b.tube([[cx - 0.23, top - 0.34, 0], [cx, top - 0.34, 0.23], [cx + 0.23, top - 0.34, 0], [cx, top - 0.34, -0.23], [cx - 0.23, top - 0.34, 0]], [0.015, 0.015, 0.015, 0.015, 0.015], 3, rust);
    b.disc(cx, top - 0.68, 0, 0.24, 6, iron, 1);
    for (const [x, y] of v ? [[0.7, 3.03], [-0.15, 3.52]] : [[0.35, 2.92]]) { // crows
      b.blob(x, y + 0.08, 0, 0.12, 0.08, 0.075, 0x101013, x * 90 | 0, 0.2, 0.2, 0);
      b.spike(x - 0.08, y + 0.1, 0, x - 0.27, y + 0.04, 0, 0.045, 3, 0x0c0c0f);
      b.blob(x + 0.11, y + 0.16, 0, 0.055, 0.05, 0.05, 0x16161a, 3, 0.1);
    }
    f.tube([[0, 0, 0], [0, 3.3, 0]], [0.24, 0.03], 3, bark);
    f.tube([[0, 2.55, 0], [1.25, 2.85, 0]], [0.09, 0.04], 3, bark);
    f.box(1.1, 1.95, 0, 0.36, 0.66, 0.36, iron);
  },
  /* lightning-split, the halves bleached and splintered */
  split(b, f, v, s) {
    const bark = 0x6d665a, dark = 0x2a241f, k = v ? 1.25 : 1;
    b.tube([[0, -0.1, 0], [0, 0.55, 0]], [0.34, 0.25], 6, bark);
    roots(b, bark, 5, 0.26, 0.8, s);
    for (const d of [-1, 1]) {
      const h = (d > 0 ? 2.3 : 1.55) * k;
      b.tube([[d * 0.1, 0.45, 0], [d * 0.3, h * 0.6, 0], [d * 0.46, h, 0.05]], [0.18, 0.11, 0.03], 5, bark, 0.4);
      for (let j = 0; j < 3; j++) b.spike(d * (0.36 + j * 0.05), h - 0.35 + j * 0.1, (j - 1) * 0.07, d * (0.46 + j * 0.08), h + 0.12 + j * 0.1, (j - 1) * 0.1, 0.05, 3, dark);
      limb(b, bark, [d * 0.28, h * 0.55, 0], d > 0 ? 0.6 : 3.6, 0.55, 0.2, 0.05);
    }
    b.spike(0, 0.3, 0, 0, 0.95, 0, 0.16, 4, dark);
    f.tube([[0, 0, 0], [0, 0.55, 0]], [0.3, 0.24], 3, bark);
    f.tube([[0, 0.5, 0], [0.46, 2.3 * k, 0]], [0.16, 0.03], 3, bark);
    f.tube([[0, 0.5, 0], [-0.44, 1.55 * k, 0]], [0.15, 0.03], 3, bark);
  },
};

/** Every tree-like geometry, keyed `kind` / `kind~shape`, with its near and far draw counts. */
export function makeTrees(THREE) {
  const geo = {}, counts = {};
  const add = (key, fn, v, s) => {
    const near = builder(), far = builder();
    fn(near, far, v, s);
    const l = lodGeometry(THREE, near, far);
    geo[key] = l.geo;
    counts[key] = l.counts;
  };
  Object.keys(WOOD).forEach((k, i) => {
    for (let v = 0; v < 3; v++) add(v ? `${k}~${v}` : k, WOOD[k], v, i * 3 + v + 1);
  });
  add('deadtree', DEAD.snag, 0, 2);
  add('deadtree~lean', DEAD.snag, 1, 5);
  add('deadtree~split', DEAD.split, 0, 7);
  add('deadtree~gibbet', DEAD.gibbet, 0, 3);
  add('deadtree~gibbet2', DEAD.gibbet, 1, 8);
  add('deadtree~char', (b, f, v, s) => DEAD.snag(b, f, v, s, 0x1b191a), 1, 11);
  add('deadtree~char2', (b, f, v, s) => DEAD.split(b, f, v, s), 1, 12);
  add('deadtree~bone', (b, f, v, s) => DEAD.snag(b, f, v, s, 0x8b8476), 0, 13);
  return { geo, counts };
}

/** Which shape stands on a tile. `twin`: this chunk holds so few kinds that it may mix two shapes. */
export function shapeKey(k, x, y, region, deep, twin) {
  const r = rnd(x, y, 17), cx = x >> 4, cy = y >> 4;
  // each shape is another instanced mesh, drawn again for its shadow, so a chunk takes one shape of
  // each kind; only a stand of a single kind can afford a pair
  if (k === 'deadtree') {
    const two = rnd(cx, cy, 23) < 0.5;
    if (deep && region === 5) return r < 0.1 ? (two ? 'deadtree~gibbet' : 'deadtree~gibbet2') : two && !twin ? 'deadtree' : 'deadtree~lean';
    const set = !deep ? ['deadtree', 'deadtree~lean', 'deadtree~split'] : region === 6 ? ['deadtree~bone', 'deadtree~split'] : region === 7 ? ['deadtree~char', 'deadtree~char2'] : ['deadtree', 'deadtree~lean', 'deadtree~split'];
    const first = (rnd(cx, cy, 29) * set.length) | 0;
    return set[(first + (twin && r < 0.4 ? 1 : 0)) % set.length];
  }
  if (!WOOD[k]) return k;
  const first = (rnd(cx, cy, 19 + k.length + k.charCodeAt(0)) * 3) | 0;
  const v = (first + (twin && r < 0.45 ? 1 : 0)) % 3;
  return v ? `${k}~${v}` : k;
}
