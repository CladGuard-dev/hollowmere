// How a bow or crossbow is carried, drawn, shot and reloaded. Like twohand.js, each moment says where the weapon
// is and which way it faces, and grip.js then sets both hands on it, so they cannot come off. All points are in
// the figure's own space (+z ahead, +y up, its left arm, arms[1], on +x), with scratch objects only.
import { shoulderX, ELBOW } from '../figure.js';
import { solveArm, holdAlong } from './grip.js';
import { twist } from './twohand.js';
import { RANGED_PIECES, rangedFrame, nockZ, stringZ, BOW_DRAWS, REST_Y } from './ranged.js';

const LEFT = 1, RIGHT = 0;

/* The archer stands turned to the shot: `body` turns the whole figure, `waist` the shoulders further. */
export const STANCE = { bow: { body: 0.45, waist: -0.65 }, crossbow: { body: 0.1, waist: -0.25 } };
/* where things happen, for a shot along the line `body` radians round from the figure's +z */
const CHEEK = [-0.025, 1.6, 0.125];
const along = (from, angle, d, up = 0) => [from[0] + Math.sin(angle) * d, from[1] + up, from[2] + Math.cos(angle) * d];
const BOW_UP = along(CHEEK, STANCE.bow.body, 0.55), BOW_LOW = [0.28, 1.42, 0.39], FLICK = along(CHEEK, STANCE.bow.body, -0.09);
const SHOULDERED = [-0.1, 1.47, 0.37], SPANNING = [-0.28, 1.14, 0.4];
/* mouths of the quiver and bolt case, on the torso before it turns */
const BACK_QUIVER = [-0.13, 1.57, -0.17], HIP_QUIVER = [-0.24, 1.05, -0.11], BOLT_CASE = [-0.23, 1.02, -0.07];

let ready = null;
/** Scratch objects, made on first use so that loading this file needs no three.js. */
function scratch() {
  const v = () => new THREE.Vector3(), q = () => new THREE.Quaternion();
  return { G: v(), T: v(), A: v(), B: v(), up: v(), fwd: v(), edge: v(), pole: v(), q: q(), q2: q(), X: v().set(1, 0, 0), Y: v().set(0, 1, 0), Z: v().set(0, 0, 1) };
}
const S = () => ready || (ready = scratch());

const set = (o, a) => o.set(a[0], a[1], a[2]);
/** a and b may be arrays or vectors. */
const mix = (o, a, b, u) => {
  const ax = a.x ?? a[0], ay = a.y ?? a[1], az = a.z ?? a[2], bx = b.x ?? b[0], by = b.y ?? b[1], bz = b.z ?? b[2];
  return o.set(ax + (bx - ax) * u, ay + (by - ay) * u, az + (bz - az) * u);
};
const smooth = (u) => { const t = Math.max(0, Math.min(1, u)); return t * t * (3 - 2 * t); };
/** The weapon's facing: turned about y, then tipped (positive = nose down), then rolled. */
function turn(s, yaw, pitch = 0, roll = 0) {
  s.q.setFromAxisAngle(s.Y, yaw).multiply(s.q2.setFromAxisAngle(s.X, pitch)).multiply(s.q2.setFromAxisAngle(s.Z, roll));
}
/** A point of the weapon, held at G and facing s.q, in figure space. */
const onWeapon = (s, o, x, y, z) => o.set(x, y, z).applyQuaternion(s.q).add(s.G);
/** A point fixed to the torso, which the waist has turned. */
const onTorso = (s, o, p, waist) => set(o, p).applyQuaternion(s.q2.setFromAxisAngle(s.Y, waist));
const reach = (s, f, i, target, x, y, z) => solveArm(f.arms[i], target, s.pole.set(x, y, z));
function lay(s, f, i) {
  s.up.set(0, 1, 0).applyQuaternion(s.q);
  s.fwd.set(0, 0, 1).applyQuaternion(s.q);
  holdAlong(f.arms[i], f.weapon, s.up, s.edge.crossVectors(s.up, s.fwd));
}

/**
 * Seats a crossbow at G, facing s.q, whatever the trigger arm that carries it is doing: that hand has to leave
 * the grip to span the string and load, while the other holds the weapon still.
 */
function seat(s, f) {
  const arm = f.arms[RIGHT], inv = s.q2.setFromAxisAngle(s.X, arm.el.rotation.x).premultiply(arm.sh.quaternion).invert();
  s.up.set(0, -ELBOW, 0).applyQuaternion(arm.sh.quaternion).add(arm.sh.position);
  f.weapon.position.set(s.G.x - s.up.x, s.G.y - s.up.y, s.G.z - s.up.z).applyQuaternion(inv);
  f.weapon.quaternion.copy(inv).multiply(s.q);
}
/** The string hand's place on a bow at G at this draw. */
const onString = (s, o, piece, tier, draw) => onWeapon(s, o, 0, REST_Y - 0.012, nockZ(piece, tier, draw));

/* One shot, k from 0 (the arrow leaves) to 1 (drawn again); from there the archer holds the aim. */
function shootBow(s, f, k) {
  const { piece, tier, hip } = f.bow, { body, waist } = STANCE.bow, quiverAt = hip ? HIP_QUIVER : BACK_QUIVER;
  const at = (lift, tip) => { mix(s.G, BOW_LOW, BOW_UP, lift); turn(s, body, tip); };
  let frame = 0;
  if (k < 0.14) { at(1, 0.22 * smooth(k / 0.14)); mix(s.T, onString(s, s.A, piece, tier, 0), FLICK, 0.8 + k); }
  else if (k < 0.4) { const u = smooth((k - 0.14) / 0.26); at(1 - u, 0.22 * (1 - u)); mix(s.T, FLICK, onTorso(s, s.A, quiverAt, waist), u); }
  else if (k < 0.55) { const u = smooth((k - 0.4) / 0.15); at(0, 0); mix(s.T, onTorso(s, s.B, quiverAt, waist), onString(s, s.A, piece, tier, 0), u); frame = u > 0.8 ? 1 : 0; }
  else {
    const lift = smooth((k - 0.55) / 0.3);
    frame = 1 + Math.round(lift * (BOW_DRAWS.length - 2));
    at(lift, 0); onString(s, s.T, piece, tier, BOW_DRAWS[frame]);
  }
  reach(s, f, LEFT, s.G, 0.5, -1, -0.1);
  if (k >= 0.14 && k < 0.5) reach(s, f, RIGHT, s.T, -1, -0.1, -0.2);
  else reach(s, f, RIGHT, s.T, -0.8, 0.2, -0.55);
  lay(s, f, LEFT);
  f.weapon.geometry = rangedFrame(piece, tier, frame, f.bow.great);
}

function shootCross(s, f, k) {
  const { tier } = f.bow, { body, waist } = STANCE.crossbow;
  let frame = 2, lower = 0, kick = 0;
  if (k < 0.15) { frame = 0; kick = Math.sin(Math.PI * k / 0.15); }
  else if (k < 0.3) { frame = 0; lower = smooth((k - 0.15) / 0.15); }
  else if (k < 0.75) { lower = 1; frame = k < 0.42 ? 0 : k < 0.5 ? 3 : k < 0.71 ? 1 : 2; }
  else if (k < 0.9) lower = 1 - smooth((k - 0.75) / 0.15);
  mix(s.G, SHOULDERED, SPANNING, lower);
  s.G.y += kick * 0.025; s.G.z -= kick * 0.05;
  // lowered, it is swung across the body, string up, where the hand can haul it
  turn(s, body + (1.55 - body) * lower, lower * 0.2 - kick * 0.2);
  // the trigger hand leaves the grip to draw the string back and lay a bolt in the groove
  const string = (o, c) => onWeapon(s, o, 0, 0.045, stringZ(tier, c)), groove = (o) => onWeapon(s, o, 0, 0.065, 0.2);
  const caseAt = (o) => onTorso(s, o, BOLT_CASE, waist);
  if (k >= 0.3 && k < 0.39) mix(s.T, s.G, string(s.A, 0), smooth((k - 0.3) / 0.09));
  else if (k >= 0.39 && k < 0.56) string(s.T, smooth((k - 0.4) / 0.14)); // the hand hauls the string back to the catch
  else if (k >= 0.56 && k < 0.65) mix(s.T, string(s.A, 1), caseAt(s.B), smooth((k - 0.56) / 0.09));
  else if (k >= 0.65 && k < 0.73) mix(s.T, caseAt(s.B), groove(s.A), smooth((k - 0.65) / 0.08));
  else if (k >= 0.73 && k < 0.8) mix(s.T, groove(s.A), s.G, smooth((k - 0.73) / 0.07));
  else s.T.copy(s.G);
  if (k >= 0.56 && k < 0.73) reach(s, f, RIGHT, s.T, -1, -0.1, -0.35);
  else reach(s, f, RIGHT, s.T, -0.7, -0.7, -0.2);
  reach(s, f, LEFT, onWeapon(s, s.A, 0, -0.035, 0.17), 0.55, -0.85, -0.1);
  seat(s, f);
  f.weapon.geometry = rangedFrame('crossbow', tier, frame, f.bow.great);
}

/* ---------- the game's side ---------- */
/**
 * Fits a figure's freshly made weapon if it is a bow or crossbow, and returns what the figure's clothes need to
 * know about it (for the quiver), or null. A crossbow rides the right arm, a bow the left.
 */
export function rangedEquip(f, look, wear) {
  if (!f.weapon || look?.family !== 'wood' || !RANGED_PIECES.includes(look.piece)) return (f.bow = null);
  const r = { piece: look.piece, tier: look.tier || 1, great: look.great };
  f.arms[r.piece === 'crossbow' ? RIGHT : LEFT].el.add(f.weapon);
  f.weapon.scale.setScalar(1); // the hands are placed on it to the centimetre
  f.weapon.position.set(0, -0.3, 0.01);
  f.bow = { ...r, hip: r.piece === 'crossbow' || !!(wear.back && !wear.back.quiver) };
  return r;
}

/**
 * Carried while standing, walking or running (`ph` and `amt` as for the walk): a bow hangs in the left hand,
 * top tipped out and forward; a crossbow is held across the body in both hands, spent end down.
 */
export function carryRanged(f, ph = 0, amt = 0, run = 0) {
  const s = S(), { piece, tier } = f.bow;
  if (piece === 'crossbow') {
    s.G.set(0.04, 1.05 + 0.05 * run + Math.cos(ph * 2) * (0.012 + 0.016 * run) * amt, 0.31 - 0.04 * run);
    turn(s, 1.05 + Math.sin(ph) * 0.12 * run, 0.4 - 0.25 * run);
    reach(s, f, RIGHT, s.G, -0.7, -0.7, -0.2);
    reach(s, f, LEFT, onWeapon(s, s.A, 0, -0.035, 0.17), 0.55, -0.85, -0.1);
    seat(s, f);
  } else {
    // running, it is brought up and levelled beside the hip so the lower limb clears the ground
    const swing = -Math.sin(ph + Math.PI) * (0.09 + 0.09 * run) * amt;
    s.G.set(shoulderX(f.female) + 0.09, 0.87 + 0.13 * run, 0.07 + 0.08 * run + swing);
    turn(s, 0.45 - 0.3 * run, 0.2 + 0.95 * run + swing, -0.16);
    reach(s, f, LEFT, s.G, 0.4, 0, -1);
    lay(s, f, LEFT);
  }
  f.weapon.geometry = rangedFrame(piece, tier, piece === 'crossbow' ? 2 : 0, f.bow.great);
  f.gripped = true;
}

/** One shot, `k` from 0 to 1; past that the archer stands aimed. `rot` is where the figure faces. */
export function poseShot(f, k, rot) {
  const s = S(), stance = STANCE[f.bow.piece === 'crossbow' ? 'crossbow' : 'bow'], c = Math.max(0, Math.min(1, k));
  f.g.rotation.y = rot - stance.body;
  f.head.rotation.y = stance.body;
  twist(f, stance.waist);
  if (f.bow.piece === 'crossbow') shootCross(s, f, c); else shootBow(s, f, c);
  f.gripped = true;
}

/** Where a shot leaves from, as an offset [x, y, z] from the figure's feet, for a shooter facing `yaw`. */
export function muzzle(o, piece, yaw) {
  const cross = piece === 'crossbow', { body } = STANCE[cross ? 'crossbow' : 'bow'];
  const [x, y, z] = along(cross ? SHOULDERED : BOW_UP, body, cross ? 0.42 : 0.2, 0.045), c = Math.cos(yaw - body), s = Math.sin(yaw - body);
  o[0] = x * c + z * s; o[1] = y; o[2] = z * c - x * s;
  return o;
}
