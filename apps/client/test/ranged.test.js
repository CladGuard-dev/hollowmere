import './three-stub.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGameData, HIDES, WOODS } from '@hollowmere/game-data';
import { figureParts, shoulderX, SHOULDER_Y, ELBOW } from '../src/models/figure.js';
import { weaponGeo, shieldPreview } from '../src/models/gear/index.js';
import { HAND } from '../src/models/gear/grip.js';
import { twist, letGo } from '../src/models/gear/twohand.js';
import { RANGED_PIECES, rangedFrame, shotGeo, nockZ, stringZ, REST_Y, BOW_DRAWS } from '../src/models/gear/ranged.js';
import { carryRanged, poseShot } from '../src/models/gear/bowpose.js';

globalThis.THREE.Mesh = class { constructor(geometry) { this.geometry = geometry; } };
globalThis.THREE.MeshStandardMaterial = class {};

const { Vector3: V, Quaternion: Q } = globalThis.THREE;
const LOOK = { skin: 0xc98d6c, hair: 0x3a2416, tunic: 0x7a5a32, legs: 0x3b3328 };
const TIERS = [1, 2, 3, 4, 5, 6, 7, 8];
const SLOTS = ['head', 'body', 'legs', 'hands', 'feet', 'offhand', 'back'];
const tris = (g) => g.attributes.position.count / 3;
const total = (parts) => Object.values(parts).reduce((n, g) => n + tris(g), 0);
const finite = (g) => ['position', 'color', 'surf'].every((k) => g.attributes[k].array.every(Number.isFinite));
const shape = (geos) => geos.map((g) => Array.from(g.attributes.position.array, (v) => Math.round(v * 1000)).join()).join('|');
const worn = (tier, heavy, extra = {}) => ({ fam: 'hide', heavy, tier, c: 0x555555, t: 0x888888, glow: tier === 8 ? 0x2fbdbd : 0, ...extra });
const items = loadGameData().items.filter((i) => i.equip && ((i.look?.family === 'hide') || (i.look?.family === 'wood' && RANGED_PIECES.includes(i.look.piece))));

test('every hide, bow and crossbow item builds finite geometry within budget', () => {
  assert.ok(items.length >= HIDES.length * 7 + WOODS.length * 3);
  const bare = total(figureParts(LOOK));
  for (const item of items) {
    if (item.look.family === 'wood') {
      const g = weaponGeo(item.look);
      assert.ok(g && finite(g) && tris(g) > 0 && tris(g) <= 800, `${item.key}: ${g && tris(g)}`);
    } else {
      const w = worn(item.look.tier, !!item.look.heavy, { quiver: item.look.piece === 'quiver' });
      const parts = Object.values(figureParts(LOOK, { [item.equip.slot]: w }));
      assert.ok(parts.every(finite), item.key);
      assert.ok(parts.reduce((n, g) => n + tris(g), 0) - bare <= 2200, `${item.key} adds too much`);
    }
  }
  for (const tier of TIERS) {
    for (let i = 0; i < BOW_DRAWS.length; i++) for (const p of ['shortbow', 'longbow']) assert.ok(finite(rangedFrame(p, tier, i)));
    for (let i = 0; i < 4; i++) assert.ok(finite(rangedFrame('crossbow', tier, i)));
    for (const s of ['arrow', 'bolt']) assert.ok(finite(shotGeo(s, tier)) && tris(shotGeo(s, tier)) <= 100);
  }
  assert.equal(rangedFrame('longbow', 3, 2), rangedFrame('longbow', 3, 2)); // made once, then shared
});

test('a full hide set with its weapon keeps the figure under 9,000 triangles and adds no meshes beyond the cape', () => {
  const bare = Object.keys(figureParts(LOOK)).length;
  for (const female of [false, true]) for (const heavy of [false, true]) for (const tier of TIERS) {
    const wear = Object.fromEntries(SLOTS.filter((s) => s !== 'offhand').map((s) => [s, worn(tier, heavy, { quiver: s === 'back' && !heavy })]));
    const piece = heavy ? 'crossbow' : 'longbow';
    const parts = figureParts({ ...LOOK, female }, { ...wear, ranged: { piece, tier } });
    const weapon = tris(rangedFrame(piece, tier, piece === 'crossbow' ? 2 : 5));
    assert.ok(Object.values(parts).every(finite));
    assert.ok(total(parts) + weapon < 9000, `${tier} ${heavy}: ${total(parts)} + ${weapon}`);
    assert.ok(Object.keys(parts).length <= bare + 1);
  }
});

test('no two tiers of hide, bow, crossbow or buckler share a shape', () => {
  for (const heavy of [false, true]) {
    for (const slot of SLOTS) {
      const quivers = slot === 'back' && !heavy;
      assert.equal(new Set(TIERS.map((t) => shape(Object.values(figureParts(LOOK, { [slot]: worn(t, heavy, { quiver: quivers }) }))))).size, 8, `${slot} ${heavy}`);
    }
    assert.equal(new Set(TIERS.map((t) => shape([shieldPreview('hide', t, heavy).geometry]))).size, 8);
  }
  assert.equal(new Set(TIERS.flatMap((t) => RANGED_PIECES.map((p) => shape([weaponGeo({ family: 'wood', piece: p, tier: t })])))).size, 24);
});

/* ---------- poses ---------- */
const AX = new V(1, 0, 0);
function rig(female, piece, tier) {
  const arm = () => ({ sh: { position: new V(), quaternion: new Q(), rotation: { set() {} } }, el: { rotation: { x: 0 } } });
  const f = { female, arms: [arm(), arm()], torso: { rotation: { y: 0 } }, head: { rotation: { y: 0 } }, g: { rotation: { y: 0 } }, cape: null, weapon: { quaternion: new Q(), position: new V(0, HAND.y, HAND.z), scale: { x: 1 } }, bow: { piece, tier, hip: piece === 'crossbow' } };
  twist(f, 0); // shoulders where the figure has them
  return f;
}
const world = (arm, p) => p.applyQuaternion(new Q().setFromAxisAngle(AX, arm.el.rotation.x)).add(new V(0, -ELBOW, 0)).applyQuaternion(arm.sh.quaternion).add(arm.sh.position);
const hand = (arm) => world(arm, new V(0, HAND.y, HAND.z));
/** A point of the weapon in figure space: a bow rides the left arm (1), a crossbow the right (0). */
const on = (f, x, y, z) => {
  const cross = f.bow.piece === 'crossbow';
  return world(f.arms[cross ? 0 : 1], new V(x, y, z).applyQuaternion(f.weapon.quaternion).add(cross ? f.weapon.position : new V(0, HAND.y, HAND.z)));
};
const near = (arm, p, what) => { const off = hand(arm).sub(p).length(); assert.ok(off < 0.03, `${what}: hand ${(off * 100).toFixed(1)} cm off`); };
const smooth = (u) => { const t = Math.max(0, Math.min(1, u)); return t * t * (3 - 2 * t); };
const archers = () => [false, true].flatMap((female) => [1, 8].map((tier) => [female, tier, `${female ? 'female' : 'male'}, tier ${tier}`]));

test('the bow stays in the left hand and the right stays on the string from nock to full draw', () => {
  for (const piece of ['shortbow', 'longbow']) for (const [female, tier, who] of archers()) {
    const f = rig(female, piece, tier);
    for (let i = 55; i <= 100; i++) {
      poseShot(f, i / 100, 0);
      const frame = 1 + Math.round(smooth((i / 100 - 0.55) / 0.3) * (BOW_DRAWS.length - 2));
      assert.equal(f.weapon.geometry, rangedFrame(piece, tier, frame));
      near(f.arms[0], on(f, 0, REST_Y - 0.012, nockZ(piece, tier, BOW_DRAWS[frame])), `${who}, ${piece}, draw ${i}%`);
    }
    // at full draw the string hand is by the cheek
    const h = hand(f.arms[0]);
    assert.ok(Math.hypot(h.x, h.y - 1.59, h.z - 0.12) < 0.08, `${who}: drawn to ${h.x.toFixed(2)}, ${h.y.toFixed(2)}, ${h.z.toFixed(2)}`);
  }
});

test('a crossbow is held by the fore hand all through the shot, and the other hand spans the string', () => {
  for (const [female, tier, who] of archers()) {
    const f = rig(female, 'crossbow', tier);
    for (let i = 0; i <= 100; i++) {
      const k = i / 100;
      poseShot(f, k, 0);
      near(f.arms[1], on(f, 0, -0.035, 0.17), `${who}, shot ${i}%, fore hand`);
      if (k < 0.15 || k >= 0.8) near(f.arms[0], on(f, 0, 0, 0), `${who}, shot ${i}%, trigger hand`);
      if (k >= 0.4 && k < 0.56) near(f.arms[0], on(f, 0, 0.045, stringZ(tier, smooth((k - 0.4) / 0.14))), `${who}, shot ${i}%, string`);
    }
    for (let i = 0; i <= 20; i++) {
      carryRanged(f, (i / 20) * Math.PI * 2, 1);
      near(f.arms[1], on(f, 0, -0.035, 0.17), `${who}, walk ${i}, fore hand`);
      near(f.arms[0], on(f, 0, 0, 0), `${who}, walk ${i}, trigger hand`);
    }
  }
});

test('carried and aimed weapons stay out of the head, trunk and ground', () => {
  for (const piece of RANGED_PIECES) for (const [female, tier, who] of archers()) {
    const cross = piece === 'crossbow', f = rig(female, piece, tier);
    const check = (what) => {
      for (let u = -1; u <= 1.001; u += 0.1) {
        // along the stock of a crossbow, along the limbs of a bow
        const p = cross ? on(f, 0, 0, 0.12 + u * 0.44) : on(f, 0, u * (piece === 'longbow' ? 0.72 : 0.48), 0);
        assert.ok(p.y > 0.12, `${who} ${piece} ${what}: at ground level`);
        if (p.y < 1.45 && p.y > 0.95) assert.ok(Math.hypot(p.x / 1.3, p.z) > 0.12, `${who} ${piece} ${what}: through the trunk (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`);
        assert.ok(Math.hypot(p.x, p.y - 1.62, p.z) > 0.11, `${who} ${piece} ${what}: through the head`);
      }
    };
    for (let i = 0; i <= 20; i++) { carryRanged(f, (i / 20) * Math.PI * 2, 1); check(`walk ${i}`); }
    poseShot(f, 2, 0); check('aim');
    letGo(f);
    assert.equal(f.arms[1].sh.position.x, shoulderX(female));
    assert.equal(f.arms[1].sh.position.y, SHOULDER_Y);
  }
});
