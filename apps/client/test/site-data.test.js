// The map and the guide show committed copies of the game's facts. These fail when the game has moved on
// and the copies have not: run `node scripts/site-data.mjs` (and e2e/site-icons.mjs for a new picture).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { loadGameData } from '@hollowmere/game-data';
import { loadWorld } from '@hollowmere/world';
import { GUIDE, MAP_JSON, guideBlocks, guideHtml, mapJson } from '../scripts/site-data.mjs';

const stale = 'out of date: run node scripts/site-data.mjs in apps/client';

test('the places, training spots and monsters on the map are the world as it is now', () => {
  const committed = readFileSync(MAP_JSON, 'utf8');
  assert.ok(committed === mapJson(), `src/site/map-data.json is ${stale}`);
  const names = JSON.parse(committed).places.map((p) => p.name).sort();
  assert.deepEqual(names, loadWorld().settlements.map((s) => s.name).sort());
});

test('the facts and lists in the new player guide are the game as it is now', () => {
  const html = readFileSync(GUIDE, 'utf8');
  assert.ok(html === guideHtml(html), `guide.html is ${stale}`);
});

test('every item picture the guide asks for is there', () => {
  const missing = guideBlocks().icons.filter((k) => !existsSync(new URL(`../public/site/items/${k}.webp`, import.meta.url)));
  assert.deepEqual(missing, []);
});

test('the home page counts the skills the game has', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const counts = [...html.matchAll(/(\d+) skills/g)].map((m) => +m[1]);
  assert.ok(counts.length, 'index.html no longer says how many skills there are');
  assert.deepEqual(counts, counts.map(() => loadGameData().skills.length));
});
