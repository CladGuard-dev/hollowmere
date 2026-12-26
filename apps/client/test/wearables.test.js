import './three-stub.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGameData } from '@hollowmere/game-data';
import { figureParts } from '../src/models/figure.js';

globalThis.THREE.Mesh = class { constructor(geometry) { this.geometry = geometry; } };
globalThis.THREE.MeshStandardMaterial = class {};

/* One item with nothing to draw it used to stop the whole figure from being built, for the wearer and for
   everyone who saw them. So every item that can be worn is put on a figure here. */
const LOOK = { skin: 0xc98d6c, hair: 0x3a2416, tunic: 0x7a5a32, legs: 0x3b3328 };
const worn = (l) => ({ fam: l.family, ...(['crown', 'fair', 'relic', 'chronicle', 'work'].includes(l.family) ? { kind: l.material } : {}), heavy: !!l.heavy, tier: l.tier || 1, c: 0x555555, t: 0x888888, glow: 0 });
const wearables = loadGameData().items.filter((i) => i.equip && i.equip.slot !== 'weapon');
const finite = (g) => ['position', 'color', 'surf'].every((k) => g.attributes[k].array.every(Number.isFinite));

test('a figure can be built wearing every item in the game', () => {
  assert.ok(wearables.length > 200);
  const broken = [];
  for (const item of wearables) for (const female of [false, true]) for (const detail of [null, 'full', 'lite']) {
    const look = item.look ?? { family: 'metal', tier: 2, heavy: ['body', 'head'].includes(item.equip.slot) };
    try {
      const parts = figureParts({ ...LOOK, female }, { [item.equip.slot]: worn(look) }, detail);
      assert.ok(Object.values(parts).every(finite));
    } catch (e) { broken.push(`${item.key} (${look.family} ${item.equip.slot}): ${e.message}`); }
  }
  assert.deepEqual([...new Set(broken)], []);
});

test('every weapon still has something to hold', async () => {
  const { weaponGeo } = await import('../src/models/gear/index.js');
  const weapons = loadGameData().items.filter((i) => i.equip?.slot === 'weapon' && i.look);
  assert.ok(weapons.length > 40);
  assert.deepEqual(weapons.filter((i) => !weaponGeo(i.look)).map((i) => i.key), []);
});
