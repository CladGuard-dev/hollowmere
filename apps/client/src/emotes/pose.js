// What the figure does for each emote. Called after the figure has been stood and posed for the frame, so
// every joint starts from rest and nothing has to be put back but the few things listed in `release`.
// Points are in the figure's own space: +z ahead, +y up, the right hand on +x. THREE is the global r128.
import { HEAD_Y, HIP_Y, SHOULDER_Y, shoulderX } from '../models/figure.js';
import { solveArm, holdAlong, HAND } from '../models/gear/grip.js';
import { plant } from '../models/gear/stance.js';
import { PROPS, dropProp } from './props.js';

const clamp = (v) => Math.max(0, Math.min(1, v));
const ease = (v) => { const t = clamp(v); return t * t * (3 - 2 * t); };
/** 0 before a, up to 1 at b. */
const ramp = (t, a, b) => ease((t - a) / (b - a));
let vT, vP, vD, vE, qWas, qTo;
const init = () => { vT ||= new THREE.Vector3(); vP ||= new THREE.Vector3(); vD ||= new THREE.Vector3(); vE ||= new THREE.Vector3(); qWas ||= new THREE.Quaternion(); qTo ||= new THREE.Quaternion(); };

/** Sets one hand (0 left, 1 right) toward a point, blended from where the arm already was by `w`. */
function hand(f, i, x, y, z, w, out = 1, down = -1, back = -0.3) {
  const arm = f.arms[i], bend = arm.el.rotation.x;
  qWas.copy(arm.sh.quaternion);
  solveArm(arm, vT.set(x, y, z), vP.set(i ? out : -out, down, back));
  qTo.copy(arm.sh.quaternion);
  arm.sh.quaternion.copy(qWas).slerp(qTo, w);
  arm.el.rotation.x = bend + (arm.el.rotation.x - bend) * w;
}

/** A prop held in hand `i`, made the first time it is wanted. */
function held(st, f, name, i, key = name) {
  let p = st.props.get(key);
  if (!p) { p = PROPS[name](); f.arms[i].el.add(p); p.position.set(0, HAND.y, HAND.z); st.props.set(key, p); }
  return p;
}
/** A prop on the head, its foot `up` above the neck. */
function worn(st, f, name, up) {
  let p = st.props.get(name);
  if (!p) { p = PROPS[name](); f.head.add(p); st.props.set(name, p); }
  p.position.set(0, up, -0.005);
  return p;
}
/** A prop standing in the figure's own space, not held by anything. */
function loose(st, f, name) {
  let p = st.props.get(name);
  if (!p) { p = PROPS[name](); f.g.add(p); st.props.set(name, p); }
  return p;
}
const aim = (f, i, p, dx, dy, dz, ex = 1, ey = 0, ez = 0) => holdAlong(f.arms[i], p, vD.set(dx, dy, dz), vE.set(ex, ey, ez));

/** Down on the right knee. */
function kneel(f, rot, w, lean) {
  plant(f, rot, 0, -0.4 * w, 0, lean * w, 0.05 + 0.22 * w, 0.02 - 0.42 * w, 0.11, 0, 0.05 * w);
}

// each: (figure, state, t 0..1, seconds, weight 0..1 easing in and out, facing)
const POSES = {
  TIP_HAT(f, st, t, s, w) {
    const tip = ramp(t, 0.3, 0.45) * (1 - ramp(t, 0.7, 0.85));
    if (!st.hatted) worn(st, f, 'hat', 0.235 + tip * 0.035).rotation.x = tip * 0.22;
    hand(f, 1, 0.11, 1.76 + tip * 0.03, 0.19 + tip * 0.04, w, 1, -0.6, 0.1);
    f.head.rotation.x += tip * 0.3;
  },
  HEARTH_WAVE(f, st, t, s, w) {
    const sway = Math.sin(s * 11) * ramp(t, 0.15, 0.3);
    hand(f, 1, 0.44 + sway * 0.11, 1.84 - Math.abs(sway) * 0.02, 0.14, w, 1, -1, -0.1);
    f.head.rotation.z = -0.07 * w;
  },
  SHRUG_BOG(f, st, t, s, w) {
    const up = ramp(t, 0.12, 0.34) * (1 - ramp(t, 0.72, 0.92));
    for (let i = 0; i < 2; i++) {
      f.arms[i].sh.position.y = SHOULDER_Y + up * 0.065;
      hand(f, i, (i ? 1 : -1) * 0.52, 1.14 + up * 0.14, 0.2, w, 0.5, -1, -0.4);
    }
    f.head.rotation.z = 0.2 * up;
    f.head.position.y = HEAD_Y - 0.02 * up;
  },
  COIN_FLIP(f, st, t, s, w) {
    const flick = ramp(t, 0.18, 0.24) * (1 - ramp(t, 0.3, 0.45)), air = clamp((t - 0.22) / 0.56);
    const hx = 0.22, hy = 1.2 + flick * 0.12, hz = 0.38;
    hand(f, 1, hx, hy, hz, w, 1, -1, -0.5);
    const coin = loose(st, f, 'coin');
    const high = 4 * air * (1 - air);
    coin.position.set(hx, hy + 0.08 + high * 0.85, hz + 0.02);
    coin.rotation.x = air * Math.PI * 12;
    coin.visible = w > 0.5;
    f.head.rotation.x += air > 0 && air < 1 ? -0.34 * high + 0.1 : 0.12 * w;
  },
  CHECK_LEDGER(f, st, t, s, w) {
    hand(f, 0, -0.13, 1.2, 0.34, w, 0.8, -1, -0.2);
    hand(f, 1, 0.13, 1.2, 0.34, w, 0.8, -1, -0.2);
    const page = loose(st, f, 'scroll');
    page.position.set(0, 1.22, 0.38);
    page.rotation.set(0.5, 0, 0);
    page.scale.y = 0.15 + 0.85 * ramp(t, 0.1, 0.3) * (1 - ramp(t, 0.86, 0.98));
    page.visible = w > 0.6;
    f.head.rotation.x += 0.42 * w;
    f.head.rotation.y = Math.sin(s * 3.2) * 0.13 * ramp(t, 0.3, 0.45);
  },
  WHET_BLADE(f, st, t, s, w) {
    // three draws of the stone, out along the edge and back
    const k = clamp((t - 0.18) / 0.66) * 3, draw = ease(k % 1);
    hand(f, 1, 0.2, 1.08, 0.3, w, 1, -1, -0.4);
    const d = [-0.72, 0.52, 0.42], n = Math.hypot(...d);
    aim(f, 1, held(st, f, 'sword', 1), d[0] / n, d[1] / n, d[2] / n, 0, 0, 1);
    const at = 0.14 + draw * 0.42;
    st.spark = [0.2 + d[0] / n * at, 1.08 + d[1] / n * at + 0.03, 0.3 + d[2] / n * at];
    hand(f, 0, st.spark[0] - 0.04, st.spark[1] + 0.07, st.spark[2] - 0.02, w, 0.7, -0.6, -0.4);
    aim(f, 0, held(st, f, 'stone', 0), 0.5, 0.8, 0.2);
    f.head.rotation.x += 0.3 * w;
  },
  BREW_TOAST(f, st, t, s, w) {
    const up = ramp(t, 0.14, 0.4) * (1 - ramp(t, 0.78, 0.95));
    hand(f, 1, 0.3 + up * 0.14, 1.18 + up * 0.66, 0.3, w, 1, -1, -0.2);
    aim(f, 1, held(st, f, 'mug', 1), -0.05, 1, -0.1, 1, 0, 0);
    hand(f, 0, -0.3, 1.02, 0.06, w * 0.6, 1, -0.4, -0.6);
    f.head.rotation.x -= 0.18 * up;
  },
  LANTERN_SWEEP(f, st, t, s, w) {
    const k = ramp(t, 0.16, 0.86) * 2 - 1; // across, from the left to the right
    const x = 0.14 + k * 0.42, z = 0.5 - Math.abs(k) * 0.1;
    // a lantern already worn is swung in the hand that wears it; it hangs from the fist by its ring
    const i = st.ownLantern ? 0 : 1, hx = st.ownLantern ? -x : x;
    hand(f, i, hx, 1.52 - Math.abs(k) * 0.05, z, w, 1, -1, -0.2);
    aim(f, i, held(st, f, 'lantern', i), Math.sin(s * 4.5) * 0.14, 1, Math.cos(s * 3.7) * 0.08);
    st.lamp = [hx, 1.34, z + 0.03];
    f.head.rotation.y = k * 0.45 * w;
    f.g.rotation.y += k * 0.3 * w;
  },
  CHALK_MARK(f, st, t, s, w, rot) {
    kneel(f, rot, w, 0.08);
    const n = clamp((t - 0.22) / 0.55) * 5, i = Math.min(4, Math.floor(n)), into = n - i;
    const x = i < 4 ? 0.02 + i * 0.06 : -0.01 + into * 0.24, y = i < 4 ? 1.52 - into * 0.2 : 1.33 + into * 0.14;
    hand(f, 1, x, y, 0.5, w, 1, -1, -0.2);
    aim(f, 1, held(st, f, 'chalk', 1), 0, 0.25, 1);
    hand(f, 0, -0.26, 0.98, 0.26, w, 1, -0.5, -0.2);
    const tally = loose(st, f, 'tally');
    tally.position.set(0.1, 1.42, 0.62); // the figure has gone down, and the wall with it
    tally.children.forEach((c, k) => { c.visible = n > k + 0.35 && t < 0.97; });
    f.head.rotation.x += 0.1 * w;
    f.head.rotation.y = 0.12 * w;
  },
  WARDEN_SALUTE(f, st, t, s, w) {
    const strike = ramp(t, 0.16, 0.28);
    hand(f, 1, 0.0 + (1 - strike) * 0.3, 1.32, 0.19 + (1 - strike) * 0.2, w, 1, -0.25, 0.1);
    hand(f, 0, -0.2, 0.98, -0.12, w, 0.4, -0.4, -1);
    f.head.rotation.x += 0.22 * ramp(t, 0.45, 0.6) * (1 - ramp(t, 0.72, 0.86));
  },
  FERRY_SALUTE(f, st, t, s, w) {
    const up = ramp(t, 0.08, 0.3) * (1 - ramp(t, 0.78, 0.94));
    hand(f, 1, 0.13, 1.25 + up * 0.5, 0.18, w, 1, -0.4, 0.1);
    hand(f, 0, -0.2, 0.98, -0.1, w, 0.4, -0.4, -1);
    f.head.rotation.x += 0.18 * ramp(t, 0.35, 0.55) * (1 - ramp(t, 0.7, 0.85));
  },
  SCATTER_ASH(f, st, t, s, w) {
    const k = ramp(t, 0.22, 0.7);
    hand(f, 1, -0.05 + k * 0.55, 1.05 + Math.sin(k * Math.PI) * 0.4, 0.35, w, 1, -0.6, -0.1);
    f.head.rotation.y = k * 0.4 * w;
    f.g.rotation.y += (k - 0.5) * 0.35 * w;
  },
  RELIC_KNEEL(f, st, t, s, w, rot) {
    const down = ramp(t, 0.02, 0.26) * (1 - ramp(t, 0.86, 1));
    kneel(f, rot, down, 0.16);
    hand(f, 1, 0.03, 1.2, 0.3, w, 1, -1, -0.2);
    hand(f, 0, -0.03, 1.18, 0.31, w, 1, -1, -0.2);
    f.head.rotation.x += 0.5 * down;
    f.head.position.z = 0.03 * down;
  },
  CHRONICLE_FLOURISH(f, st, t, s, w, rot) {
    const spin = ramp(t, 0.14, 0.66);
    f.g.rotation.y = rot + spin * Math.PI * 2;
    plant(f, rot + spin * Math.PI * 2, 0, -0.07 * w, 0, 0.04, 0.16, -0.14, 0.14);
    const high = ramp(t, 0.55, 0.72);
    hand(f, 1, 0.56 - high * 0.2, 1.5 + high * 0.46, 0.1 + high * 0.1, w, 1, -0.8, -0.3);
    hand(f, 0, -0.56, 1.2, -0.08, w, 1, -1, -0.4);
    f.head.rotation.x -= 0.2 * high * w;
    if (!f.cape) {
      const cloak = loose(st, f, 'cloak'), flare = Math.sin(spin * Math.PI) + 0.45 * high;
      cloak.position.set(0, 1.44 - 0.07 * w, -0.03);
      cloak.scale.set(1 + flare * 0.5, 1 - flare * 0.08, 0.75 + flare * 0.55);
      cloak.rotation.x = flare * 0.1;
    }
    const sigil = loose(st, f, 'sigil');
    sigil.position.set(0, 0.05 + 0.07 * w, 0);
    sigil.rotation.y = -s * 1.7;
    sigil.scale.setScalar(0.5 + 0.6 * ramp(t, 0.1, 0.55) + 0.2 * high);
    sigil.userData.mat.opacity = w * (0.45 + 0.5 * high) * (1 - ramp(t, 0.86, 1));
  },
  SOLSTICE_JINGLE(f, st, t, s, w) {
    worn(st, f, 'redcap', 0.25);
    const shake = Math.sin(s * 15);
    for (let i = 0; i < 2; i++) {
      const v = i ? shake : -shake;
      hand(f, i, (i ? 1 : -1) * 0.44, 1.26 + v * 0.09, 0.26, w, 1, -1, -0.3);
      aim(f, i, held(st, f, 'bell', i, 'bell' + i), v * 0.35, 1, 0);
    }
    f.head.rotation.z = shake * 0.09 * w;
    f.g.position.y += Math.abs(Math.sin(s * 7.5)) * 0.035 * w;
  },
};

/** The state of one figure's emote. `bare` is whether the head is uncovered, so a hat may be lent. */
export function newPose(id, bare, ownLantern = false) { return { id, props: new Map(), hatted: !bare, ownLantern, stowed: false, spark: null, lamp: null }; }

/** Empties the off hand so it covers nothing. A worn lantern goes on the belt instead, still lit. */
function stow(f, st) {
  st.stowed = true;
  const bare = { ...f.wearing };
  delete bare.offhand;
  f.dress(bare);
  if (!st.ownLantern || st.id === 'LANTERN_SWEEP') return; // the sweep takes it in the hand
  const lamp = loose(st, f, 'lantern');
  lamp.position.set(-0.23, HIP_Y + 0.09, 0.09);
  lamp.scale.setScalar(0.72);
}

export function poseEmote(f, st, t, seconds) {
  init();
  const w = ramp(t, 0, 0.14) * (1 - ramp(t, 0.86, 1));
  if (!st.stowed && f.wearing?.offhand) stow(f, st);
  if (f.weapon) f.weapon.visible = false;
  if (f.whip) f.whip.mesh.visible = false;
  POSES[st.id]?.(f, st, t, seconds, w, f.g.rotation.y);
}

/** Gives the figure back as it was found. */
export function releasePose(f, st) {
  for (const p of st.props.values()) dropProp(p);
  st.props.clear();
  if (st.stowed) { st.stowed = false; f.dress(f.wearing); }
  if (f.weapon) f.weapon.visible = true;
  if (f.whip) f.whip.mesh.visible = true;
  for (let i = 0; i < 2; i++) f.arms[i].sh.position.set((i ? 1 : -1) * shoulderX(f.female), SHOULDER_Y, 0);
  f.head.position.set(0, HEAD_Y, 0);
  f.head.rotation.y = 0; f.head.rotation.z = 0;
}
