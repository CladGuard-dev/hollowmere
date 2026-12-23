// How a whip is held and how its lash moves. Carried, the lash hangs in a loose coil with lag; in a strike it is
// a wave that travels down it. It is all drawn on screen only: the server knows nothing of it. Nothing here
// allocates once a figure has its lash, so it is safe every frame.
import { modelMat } from '../kit.js';
import { solveArm, holdAlong } from './grip.js';
import { twist } from './twohand.js';
import { lashGeometry, lay, SEGMENTS, SEG, TOP, LENGTH } from './whip.js';

/** How far through its swing the lash cracks: the game times the damage number to it. */
export const CRACK = 0.4;
const N1 = SEGMENTS + 1;

/* ---------- the arm ---------- */
const V = () => new THREE.Vector3();
const hand = V(), dir = V(), side = V().set(1, 0, 0), pole = V();
// [k, hand, handle runs, shoulders turned]
const READY = [[0.31, 1.0, 0.2], [0.08, -0.05, 1], 0];
const STRIKE = [
  [0, ...READY],
  [0.2, [0.37, 1.55, -0.13], [0.12, 0.55, -0.83], 0.5], // thrown back over the shoulder
  [0.29, [0.36, 1.7, 0.08], [0.08, 0.98, -0.18], 0.22],
  [CRACK, [0.2, 1.34, 0.5], [-0.12, -0.02, 1], -0.3], // the arm snaps out
  [0.55, [0.13, 1.0, 0.42], [-0.2, -0.55, 0.8], -0.42],
  [0.8, [0.29, 0.97, 0.25], [0.04, -0.2, 1], -0.1],
  [1, ...READY],
];

/** One strike of a whip, `k` from 0 to 1; anything past that is the guard. Both arms and the shoulders. */
export function poseWhip(f, k, shield) {
  const t = k >= 0 && k < 1 ? k : 0;
  let i = 0;
  while (i < STRIKE.length - 2 && STRIKE[i + 1][0] <= t) i++;
  const a = STRIKE[i], b = STRIKE[i + 1];
  let e = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0])));
  e = i === 2 ? e * e : e * e * (3 - 2 * e); // the cast gathers speed into the crack
  hand.set(a[1][0] + (b[1][0] - a[1][0]) * e, a[1][1] + (b[1][1] - a[1][1]) * e, a[1][2] + (b[1][2] - a[1][2]) * e);
  dir.set(a[2][0] + (b[2][0] - a[2][0]) * e, a[2][1] + (b[2][1] - a[2][1]) * e, a[2][2] + (b[2][2] - a[2][2]) * e);
  const turn = a[3] + (b[3] - a[3]) * e, [L, R] = f.arms;
  twist(f, turn);
  solveArm(R, hand, pole.set(0.9, -0.35, -0.4));
  holdAlong(R, f.weapon, dir, side);
  L.sh.rotation.set(shield ? -0.72 : -0.45 - turn * 0.7, 0, shield ? -0.07 : -0.42 + turn * 0.25);
  L.el.rotation.x = shield ? -0.9 : -0.75;
  if (f.whip) { f.whip.k = t === k ? k : null; f.whip.fighting = true; }
}

/* ---------- the living lash ---------- */
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const q = new Float64Array(N1 * 3), goal = new Float64Array(N1 * 3), local = new Float64Array(N1 * 3);
const v3 = V(), v4 = V(), uu = [1, 0, 0];
let inverse = null;

export class Whip {
  /** `f` is a figure with its handle already in hand as `f.weapon`. */
  constructor(f, kind) {
    this.kind = kind;
    this.p = new Float64Array(N1 * 3); // the nodes, in the world
    this.live = false;
    this.t = 0;
    this.k = null; // how far through a strike, or null
    this.fighting = false;
    this.reach = 1.35; // how far ahead the thing struck stands
    this.aim = 0.95; // and how high
    this.amt = 0; this.run = 0; this.phase = 0;
    this.frame = 0;
    this.mesh = new THREE.Mesh(lashGeometry(kind), modelMat());
    this.mesh.name = 'lash';
    this.mesh.receiveShadow = true;
    f.g.add(this.mesh);
    f.whip = this;
  }

  dispose() {
    this.mesh.parent?.remove(this.mesh);
    this.mesh.geometry.dispose();
  }

  /** Carried: the handle level in the hand, whatever the arm is doing. */
  hold(f) {
    holdAlong(f.arms[1], f.weapon, dir.set(0.1, -0.12, 1), side);
  }

  /**
   * Lays the lash for this frame, `now` in milliseconds. `opt`: ground(x, z), far (distance from the eye),
   * plain (low graphics), calm (reduced motion), snap (no lag: for a still picture).
   */
  update(f, now, opt = {}) {
    const mesh = this.mesh, held = f.weapon;
    mesh.visible = !!held && held.visible && !f.slung;
    if (!mesh.visible) { this.live = false; return; }
    const far = opt.far || 0;
    let dt = (now - this.t) / 1000;
    this.t = now;
    f.g.updateMatrixWorld(true);
    v3.set(0, TOP, 0).applyMatrix4(held.matrixWorld);
    const sx = v3.x, sy = v3.y, sz = v3.z, p = this.p;
    // a teleport, a hidden page or a new whip: start again from where the hand is
    const snap = opt.snap || !this.live || !(dt >= 0 && dt < 0.25) || !(Math.hypot(sx - p[0], sy - p[1], sz - p[2]) < 1.6);
    dt = snap ? 0 : dt;
    const yaw = f.g.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = fz, rz = -fx; // ahead, and the weapon side
    const gx = f.g.position.x, gz = f.g.position.z, gy = f.base && (f.base.x || f.base.z) ? f.base.y : f.g.position.y;
    const floor = (x, z) => (opt.ground ? opt.ground(x, z) : gy) + 0.045;
    const wave = opt.calm ? 0 : 1, sec = now / 1000, amt = this.amt, run = this.run, trail = Math.min(1, amt * (0.22 + 0.78 * run));

    // where the lash would hang if nothing were moving it: a loop and a half beside the leg, or streaming behind
    goal[0] = sx; goal[1] = sy; goal[2] = sz;
    let cx = sx, cy = sy, cz = sz, a = 0;
    for (let i = 1; i <= SEGMENTS; i++) {
      const s = i / SEGMENTS, r = 0.205 - 0.075 * s;
      a += i === 1 ? 0.25 : SEG / r;
      // the loop lies in a plane turned a little out from the leg, so it reads from ahead as well as from the side
      const along = Math.cos(a), up = -Math.sin(a), ox = 0.68 * fx + 0.73 * rx, oz = 0.68 * fz + 0.73 * rz;
      let dx = ox * along + rx * 0.045, dy = up, dz = oz * along + rz * 0.045;
      const behind = -0.12 - 1.0 * Math.min(1, s * 2.5);
      dx += (-fx + rx * 0.2 - dx) * trail; dz += (-fz + rz * 0.2 - dz) * trail;
      dy += ((behind < -0.7 ? -0.42 + 0.28 * s : -0.8) - dy) * trail;
      const sway = wave * s * (0.11 * Math.sin(sec * 1.5 + s * 2.6) + amt * 0.5 * Math.sin(this.phase - s * 3.4));
      dx += rx * sway * 0.45 + fx * sway * 0.3; dz += rz * sway * 0.45 + fz * sway * 0.3;
      dy += wave * trail * 0.2 * s * Math.sin(this.phase * 2 - s * 7); // it ripples as it is drawn along
      const l = Math.hypot(dx, dy, dz) || 1;
      cx += (dx / l) * SEG; cy += (dy / l) * SEG; cz += (dz / l) * SEG;
      const low = floor(cx, cz);
      if (cy < low) cy = low;
      goal[i * 3] = cx; goal[i * 3 + 1] = cy; goal[i * 3 + 2] = cz;
    }

    // each node follows its place, the far end more lazily, and never stretches or sinks
    p[0] = sx; p[1] = sy; p[2] = sz;
    for (let i = 1; i <= SEGMENTS; i++) {
      const n = i * 3, ease = snap ? 1 : 1 - Math.exp(-dt * (34 - 24 * (i / SEGMENTS)));
      let x = p[n] + (goal[n] - p[n]) * ease, y = p[n + 1] + (goal[n + 1] - p[n + 1]) * ease, z = p[n + 2] + (goal[n + 2] - p[n + 2]) * ease;
      if (!(x * x + y * y + z * z < 1e9)) { x = goal[n]; y = goal[n + 1]; z = goal[n + 2]; }
      let dx = x - p[n - 3], dy = y - p[n - 2], dz = z - p[n - 1], l = Math.hypot(dx, dy, dz);
      if (l < 1e-5) { dx = 0; dy = -1; dz = 0; l = 1; }
      x = p[n - 3] + (dx / l) * SEG; y = p[n - 2] + (dy / l) * SEG; z = p[n - 1] + (dz / l) * SEG;
      // round the body, not through it
      const bx = x - gx, bz = z - gz, d = Math.hypot(bx, bz), wide = 0.25;
      if (d < wide && y - gy < 1.7) {
        const push = d > 1e-4 ? wide / d : 0;
        x = push ? gx + bx * push : gx + rx * wide; z = push ? gz + bz * push : gz + rz * wide;
      }
      const low = floor(x, z);
      if (y < low) y = low;
      p[n] = x; p[n + 1] = y; p[n + 2] = z;
    }

    const k = this.k;
    if (k !== null && k >= 0 && k < 1) this.strike(k, sx, sy - floor(gx, gz) + 0.045, sy, sz, gx, gz, fx, fz, rx, rz, floor, wave);
    this.live = true;

    // far away the lash is laid less often and without its small parts
    if (far > 28 && !snap && ++this.frame % 3) return;
    if (!inverse) inverse = new THREE.Matrix4();
    inverse.copy(f.g.matrixWorld).invert();
    for (let i = 0; i <= SEGMENTS; i++) {
      v4.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]).applyMatrix4(inverse);
      local[i * 3] = v4.x; local[i * 3 + 1] = v4.y; local[i * 3 + 2] = v4.z;
    }
    // the side the lash starts from: the handle's own, turned into the figure's space
    v4.set(-1, 0, 0).applyQuaternion(held.getWorldQuaternion(quat())).applyQuaternion(quat2().copy(f.g.quaternion).invert());
    uu[0] = v4.x; uu[1] = v4.y; uu[2] = v4.z;
    const g = mesh.geometry, position = g.attributes.position;
    const striking = k !== null && k > 0.15 && k < 0.7;
    const arcs = opt.plain || far > 18 ? 0 : striking ? 0.95 : opt.calm ? 0 : 0.55;
    lay(this.kind, position.array, local, uu, held.scale.x, arcs, opt.calm ? 0 : sec * (striking ? 22 : 9));
    position.needsUpdate = true;
    g.setDrawRange(0, far > 16 ? g.userData.core : g.userData.full);
    const sphere = g.boundingSphere || (g.boundingSphere = new THREE.Sphere());
    sphere.center.set(local[0], local[1], local[2]);
    sphere.radius = LENGTH * 1.3;
  }

  /**
   * The blow: thrown back, then a loop that runs down the lash from the hand until the whole of it cracks out
   * straight at the foe, and goes slack. It is a function of `k` alone, so it cannot drift with the frame rate.
   */
  strike(k, sx, height, sy, sz, gx, gz, fx, fz, rx, rz, floor, wave) {
    const p = this.p, take = smooth(0.02, 0.2, k), out = smooth(0.2, CRACK, k), slack = smooth(CRACK + 0.02, 0.66, k), home = smooth(0.62, 0.95, k);
    if (home >= 1) return;
    // how far ahead of the hand the foe is, and the arc that just reaches them
    const lead = (sx - gx) * fx + (sz - gz) * fz, off = (sx - gx) * rx + (sz - gz) * rz;
    const want = Math.max(0.95, Math.min(LENGTH * 0.97, this.reach - lead));
    // a foe at arm's length has the lash drawn up a little, so that it can be straight as it lands
    const seg = Math.max(SEG * 0.8, Math.min(SEG, (want * 1.05) / SEGMENTS));
    const rise = Math.atan2(this.aim - height, want);
    const arch = Math.min(0.38, Math.sqrt(Math.max(0, 6 * (1 - want / (seg * SEGMENTS)))));
    const front = out * 1.15;
    let x = sx, y = sy, z = sz;
    for (let i = 1; i <= SEGMENTS; i++) {
      const s = i / SEGMENTS, n = i * 3;
      const back = 2.55 + 1.35 * s * s - 0.5 * out; // trailing behind and curling down
      const ahead = rise + arch * (1 - 2 * s);
      const m = smooth(-0.11, 0.11, s - front);
      let th = ahead + (back - ahead) * m;
      th += slack * (-1.5 * s + wave * 0.9 * s * Math.sin(s * 8 - k * 34) * (1 - slack * 0.5));
      // out wide of the head on the way over, drawn in to the foe at the end
      const lean = -off * 1.15 * smooth(0, 1, s) * out * (1 - slack) / LENGTH + 0.16 * (1 - out) * Math.sin(s * 3);
      const c = Math.cos(th), l = Math.hypot(c, Math.sin(th), lean);
      x += ((fx * c + rx * lean) / l) * seg; y += (Math.sin(th) / l) * seg; z += ((fz * c + rz * lean) / l) * seg;
      const low = floor(x, z);
      if (y < low) y = low;
      // from the hanging coil into the blow, and back again
      const w = take * (1 - home);
      q[n] = p[n] + (x - p[n]) * w; q[n + 1] = p[n + 1] + (y - p[n + 1]) * w; q[n + 2] = p[n + 2] + (z - p[n + 2]) * w;
      p[n] = q[n]; p[n + 1] = q[n + 1]; p[n + 2] = q[n + 2];
    }
  }
}
let q1 = null, q2 = null;
const quat = () => q1 || (q1 = new THREE.Quaternion());
const quat2 = () => q2 || (q2 = new THREE.Quaternion());
