import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HB, chunkDist, makeGrid, makeHeights, makeStreamer, retryDelay, shoreWindow, versionVerdict } from '../src/stream.js';

/* a small made-up country: a lake, a path across it with a bridge, a house, and open grass */
const W = 96, H = 80;
const tileAt = (x, y) => {
  if (x < 0 || y < 0 || x >= W || y >= H) return 1;
  if (x >= 10 && x < 20 && y >= 10 && y < 20) return x === 15 ? 7 : 1;
  if (y === 40) return 2;
  if (x >= 60 && x < 64 && y >= 60 && y < 64) return 4;
  return 0;
};
const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y, s) => (Math.sin(x * 1.7 + s) + Math.cos(y * 2.3 - s) + 2) / 4;
const heights = () => makeHeights({ tileAt, W, H, hash, noise });

/* the rule the blocks must reproduce, worked out the slow way over the whole map */
function wholeMap() {
  const hv = [], near = (x, y) => [[x - 1, y - 1], [x, y - 1], [x - 1, y], [x, y]].map(([a, b]) => tileAt(a, b));
  const flat = [];
  for (let y = -6; y <= H + 6; y++) for (let x = -6; x <= W + 6; x++) if (near(x, y).some((t) => t !== 0 && t !== 6)) flat.push([x, y]);
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
    const t = near(x, y), water = t.includes(1), bridge = t.includes(7), isFlat = t.some((q) => q !== 0 && q !== 6 && q !== 1 && q !== 7);
    let h = 0.06 + (hash(x, y, 11) - 0.5) * 0.1;
    if (water || bridge || isFlat) h = 0.06 + (h - 0.06) * 0.4;
    if (water) h = bridge ? 0.12 : -0.6;
    let d = 99;
    for (const [a, b] of flat) d = Math.min(d, Math.abs(a - x) + Math.abs(b - y));
    if (d > 0) { const s = Math.min(1, d / 5); h += (noise(x / 9, y / 9, 61) * 0.65 + noise(x / 4, y / 4, 62) * 0.35) * 1.9 * s * s; }
    hv[y * (W + 1) + x] = h;
  }
  return hv;
}

test('heights built a block at a time match the whole-map rule, seams included', () => {
  const want = wholeMap(), h = heights();
  for (let y = 0; y <= H; y += 1) for (let x = 0; x <= W; x += 1) assert.ok(Math.abs(h.corner(x, y) - want[y * (W + 1) + x]) < 1e-6, `corner ${x},${y}`);
});

test('heights do not depend on the order blocks are asked for, or on being forgotten', () => {
  const a = heights(), b = heights();
  const points = [[1.3, 1.7], [HB - 0.001, 3], [HB + 0.001, 3], [50.5, 47.9], [95.9, 79.9], [-4, 200]];
  const first = points.map(([x, y]) => a.hW(x, y));
  assert.deepEqual([...points].reverse().map(([x, y]) => b.hW(x, y)).reverse(), first);
  for (let by = 0; by < 6; by++) for (let bx = 0; bx < 7; bx++) a.drop(bx, by);
  assert.equal(a.size(), 0);
  assert.deepEqual(points.map(([x, y]) => a.hW(x, y)), first);
});

test('the height cache stays small', () => {
  const h = makeHeights({ tileAt, W, H, hash, noise, cap: 4 });
  for (let x = 0; x < W; x += HB) h.hW(x + 1, 1);
  assert.equal(h.size(), 4);
});

test('shore distance counts from land and stops at four', () => {
  const d = new Uint8Array(32 * 32), px = new Uint8Array(32 * 32 * 4);
  shoreWindow(tileAt, 0, 0, 32, d, px);
  assert.equal(d[0], 0);
  assert.equal(d[10 * 32 + 10], 1);
  assert.equal(d[14 * 32 + 14], 4);
  assert.equal(px[(14 * 32 + 14) * 4], 252);
});

function rig(slices = 3) {
  let clock = 0;
  const log = { ready: [], drop: [] };
  const s = makeStreamer({
    size: 16, ncx: 20, ncz: 20, hysteresis: 16, now: () => clock,
    make: (cx, cz) => ({ chunk: { cx, cz }, steps: (function* () { for (let i = 1; i < slices; i++) { clock += 1; yield; } clock += 1; })() }),
    ready: (c) => log.ready.push(`${c.cx},${c.cz}`),
    drop: (c) => log.drop.push(`${c.cx},${c.cz}`),
  });
  const all = () => { while (s.pending()) s.work(1000); };
  return { s, log, all };
}

test('chunks are built nearest first, ahead before behind, within the time budget', () => {
  const { s, log } = rig();
  s.plan(168, 168, 30, 1, 0);
  s.work(4);
  assert.equal(log.ready.length, 1); // one chunk of three slices, and a slice of the next
  assert.equal(log.ready[0], '10,10');
  while (s.pending()) s.work(4);
  assert.ok(log.ready.indexOf('11,10') < log.ready.indexOf('9,10'));
  assert.equal(s.nearestMissing(), Infinity);
  for (const c of s.live.values()) assert.ok(chunkDist(c.cx, c.cz, 16, 168, 168) < 30);
});

test('walking to and fro over a boundary does not throw chunks away', () => {
  const { s, log, all } = rig();
  s.plan(160, 160, 30);
  all();
  for (let i = 0; i < 6; i++) { s.plan(i % 2 ? 160 : 172, 160, 30); all(); }
  assert.equal(log.drop.length, 0);
  s.plan(300, 300, 30);
  assert.ok(log.drop.length > 0);
  all();
  for (const c of s.live.values()) assert.ok(chunkDist(c.cx, c.cz, 16, 300, 300) <= 46);
});

test('a rebuild keeps the old chunk up until the new one is ready, and survives a new plan', () => {
  const { s, log, all } = rig();
  s.plan(168, 168, 20);
  all();
  const k = s.key(10, 10), old = s.live.get(k);
  s.rebuild(k);
  s.plan(169, 168, 20);
  assert.equal(s.live.get(k), old);
  assert.equal(s.nearestMissing(), Infinity);
  all();
  assert.notEqual(s.live.get(k), old);
  assert.deepEqual(log.drop, ['10,10']);
});

test('a chunk changed while it is being built starts again', () => {
  const { s, log, all } = rig();
  s.plan(168, 168, 20);
  s.work(0);
  const k = s.key(10, 10);
  assert.ok(s.building(k));
  s.rebuild(k);
  assert.deepEqual(log.drop, ['10,10']);
  all();
  assert.ok(s.live.has(k));
  s.clear();
  assert.equal(s.live.size, 0);
});

test('the grid returns what is near and nothing else', () => {
  const items = [{ x: 1, y: 1 }, { x: 40, y: 1 }, { x: 70, y: 70 }, { x: 33, y: 30 }];
  assert.deepEqual(new Set(makeGrid(items, 32).near(30, 20, 20)), new Set([items[1], items[3]]));
});

test('a client with another world reloads once, then waits; it never reloads for an older server', () => {
  const mine = { hash: 'aaa', version: 2 };
  assert.equal(versionVerdict(mine, { worldHash: 'aaa', worldVersion: 2 }, null), 'ok');
  assert.equal(versionVerdict(mine, { worldHash: 'bbb', worldVersion: 2 }, null), 'reload');
  assert.equal(versionVerdict(mine, { worldHash: 'bbb', worldVersion: 3 }, 'bbb'), 'wait');
  assert.equal(versionVerdict(mine, { worldHash: 'old', worldVersion: 1 }, null), 'wait');
  assert.equal(versionVerdict(mine, {}, null), 'wait');
  assert.deepEqual([0, 1, 2, 3, 4, 9].map(retryDelay), [2, 4, 8, 16, 30, 30]);
});
