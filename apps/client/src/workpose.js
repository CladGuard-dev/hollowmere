// How a figure works: felling, mining, fishing, picking, and the jobs done at a fire. Each pose says where the
// weight is, where the leading hand goes and which way the tool runs from it; both arms are then solved to fit,
// so the hands cannot come off the haft, and the feet are planted so they cannot slide. The blows are aimed: the
// biting point of the tool is put on the very spot of the trunk or rock that the caller names.
//
// Nothing here knows about the game, the server or the scene, and nothing allocates once loaded.
import { HIP_Y } from './models/figure.js';
import { solveArm, holdAlong } from './models/gear/grip.js';
import { plant } from './models/gear/stance.js';
import { twist } from './models/gear/twohand.js';

/** How far down the haft the second hand sits. */
export const HAND_GAP = 0.17;
/** How far round its cycle a blow lands. */
export const STRIKE_AT = 0.6;
/** Seconds to a cycle. A gathering attempt takes 2.4 s, so an axe or a pick swings twice in each. */
const PERIOD = { woodcutting: 1.2, mining: 1.2, forging: 1.2, crafting: 1.2, draughtcraft: 1.2, fishing: 2.4, cooking: 2.4, smithing: 2.4, firemaking: 0.8 };
/** Where each blow is meant to land, as the worker stands: the caller places the worker to suit. */
export const CHOP_AT = { x: -0.2, y: 1.0, z: 0.74 };
export const MINE_REACH = 0.72;

/* ---------- time ---------- */
export function newWork(skill) {
  return { skill, ph: 0, age: 0, sync: 0, beats: 0, pulse: 9 };
}
const frac = (v) => v - Math.floor(v);
/* the first blow is wound up more slowly, so that it lands 1.2 s in and the second as the first attempt ends */
const rate = (st) => (st.beats === 0 && PERIOD[st.skill] === 1.2 ? 0.6 : 1);
/** Moves the work on by `dt` seconds. True on the frame a blow lands (or a line, net or spear strikes water). */
export function stepWork(st, dt) {
  const p = PERIOD[st.skill] ?? 1.2;
  st.age += dt;
  st.pulse += dt;
  // fall into step with the server's beat a little at a time, never by a jump
  const nudge = Math.max(-dt * 0.3, Math.min(dt * 0.3, st.sync));
  st.sync -= nudge;
  st.ph += (dt / p) * rate(st) + nudge;
  const beat = Math.floor(st.ph + 1 - STRIKE_AT);
  if (beat <= st.beats) return false;
  st.beats = beat;
  return true;
}
/** An attempt has paid off: the next blow should be landing about now. */
export function paid(st) {
  st.pulse = 0;
  const want = STRIKE_AT - 0.1 / (PERIOD[st.skill] ?? 1.2), off = frac(want - frac(st.ph) + 0.5) - 0.5;
  st.sync = off;
}
/** Seconds until the next blow lands; 0 if one has only just done. */
export function untilStrike(st) {
  const p = PERIOD[st.skill] ?? 1.2, at = frac(st.ph);
  if (at >= STRIKE_AT && at < STRIKE_AT + 0.16) return 0;
  return (frac(STRIKE_AT - at) * p) / rate(st);
}

/* ---------- poses ---------- */
const V = () => new THREE.Vector3();
const hand = V(), dir = V(), edge = V(), off = V(), pole = V(), body = V(), ha = V(), hb = V(), tmp = V();

/* a key: how far round, how it is reached, leading hand or (rel) where the biting point is from the aim, the way
   the haft runs, the way the bit faces, shoulders turned, lean, hips dropped, hips forward */
const K = (u, ease, hand, rel, d, e, tw = 0, lean = 0.05, drop = 0.05, fwd = 0) => ({ u, ease, hand, rel, d, e, tw, lean, drop, fwd });
const CHOP = [
  K(0, 'io', [0.18, 1.14, 0.24], null, [0.12, 0.55, 0.83], [-0.8, -0.45, 0.38], -0.05, 0.08, 0.07),
  // drawn back past the right shoulder, the weight going with it
  K(0.36, 'io', [0.4, 1.43, -0.02], null, [0.6, 0.66, -0.46], [0.55, 0.1, 0.83], 0.58, 0, 0.05, -0.065),
  K(0.45, 'io', [0.41, 1.46, -0.05], null, [0.57, 0.68, -0.47], [0.55, 0.1, 0.83], 0.66, -0.02, 0.05, -0.075),
  K(0.53, 'in', [0.34, 1.2, 0.26], null, [0.8, 0.2, 0.56], [-0.55, -0.2, 0.8], 0.18, 0.08, 0.09, -0.01),
  K(STRIKE_AT, 'lin', null, [0, 0, 0], [-0.26, 0.02, 0.97], [-0.94, -0.22, -0.25], -0.36, 0.15, 0.12, 0.06),
  // the bit stays in the wood a moment, the body still coming through behind it
  K(0.74, 'io', null, [-0.004, -0.004, 0.006], [-0.27, 0.02, 0.96], [-0.94, -0.22, -0.25], -0.41, 0.16, 0.13, 0.065),
  K(0.83, 'io', null, [0.16, 0.03, -0.09], [-0.08, 0.14, 0.99], [-0.93, -0.28, 0.0], -0.24, 0.12, 0.1, 0.03),
];
const MINE = [
  K(0, 'io', [0.05, 1.02, 0.34], null, [0, 0.4, 0.92], [0, -0.92, 0.4], 0.02, 0.2, 0.12),
  // up past the right of the face, then over the head, the back arched
  K(0.2, 'in', [0.25, 1.38, 0.28], null, [0.5, 0.84, 0.2], [0, -0.23, 0.97], 0.08, 0.05, 0.07, -0.01),
  K(0.36, 'out', [0.09, 1.73, 0.05], null, [0.08, 0.45, -0.89], [0, 0.89, 0.45], 0.1, -0.07, 0.03, -0.03),
  K(0.45, 'io', [0.09, 1.75, 0.03], null, [0.08, 0.34, -0.94], [0, 0.94, 0.34], 0.12, -0.09, 0.03, -0.04),
  K(0.53, 'in', [0.07, 1.62, 0.34], null, [0.02, 0.95, 0.31], [0, -0.31, 0.95], 0.03, 0.08, 0.08),
  K(STRIKE_AT, 'lin', null, [0, 0, 0], [0, -0.28, 0.96], [0, -0.96, -0.28], -0.02, 1, 1, 0.04),
  K(0.66, 'io', null, [0, 0.1, -0.04], [0, -0.1, 0.995], [0, -0.995, -0.1], 0, 0.9, 0.9, 0.03),
  K(0.76, 'io', null, [0, 0.015, -0.01], [0, -0.24, 0.97], [0, -0.97, -0.24], 0, 0.95, 0.95, 0.03),
];
const EASE = { lin: (t) => t, in: (t) => t * t * (0.6 + 0.4 * t), io: (t) => t * t * (3 - 2 * t), out: (t) => t * (2 - t) };
/* mining bends further the lower the rock: the 1s in the MINE keys above stand for this much */
const bend = (at) => 0.2 + Math.max(0, 0.75 - at.y) * 0.55;
const sink = (at) => 0.13 + Math.max(0, 0.75 - at.y) * 0.42;

const mine = (keys) => keys === MINE;
/** The leading hand at a key: given, or worked back from where the biting point has to be. */
function keyHand(k, tool, at, out) {
  if (k.hand) return out.set(k.hand[0], k.hand[1], k.hand[2]);
  const [tx, ty] = tool.geometry.userData.tip, s = tool.scale.x;
  dir.set(k.d[0], k.d[1], k.d[2]).normalize();
  edge.set(k.e[0], k.e[1], k.e[2]);
  edge.addScaledVector(dir, -edge.dot(dir)).normalize();
  out.set(at.x + k.rel[0], at.y + k.rel[1], at.z + k.rel[2]);
  return out.addScaledVector(dir, -ty * s).addScaledVector(edge, -tx * s);
}
/** A point or direction as the standing worker sees it, turned into the leaning, shifted figure's own space. */
function inFigure(v, lean, ox, oy, oz) {
  const c = Math.cos(lean), s = Math.sin(lean), y = v.y - oy, z = v.z - oz;
  return v.set(v.x - ox, y * c + z * s, z * c - y * s);
}
const turned = (v, lean) => inFigure(v, lean, 0, 0, 0);

/** Sets both hands to a tool: the leading hand at `hand`, the other `gap` down the haft, all as the figure sees it. */
function grip(f, tool, lean, ox, drop, fwd, gap = HAND_GAP, edgeV = edge) {
  const oy = -drop + HIP_Y * (1 - Math.cos(lean)), oz = fwd - HIP_Y * Math.sin(lean);
  inFigure(hand, lean, ox, oy, oz);
  turned(dir.normalize(), lean);
  turned(edgeV, lean);
  solveArm(f.arms[1], hand, pole.set(0.9, -0.5, -0.35));
  off.copy(hand).addScaledVector(dir, -gap * tool.scale.x);
  solveArm(f.arms[0], off, pole.set(-0.9, -0.55, -0.3));
  holdAlong(f.arms[1], tool, dir, edgeV);
}
/** Sets one bare hand on a point. */
function reachTo(f, i, x, y, z, lean, drop, fwd) {
  body.set(x, y, z);
  inFigure(body, lean, 0, -drop + HIP_Y * (1 - Math.cos(lean)), fwd - HIP_Y * Math.sin(lean));
  solveArm(f.arms[i], body, pole.set(i ? 0.9 : -0.9, -0.5, -0.4));
}

function swing(f, keys, tool, at, u, rot, shake) {
  let i = keys.length - 1;
  while (i > 0 && keys[i].u > u) i--;
  const a = keys[i], b = keys[(i + 1) % keys.length], end = i === keys.length - 1 ? 1 : b.u;
  const t = EASE[b.ease](Math.max(0, Math.min(1, (u - a.u) / (end - a.u))));
  keyHand(a, tool, at, ha);
  keyHand(b, tool, at, hb);
  hand.copy(ha).addScaledVector(tmp.copy(hb).sub(ha), t);
  dir.set(a.d[0] + (b.d[0] - a.d[0]) * t, a.d[1] + (b.d[1] - a.d[1]) * t, a.d[2] + (b.d[2] - a.d[2]) * t);
  edge.set(a.e[0] + (b.e[0] - a.e[0]) * t, a.e[1] + (b.e[1] - a.e[1]) * t, a.e[2] + (b.e[2] - a.e[2]) * t);
  const deep = mine(keys), la = deep && a.lean > 0.5 ? a.lean * bend(at) : a.lean, lb = deep && b.lean > 0.5 ? b.lean * bend(at) : b.lean;
  const da = deep && a.drop > 0.5 ? a.drop * sink(at) : a.drop, db = deep && b.drop > 0.5 ? b.drop * sink(at) : b.drop;
  const lean = la + (lb - la) * t, drop = da + (db - da) * t, fwd = a.fwd + (b.fwd - a.fwd) * t, tw = a.tw + (b.tw - a.tw) * t;
  // a short judder in the arms as the blow stops dead
  if (shake && u > STRIKE_AT && u < STRIKE_AT + 0.07) hand.y += Math.sin((u - STRIKE_AT) * 300) * 0.006 * (1 - (u - STRIKE_AT) / 0.07);
  twist(f, tw);
  // left foot toward the work, right foot back to drive from
  plant(f, rot, 0, -drop, fwd, lean, deep ? 0.22 : 0.3, deep ? -0.2 : -0.17, deep ? 0.17 : 0.16);
  grip(f, tool, lean, 0, drop, fwd);
  f.head.rotation.set(-lean * 0.5 + (deep ? 0.3 : 0.06), Math.atan2(at.x, at.z) - (deep ? 0 : tw * 0.1), 0);
}

const bump = (t, from, to) => (t <= from || t >= to ? 0 : Math.sin(((t - from) / (to - from)) * Math.PI));
/* the pull as something is landed: up quickly, settled again in under a second */
const pull = (st) => (st.pulse < 0.9 ? Math.sin(Math.min(1, st.pulse / 0.9) * Math.PI) ** 0.7 : 0);

function fish(f, tool, st, rot) {
  const u = frac(st.ph), kind = tool.geometry.userData.tool, up = pull(st);
  let lean = 0.08, drop = 0.06, gap = HAND_GAP, tw = 0;
  if (kind === 'rod') {
    // cast over the shoulder once, then wait, the tip nodding; a catch bends the back
    const cast = st.age < 1.1 ? bump(st.age, 0, 0.75) : 0, flick = bump(st.age, 0.55, 1.1), twitch = bump(u, 0.2, 0.32) * 0.5 + Math.sin(st.age * 2.1) * 0.25;
    hand.set(0.12, 1.05 + up * 0.22 + cast * 0.45, 0.32 - up * 0.08 - cast * 0.22 + flick * 0.1);
    dir.set(-0.06, 0.48 + twitch * 0.06 + up * 0.75 + cast * 0.6 - flick * 0.3, 0.87 - up * 0.45 - cast * 1.5 + flick * 0.1);
    edge.set(1, 0, 0);
    lean = 0.07 - up * 0.17 - cast * 0.08 + flick * 0.08;
    tw = cast * 0.35;
    gap = 0.19;
  } else if (kind === 'net') {
    // dipped, drawn through the water toward the body, lifted and emptied
    const dip = bump(u, 0.3, 0.92), draw = EASE.io(Math.max(0, Math.min(1, (u - 0.5) / 0.35)));
    const sweep = u > 0.85 ? 1 - EASE.io((u - 0.85) / 0.15) : draw;
    hand.set(0.18, 1.02 - dip * 0.16 + up * 0.2, 0.36 - sweep * 0.1);
    dir.set(-0.25 + sweep * 0.3, -0.2 - dip * 0.42 + (1 - dip) * 0.3 + up * 0.8, 0.9 - up * 0.3);
    edge.set(1, 0, 0);
    lean = 0.14 + dip * 0.24 - up * 0.2;
    drop = 0.08 + dip * 0.12;
    gap = 0.2;
  } else {
    // the spear held high over the water, and driven down
    const lift = EASE.io(Math.max(0, Math.min(1, u / 0.45))), stab = u > 0.5 ? EASE.in(Math.min(1, (u - 0.5) / 0.1)) : 0;
    const back = u > 0.74 ? EASE.io((u - 0.74) / 0.26) : 0, s = stab * (1 - back), l = lift * (1 - s);
    hand.set(0.2 - s * 0.06, 1.16 + l * 0.28 - s * 0.22 + up * 0.2, 0.2 + s * 0.2 - l * 0.06);
    dir.set(-0.12, -0.45 - s * 0.45 + up * 0.9, 0.89 - s * 0.25);
    edge.set(1, 0, 0);
    lean = 0.08 + s * 0.3 - l * 0.08 - up * 0.1;
    drop = 0.06 + s * 0.14;
    gap = 0.3;
  }
  twist(f, tw);
  plant(f, rot, 0, -drop, 0, lean, 0.24, -0.18, 0.17);
  grip(f, tool, lean, 0, drop, 0, gap);
  f.head.rotation.set(0.28 - lean * 0.5 - up * 0.25, 0, 0);
}

function pickFlax(f, st, rot) {
  const u = frac(st.ph), up = pull(st), lean = 0.62 - up * 0.3, drop = 0.3 - up * 0.14, fwd = 0.04;
  twist(f, Math.sin(st.ph * Math.PI) * 0.08);
  plant(f, rot, 0, -drop, fwd, lean, 0.26, -0.16, 0.17);
  // one hand draws a stem up while the other goes down for the next
  for (let i = 0; i < 2; i++) {
    const s = bump(frac(u + i * 0.5), 0.05, 0.95);
    reachTo(f, i, i ? 0.13 : -0.13, 0.42 + s * 0.3 + up * 0.35, 0.56 - s * 0.14 - up * 0.2, lean, drop, fwd);
  }
  f.head.rotation.set(0.12, Math.sin(st.ph * Math.PI) * 0.15, 0);
}

function tendFire(f, st, rot) {
  const u = st.ph * Math.PI * 2, up = pull(st), lean = 0.34 - up * 0.1, drop = 0.34 - up * 0.08;
  twist(f, -0.06);
  plant(f, rot, 0, -drop, 0, lean, 0.3, -0.22, 0.18);
  // the right hand turns the food over the flames, the left rests on the knee
  reachTo(f, 1, 0.14 + Math.sin(u) * 0.05, 0.78 + Math.cos(u * 2) * 0.025 + up * 0.16, 0.5 + Math.cos(u) * 0.07, lean, drop, 0);
  reachTo(f, 0, -0.2, 0.62, 0.27, lean, drop, 0);
  f.head.rotation.set(0.2, 0, 0);
}
function workFurnace(f, st, rot) {
  const push = bump(frac(st.ph), 0.3, 0.8), up = pull(st), lean = 0.1 + push * 0.18, drop = 0.07 + push * 0.05;
  twist(f, 0);
  plant(f, rot, 0, -drop, push * 0.06, lean, 0.28, -0.2, 0.17);
  for (let i = 0; i < 2; i++) reachTo(f, i, i ? 0.13 : -0.13, 1.06 - push * 0.04 + up * 0.14, 0.34 + push * 0.22, lean, drop, push * 0.06);
  f.head.rotation.set(0.12 - lean * 0.4, 0, 0);
}
function lightLogs(f, st, rot) {
  const rub = Math.sin(st.ph * Math.PI * 4), up = pull(st), lean = 0.55, drop = 0.48;
  twist(f, rub * 0.05);
  plant(f, rot, 0, -drop, -0.06, lean, 0.22, -0.3, 0.19);
  reachTo(f, 1, 0.07 + rub * 0.04, 0.36 + up * 0.1, 0.42 + rub * 0.03, lean, drop, -0.06);
  reachTo(f, 0, -0.07 + rub * 0.04, 0.32, 0.42 - rub * 0.03, lean, drop, -0.06);
  f.head.rotation.set(0.15, 0, 0);
}

/**
 * Poses a standing figure at its work. Call after gait() has placed it. `tool` is the mesh in the leading hand
 * (null for bare-handed work), `at` the point a blow is aimed at as the worker stands, `rot` the way they face.
 */
export function poseWork(f, st, tool, at, rot, calm = false) {
  const u = frac(st.ph);
  if (st.skill === 'woodcutting' && tool) swing(f, CHOP, tool, at, u, rot, !calm);
  else if ((st.skill === 'mining' || st.skill === 'forging') && tool) swing(f, MINE, tool, at, u, rot, !calm);
  else if (st.skill === 'fishing' && tool) fish(f, tool, st, rot);
  else if (st.skill === 'crafting' || st.skill === 'draughtcraft') pickFlax(f, st, rot);
  else if (st.skill === 'cooking') tendFire(f, st, rot);
  else if (st.skill === 'smithing') workFurnace(f, st, rot);
  else if (st.skill === 'firemaking') lightLogs(f, st, rot);
  else return false;
  f.gripped = true;
  return true;
}

/** Whether this work takes both hands off whatever they held (a shield goes on the back). */
export const twoHanded = (skill) => skill !== 'cooking';
