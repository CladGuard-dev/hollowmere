import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tufts } from '../src/models/ground.js';
import { builder } from '../src/models/natkit.js';
import { shapeKey } from '../src/models/trees.js';
import { makeWilds } from '../src/models/wilds.js';
import { makeHeights } from '../src/stream.js';

const flat = () => 0;
const vn = (x, y, s) => (((Math.sin(x * 12.9898 + y * 78.233 + s) * 43758.5453) % 1) + 1) % 1;
const WALKABLE = [0, 2, 3, 6, 8, 10];

/* a strip of every kind of ground, with a road, fields near a village and the Deepwild to the north */
function dress(x0, y0, n, region, kind, deepwildY) {
  const tl = (x, y) => (y % 11 === 0 ? 10 : kind);
  const wilds = makeWilds({ tl, objAt: () => null, hW: flat, vn, country: () => region, deepwildY, homely: () => true });
  const low = builder(), tall = builder();
  for (let y = y0; y < y0 + n; y++) for (let x = x0; x < x0 + n; x++) wilds.tile(low, tall, x, y, tl(x, y));
  return { low, tall };
}
const top = (b) => b.pos.reduce((m, v, i) => (i % 3 === 1 && v > m ? v : m), -Infinity);

test('nothing on a tile you can walk onto stands high enough to look like a barrier', () => {
  for (let region = 0; region < 8; region++) {
    for (const kind of WALKABLE) {
      for (const deepwildY of [0, 4000]) {
        const { low, tall } = dress(100, 100, 40, region, kind, deepwildY);
        assert.ok(top(low) < 0.75, `region ${region} tile ${kind}: ${top(low).toFixed(2)}`);
        assert.equal(tall.pos.length, 0, 'only blocked tiles may carry tall geometry');
      }
    }
  }
});

test('boulder tiles, which are blocked, carry outcrops', () => {
  const wilds = makeWilds({ tl: () => 9, objAt: () => null, hW: flat, vn, country: () => 3, deepwildY: 0, homely: () => false });
  const low = builder(), tall = builder();
  wilds.tile(low, tall, 5, 5, 9);
  assert.ok(top(tall) > 1);
  assert.equal(low.pos.length, 0);
});

test('the same tile is dressed the same way every time', () => {
  const a = dress(64, 64, 16, 1, 0, 0), b = dress(64, 64, 16, 1, 0, 0);
  assert.ok(a.low.pos.length > 0);
  assert.deepEqual(a.low.pos, b.low.pos);
});

test('a wood has three shapes, at most two to a chunk and one in a mixed stand', () => {
  const seen = new Set();
  for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) {
    const pair = new Set(), single = new Set();
    for (let y = cy * 16; y < cy * 16 + 16; y++) for (let x = cx * 16; x < cx * 16 + 16; x++) {
      pair.add(shapeKey('oak', x, y, 1, false, true));
      single.add(shapeKey('oak', x, y, 1, false, false));
      seen.add(shapeKey('oak', x, y, 1, false, true));
    }
    assert.ok(pair.size <= 2);
    assert.equal(single.size, 1);
  }
  assert.deepEqual([...seen].sort(), ['oak', 'oak~1', 'oak~2']);
  assert.equal(shapeKey('cairn', 3, 4, 0, false, true), 'cairn');
});

test('gallows trees stand only in the Deepwild', () => {
  const at = (region, deep) => Array.from({ length: 400 }, (_, i) => shapeKey('deadtree', i, i * 7, region, deep, true));
  assert.ok(at(5, true).some((k) => k.includes('gibbet')));
  assert.ok(!at(5, false).some((k) => k.includes('gibbet')));
});

test('grass keeps off water, ways and whatever stands on a tile', () => {
  const ground = { country: () => 0 };
  const run = (t, obj) => tufts({ tl: () => t, objAt: () => obj, vn }, ground, 0, 0, 16, 16, 0);
  assert.ok(run(0, null).length > 20);
  for (const t of [1, 2, 10]) assert.equal(run(t, null).length, 0);
  assert.equal(run(0, { t: 'tree' }).length, 0);
});

test('relief raises the hills and leaves the flat ground along water alone', () => {
  const tileAt = (x) => (x < 20 ? 1 : 0);
  const make = (relief) => makeHeights({ tileAt, W: 128, H: 128, hash: () => 0.5, noise: () => 0.5, relief });
  const low = make(), high = make(() => 2);
  assert.ok(high.corner(80, 80) > low.corner(80, 80) + 0.5);
  assert.equal(high.corner(20, 40), low.corner(20, 40));
});
