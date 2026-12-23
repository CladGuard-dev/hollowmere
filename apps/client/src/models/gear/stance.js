// The legs, and the weight over them: the walking and running stride, the step taken into a blow, and where a
// two-handed weapon goes while its owner has work to do. The feet are placed first and the legs solved to reach
// them, so a planted foot neither slides nor sinks. Nothing here allocates once a figure has been made.
import { HIP_Y, KNEE } from '../figure.js';
import { HAND } from './grip.js';
import { rangedFrame } from './ranged.js';

/** The sole: how far ahead of the shin it reaches, and how far behind it. It lies KNEE_HEIGHT below the knee. */
export const TOE = 0.146, HEEL = -0.066;
const SHIN = HIP_Y - KNEE, HIP_X = 0.095;

const clamp1 = (v) => Math.max(-1, Math.min(1, v));
/** How high the lowest point of a sole stands, for a thigh at `a` from upright and a shin at `p`. */
const soleHeight = (a, p) => HIP_Y - KNEE * Math.cos(a) - SHIN * Math.cos(p) - (p > 0 ? TOE : HEEL) * Math.sin(p);

/* ---------- walking and running ---------- */
/**
 * The legs for a stride: `ph` and `amt` as for the walk, `run` 0 (walking) to 1 (running). Call with the figure
 * standing where it is on the ground; it is remembered, then the body is leaned and dropped onto the feet.
 */
export function gait(f, ph = 0, amt = 0, run = 0) {
  const lean = amt * (0.02 + run * 0.2);
  let low = 9;
  for (let i = 0; i < 2; i++) {
    const p = ph + i * Math.PI, sn = Math.sin(p), cs = Math.cos(p), l = f.legs[i];
    // the leg goes back while it bears the weight, and comes forward bent
    const hip = (sn * 0.5 * (1 - run) + (sn * 0.74 - 0.12) * run) * amt;
    const knee = ((0.05 + Math.max(0, -cs) * 0.8) * (1 - run) + (0.32 + Math.max(0, -cs) * 1.45) * run) * amt;
    l.hip.rotation.set(hip - lean, 0, 0);
    l.knee.rotation.x = knee;
    low = Math.min(low, soleHeight(hip, hip + knee));
  }
  if (!f.base) return;
  f.base.copy(f.g.position);
  // a runner leaves the ground at the widest part of the stride
  const air = run * amt * Math.sin(ph) ** 2;
  f.g.rotation.x = lean;
  f.g.position.y += HIP_Y * (1 - Math.cos(lean)) - low * (1 - 0.7 * air) + 0.035 * air;
  const back = HIP_Y * Math.sin(lean);
  f.g.position.x -= Math.sin(f.g.rotation.y) * back;
  f.g.position.z -= Math.cos(f.g.rotation.y) * back;
}

/* ---------- stepping into a blow ---------- */
/**
 * Sets one leg from a hip at (hx, hy, hz) to a flat foot at (fx, fz), `lift` off the ground, all measured in the
 * direction the fighter faces. `turned` is how far the figure itself is turned from that.
 */
function reach(l, hx, hy, hz, fx, lift, fz, turned, lean) {
  let shin = 0, thigh = 0, knee = 0, side = 0;
  for (let n = 0; n < 6; n++) {
    // the foot rolls on its toe or its heel as the shin tips, and that point stays where it is
    const c = shin > 0 ? TOE : HEEL;
    const x = fx - hx, y = lift + c * Math.sin(shin) - hy, z = fz + c * (1 - Math.cos(shin)) - hz;
    const down = Math.hypot(x, y), d = Math.max(0.2, Math.min(KNEE + SHIN, Math.hypot(down, z)));
    side = Math.atan2(x, -y);
    thigh = Math.atan2(-z, down) - Math.acos(clamp1((KNEE * KNEE + d * d - SHIN * SHIN) / (2 * KNEE * d)));
    knee = Math.PI - Math.acos(clamp1((KNEE * KNEE + SHIN * SHIN - d * d) / (2 * KNEE * SHIN)));
    shin = shin * 0.3 + (thigh + knee) * 0.7;
  }
  l.hip.rotation.set(thigh - lean, -turned, side, 'YZX');
  l.knee.rotation.x = knee;
}

// [k, weight across, down, forward, lean, left foot forward, right foot forward]; the right is the +x side
const K = (at, x, y, z, lean, left, right) => [at, x, y, z, lean, left, right];
const both = (guard, ...rest) => [guard, ...rest, [1, ...guard.slice(1)]];
const STEPS = {
  // drawn back onto the rear foot, then a long lunge under the cut: the front knee bends, the rear leg drives
  sweep: both(K(0, 0, -0.07, -0.03, 0.03, -0.27, 0.13),
    K(0.3, 0.03, -0.085, -0.11, -0.03, -0.27, 0.13),
    K(0.38, 0.035, -0.09, -0.115, -0.03, -0.27, 0.13),
    K(0.53, -0.01, -0.13, 0.09, 0.08, -0.27, 0.52),
    K(0.62, -0.03, -0.165, 0.14, 0.11, -0.27, 0.52),
    K(0.76, -0.03, -0.155, 0.13, 0.1, -0.27, 0.52)),
  // risen tall behind the raised axe, then down on a bent front knee
  chop: both(K(0, 0, -0.07, -0.03, 0.03, -0.27, 0.13),
    K(0.3, 0.01, -0.045, -0.1, -0.07, -0.27, 0.13),
    K(0.44, 0.01, -0.045, -0.105, -0.08, -0.27, 0.13),
    K(0.56, 0, -0.12, 0.07, 0.04, -0.27, 0.48),
    K(0.63, 0, -0.18, 0.12, 0.09, -0.27, 0.48),
    K(0.77, 0, -0.18, 0.12, 0.09, -0.27, 0.48)),
  // a shorter step for one hand
  one: both(K(0, 0, -0.045, -0.02, 0.02, -0.19, 0.09),
    K(0.22, 0.01, -0.055, -0.07, -0.02, -0.19, 0.09),
    K(0.46, -0.01, -0.1, 0.08, 0.07, -0.19, 0.36),
    K(0.7, -0.01, -0.095, 0.07, 0.06, -0.19, 0.36)),
  // weight back under the raised lash, then well forward as it cracks
  whip: both(K(0, 0, -0.045, -0.02, 0.02, -0.19, 0.09),
    K(0.22, 0.02, -0.04, -0.09, -0.06, -0.19, 0.09),
    K(0.4, -0.01, -0.11, 0.09, 0.09, -0.19, 0.4),
    K(0.62, -0.02, -0.11, 0.09, 0.09, -0.19, 0.4)),
  // feet set for the shot; the crossbow rocks the weight back, then settles over the spanning
  cross: both(K(0, 0, -0.06, -0.01, 0.03, -0.21, 0.17),
    K(0.07, 0, -0.06, -0.045, -0.03, -0.21, 0.17),
    K(0.2, 0, -0.06, 0, 0.03, -0.21, 0.17),
    K(0.4, 0, -0.11, 0.02, 0.1, -0.21, 0.17),
    K(0.72, 0, -0.1, 0.02, 0.09, -0.21, 0.17)),
  bow: both(K(0, 0, -0.035, 0, 0.01, -0.16, 0.14),
    K(0.5, 0, -0.04, -0.02, 0, -0.16, 0.14)),
};
const WIDE = { whip: 0.135, sweep: 0.15, chop: 0.15, one: 0.125, cross: 0.14, bow: 0.13 };
const LIFT = 0.09;

/**
 * The stance for a blow or shot, `k` from 0 to 1 (anything past that is the guard). Call after the upper body is
 * posed, on a figure whose ground position gait() took; `rot` is the way the foe lies.
 */
export function step(f, kind, k, rot) {
  if (!f.base) return;
  const keys = STEPS[kind], t = k >= 0 && k < 1 ? k : 0;
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1][0] <= t) i++;
  const a = keys[i], b = keys[i + 1], u = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))), e = u * u * (3 - 2 * u);
  const ox = a[1] + (b[1] - a[1]) * e, oy = a[2] + (b[2] - a[2]) * e, oz = a[3] + (b[3] - a[3]) * e, lean = a[4] + (b[4] - a[4]) * e;
  // a foot only travels while it is off the ground
  const up = LIFT * Math.sin(Math.PI * u);
  plant(f, rot, ox, oy, oz, lean, a[5] + (b[5] - a[5]) * e, a[6] + (b[6] - a[6]) * e, WIDE[kind], a[5] === b[5] ? 0 : up, a[6] === b[6] ? 0 : up);
}

/**
 * Stands a figure that gait() has placed: the weight moved (ox across, oy down, oz forward, all as the way `rot`
 * sees them) and leaned, each foot flat at its own distance ahead and `wide` to its side, so that it stays put
 * however the body moves over it. `liftL`/`liftR` raise a foot that is travelling.
 */
export function plant(f, rot, ox, oy, oz, lean, left, right, wide, liftL = 0, liftR = 0) {
  if (!f.base) return;
  const g = f.g, s = Math.sin(rot), c = Math.cos(rot), turned = g.rotation.y - rot, back = HIP_Y * Math.sin(lean);
  g.rotation.x = lean;
  g.position.x = f.base.x + oz * s + ox * c - back * Math.sin(g.rotation.y);
  g.position.z = f.base.z + oz * c - ox * s - back * Math.cos(g.rotation.y);
  g.position.y = f.base.y + oy + HIP_Y * (1 - Math.cos(lean));
  for (let n = 0; n < 2; n++) {
    const side = n ? 1 : -1;
    reach(f.legs[n], ox + side * HIP_X * Math.cos(turned), HIP_Y + oy, oz - side * HIP_X * Math.sin(turned),
      side * wide, n ? liftR : liftL, n ? right : left, turned, lean);
  }
}

/* ---------- out of the way ---------- */
// where the grip rides on the back, and how the weapon is turned there (z, then y, then x)
const SLUNG = {
  sweep: [-0.25, 0.86, 0, 0, -0.6],
  chop: [-0.25, 0.9, 0, 0, -0.6],
  bow: [0, 1.2, 0, Math.PI / 2, -0.62],
  crossbow: [-0.04, 1.08, -Math.PI / 2, 0, -0.55],
};

/**
 * Puts a two-handed weapon, bow or crossbow on the back while `on`, and gives it back to the hand when not. It
 * lies outside whatever else is worn there. Does nothing for weapons one hand can hold while working.
 */
export function sling(f, on) {
  const w = f.weapon;
  if (!w || !(f.two || f.bow) || !!on === !!f.slung) return;
  f.slung = !!on;
  if (on) {
    const [x, y, rx, ry, rz] = SLUNG[f.two || (f.bow.piece === 'crossbow' ? 'crossbow' : 'bow')];
    f.home = w.parent;
    f.g.add(w);
    // behind a cloak or a quiver on the back, else close to the shoulders
    // a cloak worn over a hip quiver stands further out, and a bow has to lie outside that too
    const draped = f.cape && f.bow && f.bow.piece !== 'crossbow' ? 0.1 : 0;
    w.position.set(x, y, f.cape || (f.bow && !f.bow.hip) ? -0.3 - draped : -0.2);
    w.rotation.set(rx, ry, rz, 'ZYX');
    if (f.bow) w.geometry = rangedFrame(f.bow.piece, f.bow.tier, f.bow.piece === 'crossbow' ? 2 : 0);
    f.gripped = false;
  } else {
    f.home.add(w);
    w.position.set(0, HAND.y, HAND.z);
    w.rotation.set(0, 0, 0, 'XYZ');
  }
}
