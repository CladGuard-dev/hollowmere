import test from 'node:test';
import assert from 'node:assert/strict';
import { makeVoices } from '../src/voices.js';

const fill = (voices, n, near, stopped = []) => Array.from({ length: n }, (_, i) => voices.claim(near, 0.1, 0, () => stopped.push(i)));

test('six work sounds at most; one no nearer than those playing is left out', () => {
  const v = makeVoices();
  assert.ok(fill(v, 6, 0.3).every(Boolean));
  assert.equal(v.claim(0.3, 0.1, 0.1), false);
  assert.equal(v.count(0.1), 6);
});

test('a nearer one takes the place of the farthest', () => {
  const v = makeVoices(), stopped = [];
  fill(v, 5, 0.3, stopped);
  v.claim(0.1, 0.1, 0, () => stopped.push('far'));
  assert.equal(v.claim(0.4, 0.1, 0.1), true);
  assert.deepEqual(stopped, ['far']);
  assert.equal(v.count(0.1), 6);
});

test('your own is always heard, and does not push out your others', () => {
  const v = makeVoices();
  fill(v, 6, 1);
  assert.equal(v.claim(1, 0.1, 0.1), true);
});

test('places come free again after a beat, or when a long sound ends', () => {
  const v = makeVoices();
  fill(v, 5, 0.3);
  v.claim(0.3, 1.4, 0);
  assert.equal(v.count(0.61), 1);
  assert.equal(v.count(1.41), 0);
});

test('a sound set for later takes its place only when it is due', () => {
  const v = makeVoices();
  for (let i = 0; i < 6; i++) v.claim(0.3, 0.1, 2);
  assert.equal(v.claim(0.3, 0.1, 0), true);
  assert.equal(v.claim(0.3, 0.1, 2.1), false);
});
