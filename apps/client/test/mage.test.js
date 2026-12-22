import './three-stub.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGameData } from '@hollowmere/game-data';
import { figureParts, shoulderX, SHOULDER_Y, ELBOW } from '../src/models/figure.js';
import { weaponGeo, shieldPreview } from '../src/models/gear/index.js';
import { HAND } from '../src/models/gear/grip.js';
import { orbGeo, FOOT, staffScale } from '../src/models/gear/staves.js';
import { poseStaff } from '../src/models/gear/castpose.js';
import { SPELLS, spellGeo, makeSpells } from '../src/models/spells.js';

const { Vector3: V, Quaternion: Q, Euler: E } = globalThis.THREE;
const node = () => ({ position: new V(), rotation: { x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } }, scale: { set() {}, setScalar() {} }, visible: true });
globalThis.THREE.Group = class { constructor() { Object.assign(this, node()); } add() {} };
globalThis.THREE.Mesh = class { constructor(geometry, material) { Object.assign(this, node(), { geometry, material, userData: {} }); } add() {} };
globalThis.THREE.MeshStandardMaterial = class {};
globalThis.THREE.MeshBasicMaterial = class { opacity = 1; };
V.prototype.lerpVectors = function (a, b, k) { return this.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k); };

const items = loadGameData().items.filter((i) => i.equip && (i.look?.family === 'fabric' || (i.look?.family === 'wood' && i.look.piece.startsWith('staff'))));
const LOOK = { skin: 0xc98d6c, hair: 0x3a2416, tunic: 0x7a5a32, legs: 0x3b3328 };
const worn = (tier, heavy) => ({ fam: 'fabric', heavy, tier, c: 0x555555, t: 0x888888, glow: 0 });
const SLOTS = ['head', 'body', 'legs', 'hands', 'feet', 'offhand', 'back'];
const full = (w) => Object.fromEntries(SLOTS.map((s) => [s, w]));
const tris = (g) => g.attributes.position.count / 3;
const total = (parts) => Object.values(parts).reduce((n, g) => n + tris(g), 0);
const finite = (g) => ['position', 'color', 'surf'].every((k) => g.attributes[k].array.every(Number.isFinite));
const shape = (geos) => geos.map((g) => Array.from(g.attributes.position.array, (v) => Math.round(v * 1000)).join()).join('|');
const geometry = (item) => (item.look.family === 'wood' ? [weaponGeo(item.look)] : Object.values(figureParts(LOOK, { [item.equip.slot]: worn(item.look.tier, !!item.look.heavy) })));

test('every cloth item and staff builds finite geometry', () => {
  assert.ok(items.length >= 8 * 14);
  for (const item of items) assert.ok(geometry(item).every((g) => g && tris(g) > 0 && finite(g)), item.key);
});

test('a dressed mage with staff and orb stays under 9,000 triangles and adds no meshes beyond the cape', () => {
  const bare = Object.keys(figureParts(LOOK)).length;
  for (const female of [false, true]) for (const heavy of [false, true]) for (let tier = 1; tier <= 8; tier++) {
    const parts = figureParts({ ...LOOK, female }, full(worn(tier, heavy)));
    const staff = tris(weaponGeo({ family: 'wood', piece: 'staff', tier })) + Math.max(...['fire', 'water', 'air', 'earth'].map((e) => tris(orbGeo(e))));
    assert.ok(total(parts) + staff < 9000, `${tier} ${heavy}: ${total(parts)} + ${staff}`);
    assert.equal(Object.keys(parts).length, bare + 1);
  }
});

test('no two fabrics, builds or woods share a shape', () => {
  const distinct = new Map(items.filter((i) => !/^staff_/.test(i.look.piece)).map((i) => [`${i.look.tier} ${i.look.piece} ${!!i.look.heavy}`, i]));
  const seen = new Map();
  for (const item of distinct.values()) {
    const key = shape(geometry(item));
    assert.ok(!seen.has(key), `${item.key} has the same shape as ${seen.get(key)}`);
    seen.set(key, item.key);
  }
  for (const heavy of [false, true]) assert.equal(new Set([1, 2, 3, 4, 5, 6, 7, 8].map((t) => shape([shieldPreview('fabric', t, heavy).geometry]))).size, 8);
  for (const part of ['core', 'trail', 'cloud', 'burst']) assert.equal(new Set(SPELLS.map((e) => shape([spellGeo(part, e)]))).size, SPELLS.length, part);
});

/* the few bones the staff pose writes to */
function rig(female) {
  const X = shoulderX(female);
  const arm = (s) => ({ sh: { position: new V(s * X, SHOULDER_Y, 0), rotation: { x: 0, y: 0, z: s * 0.07 } }, el: { rotation: { x: -0.25 } } });
  const leg = () => ({ hip: node(), knee: node() });
  return { arms: [arm(-1), arm(1)], legs: [leg(), leg()], torso: node(), head: node(), cape: null, g: node(), weapon: node() };
}
const turn = (r) => new Q().setFromEuler(new E(r.x, r.y, r.z));
/** A point `y` up the staff, followed from the hand out to the figure's space. */
const onStaff = (f, y) => {
  const a = f.arms[1];
  return new V(0, y, 0).applyQuaternion(turn(f.weapon.rotation)).add(new V(0, HAND.y, HAND.z))
    .applyQuaternion(turn({ x: a.el.rotation.x, y: 0, z: 0 })).add(new V(0, -ELBOW, 0)).applyQuaternion(turn(a.sh.rotation)).add(a.sh.position);
};

test('the staff stays in the hand and clear of body, head and ground, carried and through the cast', () => {
  const poses = [];
  for (let i = 0; i <= 24; i++) poses.push([`walk ${i}`, 1, (i / 24) * Math.PI * 2, null]);
  poses.push(['idle', 0, 0, null], ['ready', 0, 0, 2]);
  for (let i = 0; i <= 100; i++) poses.push([`cast ${i}%`, 0, 0, i / 100]);
  for (const female of [false, true]) for (const tier of [1, 8]) for (const [name, walk, phase, k] of poses) {
    const f = rig(female), s = staffScale(tier), who = `${name}, ${female ? 'female' : 'male'}, tier ${tier}`;
    poseStaff(f, walk, phase, k);
    assert.deepEqual([f.weapon.position.x, f.weapon.position.y, f.weapon.position.z], [0, 0, 0], `${who}: the staff left the hand`);
    for (let y = -FOOT; y <= 1; y += 0.02) {
      const p = onStaff(f, y * (y < 0 ? 1 : s));
      assert.ok(p.y > -0.02, `${who}: in the ground`);
      if (p.y > 0.1 && p.y < 1.45) assert.ok(Math.hypot(p.x, p.z) > 0.17, `${who}: through the body at height ${p.y.toFixed(2)}`);
      if (p.y > 1.5 && p.y < 1.9) assert.ok(Math.hypot(p.x, p.z) > 0.2, `${who}: across the face`);
    }
  }
});

test('spells are pooled: every cast returns its slot and nothing new is made', () => {
  const added = [], pool = makeSpells({ add: (...o) => added.push(...o) }), made = added.length;
  const from = new V(0, 1.6, 0), to = new V(3, 1, 0);
  const meshes = pool.slots.map((s) => [s.core, s.trail, s.burst, s.cloud, s.mat, s.haze]);
  for (let round = 0; round < 3; round++) {
    const t = round * 2000;
    for (let i = 0; i < pool.slots.length + 4; i++) pool.cast(SPELLS[i % SPELLS.length], from, to, t, i * 5);
    assert.equal(pool.slots.filter((s) => s.live).length, pool.slots.length);
    for (let now = t; now <= t + 1200; now += 16) {
      pool.update(now);
      for (const s of pool.slots) assert.ok((s.g.visible ? 2 : 0) + (s.burst.visible ? 1 : 0) + (s.cloud.visible ? 1 : 0) <= 2, 'more than two draws');
    }
    assert.ok(pool.slots.every((s) => !s.live && !s.g.visible && !s.burst.visible && !s.cloud.visible));
  }
  assert.equal(added.length, made);
  pool.slots.forEach((s, i) => [s.core, s.trail, s.burst, s.cloud, s.mat, s.haze].forEach((o, j) => assert.equal(o, meshes[i][j])));
});
