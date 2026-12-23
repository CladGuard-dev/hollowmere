// How the two-handed melee weapons are carried and swung. Each pose says where the leading hand is, which way the
// weapon runs from it, which way its edge faces and how far the shoulders are turned; both arms are then solved to
// fit, so the hands cannot come off the grip.
import { shoulderX, SHOULDER_Y } from '../figure.js';
import { solveArm, holdAlong } from './grip.js';

/** How far down the grip the second hand sits, for a weapon at scale 1. */
export const SPREAD = 0.17;

//           leading hand        weapon runs          edge faces          shoulders
const key = (at, hand, dir, edge, twist = 0) => ({ at, hand, dir, edge, twist });
// standing and walking: held across the body, the head up past the leading shoulder
const CARRY = key(0, [0.06, 1.12, 0.24], [0.55, 0.8, 0.14], [0.8, -0.55, 0]);
// between blows: the point toward the foe, the pommel clear of the belt
const GUARD = key(0, [0.01, 1.09, 0.34], [-0.2, 0.72, 0.66], [0.3, -0.62, 0.72]);
// running, it rides back over the leading shoulder, clear of the knees
const SHOULDER = key(0, [0.1, 1.2, 0.26], [0.26, 0.72, -0.64], [0.9, -0.36, 0]);
const SWINGS = {
  // the two-hander: drawn back over the leading shoulder, swept out wide and cut down across to the far hip
  sweep: [
    GUARD,
    key(0.3, [0.17, 1.46, 0.14], [0.42, 0.6, -0.68], [0.2, 0.7, 0.68], 0.5),
    key(0.42, [0.19, 1.48, 0.13], [0.42, 0.52, -0.74], [0.2, 0.75, 0.62], 0.58),
    key(0.52, [0.15, 1.28, 0.45], [0.9, 0.2, 0.38], [-0.34, -0.35, 0.87], 0.14),
    key(0.6, [0.03, 1.15, 0.45], [-0.36, -0.04, 0.93], [-0.87, -0.36, -0.34], -0.2),
    key(0.74, [-0.05, 1.02, 0.33], [-0.86, -0.3, 0.42], [-0.3, -0.4, -0.86], -0.55),
    // brought back high, over the knee of the foot that is stepping back
    key(0.88, [-0.02, 1.14, 0.38], [-0.56, 0.3, 0.72], [0, -0.7, -0.4], -0.28),
    { ...GUARD, at: 1 },
  ],
  // the battleaxe: heaved up behind the head and brought straight down
  chop: [
    GUARD,
    key(0.17, [0.22, 1.48, 0.3], [0.5, 0.85, 0.15], [0, -0.2, 1], 0.16), // up past the leading ear, not the face
    key(0.32, [0.09, 1.76, 0.08], [0.1, 0.55, -0.83], [0, 0.83, 0.55], 0.26),
    key(0.45, [0.09, 1.78, 0.05], [0.1, 0.3, -0.95], [0, 0.95, 0.3], 0.32),
    key(0.53, [0.07, 1.62, 0.32], [-0.05, 0.9, 0.42], [0, -0.42, 0.9], 0.08),
    key(0.62, [0.04, 1.06, 0.4], [-0.3, -0.3, 0.9], [0, -0.95, -0.3], -0.16),
    key(0.76, [0.04, 1.02, 0.4], [-0.34, -0.5, 0.8], [0, -0.83, -0.56], -0.22),
    key(0.89, [0.02, 1.15, 0.4], [-0.3, 0.25, 0.92], [0.1, -0.95, 0.3], -0.1),
    { ...GUARD, at: 1 },
  ],
};

const V = () => new THREE.Vector3();
const hand = V(), dir = V(), edge = V(), off = V(), pole = V();
const mix = (out, a, b, u) => out.set(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u);

/** Turns the upper body: the arms' roots, the trunk and the cloak go round together, the feet stay. */
export function twist(f, angle) {
  const X = shoulderX(f.female), c = Math.cos(angle), s = Math.sin(angle);
  f.arms[0].sh.position.set(-X * c, SHOULDER_Y, X * s);
  f.arms[1].sh.position.set(X * c, SHOULDER_Y, -X * s);
  f.torso.rotation.y = angle;
  if (f.cape) { f.cape.position.x = -0.14 * s; f.cape.position.z = -0.14 * c; f.cape.rotation.y = angle; }
  f.twisted = angle;
}

function apply(f, turn) {
  const [lead, back] = [f.arms[1], f.arms[0]], held = f.weapon;
  twist(f, turn);
  dir.normalize();
  solveArm(lead, hand, pole.set(0.9, -0.5, -0.35));
  off.copy(hand).addScaledVector(dir, -SPREAD * held.scale.x);
  solveArm(back, off, pole.set(-0.9, -0.55, -0.3));
  holdAlong(lead, held, dir, edge);
  f.gripped = true;
}

/** Carried while standing, walking or running: `ph`, `amt` and `run` as for the walk. */
export function poseCarry(f, ph = 0, amt = 0, run = 0) {
  mix(hand, CARRY.hand, SHOULDER.hand, run); mix(dir, CARRY.dir, SHOULDER.dir, run); mix(edge, CARRY.edge, SHOULDER.edge, run);
  hand.x += Math.sin(ph) * 0.016 * amt;
  hand.y += Math.cos(ph * 2) * (0.014 + 0.016 * run) * amt;
  dir.z += Math.sin(ph * 2) * 0.03 * amt;
  apply(f, Math.sin(ph) * (0.07 + 0.11 * run) * amt);
}

/** One blow, `k` from 0 to 1; anything past that is the guard between blows. `style` is 'sweep' or 'chop'. */
export function poseSwing(f, style, k) {
  const keys = SWINGS[style];
  let i = 0;
  const t = k >= 0 && k < 1 ? k : 0;
  while (i < keys.length - 2 && keys[i + 1].at <= t) i++;
  const a = keys[i], b = keys[i + 1], u = Math.max(0, Math.min(1, (t - a.at) / (b.at - a.at)));
  // ease into and out of the guard and the wind-up, run straight through the blow itself
  const e = i === 0 || i === keys.length - 2 || i === 1 ? u * u * (3 - 2 * u) : u;
  mix(hand, a.hand, b.hand, e); mix(dir, a.dir, b.dir, e); mix(edge, a.edge, b.edge, e);
  apply(f, a.twist + (b.twist - a.twist) * e);
}

/** Puts the arms and shoulders back where a one-handed figure keeps them. */
export function letGo(f) {
  twist(f, 0);
  f.arms.forEach((a, i) => { a.sh.rotation.set(0, 0, i ? 0.07 : -0.07); a.el.rotation.x = -0.25; });
  f.gripped = false;
}
