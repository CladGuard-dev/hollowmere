// How a staff is carried and cast. Applied after the walk and fight poses, and only to a figure holding a
// staff: the staff arm holds still so the foot of the staff stays by the ground, and a strike becomes
// wind-up, thrust and recovery with the free hand, the body and the robe following.

/* keyframes: [k, staff shoulder, staff elbow, staff lean (from upright, forward +), free shoulder, free elbow,
   free arm spread, trunk twist, step forward, stance] */
const READY = [-0.4, -1.0, 0.12, -0.25, -0.7, 0.12, 0, 0, 0.35];
const CAST = [
  [0, ...READY],
  [0.16, -0.12, -1.75, -0.45, -0.85, -1.05, 0.55, 0.42, -0.04, 1],  // drawn back, the free hand gathering out to the side
  [0.27, -1.45, -0.16, 1.05, 0.25, -0.35, 0.75, -0.3, 0.15, 1],    // thrust, the free hand flung back
  [0.52, -1.36, -0.22, 0.94, 0.2, -0.35, 0.65, -0.22, 0.12, 1],    // held
  [1, ...READY],
];
/** When the thrust lands, as a fraction of the swing: the spell leaves the staff then. */
export const RELEASE = 0.22;
const at = new Array(10).fill(0);
function sample(k) {
  let i = 0;
  while (i < CAST.length - 2 && k > CAST[i + 1][0]) i++;
  const a = CAST[i], b = CAST[i + 1];
  let t = Math.max(0, Math.min(1, (k - a[0]) / (b[0] - a[0])));
  t = i === 1 ? t * t : t * t * (3 - 2 * t); // the thrust snaps out, everything else eases
  for (let n = 1; n < 10; n++) at[n] = a[n] + (b[n] - a[n]) * t;
  return at;
}

/**
 * `walk` 0..1 and `phase` as given to the walk pose; `k` is the progress of the current strike (1 or more:
 * standing ready in a fight), or null when not fighting.
 */
export function poseStaff(f, walk, phase, k = null, run = 0) {
  const staff = f.weapon, R = f.arms[1], L = f.arms[0];
  if (k === null) { // carried upright, the foot just clear of the ground; raised a little on the move
    R.sh.rotation.x = Math.sin(phase) * (0.07 + 0.2 * run) * walk - 0.15 * run;
    R.el.rotation.x = -0.25 - walk * 0.45 - run * 0.55;
    R.sh.rotation.z = 0.27;
    f.head.rotation.y = 0;
    staff.rotation.z = -0.27 - 0.13; // the head leans out, clear of the face
    staff.rotation.x = 0.06 + walk * (0.05 + Math.sin(phase * 2) * 0.02) + run * 0.5 - R.sh.rotation.x - R.el.rotation.x;
    return;
  }
  const v = sample(Math.min(1, Math.max(0, k)));
  R.sh.rotation.x = v[1]; R.el.rotation.x = v[2]; R.sh.rotation.z = 0.27;
  // at rest the head leans out; as the staff levels it crosses inward, so the butt passes outside the hip
  staff.rotation.z = -0.13 + 0.4 * Math.max(0, Math.min(1, v[3])) - R.sh.rotation.z;
  staff.rotation.x = v[3] - v[1] - v[2];
  L.sh.rotation.x = v[4]; L.el.rotation.x = v[5]; L.sh.rotation.z = -0.07 - v[6];
  f.torso.rotation.y = v[7];
  f.head.rotation.y = -v[7] * 0.6; // eyes stay on the foe
  f.g.position.x += Math.sin(f.g.rotation.y) * v[8];
  f.g.position.z += Math.cos(f.g.rotation.y) * v[8];
  const stance = v[9];
  f.legs[0].hip.rotation.x = -0.3 * stance; f.legs[0].knee.rotation.x = 0.28 * stance;
  f.legs[1].hip.rotation.x = 0.2 * stance; f.legs[1].knee.rotation.x = 0.1 * stance;
  if (f.cape) f.cape.rotation.x = 0.05 + Math.max(0, v[8]) * 1.2;
}
