// Putting hands where a weapon is. The rig has a shoulder that turns freely and an elbow that only bends, which is
// enough to set a hand on any point within reach: the elbow takes up the distance, the shoulder aims the arm and
// swings the elbow out of the body's way. All points are in the figure's own space (+z ahead, +y up, the weapon
// arm on +x). Nothing here allocates once loaded, so it is safe every frame. Bows and crossbows can use
// solveArm and holdAlong as they are.
import { ELBOW } from '../figure.js';

/** Where a hand holds things, in its forearm's space. A held weapon's origin sits exactly here. */
export const HAND = { y: -0.3, z: 0.01 };
const L1 = ELBOW, L2 = Math.hypot(HAND.y, HAND.z), BEND0 = Math.atan2(-HAND.z, -HAND.y);

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const vHand = V(), vAim = V(), vSide = V(), vPole = V(), vA = V(), vB = V();
const qA = Q(), qB = Q(), qC = Q();
const X = V().set(1, 0, 0), Y = V().set(0, 1, 0);

/** The hand's place relative to the shoulder for an elbow turned `bend` about x, the arm not yet aimed. */
const reach = (bend, out) => {
  const c = Math.cos(bend), s = Math.sin(bend);
  return out.set(0, -L1 + HAND.y * c - HAND.z * s, HAND.y * s + HAND.z * c);
};
/** The part of v square to the unit vector `axis`, normalised. */
const square = (v, axis, out) => out.copy(v).addScaledVector(axis, -v.dot(axis)).normalize();
/** Turns `q`, which already points its main axis along `axis`, about that axis until `from` lies along `to`. */
const roll = (q, axis, from, to) => {
  const angle = Math.atan2(vB.crossVectors(from, to).dot(axis), from.dot(to));
  return q.premultiply(qC.setFromAxisAngle(axis, angle));
};

/**
 * Sets `arm` ({sh, el}) so that its hand is at `target`, the elbow leaning toward `pole`. A target out of
 * reach gets a straight arm pointing at it.
 */
export function solveArm(arm, target, pole) {
  vAim.copy(target).sub(arm.sh.position);
  const d = vAim.length(), c = Math.max(-0.95, Math.min(1, (d * d - L1 * L1 - L2 * L2) / (2 * L1 * L2)));
  const bend = BEND0 - Math.acos(c);
  arm.el.rotation.x = bend;
  reach(bend, vHand).normalize();
  vAim.normalize();
  qA.setFromUnitVectors(vHand, vAim);
  // the elbow sits at (0, -L1, 0) before aiming: roll the arm until it leans the way asked
  square(vA.set(0, -1, 0), vHand, vSide).applyQuaternion(qA);
  square(pole, vAim, vPole);
  roll(qA, vAim, vSide, vPole);
  arm.sh.quaternion.copy(qA);
}

/** Where the hand of a posed arm is, into `out`. */
export function handOf(arm, out) {
  return reach(arm.el.rotation.x, out).applyQuaternion(arm.sh.quaternion).add(arm.sh.position);
}

/**
 * Turns the thing held in `arm` so that its +y runs along `dir` and its +x (a blade's edge, an axe's bit) as
 * near `edge` as that allows, whatever the arm is doing. Writes `held.quaternion`.
 */
export function holdAlong(arm, held, dir, edge) {
  qB.setFromUnitVectors(Y, vA.copy(dir).normalize());
  const along = vSide.copy(vA);
  square(edge, along, vPole);
  vHand.copy(X).applyQuaternion(qB);
  roll(qB, along, vHand, vPole);
  qA.setFromAxisAngle(X, arm.el.rotation.x).premultiply(arm.sh.quaternion).invert();
  held.quaternion.copy(qB).premultiply(qA);
}
