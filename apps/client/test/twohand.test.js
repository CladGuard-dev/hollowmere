import './three-stub.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shoulderX, SHOULDER_Y, ELBOW } from '../src/models/figure.js';
import { HAND } from '../src/models/gear/grip.js';
import { SPREAD, poseCarry, poseSwing, letGo } from '../src/models/gear/twohand.js';

const { Vector3: V, Quaternion: Q } = globalThis.THREE;
const AX = new V(1, 0, 0);
/** The bones a pose writes to, as plain objects. */
function rig(female, scale) {
  const arm = () => ({ sh: { position: new V(), quaternion: new Q(), rotation: { set() {} } }, el: { rotation: { x: 0 } } });
  return { female, arms: [arm(), arm()], torso: { rotation: { y: 0 } }, cape: null, weapon: { quaternion: new Q(), scale: { x: scale } } };
}
/** A point given in a forearm's space, followed out to the figure's: not the solver's own sums. */
function world(arm, p) {
  const bend = new Q().setFromAxisAngle(AX, arm.el.rotation.x);
  return p.applyQuaternion(bend).add(new V(0, -ELBOW, 0)).applyQuaternion(arm.sh.quaternion).add(arm.sh.position);
}
const inHand = () => new V(0, HAND.y, HAND.z);
/** A point `y` up the weapon from where the leading hand holds it. */
const onWeapon = (f, y) => world(f.arms[1], new V(0, y * f.weapon.scale.x, 0).applyQuaternion(f.weapon.quaternion).add(inHand()));

function poses() {
  const list = [];
  for (let i = 0; i <= 40; i++) list.push([`walk ${i}`, (f) => poseCarry(f, (i / 40) * Math.PI * 2, 1)]);
  list.push(['idle', (f) => poseCarry(f)]);
  for (let i = 0; i <= 40; i++) list.push([`run ${i}`, (f) => poseCarry(f, (i / 40) * Math.PI * 2, 1, 1)]);
  for (const style of ['sweep', 'chop']) {
    for (let i = 0; i <= 100; i++) list.push([`${style} ${i}%`, (f) => poseSwing(f, style, i / 100)]);
    list.push([`${style} guard`, (f) => poseSwing(f, style, 2)]);
  }
  return list;
}

test('both hands stay on the grip through idle, walk and every swing, male and female', () => {
  for (const female of [false, true]) for (const tier of [1, 8]) for (const [name, pose] of poses()) {
    const f = rig(female, 1 + (tier - 1) * 0.018), who = `${name}, ${female ? 'female' : 'male'}, tier ${tier}`;
    pose(f);
    const off = world(f.arms[0], inHand()).sub(onWeapon(f, -SPREAD)).length();
    assert.ok(off < 0.03, `${who}: second hand ${(off * 100).toFixed(1)} cm off the grip`);
    for (const a of f.arms) assert.ok(a.el.rotation.x <= 0.05 && a.el.rotation.x > -2.9, `${who}: elbow bent the wrong way`);
    // the shoulders only go round the spine
    assert.ok(Math.abs(Math.hypot(f.arms[0].sh.position.x, f.arms[0].sh.position.z) - shoulderX(female)) < 1e-9);
    assert.equal(f.arms[0].sh.position.y, SHOULDER_Y);
  }
});

test('the weapon passes through neither trunk, head, legs nor ground', () => {
  for (const female of [false, true]) for (const [name, pose] of poses()) {
    const f = rig(female, 1.126);
    pose(f);
    // from the pommel to the tip of the longest of them
    for (let y = -0.27; y <= 1.18; y += 0.03) {
      const p = onWeapon(f, y), r = Math.hypot(p.x, p.z), who = `${name}, ${female ? 'female' : 'male'}, ${y.toFixed(2)} up the weapon`;
      assert.ok(p.y > 0.2, `${who}: at ground level`);
      if (p.y < 1.45) assert.ok(r > (p.y > 0.95 ? 0.14 : 0.12), `${who}: through the body (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`);
      assert.ok(Math.hypot(p.x, p.y - 1.57, p.z) > 0.15, `${who}: through the head`);
    }
  }
});

test('letting go puts the shoulders back', () => {
  const f = rig(false, 1);
  poseSwing(f, 'sweep', 0.4);
  letGo(f);
  assert.equal(f.arms[1].sh.position.x, shoulderX(false));
  assert.equal(f.torso.rotation.y, 0);
  assert.equal(f.gripped, false);
});
