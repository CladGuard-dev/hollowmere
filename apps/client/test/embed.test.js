import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EMBED_ORIGINS } from '../../../netlify/embed-origins.js';
import framePlay, { CSP, config } from '../../../netlify/edge-functions/frame-play.js';

const toml = readFileSync(new URL('../../../netlify.toml', import.meta.url), 'utf8');
const sitePolicy = toml.match(/Content-Security-Policy = "([^"]+)"/)[1];
const without = (csp) => csp.split(';').map((d) => d.trim()).filter((d) => !d.startsWith('frame-ancestors'));

test('the framed page keeps the rest of the site policy', () => {
  assert.deepEqual(without(CSP), without(sitePolicy));
  assert.match(sitePolicy, /frame-ancestors 'self';/);
  assert.match(toml, /X-Frame-Options = "SAMEORIGIN"/);
});

test('only /play is opened, and only to the listed origins', async () => {
  assert.deepEqual(config.path, ['/play', '/play/', '/play.html']);
  assert.equal(config.onError, 'bypass');
  for (const o of EMBED_ORIGINS) assert.match(o, /^https:\/\/(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)+$/);
  const next = async () => new Response('game', { headers: { 'X-Frame-Options': 'SAMEORIGIN', 'Content-Security-Policy': sitePolicy, 'Content-Type': 'text/html' } });
  const r = await framePlay(new Request('https://wyrdmere.co.uk/play'), { next });
  assert.equal(r.headers.get('x-frame-options'), null);
  assert.ok(r.headers.get('content-security-policy').includes(`frame-ancestors 'self' ${EMBED_ORIGINS.join(' ')};`));
  assert.equal(r.headers.get('content-type'), 'text/html');
  assert.equal(await r.text(), 'game');
});
