import './three-stub.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GD } from '../src/gear-art.js';
import { makeStoryGoal } from '../src/story-goal.js';

const steps = GD.quests.find((q) => q.key === 'hollowmere_story').steps;
const step = (text) => steps.find((s) => s.text === text);

function goal(text, { levels = {}, pack = {}, bank = {}, tools = ['rod', 'net'] } = {}) {
  return makeStoryGoal({
    GD, level: (k) => levels[k] ?? 1, skillName: (k) => k[0].toUpperCase() + k.slice(1),
    carried: (k) => pack[k] ?? 0, banked: (k) => bank[k] ?? 0, hasTool: (t) => tools.includes(t),
    npc: (k) => ['npc', k], thing: (...t) => ['thing', ...t], node: (k) => ['node', k], spawn: (k) => ['spawn', k],
    deepwild: (k) => k === 'stone_warden', placeName: () => 'Hollowmere',
  })(step(text));
}

const pike = 'Bring Elder Mabry 3 cooked pike';
test('a new angler is sent to the minnows first, and told which levels pike take', () => {
  assert.deepEqual(goal(pike), { at: ['node', 'minnow_shoal'], hint: 'Needs Fishing 12 (you 1): train at the minnow shoal; Cooking 12 too' });
});
test('then to the rod seller, the pike pool, the fire and the elder', () => {
  const levels = { fishing: 12, cooking: 12 };
  assert.deepEqual(goal(pike, { levels, tools: [] }).at, ['npc', 'trader']);
  assert.deepEqual(goal(pike, { levels }).at, ['node', 'pike_pool']);
  assert.deepEqual(goal(pike, { levels, pack: { raw_pike: 3 } }).at, ['thing', 'fire', 'range']);
  assert.deepEqual(goal(pike, { levels, pack: { pike: 3 } }).at, ['npc', 'elder']);
  assert.deepEqual(goal(pike, { levels, bank: { pike: 3 } }).at, ['thing', 'chest']);
});
test('pelts point at the creature that drops them', () => {
  assert.deepEqual(goal('Collect 4 thornwolf pelts'), { at: ['spawn', 'thornwolf'], hint: 'Dropped by the thornwolf (level 12)' });
});
test('the Stone Warden comes with a warning about the Deepwild', () => {
  const g = goal('Defeat the Stone Warden');
  assert.deepEqual(g.at, ['spawn', 'stone_warden']);
  assert.match(g.hint, /level 38.*Deepwild/);
});
test('every story step that asks for something has somewhere to point', () => {
  // a fire is lit from the pack, wherever one stands
  for (const s of steps.filter((x) => x.check.stat !== 'fires')) assert.ok(goal(s.text).at, s.text);
});
