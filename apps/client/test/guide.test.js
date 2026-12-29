import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chevron, route, smooth } from '../src/guide-path.js';
import { makeNeeds, needRow } from '../src/needs.js';

const open = () => true;

test('a route walks straight at a near mark and stops beside it', () => {
  const way = route(open, [0, 0], [6, 0]);
  assert.deepEqual(way[0], [0, 0]);
  assert.deepEqual(way.at(-1), [5, 0]);
});

test('a route goes round a wall by its gap', () => {
  const walk = (x, y) => x !== 5 || y === 8;
  const way = route(walk, [0, 0], [10, 0]);
  assert.ok(way.some(([x, y]) => x === 5 && y === 8));
});

test('a far mark gives the first stretch towards it', () => {
  const way = route(open, [0, 0], [900, 0], { length: 20, limit: 500 });
  assert.equal(way.length, 21);
  assert.deepEqual(way.at(-1), [20, 0]);
});

test('no path is drawn when the mark cannot be neared', () => {
  const walk = (x) => x < 3;
  assert.deepEqual(route(walk, [0, 0], [50, 0]), []);
});

test('smoothing keeps both ends', () => {
  const pts = smooth([[0, 0], [1, 0], [2, 1], [3, 1]]);
  assert.deepEqual(pts[0], [0.5, 0.5]);
  assert.deepEqual(pts.at(-1), [3.5, 1.5]);
});

test('a chevron shows only for a mark off the little map, and turns with it', () => {
  assert.equal(chevron(5, 0, 0, 2, 34), null);
  assert.deepEqual(chevron(100, 0, 0, 2, 34), { x: 34, y: 0, angle: 0 });
  assert.ok(Math.abs(chevron(100, 0, Math.PI / 2, 2, 34).y - 34) < 1e-9);
});

const GD = { recipes: [{ skill: 'smithing', level: 10, station: 'anvil', inputs: [{ item: 'bar', qty: 2 }], output: { item: 'blade', qty: 1 } }] };
const host = ({ inv = [], bank = {}, belt = [], level = 20 } = {}) => ({
  GD, carried: () => inv, banked: (k) => bank[k] ?? 0, belt: () => belt, level: () => level,
  bank: () => ({ at: [1, 1], label: 'bank' }), bench: (s) => ({ at: [2, 2], label: s }), source: () => ({ at: [3, 3], label: 'source' }),
});

test('requirement states: pack, toolbelt, bank, craftable and missing', () => {
  assert.equal(makeNeeds(host({ inv: [['bar', 3]] })).state(['bar'], 3).state, 'have');
  assert.equal(makeNeeds(host({ belt: ['axe'] })).state(['axe'], 1, { belt: true }).state, 'have');
  assert.equal(makeNeeds(host({ belt: ['axe'] })).state(['axe'], 1).state, 'none');
  assert.equal(makeNeeds(host({ inv: [['bar', 1]], bank: { bar: 2 } })).state(['bar'], 3).state, 'bank');
  assert.equal(makeNeeds(host({ bank: { bar: 2 } })).state(['blade']).state, 'craft');
  assert.equal(makeNeeds(host({ bank: { bar: 2 }, level: 1 })).state(['blade']).state, 'none');
  assert.equal(makeNeeds(host({ bank: { bar: 1 } })).state(['blade']).state, 'none');
});

test('the way goes to the bank while materials are there, then to the bench', () => {
  const stored = makeNeeds(host({ bank: { bar: 2 } }));
  assert.equal(stored.spot(stored.state(['blade']), ['blade']).label, 'bank');
  const carried = makeNeeds(host({ inv: [['bar', 2]] }));
  assert.equal(carried.spot(carried.state(['blade']), ['blade']).label, 'anvil');
});

test('a row escapes what it is given', () => {
  assert.ok(!needRow('no', '<b>', { hint: '<i>', go: 0 }).includes('<b>'));
});
