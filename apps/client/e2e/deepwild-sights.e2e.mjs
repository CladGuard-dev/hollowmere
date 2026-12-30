// What moves round the Deepwild, seen on a phone-sized screen: the hot ruin's cache and mutated bounty, the
// Sanctum patrol, the rich Gloomstone vein, and Pinning Volley rooting a player. Same needs as deepwild.e2e.mjs.
//   node e2e/deepwild-sights.e2e.mjs           pictures go to E2E_SHOTS (/tmp/sights); ONLY=cache,patrol,vein,root
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { World, spawnMonsters, resourceNodeKey } from '../../../packages/world/dist/node.js';
import { xpForLevel } from '../../../packages/shared/dist/index.js';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8093), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 5393), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2593);
const SHOTS = process.env.E2E_SHOTS ?? '/tmp/sights';
const DATABASE_URL = process.env.COMBAT_DATABASE_URL ?? 'postgres://hollowmere:hollowmere@localhost:5432/hm_combat';
const REDIS_URL = process.env.COMBAT_REDIS_URL ?? 'redis://localhost:6379/8';
mkdirSync(SHOTS, { recursive: true });
const sql = (q) => execFileSync('psql', [DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qAtc', q], { encoding: 'utf8' }).trim();
if (new URL(DATABASE_URL).pathname.startsWith('/hm_combat')) sql('SET client_min_messages=warning; DROP SCHEMA IF EXISTS drizzle CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public;');



const { Hotspots } = await import('../../server/dist/engine/hotspots.js');
const world = new World();
// the places move every twenty minutes: do not start just before they do
const left = 20 * 60_000 - (Date.now() % (20 * 60_000));
if (left < 7 * 60_000) { console.log(`waiting ${Math.ceil(left / 1000)}s for the hot ground to move`); await sleep(left + 2000); }
const hot = new Hotspots({}, { world }, {}, Math.random, () => Date.now());
const ruin = hot.ruin(), walk = hot.ruin(2), vein = hot.vein();
const open = (x, y) => world.passable(x, y);
const beside = (x, y, r = 3) => { for (let d = r; d < 12; d++) for (const [i, j] of [[0, d], [-d, 0], [d, 0], [0, -d], [d, d], [-d, d]]) if (open(x + i, y + j)) return [x + i, y + j]; return [x, y]; };
const rocks = [];
world.data.obj.forEach((o, i) => { if (o && resourceNodeKey(o) === 'gloomstone_rock') { const x = i % world.W, y = (i - x) / world.W; if (Math.max(Math.abs(x - vein.x), Math.abs(y - vein.y)) <= 14) rocks.push([x, y]); } });
const by = rocks.flatMap(([x, y]) => [[0, 1], [1, 0], [-1, 0], [0, -1]].map(([i, j]) => [x + i, y + j, x, y])).find(([x, y]) => open(x, y));
// open ground with nothing that bites, for the two who test the root
const beasts = spawnMonsters(world);
const clear = (x, y) => { for (let j = -3; j <= 3; j++) for (let i = -3; i <= 8; i++) if (world.object(x + i, y + j) || !world.passable(x + i, y + j)) return false; return !beasts.some((m) => Math.max(Math.abs(m.x - x), Math.abs(m.y - y)) < 18); };
let root;
for (let level = 28; level <= 34 && !root; level++) for (let x = 300; x < world.data.W - 300 && !root; x += 7) { const y = world.data.deepwildY - (level - 1) * 10 - 5; if (clear(x, y)) root = [x, y]; }
const START = { cache: beside(ruin.x, ruin.y), patrol: beside(walk.x, walk.y, 5), vein: [by[0], by[1]], root, rooted: [root[0] + 2, root[1]] };
const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const env = { ...process.env, DATABASE_URL, REDIS_URL, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '0.0.0.0', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
const server = spawn('node', ['../server/dist/main.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
const web = spawn('pnpm', ['exec', 'vite', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
// B comes in from another address, or the two would count as one person farming kills
const lan = Object.values(networkInterfaces()).flat().find((n) => n.family === 'IPv4' && !n.internal).address;
const web2 = spawn('pnpm', ['exec', 'vite', '--port', String(WEB_PORT + 1), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://${lan}:${SERVER_PORT}`, no_proxy: '*' }, stdio: 'ignore', detached: true });
const cleanup = () => { server.kill(); try { process.kill(-web.pid); process.kill(-web2.pid); } catch {} smtp.close(); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cleanup(); process.exit(1); });
const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
const token = async (to) => { const mail = () => inbox.filter((m) => m.to === to).at(-1); for (let i = 0; i < 100 && !mail(); i++) await sleep(200); if (!mail()) throw new Error(`no verification email reached ${to}`); const b = mail().body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))); return b.match(/token=([A-Za-z0-9_-]{20,})/)[1]; };



let failed = false;
const check = (ok, what) => { if (!ok) failed = true; console.log(ok ? '✓' : '✗', what); return ok; };
const only = (process.env.ONLY ?? 'cache,patrol,vein,root').split(',');
let browser;
try {
  for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok && (await fetch(`http://localhost:${WEB_PORT}/play.html`)).ok && (await fetch(`http://localhost:${WEB_PORT + 1}/play.html`)).ok) break; } catch {} await sleep(200); }
  const id = Date.now().toString(36).slice(-4);
  const users = {};
  for (const [who, n] of [['cache', 'Cass'], ['patrol', 'Pim'], ['vein', 'Vera'], ['root', 'Ash'], ['rooted', 'Bree']]) {
    const u = users[who] = { name: `${n}${id}`, email: `${n.toLowerCase()}${id}@example.com`, password: 'correct horse battery' };
    const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
    if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
    await api('/auth/verify-email', { token: await token(u.email) });
    sql("delete from character_deeds where deed = 'E00'");
    const ch = Number(sql(`select id from characters where name='${u.name}'`));
    sql(`insert into renown_gate_passes(account_id) select account_id from characters where id=${ch} on conflict do nothing`);
    sql(`update characters set x=${START[who][0]}, y=${START[who][1]}, hitpoints=99 where id=${ch}`);
    for (const skill of ['attack', 'strength', 'defence', 'hitpoints', 'ranged', 'mining']) sql(`insert into character_skills(character_id,skill,xp) values (${ch},'${skill}',${xpForLevel(who === 'rooted' && skill === 'defence' ? 1 : 99)}) on conflict (character_id,skill) do update set xp=excluded.xp`);
    sql(`delete from item_slots where character_id=${ch}`);
    const inv = who === 'vein' ? ['gloomstone_pickaxe', 'tallow_lantern'] : who === 'root' ? [] : ['pike', 'pike'];
    const worn = who === 'root' ? [[0, 'gale_string_longbow', 1]] : who === 'vein' ? [] : [[2, 'leather_reinforced_body', 1], [3, 'leather_heavy_chaps', 1]];
    const rows = [...inv.map((k, i) => `(${ch},'inventory',${i},'${k}',1)`), ...(who === 'root' ? [`(${ch},'inventory',0,'tin_arrows',500)`] : []), ...worn.map(([s, k, q]) => `(${ch},'equipment',${s},'${k}',${q})`)];
    if (rows.length) sql(`insert into item_slots(character_id,container,slot,item_key,qty) values ${rows.join(',')}`);
  }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--ignore-gpu-blocklist'] });
  const enter = async (who, port = WEB_PORT) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    page.setDefaultTimeout(120_000);
    page.setDefaultNavigationTimeout(600_000);
    page.on('pageerror', (e) => check(false, `page error (${who}): ${e.message}`));
    await page.addInitScript(() => { localStorage.setItem('hm_quality', 'low'); const real = Date.now.bind(Date); const off = 0.5 * 2_400_000 - (real() % 2_400_000); Date.now = () => real() + off;
      // a root lasts less than a slow software picture takes: the test can stop the clock on it
      const now = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window);
      window.__hold = null; performance.now = () => window.__hold ?? now(); window.requestAnimationFrame = (cb) => raf(() => cb(performance.now())); });
    await page.goto(`http://localhost:${port}/play.html`, { waitUntil: 'domcontentloaded' });
    await page.fill('#le', users[who].email);
    await page.fill('#lp', users[who].password);
    await page.click('#do-login');
    await page.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { polling: 200 });
    await sleep(3000);
    for (const sel of ['#dw-enter', '#intro button', '#dlg.open button']) if (await page.locator(sel).first().isVisible().catch(() => false)) await page.locator(sel).first().click();
    return page;
  };
  const shot = (page, name) => page.screenshot({ path: `${SHOTS}/${name}.png` });
  const look = (page) => page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(17));

  if (only.includes('cache')) {
    const page = await enter('cache');
    await look(page);
    await sleep(5000);
    check(await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.mons().some((m) => /mutant|champion/.test(m.k) || m.srv)), 'creatures at the hot ruin');
    await shot(page, 'cache_1');
    await sleep(2500);
    await shot(page, 'cache_2');
    await page.context().close();
  }
  if (only.includes('patrol')) {
    const page = await enter('patrol');
    await look(page);
    // the patrol walks its ring: wait until it is close by
    const near = await page.waitForFunction(() => { const D = globalThis.HOLLOWMERE_DEBUG, [x, y] = D.pos(); return D.mons().some((m) => /zealot/.test(m.k) && !m.dead && Math.max(Math.abs(m.x - x), Math.abs(m.y - y)) <= 5); }, null, { timeout: 100_000 }).then(() => true, () => false);
    check(near, 'the Sanctum patrol walks past');
    await shot(page, 'patrol_1');
    await sleep(2500);
    await shot(page, 'patrol_2');
    await page.context().close();
  }
  if (only.includes('vein')) {
    const page = await enter('vein');
    await look(page);
    await sleep(4000);
    await shot(page, 'vein_1');
    await page.evaluate(([x, y, w]) => globalThis.HOLLOWMERE_DEBUG.use(y * w + x), [by[2], by[3], world.W]);
    await sleep(9000);
    await shot(page, 'vein_2');
    await page.context().close();
  }
  if (only.includes('root')) {
    const b = await enter('rooted', WEB_PORT + 1), a = await enter('root');
    const bid = await a.evaluate((n) => globalThis.HOLLOWMERE_DEBUG.remotes().find((r) => r.name === n).id, users.rooted.name);
    const hold = (page) => page.waitForFunction(() => { if (!globalThis.HOLLOWMERE_DEBUG.snares().some((s) => s.kind === 'root')) return false; window.__hold ??= performance.now(); return true; }, null, { polling: 30, timeout: 9_000 }).then(() => true, () => false);
    let rooted = false;
    for (let i = 0; i < 2 && !rooted; i++) {
      const held = [hold(a), hold(b)];
      await a.evaluate((t) => { globalThis.HOLLOWMERE_NET.special(); globalThis.HOLLOWMERE_NET.attack(t); }, bid);
      rooted = (await Promise.all(held)).every(Boolean);
    }
    check(rooted, 'Pinning Volley roots the other player, and both see it');
    await shot(a, 'root_archer');
    await shot(b, 'root_pinned');
  }
} catch (e) {
  failed = true;
  console.error(e);
} finally {
  await browser?.close();
  cleanup();
}
process.exit(failed ? 1 : 0);
