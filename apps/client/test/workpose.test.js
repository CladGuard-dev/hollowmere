import './three-stub.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HIP_Y, KNEE, ELBOW, SHOULDER_Y } from '../src/models/figure.js';
import { HAND } from '../src/models/gear/grip.js';
import { toolGeo } from '../src/models/gear/tools.js';
import { TOE, HEEL } from '../src/models/gear/stance.js';
import { newWork, stepWork, paid, untilStrike, poseWork, STRIKE_AT, HAND_GAP, CHOP_AT, MINE_REACH } from '../src/workpose.js';

const { Vector3: V, Quaternion: Q } = globalThis.THREE;
const X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1);
const turn = (axis, a) => new Q().setFromAxisAngle(axis, a);
const rotation = () => ({ x: 0, y: 0, z: 0, order: 'XYZ', set(x, y, z, order) { this.x = x; this.y = y; this.z = z; if (order) this.order = order; } });
/** The bones a work pose writes to, as plain objects. */
export function rig() {
  const arm = () => ({ sh: { position: new V(), quaternion: new Q(), rotation: rotation() }, el: { rotation: { x: 0 } } });
  const leg = (s) => ({ x: s * 0.095, hip: { rotation: rotation() }, knee: { rotation: { x: 0 } } });
  return { female: false, arms: [arm(), arm()], legs: [leg(-1), leg(1)], torso: { rotation: { y: 0 } }, head: { rotation: rotation() }, cape: null, base: new V(), g: { position: new V(), rotation: rotation() } };
}
const held = (piece, tier) => ({ geometry: toolGeo(piece, tier), scale: { x: 1 }, quaternion: new Q() });
/** From a forearm's space to the figure's own, followed bone by bone rather than by the solver's sums. */
const inArm = (arm, p) => p.applyQuaternion(turn(X, arm.el.rotation.x)).add(new V(0, -ELBOW, 0)).applyQuaternion(arm.sh.quaternion).add(arm.sh.position);
const palm = () => new V(0, HAND.y, HAND.z);
/** From the figure's space to the ground's: the lean, then the way it faces, then where it stands. */
const inWorld = (f, p) => p.applyQuaternion(turn(X, f.g.rotation.x)).applyQuaternion(turn(Y, f.g.rotation.y)).add(f.g.position);
const onTool = (f, tool, x, y) => inWorld(f, inArm(f.arms[1], new V(x, y, 0).applyQuaternion(tool.quaternion).add(palm())));
const hipQ = (r) => turn(Y, r.y).multiply(turn(Z, r.z)).multiply(turn(X, r.x));
/** A point of one foot's sole, `z` ahead of the shin. */
const sole = (f, i, z) => {
  const l = f.legs[i], p = new V(0, -(HIP_Y - KNEE), z).applyQuaternion(turn(X, l.knee.rotation.x)).add(new V(0, -KNEE, 0)).applyQuaternion(hipQ(l.hip.rotation));
  return inWorld(f, p.add(new V(l.x, HIP_Y, 0)));
};

const aims = { woodcutting: [CHOP_AT], mining: [0.22, 0.4, 0.6, 0.8].map((y) => ({ x: 0, y, z: MINE_REACH })), fishing: [{ x: 0, y: 0, z: 1 }] };
const KIT = { woodcutting: ['axe'], mining: ['pickaxe'], fishing: ['harpoon', 'rod', 'net'] };
/** Poses one point of a skill's cycle; the work is made to stand at `u`. */
function at(skill, tool, aim, u, extra = {}) {
  const f = rig(), st = Object.assign(newWork(skill), { ph: 3 + u, age: 5 }, extra);
  f.g.rotation.y = 0;
  assert.ok(poseWork(f, st, tool, aim, 0), skill);
  return f;
}
function* cycles() {
  for (const skill of Object.keys(KIT)) for (const piece of KIT[skill]) for (const tier of [1, 3, 5, 8]) for (const aim of aims[skill]) {
    const tool = held(piece, tier);
    for (let i = 0; i < 100; i++) yield { skill, tool, aim, u: i / 100, who: `${piece} ${tier}, aim ${aim.y}, ${i}%` };
  }
}

test('both hands stay on the haft right round every swing', () => {
  for (const c of cycles()) {
    const f = at(c.skill, c.tool, c.aim, c.u), gap = c.tool.geometry.userData.tool === 'harpoon' ? 0.3 : c.tool.geometry.userData.tool === 'rod' ? 0.19 : c.tool.geometry.userData.tool === 'net' ? 0.2 : HAND_GAP;
    const off = inWorld(f, inArm(f.arms[0], palm())).sub(onTool(f, c.tool, 0, -gap)).length();
    assert.ok(off < 0.05, `${c.who}: second hand ${(off * 100).toFixed(1)} cm off the haft`);
  }
});

test('the biting point of every axe and pick lands on the spot aimed at, and stays in the wood a moment', () => {
  for (const [skill, piece] of [['woodcutting', 'axe'], ['mining', 'pickaxe']]) for (let tier = 1; tier <= 8; tier++) for (const aim of aims[skill]) {
    const tool = held(piece, tier), [tx, ty] = tool.geometry.userData.tip;
    for (const u of [STRIKE_AT, STRIKE_AT + 0.001]) {
      const miss = onTool(at(skill, tool, aim, u), tool, tx, ty).sub(new V(aim.x, aim.y, aim.z)).length();
      assert.ok(miss < 0.07, `${piece} ${tier} at ${aim.y}: ${(miss * 100).toFixed(1)} cm from the mark`);
    }
  }
});

test('the feet stay where they are planted through a whole swing', () => {
  for (const [skill, piece] of [['woodcutting', 'axe'], ['mining', 'pickaxe']]) for (const aim of aims[skill]) {
    const tool = held(piece, 3), from = [];
    for (let i = 0; i < 100; i++) {
      const f = at(skill, tool, aim, i / 100);
      for (let leg = 0; leg < 2; leg++) {
        // whichever of heel, middle or toe the foot is rolling on stays put
        const now = [HEEL, 0, TOE].map((z) => sole(f, leg, z));
        from[leg] ??= now.map((p) => new V().copy(p));
        const slid = Math.min(...now.map((p, n) => p.sub(from[leg][n]).length()));
        assert.ok(slid < 0.035, `${skill} at ${aim.y}, ${i}%: foot ${leg} slid ${(slid * 100).toFixed(1)} cm`);
      }
    }
  }
});

test('the tool passes through neither head, trunk nor ground', () => {
  for (const c of cycles()) {
    if (c.skill === 'fishing') continue;
    const f = at(c.skill, c.tool, c.aim, c.u), head = inWorld(f, new V(0, 1.66, 0));
    for (let y = -0.25; y <= 0.5; y += 0.05) {
      const p = onTool(f, c.tool, 0, y);
      assert.ok(p.y > 0.03, `${c.who}: underground`);
      assert.ok(new V().copy(p).sub(head).length() > 0.13, `${c.who}: through the head at ${y.toFixed(2)}`);
    }
  }
});

test('bare-handed work poses the body too, and unknown work is left alone', () => {
  for (const skill of ['crafting', 'cooking', 'smithing', 'firemaking']) for (let i = 0; i < 20; i++) {
    const f = at(skill, null, { x: 0, y: 0, z: 1 }, i / 20);
    for (const a of f.arms) assert.ok(Number.isFinite(a.sh.quaternion.w) && a.el.rotation.x <= 0.05);
    assert.ok(f.g.position.y < -0.02 && Number.isFinite(f.g.position.z), `${skill} does not move the body`);
  }
  assert.equal(poseWork(rig(), newWork('dancing'), null, { x: 0, y: 1, z: 1 }, 0), false);
});

const run = (st, secs) => { const hits = []; for (let t = 0; t < secs; t += 0.02) if (stepWork(st, 0.02)) hits.push(+(t + 0.02).toFixed(2)); return hits; };

test('two blows to each 2.4 s attempt, the second landing as it ends', () => {
  const hits = run(newWork('woodcutting'), 6);
  assert.ok(Math.abs(hits[0] - 1.2) < 0.06 && Math.abs(hits[1] - 2.4) < 0.08, `${hits}`);
  for (let i = 2; i < hits.length; i++) assert.ok(Math.abs(hits[i] - hits[i - 1] - 1.2) < 0.05, `${hits}`);
});

test('word of a paid-off attempt brings the blows into step without a jump or a double blow', () => {
  for (const offset of [0, 0.25, 0.5, 0.8, 1.1]) {
    const st = newWork('mining');
    run(st, 2.4 + offset);
    let last = st.ph, gaps = [], since = 0;
    for (let attempt = 0; attempt < 4; attempt++) {
      paid(st);
      for (let t = 0; t < 2.4; t += 0.02) {
        since += 0.02;
        if (stepWork(st, 0.02)) { gaps.push(since); since = 0; }
        assert.ok(st.ph >= last && st.ph - last < 0.03, 'the swing jumped');
        last = st.ph;
      }
    }
    assert.ok(gaps.slice(1).every((g) => g > 0.8 && g < 1.6), `offset ${offset}: ${gaps}`);
    paid(st);
    assert.ok(untilStrike(st) < 0.25 || untilStrike(st) > 1.0, `offset ${offset}: ${untilStrike(st)} s out of step`);
  }
});
