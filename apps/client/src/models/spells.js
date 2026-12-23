// Spells in flight and where they land: one look for each element and a plain bolt. Everything is built once
// and pooled, so a cast allocates nothing. A spell is two draws: body and trail in flight, shards and cloud on impact.
// The same pool shows the smaller hits of blades, arrows and crushing weapons, one draw each.
import { pack, modelMat, GLOW, hash3 } from './kit.js';
import { ngon } from './gear/forge.js';

export const SPELLS = ['magic', 'fire', 'water', 'air', 'earth'];
const FLIGHT = 450, IMPACT = 390, POOL = 12, HIT = 280;
/* how large impacts are drawn: big enough to see on a phone */
const SIZE = 1.4;
/* how high each arcs, and how it turns: water and earth are thrown, air runs flat */
const ARC = { magic: 0.22, fire: 0.26, water: 0.5, air: 0.1, earth: 0.55 };
const flat = GLOW(1);

const tube = (P, pts, sides, col, k = 1) => P.tube(pts, sides, col, GLOW(k));
const bit = (P, c, r, col, k = 1, seed = 1) => P.lump(c, r, r, r, col, GLOW(k), 0.3, seed);
/** A streak behind the head (-z), fading to nothing: black adds no light. */
function streak(P, from, to, r, col) {
  const n = 6, ring = (p, rad) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return [p[0] + Math.cos(a) * rad, p[1] + Math.sin(a) * rad, p[2]]; });
  const mid = from.map((v, i) => (v + to[i]) / 2);
  P.skin([ring(from, r), ring(mid, r * 0.6)], col, flat, { capA: false, capB: false });
  P.skin([ring(mid, r * 0.6), ring(to, 0.004)], 0x000000, flat, { capA: false, capB: false });
}
const circle = (P, r, th, col, k, z = 0, n = 14, gap = 0) => {
  const pts = ngon(n, r);
  for (let i = 0; i < n - gap; i++) tube(P, [[pts[i][0], pts[i][1], z, th], [pts[(i + 1) % n][0], pts[(i + 1) % n][1], z, th]], 3, col, k);
};

/* the body of each in flight, nose toward +z */
const CORE = {
  magic(P) { // a long violet shard with two splinters
    tube(P, [[0, 0, -0.12, 0.004], [0, 0, 0.02, 0.055], [0, 0, 0.17, 0.003]], 5, 0x46405a, 1.1);
    for (const s of [-1, 1]) tube(P, [[s * 0.07, s * 0.02, -0.13, 0.003], [s * 0.065, s * 0.02, -0.02, 0.018], [s * 0.05, 0, 0.06, 0.002]], 4, 0x625c72, 1);
  },
  fire(P) { // a ragged coal, white-hot nowhere: orange heart, dark crust
    P.lump([0, 0, 0], 0.085, 0.085, 0.095, 0x32100a, GLOW(0.45), 0.42, 5);
    bit(P, [0, 0, 0.065], 0.05, 0x9a3a0c, 0.85, 2);
    for (let i = 0; i < 5; i++) { const a = i * 1.26; tube(P, [[Math.cos(a) * 0.05, Math.sin(a) * 0.05, -0.02, 0.028], [Math.cos(a) * 0.11, Math.sin(a) * 0.11, -0.13 - (i % 2) * 0.05, 0.002]], 4, 0x7c2808, 0.8); }
  },
  water(P) { // a fat drop, blunt end first
    tube(P, [[0, 0, -0.2, 0.003], [0, 0, -0.08, 0.04], [0, 0, 0.02, 0.092], [0, 0, 0.085, 0.074], [0, 0, 0.115, 0.03]], 8, 0x153e46, 0.55);
    tube(P, [[0.05, 0.05, -0.02, 0.004], [0.052, 0.052, 0.05, 0.018], [0.03, 0.03, 0.095, 0.003]], 4, 0x35646a, 0.6);
  },
  air(P) { // three broken rings, one behind another
    circle(P, 0.14, 0.011, 0x6a6e6c, 0.55, 0.04, 12, 2);
    circle(P, 0.095, 0.01, 0x82867f, 0.55, -0.07, 10, 2);
    circle(P, 0.055, 0.008, 0x56595a, 0.5, -0.17, 8, 2);
    bit(P, [0, 0, 0.06], 0.034, 0x8c908a, 0.55, 4);
  },
  earth(P) { // a tumbling rock bristling with green crystal
    P.lump([0, 0, 0], 0.1, 0.09, 0.1, 0x3e301e, GLOW(0.2), 0.42, 7);
    for (const [x, y, z] of [[0.13, 0.05, 0.02], [-0.08, 0.11, -0.04], [-0.04, -0.12, 0.05], [0.03, 0.02, 0.15], [-0.11, -0.03, -0.08]]) tube(P, [[x * 0.3, y * 0.3, z * 0.3, 0.035], [x, y, z, 0.002]], 5, 0x39491f, 0.45);
  },
};
/* trails: added light, so dark colours are faint and black is nothing */
const TRAIL = {
  magic(P) { streak(P, [0, 0, -0.08], [0, 0, -0.62], 0.035, 0x221e30); },
  fire(P) {
    streak(P, [0, 0, -0.05], [0, 0.02, -0.72], 0.085, 0x5c1e06);
    for (const [x, y, z] of [[0.08, 0.05, -0.3], [-0.07, 0.09, -0.48], [0.04, -0.05, -0.62]]) bit(P, [x, y, z], 0.017, 0x8a3c0c, 1, z * 30);
  },
  water(P) {
    streak(P, [0, 0, -0.1], [0, 0, -0.45], 0.04, 0x0e2a30);
    for (const [x, y, z, r] of [[0.035, -0.05, -0.28, 0.03], [-0.045, -0.02, -0.42, 0.024], [0.01, -0.08, -0.56, 0.018]]) bit(P, [x, y, z], r, 0x1d474e, 1, r * 90);
  },
  air(P) {
    for (const ph of [0, Math.PI]) for (let i = 0; i < 7; i++) {
      const p = (n) => { const a = ph + n * 0.75, r = 0.13 * (1 - n / 9); return [Math.cos(a) * r, Math.sin(a) * r, -0.05 - n * 0.085, 0.012 * (1 - n / 8)]; };
      tube(P, [p(i), p(i + 1)], 3, i < 3 ? 0x343836 : 0x1c1f1e);
    }
  },
  earth(P) { for (let i = 0; i < 7; i++) bit(P, [Math.sin(i * 2.4) * 0.07, Math.cos(i * 1.7) * 0.06, -0.16 - i * 0.07], 0.026 - i * 0.0026, i % 2 ? 0x3a2e1c : 0x26301a, 1, i + 2); },
};
/* Impacts, about 0.4 across when full grown. Two draws: hard shards, drawn three times over (each step
   further out, shorter and fewer), and a soft cloud of dust, spray or smoke behind them. */
const rnd = (i, k) => hash3(i, k, 5);
/** `n` uneven tapered splinters flying from the middle: `col` alternates, `lift` biases them upward. */
function shards(P, stage, { n, col, k = 0.7, reach = 0.34, len = 0.15, r = 0.022, lift = 0 }) {
  for (let i = 0; i < n; i++) {
    if (stage && (i + stage) % (4 - stage) === 0) continue; // some have already burnt out
    const a = i * 2.4 + rnd(i, 1), e = (rnd(i, 2) - 0.5) * 2.2 * (1 - lift) + lift * (0.4 + rnd(i, 3));
    const d = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)];
    const far = reach * (0.45 + stage * 0.27) * (0.55 + rnd(i, 4) * 0.75), l = len * (0.5 + rnd(i, 6)) * (1 - stage * 0.3), w = r * (0.5 + rnd(i, 7)) * (1 - stage * 0.28);
    const at = (q, bend) => [d[0] * q + bend * (rnd(i, 8) - 0.5), d[1] * q + bend * (rnd(i, 9) - 0.5), d[2] * q + bend * (rnd(i, 10) - 0.5)];
    tube(P, [[...at(far - l, 0), 0.002], [...at(far - l * 0.35, 0.04), w * 1.15], [...at(far, 0.02), 0.001]], 3, col[i % col.length], k * 1.2);
  }
}
const BURST = {
  magic: (P, st) => shards(P, st, { n: 13, col: [0x645a84, 0x8a80a8, 0x3c3456], k: 0.85, r: 0.028 }),
  fire: (P, st) => shards(P, st, { n: 16, col: [0x9a3408, 0x6e1e06, 0xb0560e], k: 0.9, len: 0.14, r: 0.026, lift: 0.55 }),
  water: (P, st) => shards(P, st, { n: 17, col: [0x1c4a52, 0x336068, 0x122f38], k: 0.5, len: 0.09, r: 0.02, lift: 0.4, reach: 0.4 }),
  air: (P, st) => shards(P, st, { n: 14, col: [0x8c928e, 0x62686a, 0xaaaea6], k: 0.65, len: 0.26, r: 0.017, reach: 0.44, lift: 0.1 }),
  earth(P, st) {
    shards(P, st, { n: 9, col: [0x39491f, 0x2a361a], k: 0.45, r: 0.03, lift: 0.5 });
    for (let i = 0; i < 9 - st * 2; i++) { const a = i * 2.3, q = 0.14 + st * 0.11 + rnd(i, 2) * 0.1, z = 0.048 - st * 0.01 - rnd(i, 3) * 0.02; P.lump([Math.cos(a) * q, rnd(i, 4) * 0.2 - 0.07 - st * st * 0.05, Math.sin(a) * q], z, z * 0.8, z, i % 3 ? 0x3e301e : 0x54442c, GLOW(0.35), 0.55, i + 1); }
  },
};
/* the cloud: [colour, colour, spread, puff size, height] */
const CLOUD = { magic: [0x3a3648, 0x222030, 0.2, 0.05, 0], fire: [0x2a221e, 0x4a2410, 0.2, 0.065, 0.08], water: [0x4a6466, 0x2a444a, 0.28, 0.035, 0], air: [0x6a6c66, 0x4c504e, 0.3, 0.05, 0], earth: [0x5a4a34, 0x3e3426, 0.26, 0.06, -0.06] };
function cloud(P, el) {
  const [a, b, spread, size, up] = CLOUD[el];
  for (let i = 0; i < 15; i++) {
    const t = i * 2.4, q = spread * (0.2 + rnd(i, 11) * 0.8), z = size * (0.4 + rnd(i, 12) * 0.8);
    P.lump([Math.cos(t) * q, up + (rnd(i, 13) - 0.5) * spread * 0.8, Math.sin(t) * q], z, z * 0.75, z, i % 2 ? a : b, GLOW(0.45), 0.65, i + 3);
  }
}

/* Where a weapon or an arrow bites: one draw each, in the same three steps as a spell's shards. */
const STRIKES = {
  blade: (P, st) => shards(P, st, { n: 15, col: [0xd29a4a, 0xa8602a, 0xe2c490], k: 1.15, len: 0.2, r: 0.022, reach: 0.42, lift: 0.35 }),
  arrow: (P, st) => shards(P, st, { n: 11, col: [0x9c7e52, 0x5e442a, 0xb4a586], k: 0.9, len: 0.18, r: 0.03, reach: 0.34, lift: 0.25 }),
  blunt(P, st) {
    shards(P, st, { n: 7, col: [0xb0a696, 0x807666], k: 1, len: 0.14, r: 0.028, reach: 0.4, lift: 0.3 });
    for (let i = 0; i < 10 - st * 2; i++) { const a = i * 2.4, q = 0.08 + st * 0.11 + rnd(i, 15) * 0.09, z = 0.078 - st * 0.014 - rnd(i, 16) * 0.024; P.lump([Math.cos(a) * q, (rnd(i, 17) - 0.5) * 0.18 - st * 0.04, Math.sin(a) * q], z, z * 0.75, z, i % 2 ? 0x9a8a6c : 0x766850, GLOW(0.7), 0.6, i + 5); }
  },
};
/* Whips. These are turned to face the way the blow goes (+z), so each reads as the end of a lash. */
/** A jagged thread from a to b, `w` thick. */
function jag(P, a, b, n, out, w, col, k, seed) {
  let p = a;
  for (let i = 1; i <= n; i++) {
    const t = i / n, q = a.map((v, j) => v + (b[j] - v) * t + (i < n ? (rnd(i, seed + j * 5) - 0.5) * out : 0));
    tube(P, [[...p, w], [...q, w * 0.75]], 3, col, k);
    p = q;
  }
}
/** A flat crescent sweeping from behind and above down into the blow. */
function sweep(P, st, outer, inner, width, col, core) {
  const n = 14, from = st * 0.22;
  const at = (i, wide) => { const t = from + (1 - from) * (i / n), a = 2.3 * (1 - t) - 0.15, r = outer - wide * width * Math.sin(t * Math.PI) ** 0.7; return [-0.25 * (1 - t) ** 2, Math.sin(a) * r * 0.75, Math.cos(a) * r - inner]; };
  for (let i = 0; i < n; i++) {
    P.quad(at(i, 0), at(i + 1, 0), at(i + 1, 0.4), at(i, 0.4), core, GLOW(1.4));
    P.quad(at(i, 0.4), at(i + 1, 0.4), at(i + 1, 1), at(i, 1), col, GLOW(1));
  }
}
const sparks = (P, st, n, col, reach) => shards(P, st, { n, col, k: 1.3, len: 0.07, r: 0.012, reach, lift: 0.3 });
const WHIP_STRIKES = {
  whip_bonespine(P, st) { // a pale crack across the air, and bone dust
    if (st < 2) { jag(P, [-0.3, 0.14, 0], [0.02, 0, 0], 4, 0.09, 0.011 - st * 0.004, 0xd8ceb2, 1.1, 3); jag(P, [0.02, 0, 0], [0.27, -0.17, 0], 4, 0.09, 0.009 - st * 0.003, 0xd8ceb2, 1, 8); }
    for (let i = 0; i < 9 - st * 2; i++) { const a = i * 2.4, q = 0.07 + st * 0.11 + rnd(i, 21) * 0.08, z = 0.05 - st * 0.009 - rnd(i, 22) * 0.018; P.lump([Math.cos(a) * q, (rnd(i, 23) - 0.4) * 0.2 - st * 0.05, Math.sin(a) * q * 0.6], z, z * 0.75, z, i % 2 ? 0x9c927a : 0x6e6654, GLOW(0.6), 0.6, i + 2); }
  },
  whip_blightthorn(P, st) { // flecks of green sap flung off the thorns
    for (let i = 0; i < 12 - st * 2; i++) {
      const a = i * 2.4, q = (0.08 + st * 0.13) * (0.5 + rnd(i, 31)), up = (rnd(i, 32) - 0.35) * 0.3 - st * st * 0.06, r = 0.024 * (0.5 + rnd(i, 33)) * (1 - st * 0.25);
      const p = [Math.cos(a) * q, up, Math.sin(a) * q * 0.7];
      tube(P, [[p[0] * 0.75, p[1] * 0.75 + 0.02, p[2] * 0.75, 0.002], [...p, r], [p[0] * 1.05, p[1] * 1.05 - r, p[2] * 1.05, 0.002]], 4, i % 3 ? 0x7fa832 : 0x4e7420, 0.9);
    }
  },
  whip_riftfang(P, st) { // a short teal slash and splinters of it
    if (st < 2) tube(P, [[-0.28, 0.2, -0.05, 0.002], [0, 0, 0.02, 0.03 - st * 0.012], [0.24, -0.2, -0.05, 0.002]], 4, 0x3fd8d0, 1.4);
    sparks(P, st, 9, [0x2fbdbd, 0x86f0e8], 0.34);
  },
  whip_stormrune(P, st) { // short forks of lightning and a few gold sparks
    for (let i = 0; i < 5 - st; i++) { const a = i * 2.4 + st, e = (rnd(i, 41) - 0.5) * 1.6, q = 0.24 + st * 0.08 + rnd(i, 42) * 0.14; jag(P, [0, 0, 0], [Math.cos(a) * Math.cos(e) * q, Math.sin(e) * q, Math.sin(a) * Math.cos(e) * q], 4, 0.13, 0.014 - st * 0.003, i % 2 ? 0x2fd6d0 : 0x8af8f0, 1.3, i * 7 + st); }
    sparks(P, st, 12, [0xf0c058, 0xc88a2a], 0.5);
  },
  sweep_riftfang(P, st) { sweep(P, st, 0.78, 0.66, 0.09, 0x0e5450, 0x3fc8c0); },
  sweep_stormrune(P, st) { // the wide sweep, lightning riding its edge
    sweep(P, st, 0.92, 0.74, 0.28, 0x0c5258, 0x45d0cc);
    const edge = (t) => { const a = 2.3 * (1 - t) - 0.15; return [0.03 - 0.25 * (1 - t) ** 2, Math.sin(a) * 0.96 * 0.75, Math.cos(a) * 0.96 - 0.74]; };
    for (let i = st; i < 4; i++) jag(P, edge(i / 4), edge((i + 1) / 4), 4, 0.17, 0.016, 0x4ff0e8, 1.25, i * 11 + st);
    for (let i = 0; i < 9 - st * 2; i++) { const [x, y, z] = edge(0.35 + rnd(i, 51) * 0.65), up = (rnd(i, 52) - 0.3) * 0.2; tube(P, [[x, y + up, z + st * 0.07, 0.009], [x, y + up * 1.7, z + 0.07 + st * 0.11, 0.001]], 3, 0xf0c058, 1.4); }
  },
};
Object.assign(STRIKES, WHIP_STRIKES);
const built = new Map();
/** The shared geometry of a spell's part: 'core', 'trail', 'cloud', or 'burst' at one of its three steps. */
export function spellGeo(part, el, stage = 0) {
  const key = `${part} ${el} ${stage}`;
  if (!built.has(key)) {
    const P = pack([0, 0, 0], 0.1);
    if (part === 'strike') STRIKES[el](P, stage); else if (part === 'burst') BURST[el](P, stage); else if (part === 'cloud') cloud(P, el); else (part === 'core' ? CORE : TRAIL)[el](P);
    built.set(key, P.build());
  }
  return built.get(key);
}

let trailMat = null;
const trails = () => trailMat || (trailMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));

/* Impacts and hits are drawn over what they strike: a bear's body would otherwise swallow them whole. */
const fading = () => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, depthTest: false });
/** The turn and shape of a spell's body `t` seconds into its flight. */
function spin(core, el, t) {
  if (el === 'earth') core.rotation.set(t * 11, t * 7, 0);
  else if (el === 'water') { const k = Math.sin(t * 30) * 0.1; core.rotation.set(0, 0, 0); core.scale.set(1 + k, 1 - k, 1); return; }
  else core.rotation.set(0, 0, t * (el === 'air' ? 22 : 9));
  core.scale.setScalar(el === 'fire' ? 1 + Math.sin(t * 40) * 0.12 : 1);
}
/** An impact `k` of the way through: the shards snap out and are gone early, the cloud swells and lingers. */
function bloom(s, k) {
  const { burst, cloud: puff, el } = s, open = 1 - (1 - k) * (1 - k) * (1 - k), stage = k < 0.2 ? 0 : k < 0.45 ? 1 : 2;
  burst.geometry = spellGeo('burst', el, stage);
  burst.scale.setScalar(SIZE * (0.75 + open * (el === 'air' ? 1.0 : 0.7)));
  burst.rotation.y = el === 'air' ? k * 4 : k * 0.5;
  burst.position.y = s.y + (el === 'fire' ? k * 0.18 : el === 'water' || el === 'earth' ? -k * k * 0.35 : 0);
  s.mat.opacity = k < 0.4 ? 1 : Math.max(0, 1 - (k - 0.4) / 0.5);
  puff.scale.setScalar(SIZE * (0.45 + open * 0.95));
  puff.rotation.y = -k * 0.7;
  puff.position.y = s.y + (el === 'fire' ? k * 0.3 : el === 'earth' ? -k * 0.12 : k * 0.06);
  s.haze.opacity = 0.7 * Math.min(1, k * 6) * (1 - k * k);
}

/**
 * The pool. `cast` starts a spell from `from` to `to` (copied); with a `staff` mesh it leaves from the head
 * of that staff as it is at the moment of release. `update` moves them and hides what has finished.
 */
export function makeSpells(scene) {
  const slots = Array.from({ length: POOL }, () => {
    const g = new THREE.Group(), core = new THREE.Mesh(spellGeo('core', 'magic'), modelMat()), trail = new THREE.Mesh(spellGeo('trail', 'magic'), trails());
    const mat = fading(), burst = new THREE.Mesh(spellGeo('burst', 'magic'), mat), haze = fading(), cloud = new THREE.Mesh(spellGeo('cloud', 'magic'), haze);
    g.add(core, trail); g.visible = burst.visible = cloud.visible = false; scene.add(g, burst, cloud);
    return { g, core, trail, burst, mat, cloud, haze, y: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), el: 'magic', t0: 0, dur: FLIGHT, live: false, staff: null };
  });
  /* the smaller hits of blades, arrows and crushing weapons */
  const hits = Array.from({ length: POOL }, () => {
    const mat = fading(), mesh = new THREE.Mesh(spellGeo('strike', 'blade'), mat);
    mesh.visible = false; scene.add(mesh);
    return { mesh, mat, kind: 'blade', t0: 0, live: false };
  });
  let next = 0, nextHit = 0;
  const hide = (s) => { s.live = false; s.g.visible = s.burst.visible = s.cloud.visible = false; s.staff = null; };
  return {
    slots,
    hits,
    /** A hit of `kind` ('blade', 'arrow' or 'blunt') at `at` (copied), shown from time `t0`. */
    hit(kind, at, t0, yaw = 0) {
      let s = null;
      for (const q of hits) if (!q.live) { s = q; break; }
      if (!s) s = hits[nextHit++ % POOL];
      s.kind = STRIKES[kind] ? kind : 'blade'; s.mat.blending = s.kind.startsWith('sweep_') ? THREE.AdditiveBlending : THREE.NormalBlending; s.mesh.rotation.y = yaw; s.t0 = t0; s.live = true; s.mesh.visible = false; s.mesh.position.copy(at);
    },
    cast(el, from, to, now, delay = 0, staff = null, dur = FLIGHT) {
      if (!CORE[el]) el = 'magic';
      let s = null;
      for (const q of slots) if (!q.live) { s = q; break; }
      if (!s) s = slots[next++ % POOL]; // a crowded fight: the oldest gives way
      hide(s);
      s.el = el; s.from.copy(from); s.to.copy(to); s.t0 = now + delay; s.dur = dur; s.live = true; s.staff = staff;
      s.core.geometry = spellGeo('core', el); s.trail.geometry = spellGeo('trail', el); s.burst.geometry = spellGeo('burst', el); s.cloud.geometry = spellGeo('cloud', el);
      return s;
    },
    update(now) {
      for (const s of hits) {
        if (!s.live || now < s.t0) continue;
        const k = (now - s.t0) / HIT;
        if (k >= 1) { s.live = s.mesh.visible = false; continue; }
        const open = 1 - (1 - k) * (1 - k);
        s.mesh.visible = true;
        s.mesh.geometry = spellGeo('strike', s.kind, k < 0.25 ? 0 : k < 0.6 ? 1 : 2);
        s.mesh.scale.setScalar(SIZE * (s.kind.startsWith('sweep_') ? 0.9 + open * 0.2 : 0.75 + open * 0.45));
        s.mat.opacity = (k < 0.55 ? 1 : (1 - k) / 0.45) * (s.kind.startsWith('sweep_') ? 0.8 : 1); // a sweep is light, not a sheet
      }
      for (const s of slots) {
        if (!s.live) continue;
        const age = now - s.t0;
        if (age < 0) continue;
        if (s.staff) { // the figure may have changed its gear while the spell was being raised
          if (s.staff.parent) { s.staff.updateWorldMatrix(true, false); s.from.set(0, s.staff.geometry.userData.head, 0).applyMatrix4(s.staff.matrixWorld); }
          s.staff = null;
        }
        const k = age / s.dur;
        if (k < 1) {
          s.g.visible = true;
          s.g.position.lerpVectors(s.from, s.to, k);
          s.g.position.y += Math.sin(k * Math.PI) * ARC[s.el];
          // face along the arc
          const dx = s.to.x - s.from.x, dz = s.to.z - s.from.z, dy = s.to.y - s.from.y + Math.cos(k * Math.PI) * Math.PI * ARC[s.el];
          s.g.rotation.order = 'YXZ';
          s.g.rotation.set(-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0);
          s.trail.scale.set(1, 1, Math.min(1, 0.25 + k * 2.5)); // drawn out as it goes
          spin(s.core, s.el, age / 1000);
        } else if (age < s.dur + IMPACT) {
          if (s.g.visible || !s.burst.visible) { s.g.visible = false; s.burst.visible = s.cloud.visible = true; s.burst.position.copy(s.to); s.cloud.position.copy(s.to); s.y = s.to.y; }
          bloom(s, (age - s.dur) / IMPACT);
        } else hide(s);
      }
    },
  };
}

/** A still hit for the screenshot studio, `k` of the way through. */
export function strikePreview(kind, k) {
  const mesh = new THREE.Mesh(spellGeo('strike', kind, k < 0.25 ? 0 : k < 0.6 ? 1 : 2), fading());
  mesh.scale.setScalar(SIZE * (0.75 + (1 - (1 - k) * (1 - k)) * 0.45));
  return mesh;
}

/** A still spell for the screenshot studio: in flight (nose to +x) or `k` of the way through its impact. */
export function spellPreview(el, impact = null) {
  const g = new THREE.Group();
  if (impact === null) {
    const core = new THREE.Mesh(spellGeo('core', el), modelMat()), trail = new THREE.Mesh(spellGeo('trail', el), trails());
    spin(core, el, 0.13);
    g.add(core, trail);
    g.rotation.y = Math.PI / 2 - 0.35;
  } else {
    const mat = fading(), haze = fading(), burst = new THREE.Mesh(spellGeo('burst', el), mat), cloud = new THREE.Mesh(spellGeo('cloud', el), haze);
    bloom({ burst, cloud, mat, haze, el, y: 0 }, impact);
    g.add(burst, cloud);
  }
  return g;
}
