// How a bow or crossbow is carried, drawn, shot and reloaded: both hands are placed on the weapon by solving the
// two arm bones, and the weapon takes whichever of its ready-made shapes matches the string.
// Everything is worked in the figure's own space (feet at y 0, facing +z, its left hand on the +x side),
// with scratch arrays only, so a crowd of archers costs no garbage.
import { RANGED_PIECES, rangedFrame, nockZ, stringZ, BOW_DRAWS, CROSS_STATES, REST_Y } from './ranged.js';

const SHOULDER = 1.42, UPPER = 0.3, FORE = Math.hypot(0.3, 0.01), KINK = Math.atan2(0.01, 0.3);
const LEFT = 1, RIGHT = 0; // indices into figure.arms: the left hand is on +x
export const HAND = [0, -0.3, 0.01];

/* ---------- small maths ---------- */
const v3 = () => [0, 0, 0];
const set = (o, x, y, z) => { o[0] = x; o[1] = y; o[2] = z; return o; };
const mix = (o, a, b, u) => set(o, a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; a[0] /= l; a[1] /= l; a[2] /= l; return a; };
const cross = (o, a, b) => set(o, a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
/** o = a * b for quaternions [x, y, z, w]. */
function mul(o, a, b) {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  o[0] = ax * bw + aw * bx + ay * bz - az * by; o[1] = ay * bw + aw * by + az * bx - ax * bz;
  o[2] = az * bw + aw * bz + ax * by - ay * bx; o[3] = aw * bw - ax * bx - ay * by - az * bz;
  return o;
}
const QY = [0, 0, 0, 1], QX = [0, 0, 0, 1], QZ = [0, 0, 0, 1];
const axis = (o, i, a) => { o[0] = o[1] = o[2] = 0; o[i] = Math.sin(a / 2); o[3] = Math.cos(a / 2); return o; };
/** Turned about y (yaw), then tipped about x (positive = nose down), then rolled about z. */
const turn = (o, yaw, pitch = 0, roll = 0) => mul(o, mul(o, axis(QY, 1, yaw), axis(QX, 0, pitch)), axis(QZ, 2, roll));
/** v rotated by q, plus `from`. */
export function place(o, q, x, y, z, from) {
  const [qx, qy, qz, qw] = q, tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  return set(o, x + qw * tx + qy * tz - qz * ty + from[0], y + qw * ty + qz * tx - qx * tz + from[1], z + qw * tz + qx * ty - qy * tx + from[2]);
}

/* ---------- arms ---------- */
const SH = [[0, 0, 0, 1], [0, 0, 0, 1]], EL = [0, 0]; // what was last set on each arm
const to = v3(), h = v3(), e2 = v3(), e3 = v3(), f1 = v3(), f2 = v3(), f3 = v3();
/** Bends arm i so that its hand is at `target`, the elbow leaning towards `pole`. */
function reach(f, i, target, pole) {
  const a = f.arms[i], sx = a.sh.position.x;
  set(to, target[0] - sx, target[1] - SHOULDER, target[2]);
  const len = Math.max(0.12, Math.min(UPPER + FORE - 0.0005, Math.hypot(...to)));
  const bend = Math.PI - Math.acos(Math.max(-1, Math.min(1, (UPPER * UPPER + FORE * FORE - len * len) / (2 * UPPER * FORE))));
  // the bent arm as it hangs in the shoulder's own space, and the direction of its elbow from the line to the hand
  unit(set(h, 0, -UPPER - FORE * Math.cos(bend), FORE * Math.sin(bend)));
  set(e2, -h[0] * -h[1], -1 - h[1] * -h[1], -h[2] * -h[1]);
  if (Math.hypot(e2[0], e2[1], e2[2]) < 1e-4) set(e2, 0, 0, -1);
  unit(e2); cross(e3, h, e2);
  // the same two directions where they are wanted
  unit(set(f1, to[0], to[1], to[2]));
  const k = dot(pole, f1);
  unit(set(f2, pole[0] - f1[0] * k, pole[1] - f1[1] * k, pole[2] - f1[2] * k)); cross(f3, f1, f2);
  const m = (r, c) => f1[r] * h[c] + f2[r] * e2[c] + f3[r] * e3[c], q = SH[i];
  const m00 = m(0, 0), m11 = m(1, 1), m22 = m(2, 2), tr = m00 + m11 + m22;
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); q[3] = 0.25 / s; q[0] = (m(2, 1) - m(1, 2)) * s; q[1] = (m(0, 2) - m(2, 0)) * s; q[2] = (m(1, 0) - m(0, 1)) * s; }
  else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); q[3] = (m(2, 1) - m(1, 2)) / s; q[0] = 0.25 * s; q[1] = (m(0, 1) + m(1, 0)) / s; q[2] = (m(0, 2) + m(2, 0)) / s; }
  else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); q[3] = (m(0, 2) - m(2, 0)) / s; q[0] = (m(0, 1) + m(1, 0)) / s; q[1] = 0.25 * s; q[2] = (m(1, 2) + m(2, 1)) / s; }
  else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); q[3] = (m(1, 0) - m(0, 1)) / s; q[0] = (m(0, 2) + m(2, 0)) / s; q[1] = (m(1, 2) + m(2, 1)) / s; q[2] = 0.25 * s; }
  EL[i] = -(bend - KINK);
  a.sh.quaternion.set(q[0], q[1], q[2], q[3]); a.el.rotation.x = EL[i];
}
const hold = [0, 0, 0, 1], inv = [0, 0, 0, 1], out = [0, 0, 0, 1];
/** Points the weapon in figure space by `q`, whatever the arm carrying it is doing. */
function aimWeapon(w, i, q) {
  mul(hold, SH[i], axis(QX, 0, EL[i]));
  set(inv, -hold[0], -hold[1], -hold[2]); inv[3] = hold[3];
  mul(out, inv, q);
  w.quaternion.set(out[0], out[1], out[2], out[3]);
}

/* ---------- the two weapons ---------- */
const smooth = (u) => { const t = Math.max(0, Math.min(1, u)); return t * t * (3 - 2 * t); };
const Q = [0, 0, 0, 1], G = v3(), T = v3(), A = v3(), B = v3(), N = v3(), ZERO = v3();
const POLE_DRAW = [-0.7, 0.25, -0.65], POLE_BOW = [0.35, -1, -0.15], POLE_REACH = [-1, -0.1, -0.35], POLE_TRIGGER = [-0.7, -0.7, -0.2], POLE_FORE = [0.55, -0.85, -0.1];

/* Where things happen. The archer stands side on (stance), the bow held so that at full draw the string is at the cheek. */
export const BOW_STANCE = 1.1, CROSS_STANCE = 0.35;
const CHEEK = [0.035, 1.6, 0.12];
const BOW_UP = [CHEEK[0] + Math.sin(BOW_STANCE) * 0.55, CHEEK[1], CHEEK[2] + Math.cos(BOW_STANCE) * 0.55], BOW_LOW = [0.34, 1.42, 0.35];
const FLICK = [CHEEK[0] - Math.sin(BOW_STANCE) * 0.07 - 0.04, CHEEK[1], CHEEK[2] - 0.07];
const BACK_QUIVER = [-0.17, 1.57, -0.17], HIP_QUIVER = [-0.24, 1.05, -0.11], BOLT_CASE = [-0.23, 1.02, -0.07];
const SHOULDERED = [-0.055, 1.47, 0.37], SPANNING = [-0.12, 1.18, 0.18];

/** The string hand's place on a bow held at G, turned Q, at this draw. */
const onString = (o, piece, tier, draw) => place(o, Q, 0, REST_Y - 0.012, nockZ(piece, tier, draw), G);

/** Full cycle of one shot, k from 0 (the arrow leaves) to 1 (drawn again); beyond 1 the archer holds the aim. */
function shootBow(f, w, r, k) {
  const { piece, tier } = r, quiverAt = r.hip ? HIP_QUIVER : BACK_QUIVER;
  let frame = 0, lift = 1, tip = 0;
  const at = (s) => { mix(G, BOW_LOW, BOW_UP, s); turn(Q, BOW_STANCE, tip); };
  if (k < 0.14) { tip = 0.22 * smooth(k / 0.14); at(1); mix(T, onString(A, piece, tier, 0), FLICK, 0.8 + k); }
  else if (k < 0.4) { const u = smooth((k - 0.14) / 0.26); tip = 0.22 * (1 - u); at(1 - u); mix(T, FLICK, quiverAt, u); }
  else if (k < 0.55) { const u = smooth((k - 0.4) / 0.15); at(0); mix(T, quiverAt, onString(A, piece, tier, 0), u); frame = u > 0.8 ? 1 : 0; }
  else {
    lift = smooth((k - 0.55) / 0.3);
    frame = 1 + Math.round(lift * (BOW_DRAWS.length - 2));
    at(lift); onString(T, piece, tier, BOW_DRAWS[frame]);
  }
  reach(f, LEFT, G, POLE_BOW);
  reach(f, RIGHT, T, k >= 0.14 && k < 0.5 ? POLE_REACH : POLE_DRAW);
  aimWeapon(w, LEFT, Q);
  w.geometry = rangedFrame(piece, tier, frame);
}

function shootCross(f, w, r, k) {
  const { tier } = r;
  let frame = 2, lower = 0, kick = 0;
  if (k < 0.15) { frame = 0; kick = Math.sin(Math.PI * k / 0.15); }
  else if (k < 0.3) { frame = 0; lower = smooth((k - 0.15) / 0.15); }
  else if (k < 0.75) { lower = 1; frame = k < 0.39 ? 0 : k < 0.49 ? 3 : k < 0.71 ? 1 : 2; }
  else if (k < 0.9) lower = 1 - smooth((k - 0.75) / 0.15);
  mix(G, SHOULDERED, SPANNING, lower);
  G[1] += kick * 0.025; G[2] -= kick * 0.05;
  turn(Q, CROSS_STANCE + lower * 0.15, lower * 0.35 - kick * 0.2);
  // the trigger hand leaves the grip to draw the string back and lay a bolt in the groove
  set(B, G[0], G[1], G[2]);
  const string = (o, c) => place(o, Q, 0, 0.045, stringZ(tier, c), G);
  if (k >= 0.3 && k < 0.39) mix(T, B, string(A, 0), smooth((k - 0.3) / 0.09));
  else if (k >= 0.39 && k < 0.56) string(T, CROSS_STATES[frame][0]);
  else if (k >= 0.56 && k < 0.65) mix(T, string(A, 1), BOLT_CASE, smooth((k - 0.56) / 0.09));
  else if (k >= 0.65 && k < 0.73) mix(T, BOLT_CASE, place(A, Q, 0, 0.065, 0.2, G), smooth((k - 0.65) / 0.08));
  else if (k >= 0.73 && k < 0.8) mix(T, place(A, Q, 0, 0.065, 0.2, G), B, smooth((k - 0.73) / 0.07));
  else set(T, B[0], B[1], B[2]);
  reach(f, RIGHT, T, k >= 0.56 && k < 0.73 ? POLE_REACH : POLE_TRIGGER);
  reach(f, LEFT, place(N, Q, 0, -0.035, 0.17, G), POLE_FORE);
  aimWeapon(w, RIGHT, Q);
  w.geometry = rangedFrame('crossbow', tier, frame);
}

/* Carried: a bow hangs in the left hand with its top tipped out and forward; a crossbow is held across the
   body in both hands, spent end down. `swing` is the walk's arm swing, damped so the weapon stays steady. */
function carryBow(f, w, r) {
  const a = f.arms[LEFT], swing = a.sh.rotation.x * 0.3, q = SH[LEFT];
  EL[LEFT] = -0.3;
  turn(q, 0, swing - 0.04, 0.14);
  a.sh.quaternion.set(q[0], q[1], q[2], q[3]); a.el.rotation.x = EL[LEFT];
  aimWeapon(w, LEFT, turn(Q, 0.45, 0.2, -0.16));
  w.geometry = rangedFrame(r.piece, r.tier, 0);
}
function carryCross(f, w, r) {
  const bob = f.arms[LEFT].sh.rotation.x * 0.05;
  set(G, -0.14, 1.11 + bob, 0.21);
  turn(Q, 0.78, 0.42);
  reach(f, RIGHT, G, POLE_TRIGGER);
  reach(f, LEFT, place(N, Q, 0, -0.035, 0.17, G), POLE_FORE);
  aimWeapon(w, RIGHT, Q);
  w.geometry = rangedFrame('crossbow', r.tier, 2);
}

/* ---------- the game's side ---------- */
/**
 * Fits a figure's freshly made weapon if it is a bow or crossbow, and returns what the figure's clothes need to
 * know about it (for the quiver), or null. A crossbow rides the right arm, a bow the left.
 */
export function rangedEquip(f, look, wear) {
  if (!f.weapon || look?.family !== 'wood' || !RANGED_PIECES.includes(look.piece)) return null;
  const r = { piece: look.piece, tier: look.tier || 1 };
  f.arms[r.piece === 'crossbow' ? RIGHT : LEFT].el.add(f.weapon);
  f.weapon.scale.setScalar(1); // the hands are placed on it to the centimetre
  f.weapon.userData.ranged = { ...r, hip: r.piece === 'crossbow' || !!(wear.back && !wear.back.quiver) };
  return r;
}

/**
 * Poses a figure holding a ranged weapon, after its walk and any generic strike have been set for this frame.
 * `aim` says it is fighting, `k` how far through the shot it is, `yaw` where it faces.
 */
export function rangedPose(f, aim, k, yaw) {
  const w = f.weapon, r = w?.userData.ranged;
  if (!r || !w.visible) return relax(f);
  f.archer = true;
  const cross = r.piece === 'crossbow', stance = aim ? (cross ? CROSS_STANCE : BOW_STANCE) : 0;
  f.g.rotation.y = yaw - stance;
  f.head.rotation.y = stance * 0.92;
  if (!aim) { if (cross) carryCross(f, w, r); else { f.arms[RIGHT].sh.rotation.y = 0; carryBow(f, w, r); } return; }
  const c = Math.max(0, Math.min(1, k));
  if (cross) shootCross(f, w, r, c); else shootBow(f, w, r, c);
}
/** Undoes what an archer's pose leaves behind that the walk does not reset. */
function relax(f) {
  if (!f.archer) return;
  f.archer = false;
  f.head.rotation.y = 0;
  for (const a of f.arms) a.sh.rotation.y = 0;
}

const M = [0, 0, 0, 1];
/** Where a shot leaves from, as an offset from the figure's feet, for a shooter facing `yaw`. */
export function muzzle(o, piece, yaw) {
  const cross = piece === 'crossbow', stance = cross ? CROSS_STANCE : BOW_STANCE, g = cross ? SHOULDERED : BOW_UP, ahead = cross ? 0.42 : 0.2;
  set(o, g[0] + Math.sin(stance) * ahead, g[1] + 0.045, g[2] + Math.cos(stance) * ahead);
  return place(o, turn(M, yaw - stance), o[0], o[1], o[2], ZERO);
}
