import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeGate, WARN_DISTANCE } from '../src/deepwild-gate.js';

const W = 100, LINE = 50;
const store = (on = false) => ({ get: () => on, set: () => { on = true; } });
/** A straight walk north from y0 to y1. */
const north = (y0, y1) => Array.from({ length: y0 - y1 }, (_, i) => (y0 - 1 - i) * W + 7);

test('a walk over the line is cut on its safe side until Enter', () => {
  const g = makeGate({ deepwildY: LINE, store: store() });
  assert.deepEqual(g.clip(north(56, 40), W, 56, false), { keep: 6 }); // rows 55..50 are safe
  assert.equal(g.clip(north(56, 50), W, 56, false), null);
  g.answer(true, false);
  assert.equal(g.clip(north(56, 40), W, 56, false), null);
  assert.equal(g.near(55, 54, false), false);
});

test('Turn back asks again the next time a walk would cross, but not for merely coming near', () => {
  const g = makeGate({ deepwildY: LINE, store: store() });
  assert.equal(g.near(LINE + WARN_DISTANCE, LINE + WARN_DISTANCE - 1, false), true);
  g.answer(false, false);
  assert.equal(g.near(LINE + 3, LINE + 2, false), false);
  assert.ok(g.clip(north(52, 45), W, 52, false));
});

test('never in the way of someone fighting or already inside', () => {
  const g = makeGate({ deepwildY: LINE, store: store() });
  assert.equal(g.clip(north(52, 45), W, 52, true), null);
  assert.equal(g.near(53, 52, true), false);
  assert.equal(g.clip(north(45, 40), W, 45, false), null);
  g.crossed();
  assert.equal(g.clip(north(52, 45), W, 52, false), null);
});

test('only northward steps near the line warn', () => {
  const g = makeGate({ deepwildY: LINE, store: store() });
  assert.equal(g.near(52, 53, false), false);
  assert.equal(g.near(52, 52, false), false);
  assert.equal(g.near(LINE + 20, LINE + 19, false), false);
});

test('"Don\'t warn me again" is remembered', () => {
  const s = store();
  makeGate({ deepwildY: LINE, store: s }).answer(false, true);
  const next = makeGate({ deepwildY: LINE, store: s });
  assert.equal(next.armed(), false);
  assert.equal(next.clip(north(52, 45), W, 52, false), null);
});

test('with a controller in hand every crossing is asked about, even with the warning silenced, once for each trip', () => {
  let pad = true;
  const g = makeGate({ deepwildY: LINE, store: store(true), strict: () => pad });
  assert.ok(g.clip(north(52, 45), W, 52, false));
  g.answer(true, false);
  assert.equal(g.clip(north(52, 45), W, 52, false), null);
  g.left();
  assert.ok(g.clip(north(52, 45), W, 52, false));
  assert.equal(g.clip(north(52, 45), W, 52, true), null); // never in the way of a fight
  pad = false;
  assert.equal(g.clip(north(52, 45), W, 52, false), null);
});
