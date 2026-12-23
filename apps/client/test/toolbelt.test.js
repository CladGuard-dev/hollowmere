import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LOOT_FILTER, LOOT_RULES_MAX } from '@hollowmere/shared';
import { classify, ruleCount, tidy } from '../src/loot-filter.js';
import { barByDefault, benchItem, bestLogs, recipeSuits } from '../src/belt-ui.js';

const thing = (o) => ({ key: 'ash_logs', value: 4, qty: 1, quest: false, untradeable: false, kept: false, prized: false, ...o });
const filter = (o) => ({ ...DEFAULT_LOOT_FILTER, ...o });

test('the value floor counts the whole stack, and never hides your own, quest or listed things', () => {
  const f = filter({ minValue: 10 });
  assert.equal(classify(f, thing()).hidden, true);
  assert.equal(classify(f, thing({ qty: 3 })).hidden, false);
  for (const keep of [{ kept: true }, { quest: true }, { untradeable: true }]) assert.equal(classify(f, thing(keep)).hidden, false);
  assert.equal(classify(filter({ minValue: 10, show: ['ash_logs'] }), thing()).hidden, false);
});

test('a name on the hide list goes whatever it is worth, except what is never hidden', () => {
  const f = filter({ hide: ['ash_logs'] });
  assert.equal(classify(f, thing({ value: 9999 })).hidden, true);
  assert.equal(classify(f, thing({ kept: true })).hidden, false);
  assert.equal(classify(f, thing({ quest: true })).hidden, false);
});

test('rare is by stack value or by kind, and a heap of coins is only rare by value', () => {
  assert.equal(classify(filter(), thing({ value: 500 })).rare, true);
  assert.equal(classify(filter(), thing({ value: 499 })).rare, false);
  assert.equal(classify(filter(), thing({ prized: true })).rare, true);
  assert.equal(classify(filter(), thing({ key: 'coins', value: 1, qty: 200, prized: true })).rare, false);
  assert.equal(classify(filter(), thing({ key: 'coins', value: 1, qty: 800 })).rare, true);
});

test('a broken or oversized stored filter is made whole', () => {
  assert.deepEqual(tidy(null), DEFAULT_LOOT_FILTER);
  const t = tidy({ minValue: -5, rareValue: 'x', hide: ['ok_key', 'ok_key', '<b>', 7, ...Array.from({ length: 40 }, (_, i) => `k${i}`)], highlight: 'yes' });
  assert.equal(t.minValue, 0);
  assert.equal(t.rareValue, DEFAULT_LOOT_FILTER.rareValue);
  assert.equal(t.hide.length, LOOT_RULES_MAX);
  assert.equal(t.hide.filter((k) => k === 'ok_key').length, 1);
  assert.ok(!t.hide.includes('<b>'));
  assert.equal(t.highlight, true);
  assert.equal(ruleCount(tidy({ minValue: 3, hide: ['a'], show: ['b'], sound: false })), 4);
});

test('the quick bar starts hidden on small phones only', () => {
  assert.equal(barByDefault(360, 640), false);
  assert.equal(barByDefault(412, 915), false);
  assert.equal(barByDefault(1280, 720), true);
});

const recipe = (key, tool, input, level = 1) => ({ key, station: 'pack', tool, skill: 'crafting', level, inputs: [{ item: input, qty: 1 }] });
const RECIPES = [recipe('coif', 'needle', 'leather_hide'), recipe('hood', 'needle', 'linen_cloth'), recipe('better', 'needle', 'wyvern_hide', 40)];

test('the awl takes hide and the shears take cloth', () => {
  assert.equal(recipeSuits('awl', RECIPES[0]), true);
  assert.equal(recipeSuits('awl', RECIPES[1]), false);
  assert.equal(recipeSuits('shears', RECIPES[1]), true);
  const inv = [{ id: 'linen_cloth', n: 1 }, { id: 'wyvern_hide', n: 1 }, { id: 'leather_hide', n: 1 }];
  assert.equal(benchItem('awl', RECIPES, inv, () => 1), 'leather_hide');
  assert.equal(benchItem('shears', RECIPES, inv, () => 1), 'linen_cloth');
  assert.equal(benchItem('awl', RECIPES, [], () => 1), null);
});

test('the tinderbox takes the best logs you can light', () => {
  const need = { pine: 1, ash: 15, oak: 30 };
  const inv = [{ id: 'pine' }, { id: 'oak' }, null, { id: 'ash' }, { id: 'fish' }];
  assert.equal(bestLogs(inv, (k) => need[k] ?? null, 20), 3);
  assert.equal(bestLogs(inv, (k) => need[k] ?? null, 99), 1);
  assert.equal(bestLogs([{ id: 'fish' }], () => null, 99), -1);
});
