import './three-stub.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGameData, METALS } from '@hollowmere/game-data';
import { figureParts } from '../src/models/figure.js';
import { weaponGeo, shieldPreview } from '../src/models/gear/index.js';
import { MELEE_PIECES } from '../src/models/gear/melee.js';
import { TOOL_PIECES } from '../src/models/gear/tools.js';

globalThis.THREE.Mesh = class { constructor(geometry) { this.geometry = geometry; } };
globalThis.THREE.MeshStandardMaterial = class {};

const items = loadGameData().items.filter((i) => i.look?.family === 'metal' && i.equip);
const LOOK = { skin: 0xc98d6c, hair: 0x3a2416, tunic: 0x7a5a32, legs: 0x3b3328 };
const worn = (l) => ({ fam: l.family, heavy: !!l.heavy, tier: l.tier, c: 0x555555, t: 0x888888, glow: l.tier === 8 ? 0x2fbdbd : 0 });
const tris = (g) => g.attributes.position.count / 3;
const total = (parts) => Object.values(parts).reduce((n, g) => n + tris(g), 0);
const finite = (g) => ['position', 'color', 'surf'].every((k) => g.attributes[k].array.every(Number.isFinite));
/** A fingerprint of shape alone: corner positions to the millimetre, colour left out. */
const shape = (geos) => geos.map((g) => Array.from(g.attributes.position.array, (v) => Math.round(v * 1000)).join()).join('|');
/** What is drawn in the hand rather than worn on the figure. Axes and pickaxes can be wielded too. */
const HELD = [...MELEE_PIECES, ...TOOL_PIECES, 'knife', 'dart', 'knife_fine', 'dart_fine'];
const geometry = (item) => {
  if (HELD.includes(item.look.piece)) return [weaponGeo(item.look)];
  return Object.values(figureParts(LOOK, { [item.equip.slot]: worn(item.look) }));
};

test('every metal item builds finite geometry within its triangle budget', () => {
  assert.ok(items.length >= METALS.length * 20); // six weapons and seven slots in two weights, plus named blades
  const bare = total(figureParts(LOOK));
  for (const item of items) {
    const geos = geometry(item);
    assert.ok(geos.every((g) => g && tris(g) > 0 && finite(g)), item.key);
    if (HELD.includes(item.look.piece)) assert.ok(tris(geos[0]) <= 700, `${item.key}: ${tris(geos[0])}`);
    else assert.ok(geos.reduce((n, g) => n + tris(g), 0) - bare <= 1500, `${item.key} adds too much`);
  }
});

test('a full metal set keeps the figure under 9,000 triangles and adds no meshes beyond the cape', () => {
  const bare = Object.keys(figureParts(LOOK)).length;
  for (const female of [false, true]) for (const heavy of [false, true]) for (let tier = 1; tier <= 8; tier++) {
    const w = worn({ family: 'metal', heavy, tier });
    const parts = figureParts({ ...LOOK, female }, { head: w, body: w, legs: w, hands: w, feet: w, offhand: w, back: w });
    const weapon = Math.max(...MELEE_PIECES.map((p) => tris(weaponGeo({ family: 'metal', piece: p, tier }))));
    assert.ok(total(parts) + weapon < 9000, `${tier} ${heavy}: ${total(parts)} + ${weapon}`);
    assert.equal(Object.keys(parts).length, bare + 1);
  }
});

test('no two metal items share a shape', () => {
  const seen = new Map();
  const distinct = new Map(items.map((i) => [`${i.look.tier} ${i.look.piece} ${!!i.look.heavy}`, i])); // named blades borrow their tier's shape
  // the twenty pieces of kit, the axe and pickaxe that can be wielded, throwing knives and darts, and three finer kinds of those
  assert.equal(distinct.size, METALS.length * 24 + 3);
  for (const item of distinct.values()) {
    const key = shape(geometry(item));
    assert.ok(!seen.has(key), `${item.key} has the same shape as ${seen.get(key)}`);
    seen.set(key, item.key);
  }
  for (const heavy of [false, true]) assert.equal(new Set([1, 2, 3, 4, 5, 6, 7, 8].map((t) => shape([shieldPreview('metal', t, heavy).geometry]))).size, 8);
});

test('metal pieces mix with hide and cloth on either body', () => {
  const slots = ['head', 'body', 'legs', 'hands', 'feet', 'offhand', 'back'], fams = ['metal', 'hide', 'fabric'];
  for (let n = 0; n < 48; n++) {
    const wear = Object.fromEntries(slots.map((s, i) => [s, worn({ family: fams[(n + i * (1 + (n % 2))) % 3], heavy: (n + i) % 4 < 2, tier: 1 + ((n + i * 3) % 8) })]));
    const parts = figureParts({ ...LOOK, female: n % 2 === 1, robe: n % 5 === 0 }, wear);
    assert.ok(Object.values(parts).every(finite), `mix ${n}`);
  }
});
