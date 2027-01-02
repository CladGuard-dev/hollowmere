// The wiki is written from the game each time the site is built. These fail when it can no longer be written,
// leaves something in the game out, links to a page that is not there, or gives away the final quest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAPE, CAPE_TRIMMED, REAPER_SCYTHE, loadGameData } from '@hollowmere/game-data';
import { writOf } from '@hollowmere/shared';
import { wikiData } from '../scripts/wiki-data.mjs';

const game = loadGameData();
const { articles, unsourced } = wikiData();
const ids = new Set(articles.map((a) => a.id));
const titles = (cat) => new Set(articles.filter((a) => a.cat === cat).map((a) => a.title));

test('every skill, item, creature, quest and settlement has its page', () => {
  for (const s of game.skills) assert.ok(titles('skills').has(s.name), s.name);
  for (const i of game.items) if (i.key !== CAPE && i.key !== CAPE_TRIMMED && i.key !== REAPER_SCYTHE && !writOf(i.key)) assert.ok(titles('items').has(i.name), i.name);
  for (const n of game.npcs) assert.ok(titles('monsters').has(n.name), n.name);
  for (const q of game.deeds) if (q.id !== 'S20' && q.id !== 'S24') assert.ok(titles('quests').has(q.name), q.name);
});

// the Charter is not open yet (config CHARTER), and the wiki is public; take this out when it is
test('nothing public shows the Royal Writs before the Charter opens', () => {
  for (const i of game.items) if (writOf(i.key)) assert.ok(!titles('items').has(i.name), i.name);
});

test('every item says where it comes from', () => {
  assert.deepEqual(unsourced, [], 'add the source of these to scripts/wiki-data.mjs');
});

test('every link in the wiki lands on a page', () => {
  const broken = articles.flatMap((a) => [...(a.summary + a.body + a.box.map((r) => r[1]).join('')).matchAll(/href="#([^"]*)"/g)].filter(([, to]) => !ids.has(to)).map(([, to]) => `${a.id} -> ${to}`));
  assert.deepEqual(broken, []);
});

test('the final quest stays a secret', () => {
  const told = articles.filter((a) => /chronicle|chronicler|sovereign hall|keeper of hollowmere|annis thorne|\bS2[04]\b/i.test(JSON.stringify(a))).map((a) => a.id);
  assert.deepEqual(told, []);
});

test('nothing is left blank or half written', () => {
  assert.doesNotMatch(JSON.stringify(articles), /undefined|\[object|NaN/);
});
