import test from 'node:test';
import assert from 'node:assert/strict';
import { bestFood, bestOf, categoryOf, isRisky, nextWeapon } from '../src/input/satchel.ts';

const w = (weaponType, level, extra = {}) => ({ equip: { slot: 'weapon', weaponType, style: weaponType === 'staff' ? 'magic' : /bow|knife|dart/.test(weaponType) ? 'ranged' : 'melee', requires: [{ skill: 'attack', level }], ...extra } });
const DEFS = {
  whip: w('whip', 60), sword: w('longsword', 70), dagger: w('dagger', 1), staff: w('staff', 30), bow: w('longbow', 20),
  shield: { equip: { slot: 'offhand', style: 'melee', requires: [{ skill: 'defence', level: 20 }] } },
  lamp: { equip: { slot: 'offhand', style: 'magic', requires: [] } },
  minnow: { heal: 3 }, palefin: { heal: 23 }, brew: { potion: { effect: 'strength', amount: 3 } },
  arrows: { ammo: { kind: 'arrow' } }, spoil_key: {}, true_fire_vial: {}, soul_wick: {}, ore: { value: 9000 }, coins: { value: 1 },
};
const pack = (...ids) => ids.map((id) => (id ? { id, n: 1 } : null));
const def = (id) => DEFS[id], level = () => 65;

test('each thing in the pack falls under one satchel heading', () => {
  const got = Object.fromEntries(['whip', 'palefin', 'brew', 'soul_wick', 'true_fire_vial', 'arrows', 'spoil_key', 'ore'].map((id) => [id, categoryOf(id, DEFS[id])]));
  assert.deepEqual(got, { whip: 'gear', palefin: 'use', brew: 'use', soul_wick: 'use', true_fire_vial: 'use', arrows: 'ammo', spoil_key: 'keys', ore: 'rest' });
});
test('food heals the most without waste, and the smallest that fills you when little is needed', () => {
  assert.equal(bestFood(pack('minnow', 'palefin'), def, 40), 1);
  assert.equal(bestFood(pack('minnow', 'palefin'), def, 2), 0);
  assert.equal(bestFood(pack('brew', null), def, 40), -1);
});
test('the pad reaches for the best weapon of a kind that can be wielded', () => {
  const inv = pack('dagger', 'sword', 'whip', 'staff', 'bow', 'lamp', 'shield');
  assert.equal(bestOf('melee', inv, def, level), 2); // a whip is taken first; the sword needs 70
  assert.equal(bestOf('ranged', inv, def, level), 4);
  assert.equal(bestOf('magic', inv, def, level), 3);
  assert.equal(bestOf('shield', inv, def, level), 6); // not the lamp
  assert.equal(bestOf('shield', pack('sword'), def, level), -1);
});
test('the shoulder buttons step through the weapons carried, in pack order, both ways', () => {
  const inv = pack('dagger', 'ore', 'whip', 'sword', 'bow');
  assert.equal(nextWeapon(inv, def, level, 1), 0);
  assert.equal(nextWeapon(inv, def, level, 1, 0), 2);
  assert.equal(nextWeapon(inv, def, level, 1, 4), 0);
  assert.equal(nextWeapon(inv, def, level, -1, 0), 4);
  assert.equal(nextWeapon(pack('ore'), def, level, 1), -1);
});
test('dropping something dear, or anything while marked, has to be held', () => {
  assert.equal(isRisky(4999, 1, 'NONE', false), false);
  assert.equal(isRisky(50, 100, 'NONE', false), true);
  assert.equal(isRisky(1, 1, 'SKULLED', false), true);
  assert.equal(isRisky(1, 1, 'NONE', true), true);
});
