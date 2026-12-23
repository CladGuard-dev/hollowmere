import './three-stub.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGameData } from '@hollowmere/game-data';
import { weaponGeo } from '../src/models/gear/index.js';
import { WHIP_KINDS, SEGMENTS, SEG, lashGeometry, lay } from '../src/models/gear/whip.js';
import { Whip, poseWhip, CRACK } from '../src/models/gear/whippose.js';
import { iconModel } from '../src/icon-geo.js';
import { itemDef } from '../src/gear-art.js';

/* Just enough of a scene for a lash to hang in: a figure that stands somewhere and faces somewhere. */
const T = globalThis.THREE;
T.MeshStandardMaterial = class {};
T.Mesh = class {
  constructor(geometry) { Object.assign(this, { geometry, visible: true }); }
};
T.Sphere = class { center = new T.Vector3(); radius = 0; };
T.Matrix4 = class {
  x = 0; y = 0; z = 0; yaw = 0; inverse = false;
  copy(m) { return Object.assign(this, { x: m.x, y: m.y, z: m.z, yaw: m.yaw, inverse: m.inverse }); }
  invert() { this.inverse = !this.inverse; return this; }
};
T.Vector3.prototype.applyMatrix4 = function (m) {
  const c = Math.cos(m.yaw), s = Math.sin(m.yaw);
  if (m.inverse) { const x = this.x - m.x, z = this.z - m.z; return this.set(x * c - z * s, this.y - m.y, x * s + z * c); }
  const { x, y, z } = this;
  return this.set(x * c + z * s + m.x, y + m.y, z * c - x * s + m.z);
};

function figure(kind) {
  const position = new T.Vector3(), rotation = { x: 0, y: 0, z: 0 }, matrixWorld = new T.Matrix4();
  const held = {
    visible: true, scale: { x: 1.1 }, quaternion: new T.Quaternion(), geometry: weaponGeo({ family: 'whip', material: kind, piece: 'whip', tier: 7 }), matrixWorld: new T.Matrix4(),
    getWorldQuaternion: (q) => q.copy(held.quaternion),
  };
  const arm = (x) => {
    const sh = { position: new T.Vector3(x, 1.42, 0), quaternion: new T.Quaternion(), rotation: { x: 0, y: 0, z: 0, set(a, b, c) { Object.assign(this, { x: a, y: b, z: c }); } } };
    return { sh, el: { rotation: { x: -0.25 } } };
  };
  const f = {
    slung: false, female: false, cape: null, weapon: held, base: new T.Vector3(), arms: [arm(-0.23), arm(0.23)], torso: { rotation: { y: 0 } },
    g: {
      position, rotation, matrixWorld, quaternion: new T.Quaternion(), add() {},
      updateMatrixWorld() {
        Object.assign(matrixWorld, { x: position.x, y: position.y, z: position.z, yaw: rotation.y });
        // the hand: a little to the weapon side and ahead, at hip height
        const at = new T.Vector3(0.3, 0.75, 0.2).applyMatrix4(matrixWorld);
        Object.assign(held.matrixWorld, { x: at.x, y: at.y - 0.17, z: at.z, yaw: rotation.y });
      },
    },
  };
  new Whip(f, kind);
  return f;
}

const tris = (g) => g.attributes.position.count / 3;
const finite = (a) => a.every(Number.isFinite);
const items = loadGameData().items.filter((i) => i.equip?.weaponType === 'whip');

test('the four whips in the game data each have a handle, a lash and an icon of their own', () => {
  assert.deepEqual(items.map((i) => i.look.material).sort(), [...WHIP_KINDS].sort());
  assert.equal(items.length, 4);
  const seen = new Set();
  for (const item of items) {
    const handle = weaponGeo(item.look), lash = lashGeometry(item.look.material), icon = iconModel(item.key, itemDef(item.key));
    assert.equal(handle.userData.whip, item.look.material);
    assert.ok(finite(handle.attributes.position.array) && finite(icon.geo.attributes.position.array), item.key);
    assert.ok(tris(handle) > 0 && tris(handle) <= 600, `${item.key} handle: ${tris(handle)}`);
    assert.ok(tris(lash) <= 1700, `${item.key} lash: ${tris(lash)}`);
    assert.ok(lash.userData.core / 3 <= 1450, `${item.key} lash from afar: ${lash.userData.core / 3}`);
    // told apart by shape and by colour
    for (const g of [handle, lash]) for (const k of g === lash ? ['color'] : ['position', 'color']) {
      const print = Array.from(g.attributes[k].array, (v) => Math.round(v * 500)).join();
      assert.ok(!seen.has(print), `${item.key} shares its ${k} with another whip`);
      seen.add(print);
    }
  }
});

test('a lash laid along a curve joins end to end and is never broken', () => {
  const p = new Float64Array((SEGMENTS + 1) * 3);
  for (const kind of WHIP_KINDS) for (const shape of [(i) => [0, -i * SEG, 0], (i) => [i * SEG, 0, 0], () => [1, 1, 1]]) {
    for (let i = 0; i <= SEGMENTS; i++) p.set(shape(i), i * 3); // straight down, straight along the old side, and all in one place
    const out = lashGeometry(kind).attributes.position.array;
    lay(kind, out, p, [1, 0, 0], 1, 1, 3.7);
    assert.ok(finite(out), kind);
  }
});

test('the lash stays finite, whole and above ground through a long walk with teleports and frozen frames', () => {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const kind of WHIP_KINDS) {
    const f = figure(kind), w = f.whip, ground = () => 0;
    let now = 1000;
    for (let step = 0; step < 1500; step++) {
      const roll = random();
      now += roll < 0.02 ? 60000 : roll < 0.08 ? 400 : roll < 0.1 ? 0 : 8 + random() * 90; // a hidden page, a stall, a doubled frame
      if (random() < 0.01) f.g.position.set(random() * 2000, 0, random() * 1500); // a teleport
      else f.g.position.set(f.g.position.x + (random() - 0.4) * 0.3, 0, f.g.position.z + (random() - 0.4) * 0.3);
      f.g.rotation.y += (random() - 0.5) * (random() < 0.05 ? 6 : 0.3);
      Object.assign(w, { amt: random(), run: random(), phase: step * 0.4, k: step % 90 < 30 ? (step % 90) / 30 : null });
      w.update(f, now, { ground, calm: step % 700 > 600, plain: step % 500 > 450, far: step % 300 > 270 ? 35 : 6 });
      assert.ok(finite(w.p), `${kind}: NaN at step ${step}`);
      for (let i = 0; i <= SEGMENTS; i++) {
        assert.ok(w.p[i * 3 + 1] >= 0, `${kind}: under the ground at step ${step}`);
        if (i) assert.ok(Math.hypot(w.p[i * 3] - w.p[i * 3 - 3], w.p[i * 3 + 1] - w.p[i * 3 - 2], w.p[i * 3 + 2] - w.p[i * 3 - 1]) < 0.6, `${kind}: torn at step ${step}`);
      }
      assert.ok(finite(w.mesh.geometry.attributes.position.array), `${kind}: broken geometry at step ${step}`);
    }
  }
});

test('the crack reaches out straight at the foe at the moment the blow lands, however few the frames', () => {
  for (const gap of [16, 50, 200]) {
    const f = figure('stormrune'), w = f.whip;
    let now = 0;
    w.update(f, now, { ground: () => 0 });
    for (let t = gap; t < CRACK * 1500; t += gap) { w.k = t / 1500; w.update(f, (now = t), { ground: () => 0 }); }
    w.k = CRACK;
    w.update(f, CRACK * 1500, { ground: () => 0 });
    const tip = SEGMENTS * 3, ahead = w.p[tip + 2] - w.p[2], along = SEGMENTS * SEG;
    assert.ok(ahead > 1, `frames ${gap} ms apart: the tip is only ${ahead.toFixed(2)} ahead`);
    let length = 0;
    for (let i = 3; i <= tip; i += 3) length += Math.hypot(w.p[i] - w.p[i - 3], w.p[i + 1] - w.p[i - 2], w.p[i + 2] - w.p[i - 1]);
    const chord = Math.hypot(w.p[tip] - w.p[0], w.p[tip + 1] - w.p[1], w.p[tip + 2] - w.p[2]);
    assert.ok(chord > length * 0.9 && length <= along + 1e-6, `not straight: ${chord.toFixed(2)} of ${length.toFixed(2)}`);
  }
});

test('the arm and shoulders stay finite through a strike, with and without a shield', () => {
  const f = figure('bonespine');
  for (const shield of [null, 'tin_kite_shield']) for (let k = 0; k <= 2; k += 0.01) {
    poseWhip(f, k, shield);
    const q = [f.weapon.quaternion, ...f.arms.map((a) => a.sh.quaternion)];
    assert.ok(q.every((v) => finite([v.x, v.y, v.z, v.w])) && finite(f.arms.map((a) => a.el.rotation.x)), `k=${k}`);
  }
});
