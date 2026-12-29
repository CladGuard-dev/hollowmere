import { test } from 'node:test';
import assert from 'node:assert/strict';
import { figureAt, outline, outside } from '../src/body-aim.js';

const box = (x, y, w, h, depth = 1) => ({ hull: outline([[x, y], [x + w, y], [x, y + h], [x + w, y + h], [x + w / 2, y + h / 2]]), mid: [x + w / 2, y + h / 2], depth });

test('the outline covers the gaps inside a figure', () => {
  const b = box(0, 0, 40, 60);
  assert.equal(b.hull.length, 4);
  assert.equal(outside(20, 30, b.hull), 0);
  assert.equal(outside(50, 30, b.hull), 10);
});

test('a press beside a figure counts only within the grace', () => {
  const a = box(0, 0, 40, 60);
  assert.equal(figureAt(46, 30, [a], { pad: 7 }), a);
  assert.equal(figureAt(60, 30, [a], { pad: 7 }), null);
  assert.equal(figureAt(46, 30, [a]), null);
});

test('a far-off speck is still worth a small circle', () => {
  const a = box(100, 100, 4, 4);
  assert.equal(figureAt(111, 102, [a], { min: 12 }), a);
  assert.equal(figureAt(125, 102, [a], { min: 12 }), null);
});

test('being on one beats being near another, and overlapping goes to the nearer middle', () => {
  const a = box(0, 0, 40, 40), b = box(44, 0, 40, 40);
  assert.equal(figureAt(42, 20, [b, a], { pad: 7 }) !== null, true);
  assert.equal(figureAt(38, 20, [b, a], { pad: 7 }), a);
  const c = box(20, 0, 40, 40);
  assert.equal(figureAt(24, 20, [c, a], { pad: 7 }), a);
});

test('where it was a moment ago still counts', () => {
  const a = { ...box(100, 0, 20, 20), shift: [-60, 0] };
  assert.equal(figureAt(50, 10, [a]), a);
  assert.equal(figureAt(110, 10, [a]), null);
});
