// "Always matching": the game shows the admin page itself, and nothing staff can do is missing from that page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const page = read('../src/site/admin.ts'), html = read('../admin.html'), game = read('../src/game.js');
const screens = page + read('../src/staff-reports.js');
const tools = [...read('../src/site/admin-tools.ts').matchAll(/\{ id: '(\w+)', label: ("[^"]*"|'[^']*'), role: '(\w+)', at: '(\w+)' \}/g)]
  .map(([, id, label, role, at]) => ({ id, label: label.slice(1, -1), role, at }));

/** Server calls no screen makes, each for a reason. */
const NO_SCREEN = {
  '/admin/accounts': 'the older search; the page uses /admin/players',
  '/admin/grant': 'the older give-to-anyone call; the page uses /admin/give',
  '/admin/take': 'the older take-by-name call; the page takes from one slot with /admin/stores/take',
};

test('every tool in the list has a way in and a screen', () => {
  assert.ok(tools.length >= 10);
  for (const t of tools) {
    if (t.at === 'tab') assert.match(html, new RegExp(`href="#${t.id}"`), `no tab for ${t.id}`);
    if (t.at === 'more') assert.ok(page.includes(`'#${t.id}')`), `no card under More for ${t.id}`);
    if (t.at !== 'tab') assert.ok(page.includes(`=== '${t.id}'`), `no screen for ${t.id}`);
  }
  assert.ok(page.includes("toolsFor(role, 'player')"), 'the player screen lists its tools');
});

test('every staff action the server offers is on the page', () => {
  const dir = new URL('../../server/src/', import.meta.url);
  const routes = readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.ts'))
    .flatMap((f) => [...readFileSync(new URL(f, dir), 'utf8').matchAll(/\.(?:get|post|put|patch|delete)(?:<[^>]*>)?\(\s*['`](\/admin\/[^'`]*)/g)].map((m) => m[1]));
  assert.ok(routes.length > 30);
  const asked = screens.replace(/\$\{[^}]*\}/g, ':id');
  for (const route of new Set(routes)) {
    if (NO_SCREEN[route]) continue;
    const call = new RegExp(`['\`]${route.replace(/:\w+/g, ':id')}(?![\\w/])`);
    assert.match(asked, call, `nothing on the admin page calls ${route}`);
  }
});

test('the game has no staff screens of its own: it shows the admin page', () => {
  assert.match(game, /makeAdminFrame\(/);
  assert.match(read('../src/admin-frame.js'), /\/admin\.html/);
  const calls = [...game.matchAll(/['`](\/admin\/[^'`]*)/g)].map((m) => m[1]);
  assert.deepEqual(calls.filter((c) => c !== '/admin/reports/count'), []);
});
