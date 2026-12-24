import test from 'node:test';
import assert from 'node:assert/strict';
import { waitForServer } from '../scripts/wait-for-server.mjs';

const quiet = { every: 1, log: () => {} };

test('the website waits until the server has the change', async () => {
  const versions = ['old', null, 'new'];
  const fetchJson = async () => ({ version: versions.shift() });
  assert.equal(await waitForServer({ need: 'new', url: 'x', has: (have, need) => have === need, fetchJson, limit: 5_000, ...quiet }), true);
  assert.equal(versions.length, 0);
});

test('and gives up if the server never gets it', async () => {
  assert.equal(await waitForServer({ need: 'new', url: 'x', has: () => false, fetchJson: async () => { throw new Error('down'); }, limit: 20, ...quiet }), false);
});
