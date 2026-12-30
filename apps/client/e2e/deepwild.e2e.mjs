// Two-player Deepwild fight on phone-sized screens: ring and marks, a broken teleport, a death and a Spoil Key.
// Same needs as combat.e2e.mjs (PostgreSQL, Redis, psql, Chromium; build first). Pictures go to E2E_SHOTS.
//   node e2e/deepwild.e2e.mjs
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { World, spawnMonsters } from '../../../packages/world/dist/node.js';
import { xpForLevel } from '../../../packages/shared/dist/index.js';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8093), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 5393), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2593);
const SHOTS = process.env.E2E_SHOTS ?? '/tmp/deepwild';
const DATABASE_URL = process.env.COMBAT_DATABASE_URL ?? 'postgres://hollowmere:hollowmere@localhost:5432/hm_combat';
const REDIS_URL = process.env.COMBAT_REDIS_URL ?? 'redis://localhost:6379/8';
mkdirSync(SHOTS, { recursive: true });
const sql = (q) => execFileSync('psql', [DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qAtc', q], { encoding: 'utf8' }).trim();
if (new URL(DATABASE_URL).pathname.startsWith('/hm_combat')) sql('SET client_min_messages=warning; DROP SCHEMA IF EXISTS drizzle CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public;');


// open ground in Gloomwood with nothing that bites close by
const world = new World();
const spawns = spawnMonsters(world);
const clear = (x, y) => { for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) if (world.object(x + i, y + j) || ![0, 2, 8, 10].includes(world.tile(x + i, y + j))) return false; return !spawns.some((m) => Math.max(Math.abs(m.x - x), Math.abs(m.y - y)) < 16); };
let spot;
for (let level = 28; level <= 34 && !spot; level++) for (let x = 300; x < world.data.W - 300 && !spot; x += 7) { const y = world.data.deepwildY - (level - 1) * 10 - 5; if (clear(x, y)) spot = [x, y]; }
if (!spot) throw new Error('no open ground');
const START = { A: spot, B: [spot[0] + 1, spot[1]] };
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
let browser;
const pages = {};
try {
  for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok && (await fetch(`http://localhost:${WEB_PORT}/play.html`)).ok && (await fetch(`http://localhost:${WEB_PORT + 1}/play.html`)).ok) break; } catch {} await sleep(200); }
  const id = Date.now().toString(36).slice(-5);
  const users = {};
  for (const [who, n] of [['A', 'Ash'], ['B', 'Bree']]) {
    const u = users[who] = { name: `${n}${id}`, email: `${n.toLowerCase()}${id}@example.com`, password: 'correct horse battery' };
    const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
    if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
    await api('/auth/verify-email', { token: await token(u.email) });
    sql("delete from character_deeds where deed = 'E00'");
    const ch = Number(sql(`select id from characters where name='${u.name}'`));
    sql(`insert into renown_gate_passes(account_id) select account_id from characters where id=${ch} on conflict do nothing`);
    sql(`update characters set x=${START[who][0]}, y=${START[who][1]}, hitpoints=${who === 'A' ? 99 : 80} where id=${ch}`);
    for (const skill of ['attack', 'strength', 'defence', 'hitpoints']) sql(`insert into character_skills(character_id,skill,xp) values (${ch},'${skill}',${xpForLevel(who === 'B' && skill === 'defence' ? 1 : 99)}) on conflict (character_id,skill) do update set xp=excluded.xp`);
    sql(`delete from item_slots where character_id=${ch}`);
    const inv = who === 'A' ? ['gallows_ward', 'pike'] : ['hearthstone', 'pike', 'pike', 'tin_mace', 'tin_arrows', 'tin_bolts'];
    const worn = who === 'A' ? [[0, 'bonespine_whip']] : [[2, 'leather_reinforced_body'], [3, 'leather_heavy_chaps'], [5, 'leather_heavy_boots']];
    sql(`insert into item_slots(character_id,container,slot,item_key,qty) values ${[...inv.map((k, i) => `(${ch},'inventory',${i},'${k}',1)`), ...worn.map(([s, k]) => `(${ch},'equipment',${s},'${k}',1)`)].join(',')}`);
    u.ch = ch;
  }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--ignore-gpu-blocklist'] });
  for (const who of ['A', 'B']) {
    const context = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = pages[who] = await context.newPage();
    page.setDefaultTimeout(400_000);
    page.setDefaultNavigationTimeout(600_000);
    page.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
    page.on('pageerror', (e) => check(false, `page error (${who}): ${e.message}`));
    await page.addInitScript(() => { localStorage.setItem('hm_quality', 'low'); const real = Date.now.bind(Date); const off = 0.5 * 2_400_000 - (real() % 2_400_000); Date.now = () => real() + off; });
    await page.goto(`http://localhost:${who === 'A' ? WEB_PORT : WEB_PORT + 1}/play.html`, { waitUntil: 'domcontentloaded' });
    await page.fill('#le', users[who].email);
    await page.fill('#lp', users[who].password);
    await page.click('#do-login');
    await page.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { polling: 200 });
    await sleep(3000);
    for (const sel of ['#dw-enter', '#intro button']) if (await page.locator(sel).first().isVisible().catch(() => false)) { await page.screenshot({ path: `${SHOTS}/0_${sel.slice(1).split(' ')[0]}_${who}.png` }); await page.locator(sel).first().click(); }
    await sleep(1500);
    const x = page.locator('#dlg.open button').first();
    if (await x.isVisible().catch(() => false)) await x.click();
  }
  const { A: a, B: b } = pages;
  await a.waitForFunction((n) => globalThis.HOLLOWMERE_DEBUG.remotes().some((r) => r.name === n), users.B.name, { polling: 200 });
  const bid = await a.evaluate((n) => globalThis.HOLLOWMERE_DEBUG.remotes().find((r) => r.name === n).id, users.B.name);
  const shot = (who, name) => pages[who].screenshot({ path: `${SHOTS}/${name}_${who}.png` });
  await sleep(4000);
  await shot('A', '1_ring'); await shot('B', '1_ring');

  // Spine Lash on the first blow that lands: tried again while there is energy, since a blow can miss
  for (let i = 0; i < 2; i++) {
    await a.evaluate((t) => { globalThis.HOLLOWMERE_NET.special(); globalThis.HOLLOWMERE_NET.attack(t); }, bid);
    if (await a.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.snares().some((s) => s.kind === 'slow'), null, { polling: 50, timeout: 8_000 }).then(() => true, () => false)) break;
  }
  check(await a.evaluate(() => globalThis.HOLLOWMERE_DEBUG.snares().some((s) => s.kind === 'slow')), 'Spine Lash slows B, and A sees it');
  await Promise.all([shot('A', '2_slow'), shot('B', '2_slow')]);
  // hold off and let B eat: slow pictures would otherwise be the death of them
  await a.evaluate(() => { const [x, y] = globalThis.HOLLOWMERE_DEBUG.pos(); globalThis.HOLLOWMERE_NET.move(x, y, false); });
  for (let i = 0; i < 2; i++) { await b.evaluate(() => globalThis.HOLLOWMERE_NET.item(globalThis.HOLLOWMERE_DEBUG.slot('pike'), 'eat')); await sleep(2500); }
  // already under the whip when they draw the spell (a miss does not break it, so one swing would be a coin toss)
  await a.evaluate((t) => globalThis.HOLLOWMERE_NET.attack(t), bid);
  await sleep(1500);
  await b.evaluate(() => globalThis.HOLLOWMERE_NET.item(globalThis.HOLLOWMERE_DEBUG.slot('hearthstone'), 'eat'));
  await shot('B', '2_teleport');
  await sleep(5000);
  // the stone cannot be traded, so it is still theirs if they fell: gone only if the spell got through
  check(await b.evaluate(() => globalThis.HOLLOWMERE_DEBUG.slot('hearthstone') >= 0), 'the blows broke the teleport: the stone is unspent');
  await shot('A', '3_fight'); await shot('B', '3_fight');
  await a.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.slot('spoil_key') >= 0 || globalThis.HOLLOWMERE_DEBUG.inv().some((s) => s.startsWith('spoil_key')), null, { polling: 500, timeout: 200_000 });
  check(true, 'B fell and A holds a Spoil Key');
  await sleep(3000);
  await shot('A', '4_key'); await shot('B', '4_fallen');
  check(sql('select count(*) from loot_keys') === '1', 'one key on record');
  check(sql(`select count(*) from item_slots where character_id=${users.B.ch} and item_key in ('tin_mace','leather_reinforced_body','pike','tin_arrows','tin_bolts','leather_heavy_chaps','leather_heavy_boots')`) === '3', 'B kept three things');
  // the pack, as a player sees it
  await a.locator('button[data-t="pack"]').click();
  await sleep(1500);
  await shot('A', '5_pack');
  // the bar and the warning go by too fast (or only on the way in) to catch in a slow software picture: hold them up
  await a.evaluate(() => { const c = document.querySelector('#dwchan'); c.style.setProperty('--s', '600s'); c.classList.add('on'); });
  await sleep(500);
  await shot('A', '6_bar');
  await a.evaluate(() => { document.querySelector('#dwchan').classList.remove('on'); document.querySelector('#dwwarn').classList.add('open'); });
  await shot('A', '7_warning');
} catch (e) {
  failed = true;
  console.error(e);
  for (const [who, p] of Object.entries(pages)) await p.screenshot({ path: `${SHOTS}/error_${who}.png` }).catch(() => {});
} finally {
  await browser?.close();
  cleanup();
}
process.exit(failed ? 1 : 0);
