import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeFollower, routeOn } from '../src/motion.js';
import { nearestOnScreen, reachAt } from '../src/tap-assist.js';

/* a 10x10 yard with one post at (3,2) */
const post = 2 * 10 + 3;
const open = (x, y) => x >= 0 && y >= 0 && x < 10 && y < 10 && y * 10 + x !== post;
const world = {
  W: 10,
  canStep: (x, y, dx, dy) => open(x + dx, y + dy) && (!(dx && dy) || (open(x + dx, y) && open(x, y + dy))),
  findPath(sx, sy, goal) {
    const queue = [[sx, sy, []]], seen = new Set([sy * 10 + sx]);
    for (const [x, y, path] of queue) {
      if (goal(x, y)) return path;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const n = (y + dy) * 10 + x + dx;
        if (!seen.has(n) && this.canStep(x, y, dx, dy)) seen.add(n), queue.push([x + dx, y + dy, [...path, n]]);
      }
    }
    return null;
  },
};

test('running round a post goes through the tiles, never across it', () => {
  const route = routeOn(world);
  const f = makeFollower(2, 2, 600);
  f.aim(3, 1, route); // the straight line from (2,2) to (3,1) would clip the post's corner
  assert.equal(f.moving, true);
  let overPost = false;
  for (let i = 0; i < 60; i++) {
    f.advance(16);
    if (Math.abs(f.x - 3) < 0.5 && Math.abs(f.y - 2) < 0.5) overPost = true;
  }
  assert.equal(overPost, false);
  assert.deepEqual([f.x, f.y, f.moving], [3, 1, false]);
});

test('steady ticks give a steady pace with no stop between them', () => {
  const f = makeFollower(0, 0, 600), route = routeOn(world);
  const moved = [];
  for (let frame = 0, x = 0; frame < 360; frame++) {
    if (frame % 36 === 0 && x < 9) f.aim(++x, 0, route);
    const before = f.x;
    f.advance(600 / 36);
    if (frame > 108 && frame < 288) moved.push(f.x - before);
  }
  assert.ok(Math.min(...moved) > 0.02, `stalled: ${Math.min(...moved)}`);
  assert.ok(Math.max(...moved) - Math.min(...moved) < 0.004, 'uneven pace');
});

test('a teleport is shown at once, and so is a long way behind', () => {
  const f = makeFollower(1, 1, 600), route = routeOn(world);
  f.aim(16, 8, route);
  assert.deepEqual([f.x, f.y, f.moving], [16, 8, false]);
  for (const x of [13, 10, 7, 4]) f.aim(x, 8, route); // ticks with no frames drawn in between, at a mount's pace
  assert.deepEqual([f.x, f.moving], [4, false]);
});

test('a near miss goes to the closest thing in reach, and nothing further off', () => {
  const a = { points: [[100, 100], [100, 60]] }, b = { points: [null, [130, 100]] };
  assert.equal(nearestOnScreen(112, 100, [a, b], reachAt(true, 10)), a);
  assert.equal(nearestOnScreen(122, 100, [a, b], reachAt(true, 10)), b);
  assert.equal(nearestOnScreen(100, 62, [a, b], reachAt(false, 10)), a);
  assert.equal(nearestOnScreen(200, 200, [a, b], reachAt(true, 10)), null);
  assert.ok(reachAt(true, 21) < reachAt(true, 10));
});
