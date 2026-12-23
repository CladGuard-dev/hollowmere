// The Revel crowns: gilt paper and foil, folded and pasted for one night. Each keeps a shallow band and
// takes its own outline above it, so they can be told apart across a crowded hall. Only worn on the head.
import { PLATE, CLOTH, tone } from '../kit.js';

const FOIL = [0.42, 0.55, 0]; /* brighter than cloth, duller than polished plate */

/* a point on the ring the crown is built round: angle 0 is the face, `y` is above the chin line */
const ring = (H, a, y, out = 0) => [Math.sin(a) * (0.126 + out), H + y, -0.006 + Math.cos(a) * (0.132 + out)];

function band(P, H, w, lo = 0.228, hi = 0.278) {
  P.tube([[0, H + lo, -0.006, 0.127, 0.133], [0, H + hi, -0.006, 0.123, 0.129]], 14, w.c, FOIL, { capA: false, capB: false });
  for (const y of [lo, hi - 0.009]) P.tube([[0, H + y, -0.006, 0.1295, 0.1355], [0, H + y + 0.009, -0.006, 0.129, 0.135]], 14, w.t, PLATE, { capA: false, capB: false });
}
/* a flat shape of foil standing on the band at angle `a`: points are [across, up, lean-out] */
function leaf(P, H, a, pts, col, surf = FOIL, base = 0.27) {
  const c = Math.cos(a), s = Math.sin(a), [bx, by, bz] = ring(H, a, base);
  const q = pts.map(([u, v, o = 0]) => [bx + c * u + s * o, by + v, bz - s * u + c * o]);
  const mid = q.reduce((m, p) => [m[0] + p[0] / q.length, m[1] + p[1] / q.length, m[2] + p[2] / q.length], [0, 0, 0]);
  for (let i = 0; i < q.length; i++) P.tri(mid, q[i], q[(i + 1) % q.length], col, surf);
}
const bead = (P, p, r, col, surf = PLATE) => P.lump(p, r, r, r, col, surf, 0.1, 3, 0);

const DESIGNS = {
  /* broad prickly leaves all round, with berries between */
  holly(P, H, w) {
    band(P, H, w);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      leaf(P, H, a, [[0, -0.02], [0.03, 0.012], [0.062, 0.02], [0.036, 0.042], [0.052, 0.075, 0.012], [0.018, 0.074], [0, 0.118, 0.02], [-0.018, 0.074], [-0.052, 0.075, 0.012], [-0.036, 0.042], [-0.062, 0.02], [-0.03, 0.012]], i % 2 ? tone(w.c, 1.25) : w.c);
      leaf(P, H, a, [[0.004, 0], [0, 0.1, 0.022], [-0.004, 0]], w.t, PLATE);
      const b = a + Math.PI / 6;
      for (const [da, y] of [[-0.09, 0.268], [0.09, 0.268], [0, 0.292]]) bead(P, ring(H, b + da, y, 0.012), 0.019, 0x8a1c14);
    }
  },
  /* two tall branching tines of gilt, far wider than the head */
  antler(P, H, w) {
    band(P, H, w);
    for (const s of [-1, 1]) {
      const root = ring(H, s * 1.25, 0.265);
      const at = (x, y, z) => [root[0] + s * x, root[1] + y, root[2] + z];
      const limb = (a, b, r) => P.spike(at(...a), at(...b), r, w.t, PLATE, 5);
      limb([0, 0, 0], [0.085, 0.1, -0.01], 0.024); limb([0.06, 0.07, -0.007], [0.1, 0.235, -0.02], 0.021);
      limb([0.04, 0.048, 0], [0.012, 0.15, 0.04], 0.014); limb([0.082, 0.14, -0.012], [0.17, 0.185, 0], 0.013);
      limb([0.093, 0.19, -0.017], [0.05, 0.25, 0.0], 0.011);
    }
    for (let i = 0; i < 8; i++) leaf(P, H, i * Math.PI / 4, [[0.026, 0], [0, 0.038], [-0.026, 0]], w.c);
    bead(P, ring(H, 0, 0.254, 0.014), 0.022, 0x2f5a3a);
  },
  /* one great five-pointed star at the brow, small ones on wires round the back */
  star(P, H, w) {
    band(P, H, w);
    const star = (a, R, up, col) => leaf(P, H, a, Array.from({ length: 10 }, (_, i) => { const t = i * Math.PI / 5, r = i % 2 ? R * 0.42 : R; return [Math.sin(t) * r, up + Math.cos(t) * r, 0.014]; }), col, PLATE);
    star(0, 0.105, 0.09, w.t);
    leaf(P, H, 0, [[0.012, 0], [0.008, 0.06, 0.01], [-0.008, 0.06, 0.01], [-0.012, 0]], w.c);
    for (const a of [1.25, 2.35, -1.25, -2.35]) { P.spike(ring(H, a, 0.27), ring(H, a, 0.36, 0.02), 0.006, w.t, PLATE); star(a, 0.036, 0.1, w.t); }
  },
  /* tongues of flame, uneven and curling, hottest at the tips */
  ember(P, H, w) {
    band(P, H, w);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, h = [0.17, 0.085, 0.125, 0.07][i % 4] , lean = i % 2 ? -1 : 1;
      leaf(P, H, a, [[-0.046, 0], [-0.038, h * 0.4], [-0.006 * lean, h * 0.55], [lean * 0.034, h, 0.02], [lean * 0.014, h * 0.55], [0.042, h * 0.34], [0.046, 0]], w.c);
      leaf(P, H, a, [[-0.022, 0, 0.008], [0, h * 0.5, 0.012], [0.022, 0, 0.008]], w.t);
    }
  },
  /* a fan of ice: straight hard shards, tallest at the front */
  frost(P, H, w) {
    band(P, H, w, 0.228, 0.268);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6, front = (Math.cos(a) + 1) / 2, h = (i % 2 ? 0.05 : 0.075) + front * front * (i % 2 ? 0.03 : 0.1);
      leaf(P, H, a, [[-0.024, -0.005], [-0.019, h * 0.7], [0, h], [0.019, h * 0.7], [0.024, -0.005]], i % 2 ? tone(w.c, 1.35) : w.t, PLATE, 0.262);
    }
    leaf(P, H, 0, [[0, -0.02, 0.016], [0.028, 0.012, 0.016], [0, 0.044, 0.016], [-0.028, 0.012, 0.016]], w.c, PLATE, 0.24);
  },
  /* two swept wings of black foil and a gilt beak over the brow */
  raven(P, H, w) {
    band(P, H, w);
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
      const a = s * (1.05 + k * 0.2), L = 0.2 - k * 0.028, back = -s * (0.05 + k * 0.02);
      leaf(P, H, a, [[s * 0.03, 0], [back * 0.4, L * 0.55 - k * 0.006], [back * 1.8, L], [back * 1.1, L * 0.45], [-s * 0.035, 0]], k % 2 ? tone(w.c, 1.6) : w.c, k % 2 ? FOIL : CLOTH);
    }
    const tip = ring(H, 0, 0.215, 0.075);
    for (const [a, b] of [[-0.3, 0], [0, 0.3]]) P.tri(ring(H, a, 0.272, 0.006), ring(H, b, 0.272, 0.006), tip, w.t, PLATE);
    P.tri(ring(H, -0.3, 0.272, 0.006), tip, ring(H, 0, 0.25, 0.012), tone(w.t, 0.7), PLATE); P.tri(ring(H, 0, 0.25, 0.012), tip, ring(H, 0.3, 0.272, 0.006), tone(w.t, 0.7), PLATE);
    for (const a of [-0.55, 0.55]) bead(P, ring(H, a, 0.254, 0.012), 0.015, 0x8a2a1a);
  },
};

export function head(P, w, x) {
  (DESIGNS[w.kind] || DESIGNS.holly)(P, x.H, w);
}
