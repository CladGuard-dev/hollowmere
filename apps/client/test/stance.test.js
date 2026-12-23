import './three-stub.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HIP_Y, KNEE } from '../src/models/figure.js';
import { TOE, HEEL, gait, step, sling } from '../src/models/gear/stance.js';
import { HAND } from '../src/models/gear/grip.js';
import { poseSwing } from '../src/models/gear/twohand.js';

const { Vector3: V, Quaternion: Q } = globalThis.THREE;
const AXIS = { X: new V(1, 0, 0), Y: new V(0, 1, 0), Z: new V(0, 0, 1) };

/** A rotation that remembers its order, as three.js has it. */
const euler = (order) => ({
  x: 0, y: 0, z: 0, order,
  set(x, y, z, o) { this.x = x; this.y = y; this.z = z; if (o) this.order = o; return this; },
  turn(p) { for (const a of [...this.order].reverse()) p.applyQuaternion(new Q().setFromAxisAngle(AXIS[a], this[a.toLowerCase()])); return p; },
});
function rig() {
  const leg = (s) => ({ hip: { at: new V(s * 0.095, HIP_Y, 0), rotation: euler('XYZ') }, knee: { rotation: euler('XYZ') } });
  return { g: { position: new V(), rotation: euler('YXZ') }, base: new V(), legs: [leg(-1), leg(1)] };
}
/** A point of a sole followed out to the world: knee, then hip, then the figure itself. */
function sole(f, n, z) {
  const l = f.legs[n], p = new V(0, -(HIP_Y - KNEE), z);
  l.knee.rotation.turn(p).add(new V(0, -KNEE, 0));
  l.hip.rotation.turn(p).add(l.hip.at);
  return f.g.rotation.turn(p).add(f.g.position);
}

// where the fighter stands, the way they face, and how the old one-handed pose swings the whole figure round
const BASE = [12.5, 0.4, -7.5], ROT = 0.8;
const KINDS = { sweep: () => 0, chop: () => 0, one: (k) => (k < 1 ? 0.4 - 0.8 * k : 0), cross: () => -0.1, bow: () => -0.45 };

function stand(f, kind, k) {
  f.g.position.set(...BASE);
  f.g.rotation.set(0, ROT, 0);
  gait(f);
  f.g.rotation.y = ROT + KINDS[kind](k);
  step(f, kind, k, ROT);
}

test('feet stay on the ground, and a planted foot does not slide, through every swing and shot', () => {
  for (const kind of Object.keys(KINDS)) {
    const f = rig(), anchor = [null, null];
    for (let i = 0; i <= 402; i++) {
      const k = i <= 400 ? i / 400 : 2; // the last samples are the guard between blows
      stand(f, kind, k);
      for (let n = 0; n < 2; n++) {
        const toe = sole(f, n, TOE), heel = sole(f, n, HEEL), low = Math.min(toe.y, heel.y) - BASE[1];
        const who = `${kind} at ${k}, foot ${n}`;
        assert.ok(low > -0.012, `${who}: ${(low * 100).toFixed(1)} cm into the ground`);
        assert.ok(low < 0.11, `${who}: ${(low * 100).toFixed(1)} cm in the air`);
        if (low > 0.012) { anchor[n] = null; continue; }
        anchor[n] ||= { toe, heel };
        const slid = Math.min(Math.hypot(toe.x - anchor[n].toe.x, toe.z - anchor[n].toe.z), Math.hypot(heel.x - anchor[n].heel.x, heel.z - anchor[n].heel.z));
        assert.ok(slid < 0.025, `${who}: slid ${(slid * 100).toFixed(1)} cm`);
      }
    }
  }
});

test('a two-handed blow is a real step: the lead foot travels, the knees bend and the weight goes forward', () => {
  for (const kind of ['sweep', 'chop', 'one']) {
    const f = rig();
    const at = (k) => { stand(f, kind, k); return { foot: sole(f, 1, 0), knee: Math.max(...f.legs.map((l) => l.knee.rotation.x)), hips: f.g.rotation.turn(new V(0, HIP_Y, 0)).add(f.g.position) }; };
    const guard = at(2), blow = at(0.64), along = (a, b) => (b.x - a.x) * Math.sin(ROT) + (b.z - a.z) * Math.cos(ROT);
    const least = kind === 'one' ? 0.15 : 0.25;
    assert.ok(along(guard.foot, blow.foot) > least, `${kind}: the lead foot only went ${along(guard.foot, blow.foot).toFixed(2)}`);
    assert.ok(along(guard.hips, blow.hips) > least / 4, `${kind}: the weight stayed back`);
    assert.ok(blow.knee > (kind === 'one' ? 0.3 : 0.5), `${kind}: stiff legs`);
  }
});

test('through the stepping swing the weapon stays out of the ground and clear of both legs', () => {
  for (const style of ['sweep', 'chop']) {
    const f = rig();
    Object.assign(f, {
      female: false, torso: { rotation: { y: 0 } }, cape: null, weapon: { quaternion: new Q(), scale: { x: 1.126 } },
      arms: [0, 1].map(() => ({ sh: { position: new V(), quaternion: new Q(), rotation: { set() {} } }, el: { rotation: { x: 0 } } })),
    });
    for (let i = 0; i <= 200; i++) {
      const k = i / 200, arm = () => f.arms[1];
      f.g.position.set(0, 0, 0);
      f.g.rotation.set(0, 0, 0);
      gait(f);
      poseSwing(f, style, k);
      step(f, style, k, 0);
      const bone = f.legs.flatMap((_, n) => {
        const foot = sole(f, n, 0), l = f.legs[n];
        const mid = f.g.rotation.turn(l.hip.rotation.turn(new V(0, -KNEE, 0)).add(l.hip.at)).add(f.g.position);
        const top = f.g.rotation.turn(new V().copy(l.hip.at)).add(f.g.position);
        return [[top, mid], [mid, foot]];
      });
      for (let y = -0.27; y <= 1.18; y += 0.05) {
        // up the weapon from the leading hand, then out through the arm and the figure
        const p = new V(0, y * 1.126, 0).applyQuaternion(f.weapon.quaternion).add(new V(0, HAND.y, HAND.z));
        p.applyQuaternion(new Q().setFromAxisAngle(AXIS.X, arm().el.rotation.x)).add(new V(0, -0.3, 0)).applyQuaternion(arm().sh.quaternion).add(arm().sh.position);
        const w = f.g.rotation.turn(p).add(f.g.position), who = `${style} at ${k}, ${y.toFixed(2)} up the weapon`;
        assert.ok(w.y > 0.08, `${who}: at ground level (${w.y.toFixed(2)})`);
        for (const [bi, [a, b]] of bone.entries()) {
          const d = new V().copy(b).sub(a), u = Math.max(0, Math.min(1, new V().copy(w).sub(a).dot(d) / d.dot(d)));
          const gap = new V().copy(a).addScaledVector(d, u).sub(w).length();
          assert.ok(gap > 0.07, `${who}: through leg bone ${bi} (${(gap * 100).toFixed(1)} cm) at ${[w.x, w.y, w.z].map((v) => v.toFixed(2))} bone ${[a.x, a.y, a.z, b.x, b.y, b.z].map((v) => v.toFixed(2))}`);
        }
      }
    }
  }
});

test('walking and running keep the soles out of the ground, and running is not a quicker walk', () => {
  const reachOf = (run) => {
    const f = rig();
    let knee = 0, air = 0, lean = 0;
    for (let i = 0; i < 200; i++) {
      f.g.position.set(0, 0, 0);
      f.g.rotation.set(0, ROT, 0);
      gait(f, (i / 200) * Math.PI * 2, 1, run);
      const low = Math.min(...[0, 1].flatMap((n) => [sole(f, n, TOE).y, sole(f, n, HEEL).y]));
      assert.ok(low > -0.012, `run ${run}: ${(low * 100).toFixed(1)} cm into the ground`);
      air = Math.max(air, low);
      knee = Math.max(knee, f.legs[0].knee.rotation.x);
      lean = f.g.rotation.x;
    }
    return { knee, air, lean };
  };
  const walk = reachOf(0), run = reachOf(1);
  assert.ok(walk.air < 0.012, 'a walker always has a foot down');
  assert.ok(run.air > 0.03, 'a runner leaves the ground');
  assert.ok(run.knee > walk.knee + 0.6);
  assert.ok(run.lean > walk.lean + 0.15);
});

test('work puts a two-handed weapon on the back, clear of the cloak, and gives it back', () => {
  const at = () => ({ x: 0, y: -0.3, z: 0.01, set(x, y, z) { this.x = x; this.y = y; this.z = z; } });
  const holder = () => ({ add(w) { w.parent = this; } });
  for (const cape of [null, {}]) {
    const hand = holder(), weapon = { parent: hand, position: at(), rotation: { set() {} } };
    const f = { g: holder(), weapon, two: 'sweep', bow: null, cape, slung: false, home: null };
    sling(f, true);
    assert.equal(weapon.parent, f.g);
    assert.ok(weapon.position.z <= (cape ? -0.3 : -0.18));
    sling(f, false);
    assert.equal(weapon.parent, hand);
    assert.deepEqual([weapon.position.x, weapon.position.y, weapon.position.z], [0, -0.3, 0.01]);
  }
  // a one-handed blade stays where it is
  const hand = holder(), weapon = { parent: hand };
  sling({ g: holder(), weapon, two: null, bow: null, slung: false }, true);
  assert.equal(weapon.parent, hand);
});
