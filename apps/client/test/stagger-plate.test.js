import { test } from 'node:test';
import assert from 'node:assert/strict';
import { staggerBars } from '../src/stagger.js';

const pen = () => { const said = []; return { said, beginPath() {}, roundRect() {}, fill() {}, stroke() {}, strokeText() {}, fillText: (t) => said.push(t) }; };

test('a creature on the locked plate does not have its stagger written twice', () => {
  const m = { poise: { left: 0, max: 10, broken: 5000, at: 0 } };
  const free = pen(), plated = pen();
  staggerBars(free, m, [0, 0], 1000);
  staggerBars(plated, m, [0, 0], 1000, true);
  assert.deepEqual([free.said, plated.said], [['STAGGERED'], []]);
});

test('the blow it is drawing up is still named', () => {
  const og = pen();
  staggerBars(og, { cast: { name: 'Rockfall', from: 0, until: 2000 } }, [0, 0], 1000, true);
  assert.deepEqual(og.said, ['Rockfall']);
});
