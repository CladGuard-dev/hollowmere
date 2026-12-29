import test from 'node:test';
import assert from 'node:assert/strict';
import { TILE, World, wardName } from '@hollowmere/world';
import { sentryPosts } from '../src/sentry-posts.js';

const world = new World();
const posts = sentryPosts(world);

test('every warded place has sentries on its roads', () => {
  assert.deepEqual([...new Set(posts.map((p) => p.zone))].sort(), ['Deepwild', 'Mossbank', 'Stonereach']);
});

test('they stand outside the border, on the verge, never on the road or on top of anything', () => {
  for (const p of posts) {
    assert.equal(wardName(world.data, p.x, p.y), null, `${p.x},${p.y}`);
    assert.ok(world.passable(p.x, p.y) && !world.object(p.x, p.y), `${p.x},${p.y}`);
    assert.ok(![TILE.PATH, TILE.ROAD, TILE.PAVING, TILE.BRIDGE].includes(world.tile(p.x, p.y)), `${p.x},${p.y}`);
  }
});
