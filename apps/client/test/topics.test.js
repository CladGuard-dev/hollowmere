import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld } from '../../../packages/world/dist/node.js';
import { loadGameData } from '@hollowmere/game-data';
import { DIRECTIONS, TOWNS, topicsFor } from '../src/topics.js';

const keys = (who, ctx) => topicsFor(who, ctx).map((t) => t.key);

test('topics open as the story goes', () => {
  assert.deepEqual(keys('elder', { chapter: 1 }), ['next', 'village', 'me']);
  assert.deepEqual(keys('elder', { chapter: 3 }), ['next', 'village', 'hearth', 'warden', 'me']);
  assert.deepEqual(keys('elder', { chapter: 3, done: true }), ['next', 'village', 'hearth', 'names', 'me']);
  assert.deepEqual(keys('inn', { chapter: 1, town: 'Wyndle', city: 'Varnholt', way: 'east' }), ['next', 'town', 'road', 'me']);
  assert.ok(keys('inn', { chapter: 2, town: 'Wyndle' }).includes('hearth'));
});

test('every settlement has its own inn talk', () => {
  const names = loadWorld().settlements.map((s) => s.name);
  assert.deepEqual(Object.keys(TOWNS).sort(), [...names].sort());
  assert.equal(new Set(Object.values(TOWNS)).size, names.length);
});

test('nothing said gives away the last quest', () => {
  for (const done of [false, true]) for (const who of ['elder', 'inn']) for (const town of Object.keys(TOWNS))
    for (const t of topicsFor(who, { chapter: 3, done, town, city: 'Aldermere', way: 'north', quests: 60 }))
      assert.doesNotMatch(`${t.title} ${t.answer}`, /chronicl|writing|written/i);
});

test('every step of the story has directions from both of them, in their own words', () => {
  const steps = loadGameData().quests.find((q) => q.key === 'hollowmere_story').steps.map((s) => s.text);
  assert.deepEqual(Object.keys(DIRECTIONS).sort(), [...steps].sort());
  for (const next of steps) for (const who of ['elder', 'inn']) {
    const { answer } = topicsFor(who, { next, reeve: 'Brackenford', captain: 'Aldermere', warden: 'north' })[0];
    assert.ok(!answer.includes(next) && !/[{}]/.test(answer), `${who}: ${next}`);
    assert.ok(answer.length <= 130, `${who}: too long for speech: ${answer}`);
  }
});
