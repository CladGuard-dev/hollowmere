import './three-stub.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGameData } from '@hollowmere/game-data';
import { iconModel } from '../src/icon-geo.js';
import { itemDef } from '../src/gear-art.js';

const items = loadGameData().items;
const finite = (g) => ['position', 'color', 'surf'].every((k) => g.attributes[k]?.array.every(Number.isFinite));

test('every item in the game data has an icon model with no missing shapes', () => {
  const missing = [];
  for (const item of items) {
    try {
      const m = iconModel(item.key, itemDef(item.key));
      if (!m || !(m.tris > 0) || !finite(m.geo) || ![...m.min, ...m.max].every(Number.isFinite)) missing.push(`${item.key}: ${m ? 'empty or broken' : 'no model'}`);
    } catch (e) {
      missing.push(`${item.key}: ${e.message}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('designs that differ on the body differ in the pack', () => {
  const seen = new Map(), same = [];
  // items that share a look in the data (the two wardenfire pieces wear cobalt's) share a picture, rightly
  const designs = new Map(items.filter((i) => i.look).map((i) => [JSON.stringify(i.look), i]));
  for (const item of designs.values()) {
    const m = iconModel(item.key, itemDef(item.key));
    if (!m) continue;
    const print = ['position', 'color'].map((k) => Array.from(m.geo.attributes[k].array, (v) => Math.round(v * 500)).join()).join('|');
    if (seen.has(print)) same.push(`${item.key} = ${seen.get(print)}`);
    seen.set(print, item.key);
  }
  assert.deepEqual(same, []);
});
