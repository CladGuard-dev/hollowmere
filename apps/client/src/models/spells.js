// Spells in flight and where they land: one look for each element and a plain bolt. Everything is built once
// and pooled, so a cast allocates nothing. A spell in flight is two draws (its body and its trail), an impact one.
import { pack, modelMat, GLOW } from './kit.js';
import { ngon } from './gear/forge.js';

export const SPELLS = ['magic', 'fire', 'water', 'air', 'earth'];
const FLIGHT = 450, IMPACT = 320, POOL = 12;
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
    tube(P, [[0, 0, -0.12, 0.004], [0, 0, 0.02, 0.055], [0, 0, 0.17, 0.003]], 5, 0x7a60a8, 1.1);
    for (const s of [-1, 1]) tube(P, [[s * 0.07, s * 0.02, -0.13, 0.003], [s * 0.065, s * 0.02, -0.02, 0.018], [s * 0.05, 0, 0.06, 0.002]], 4, 0x9a86bc, 1);
  },
  fire(P) { // a ragged coal, white-hot nowhere: orange heart, dark crust
    P.lump([0, 0, 0], 0.085, 0.085, 0.095, 0x8a2c10, GLOW(0.95), 0.42, 5);
    bit(P, [0, 0, 0.065], 0.05, 0xd0701e, 1.3, 2);
    for (let i = 0; i < 5; i++) { const a = i * 1.26; tube(P, [[Math.cos(a) * 0.05, Math.sin(a) * 0.05, -0.02, 0.028], [Math.cos(a) * 0.11, Math.sin(a) * 0.11, -0.13 - (i % 2) * 0.05, 0.002]], 4, 0xb8501a, 1.1); }
  },
  water(P) { // a fat drop, blunt end first
    tube(P, [[0, 0, -0.2, 0.003], [0, 0, -0.08, 0.04], [0, 0, 0.02, 0.092], [0, 0, 0.085, 0.074], [0, 0, 0.115, 0.03]], 8, 0x245c80, 0.8);
    tube(P, [[0.05, 0.05, -0.02, 0.004], [0.052, 0.052, 0.05, 0.018], [0.03, 0.03, 0.095, 0.003]], 4, 0x74a4b8, 1);
  },
  air(P) { // three broken rings, one behind another
    circle(P, 0.14, 0.011, 0xa4b4b4, 0.9, 0.04, 12, 2);
    circle(P, 0.095, 0.01, 0xc4d0cc, 0.95, -0.07, 10, 2);
    circle(P, 0.055, 0.008, 0x8c9ca0, 0.85, -0.17, 8, 2);
    bit(P, [0, 0, 0.06], 0.034, 0xc8d4d0, 0.9, 4);
  },
  earth(P) { // a tumbling rock bristling with green crystal
    P.lump([0, 0, 0], 0.1, 0.09, 0.1, 0x54442c, GLOW(0.28), 0.42, 7);
    for (const [x, y, z] of [[0.13, 0.05, 0.02], [-0.08, 0.11, -0.04], [-0.04, -0.12, 0.05], [0.03, 0.02, 0.15], [-0.11, -0.03, -0.08]]) tube(P, [[x * 0.3, y * 0.3, z * 0.3, 0.035], [x, y, z, 0.002]], 5, 0x688236, 0.75);
  },
};
/* trails: added light, so dark colours are faint and black is nothing */
const TRAIL = {
  magic(P) { streak(P, [0, 0, -0.08], [0, 0, -0.62], 0.035, 0x3a2a5c); },
  fire(P) {
    streak(P, [0, 0, -0.05], [0, 0.02, -0.72], 0.085, 0x8a3208);
    for (const [x, y, z] of [[0.08, 0.05, -0.3], [-0.07, 0.09, -0.48], [0.04, -0.05, -0.62]]) bit(P, [x, y, z], 0.017, 0xc06418, 1, z * 30);
  },
  water(P) {
    streak(P, [0, 0, -0.1], [0, 0, -0.45], 0.04, 0x183c58);
    for (const [x, y, z, r] of [[0.035, -0.05, -0.28, 0.03], [-0.045, -0.02, -0.42, 0.024], [0.01, -0.08, -0.56, 0.018]]) bit(P, [x, y, z], r, 0x2e688c, 1, r * 90);
  },
  air(P) {
    for (const ph of [0, Math.PI]) for (let i = 0; i < 7; i++) {
      const p = (n) => { const a = ph + n * 0.75, r = 0.13 * (1 - n / 9); return [Math.cos(a) * r, Math.sin(a) * r, -0.05 - n * 0.085, 0.012 * (1 - n / 8)]; };
      tube(P, [p(i), p(i + 1)], 3, i < 3 ? 0x56686c : 0x2a363a);
    }
  },
  earth(P) { for (let i = 0; i < 7; i++) bit(P, [Math.sin(i * 2.4) * 0.07, Math.cos(i * 1.7) * 0.06, -0.16 - i * 0.07], 0.026 - i * 0.0026, i % 2 ? 0x4a3c24 : 0x33421c, 1, i + 2); },
};
/* impacts, about 0.4 across when full grown */
const BURST = {
  magic(P) { for (let i = 0; i < 9; i++) { const a = i * 0.7, e = Math.sin(i * 2.3) * 0.8; const d = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]; tube(P, [[d[0] * 0.1, d[1] * 0.1, d[2] * 0.1, 0.028], [d[0] * 0.36, d[1] * 0.36, d[2] * 0.36, 0.002]], 4, 0x8a70b4); } },
  fire(P) {
    bit(P, [0, 0, 0], 0.11, 0xa8440e, 1, 3);
    for (let i = 0; i < 8; i++) { const a = i * 0.785, r = 0.14 + (i % 3) * 0.04; tube(P, [[Math.cos(a) * 0.08, -0.04, Math.sin(a) * 0.08, 0.055], [Math.cos(a) * r, 0.1, Math.sin(a) * r, 0.032], [Math.cos(a) * r * 0.8, 0.26 + (i % 2) * 0.12, Math.sin(a) * r * 0.8, 0.002]], 4, i % 2 ? 0xc86418 : 0x983410); }
    for (let i = 0; i < 6; i++) bit(P, [Math.cos(i * 1.9) * 0.3, 0.14 + (i % 3) * 0.1, Math.sin(i * 1.9) * 0.3], 0.02, 0xd08a2c, 1, i);
  },
  water(P) {
    for (let i = 0; i < 11; i++) { const a = i * 0.571, r = 0.26 + (i % 2) * 0.12; tube(P, [[Math.cos(a) * r * 0.45, -0.02, Math.sin(a) * r * 0.45, 0.012], [Math.cos(a) * r, 0.11 + (i % 3) * 0.05, Math.sin(a) * r, 0.038], [Math.cos(a) * r * 1.1, 0.13 + (i % 3) * 0.06, Math.sin(a) * r * 1.1, 0.004]], 5, i % 2 ? 0x2e6c92 : 0x5c94ae); }
    bit(P, [0, 0.03, 0], 0.09, 0x245c80, 1, 9);
  },
  air(P) { // three broken hoops flung open at different tilts, and grit caught in them
    for (const [r, tx, tz, col] of [[0.36, 0.35, 0.1, 0x9cb0b0], [0.27, -0.6, 0.5, 0xc0ceca], [0.19, 0.9, -0.7, 0x84989c]]) {
      const p = ([u, v]) => [u * Math.cos(tz), u * Math.sin(tz) * Math.cos(tx) - v * Math.sin(tx), u * Math.sin(tz) * Math.sin(tx) + v * Math.cos(tx)];
      const pts = ngon(16, r).map(p);
      for (let i = 0; i < 16; i++) if (i % 8 !== 7) tube(P, [[...pts[i], 0.012], [...pts[(i + 1) % 16], i % 8 === 6 ? 0.002 : 0.012]], 3, col);
    }
    for (let i = 0; i < 5; i++) bit(P, [Math.cos(i * 2.2) * 0.2, Math.sin(i * 1.3) * 0.16, Math.sin(i * 2.2) * 0.2], 0.018, 0x8c9ca0, 1, i + 1);
  },
  earth(P) {
    for (let i = 0; i < 9; i++) { const a = i * 0.7, r = 0.2 + (i % 3) * 0.08, y = -0.08 + (i % 4) * 0.09; P.lump([Math.cos(a) * r, y, Math.sin(a) * r], 0.05 - (i % 3) * 0.01, 0.045, 0.045, i % 3 ? 0x54442c : 0x688236, GLOW(1), 0.5, i + 1); }
    for (let i = 0; i < 5; i++) tube(P, [[0, -0.05, 0, 0.04], [Math.cos(i * 1.257) * 0.22, 0.2, Math.sin(i * 1.257) * 0.22, 0.002]], 4, 0x769040);
  },
};

const built = new Map();
/** The shared geometry of a spell's part: 'core', 'trail' or 'burst'. */
export function spellGeo(part, el) {
  const key = `${part} ${el}`;
  if (!built.has(key)) { const P = pack([0, 0, 0], 0.1); ({ core: CORE, trail: TRAIL, burst: BURST })[part][el](P); built.set(key, P.build()); }
  return built.get(key);
}

let trailMat = null;
const trails = () => trailMat || (trailMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));

/** The turn and shape of a spell's body `t` seconds into its flight. */
function spin(core, el, t) {
  if (el === 'earth') core.rotation.set(t * 11, t * 7, 0);
  else if (el === 'water') { const k = Math.sin(t * 30) * 0.1; core.rotation.set(0, 0, 0); core.scale.set(1 + k, 1 - k, 1); return; }
  else core.rotation.set(0, 0, t * (el === 'air' ? 22 : 9));
  core.scale.setScalar(el === 'fire' ? 1 + Math.sin(t * 40) * 0.12 : 1);
}
/** An impact `k` of the way through: it opens fast, then thins away. */
function bloom(burst, mat, el, k) {
  const open = 1 - (1 - k) * (1 - k) * (1 - k);
  burst.scale.setScalar(0.35 + open * (el === 'air' ? 1.25 : 0.95));
  burst.rotation.y = el === 'air' ? k * 5 : k * 0.8;
  burst.position.y = burst.userData.y + (el === 'fire' ? k * 0.25 : el === 'water' || el === 'earth' ? -k * k * 0.45 : 0);
  mat.opacity = k < 0.5 ? 0.95 : 0.95 * (1 - k) * 2;
}

/**
 * The pool. `cast` starts a spell from `from` to `to` (copied); with a `staff` mesh it leaves from the head
 * of that staff as it is at the moment of release. `update` moves them and hides what has finished.
 */
export function makeSpells(scene) {
  const slots = Array.from({ length: POOL }, () => {
    const g = new THREE.Group(), core = new THREE.Mesh(spellGeo('core', 'magic'), modelMat()), trail = new THREE.Mesh(spellGeo('trail', 'magic'), trails());
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }), burst = new THREE.Mesh(spellGeo('burst', 'magic'), mat);
    g.add(core, trail); g.visible = burst.visible = false; scene.add(g, burst);
    return { g, core, trail, burst, mat, from: new THREE.Vector3(), to: new THREE.Vector3(), el: 'magic', t0: 0, live: false, staff: null };
  });
  let next = 0;
  const hide = (s) => { s.live = false; s.g.visible = s.burst.visible = false; s.staff = null; };
  return {
    slots,
    cast(el, from, to, now, delay = 0, staff = null) {
      if (!CORE[el]) el = 'magic';
      let s = null;
      for (const q of slots) if (!q.live) { s = q; break; }
      if (!s) s = slots[next++ % POOL]; // a crowded fight: the oldest gives way
      hide(s);
      s.el = el; s.from.copy(from); s.to.copy(to); s.t0 = now + delay; s.live = true; s.staff = staff;
      s.core.geometry = spellGeo('core', el); s.trail.geometry = spellGeo('trail', el); s.burst.geometry = spellGeo('burst', el);
      return s;
    },
    update(now) {
      for (const s of slots) {
        if (!s.live) continue;
        const age = now - s.t0;
        if (age < 0) continue;
        if (s.staff) { // the figure may have changed its gear while the spell was being raised
          if (s.staff.parent) { s.staff.updateWorldMatrix(true, false); s.from.set(0, s.staff.geometry.userData.head, 0).applyMatrix4(s.staff.matrixWorld); }
          s.staff = null;
        }
        const k = age / FLIGHT;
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
        } else if (age < FLIGHT + IMPACT) {
          if (s.g.visible || !s.burst.visible) { s.g.visible = false; s.burst.visible = true; s.burst.position.copy(s.to); s.burst.userData.y = s.to.y; }
          bloom(s.burst, s.mat, s.el, (age - FLIGHT) / IMPACT);
        } else hide(s);
      }
    },
  };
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
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }), burst = new THREE.Mesh(spellGeo('burst', el), mat);
    burst.userData.y = 0;
    bloom(burst, mat, el, impact);
    g.add(burst);
  }
  return g;
}
