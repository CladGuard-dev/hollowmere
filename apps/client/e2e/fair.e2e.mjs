// The Solstice Fair played through on a phone-sized screen against the real server, then looked at on a PC one.
// Only runs while the fair is open (15 December to 5 January). Needs PostgreSQL and Redis running
// (DATABASE_URL, REDIS_URL), a build of the server and client, psql and Chrome (CHROME_PATH).
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { fairOpen, fairYear } from '@hollowmere/shared';
import { fairLayout, loadWorld, World } from '@hollowmere/world';

if (!fairOpen(Date.now())) { console.log('The fair is closed today: nothing to test.'); process.exit(0); }
const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8093), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4193), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2528);
const OUT = process.env.E2E_SHOTS ?? '/tmp/fairshots';
mkdirSync(OUT, { recursive: true });
const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const env = { ...process.env, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
const server = spawn('node', ['../server/dist/main.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
const web = spawn('pnpm', ['exec', 'vite', 'preview', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
const cleanup = () => { server.kill(); try { process.kill(-web.pid); } catch {} smtp.close(); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cleanup(); process.exit(1); });
const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
const token = async (to) => { const mail = () => inbox.filter((m) => m.to === to).at(-1); for (let i = 0; i < 100 && !mail(); i++) await sleep(200); if (!mail()) throw new Error(`no verification email reached ${to}`); const b = mail().body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))); return b.match(/token=([A-Za-z0-9_-]{20,})/)[1]; };

let failed = false, page, browser;
try {
  for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok) break; } catch {} await sleep(200); }
  const id = Date.now().toString(36).slice(-5);
  const u = { name: `Fen${id}`, email: `fen${id}@example.com`, password: 'correct horse battery' };
  const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
  if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
  await api('/auth/verify-email', { token: await token(u.email) });
  // these play as characters from before the starter courtyard, in the village
  // (their rows say the courtyard, which is walled, so move them out to the village as well)
  const village = new World(loadWorld()).spawn;
  execFileSync('psql', [process.env.DATABASE_URL, '-qtAc', `DELETE FROM character_deeds WHERE deed = 'E00'; UPDATE characters SET x = ${village.x}, y = ${village.y}`]);
  const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' });
  const cid = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}')`;
  const world = loadWorld(), layout = fairLayout(world);
  const spot = (k) => layout.spots.get(k);

  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const open = async (opts) => {
    const context = await browser.newContext(opts);
    const p = await context.newPage();
    // Where the CDN cannot be reached, E2E_THREE_DIR names an unpacked copy of three@0.128.0 to serve instead.
    const local = process.env.E2E_THREE_DIR;
    if (local) await p.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net/, (route) => {
      const u = route.request().url(), file = u.endsWith('three.min.js') ? 'build/three.min.js' : u.split('three@0.128.0/')[1];
      return route.fulfill({ path: `${local}/${file}`, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
    });
    // The day is 24 real minutes long; setHour(h) moves this page's clock so a picture can be taken at that hour.
    await p.addInitScript(() => {
      const real = Date.now.bind(Date), DAY = 24 * 60_000;
      let off = 0;
      Date.now = () => real() + off;
      globalThis.setHour = (h) => { off = (((h / 24) * DAY - (real() % DAY)) + DAY) % DAY; };
      globalThis.setHour(13);
    });
    p.setDefaultTimeout(300_000);
    p.setDefaultNavigationTimeout(600_000);
    p.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
    p.on('pageerror', (e) => { console.error('page error:', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); failed = true; });
    await p.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' });
    await p.fill('#le', u.email);
    await p.fill('#lp', u.password);
    await p.click('#do-login');
    await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online() && globalThis.HOLLOWMERE_DEBUG.fair().state, null, { timeout: 300_000 });
    for (let i = 0; i < 4; i++) { await sleep(700); await p.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); }); }
    return p;
  };
  const phone = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
  page = await open(phone);
  const wait = (fn, arg, timeout = 90_000) => page.waitForFunction(fn, arg, { timeout, polling: 200 });
  const log = (text) => wait((t) => document.getElementById('chatlog').textContent.includes(t), text);
  const state = () => page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.fair().state);
  const shot = async (name) => { await sleep(2500); await page.screenshot({ path: `${OUT}/${name}.png` }); console.log(`  picture: ${name}`); };
  const close = () => page.evaluate(() => document.getElementById('dlg').classList.remove('open'));
  const walk = async (x, y) => {
    for (let i = 0; i < 120; i++) {
      const [px, py] = await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.pos());
      if (Math.abs(px - x) <= 1 && Math.abs(py - y) <= 1) return;
      if (i % 4 === 0) await page.evaluate(([x, y]) => globalThis.HOLLOWMERE_NET.move(x, y, true), [x, y]);
      await sleep(700);
    }
    throw new Error(`never reached ${x},${y}`);
  };
  const tap = (key) => page.evaluate((k) => globalThis.HOLLOWMERE_DEBUG.fairNet('tap', { key: k }), key);
  const go = async (key, done) => {
    await walk(spot(key).x, spot(key).y + 2);
    await tap(key);
    await done();
    console.log(`✓ ${key}`);
  };
  // Turn the camera to face north and draw back, so a picture shows the whole square.
  const frame = async () => {
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
    await page.mouse.move(200, 200);
    await page.mouse.wheel(0, 500);
    await sleep(6000);
  };
  const step = (n) => () => wait((n) => globalThis.HOLLOWMERE_DEBUG.fair().state.step === n, n);

  await go('sleigh_home', () => log('sleigh sets you down'));
  await walk(spot('pine').x, spot('pine').y + 6);
  await frame();
  await shot('phone_1_fair_dark_pine');
  await go('yule', step(1));
  await shot('phone_2_elder_yule');
  await close();
  await go('bram', () => wait(() => document.getElementById('box').textContent.includes('festival match')));
  await close();
  await go('cellar', step(2));
  await go('drift', () => wait(() => globalThis.HOLLOWMERE_DEBUG.slot('snowball_sack') >= 0));
  await shot('phone_3_imps');
  await walk(spot('thief').x, spot('thief').y - 3);
  for (let i = 0; i < 60 && (await state()).step === 2; i++) {
    await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.fairNet('throw', { key: 'thief' }));
    await sleep(2600);
  }
  await step(3)();
  console.log('✓ snowballs knock the thief off');
  await go('bough', () => log('frost-pine sprig'));
  await go('tallow', () => log('soul wick. Light'));
  await go('shed', step(4));
  await go('yule', step(5));
  await shot('phone_4_finale');
  await close();
  await walk(spot('pine').x, spot('pine').y + 6);
  await shot('phone_5_lit_pine');
  for (const key of ['flour', 'currants', 'apples']) await go(key, () => wait((k) => globalThis.HOLLOWMERE_DEBUG.slot(k) >= 0, { flour: 'festive_flour', currants: 'dried_currants', apples: 'winter_apple' }[key]));
  await go('oven', () => wait(() => globalThis.HOLLOWMERE_DEBUG.slot('mince_pie') >= 0));
  for (const [key, item] of [['currants', 'dried_currants'], ['apples', 'winter_apple']]) await go(key, () => wait((k) => globalThis.HOLLOWMERE_DEBUG.slot(k) >= 0, item));
  await go('keg', () => wait(() => globalThis.HOLLOWMERE_DEBUG.slot('mulled_ale') >= 0));

  /* tokens for the stall, given straight in the test database, then a fresh page to read them */
  sql(`UPDATE fair_players SET tokens = 600 WHERE character_id = ${cid} AND year = ${fairYear(Date.now())}`);
  sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) VALUES (${cid}, 'inventory', 27, 'ash_staff_fire', 1)`);
  await page.context().close();
  await sleep(2000);
  sql(`UPDATE characters SET hitpoints = 3 WHERE id = ${cid}`); // hurt, so that there is something for the ale to mend
  page = await open(phone);
  await go('quartermaster', () => wait(() => !!document.getElementById('fr-go')));
  await page.click('#fr-go');
  await shot('phone_6_stall');
  const wares = await page.$$eval('[data-ware]', (b) => b.map((x) => x.dataset.ware));
  for (const w of wares) {
    await page.evaluate((k) => globalThis.HOLLOWMERE_DEBUG.fairNet('buy', { key: k }), w);
    await sleep(900);
  }
  console.log(`✓ bought ${wares.join(', ')}`);
  await close();
  if (!(await page.isVisible('#fairhud'))) await page.click('#objtoggle'); // a phone folds the fair's card under the objective
  await page.click('#fairhud');
  await shot('phone_7_journal');
  await close();
  console.log('pack:', (await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.inv())).join(' '));
  await page.evaluate(() => document.querySelector('[data-tab="inv"]')?.click());
  await shot('phone_8_pack');

  const wear = async (key) => {
    const slot = await page.evaluate((k) => globalThis.HOLLOWMERE_DEBUG.slot(k), key);
    if (slot < 0) throw new Error(`no ${key} to wear`);
    await page.evaluate((s) => globalThis.HOLLOWMERE_NET.item(s, 'equip'), slot);
    await wait((k) => globalThis.HOLLOWMERE_DEBUG.eq8().includes(k), key);
  };
  const use = async (key) => { await page.evaluate((k) => globalThis.HOLLOWMERE_DEBUG.fairNet('use', { key: k }), key); await sleep(1200); };
  const drink = async (key) => { await page.evaluate((k) => globalThis.HOLLOWMERE_NET.item(globalThis.HOLLOWMERE_DEBUG.slot(k), 'eat'), key); await log('festive warmth'); console.log(`✓ ${key} eaten`); };
  await drink('mulled_ale');

  /* the square by day and by night, from a standing place south of the pine */
  const hour = (h) => page.evaluate((h) => globalThis.setHour(h), h);
  const zoom = async (by) => { await page.mouse.move(200, 200); await page.mouse.wheel(0, by); await sleep(1500); };
  const square = async (who) => {
    await walk(spot('pine').x, spot('pine').y + 6);
    await frame();
    await hour(13);
    await shot(`${who}_day`);
    await hour(23);
    await sleep(4000);
    await shot(`${who}_night`);
    await hour(13);
  };
  /* walking south towards the camera, so that the last step leaves the face to it */
  const pose = async () => {
    await walk(spot('pine').x + 1, spot('pine').y + 5);
    await walk(spot('pine').x + 1, spot('pine').y + 10);
    await zoom(-4000);
    await zoom(250);
  };

  await square('phone');
  for (const k of ['frostbeard_hood', 'wintumber_cape', 'pyjama_top', 'pyjama_legs', 'festival_lantern']) await wear(k);
  await page.evaluate(() => globalThis.HOLLOWMERE_NET.unequip(1));
  await sleep(1200);
  await pose();
  await shot('phone_pyjamas');
  console.log('✓ pyjamas worn');
  await wear('ash_staff_fire');
  await use('candy_wrap');
  await wait(() => globalThis.HOLLOWMERE_DEBUG.figure().held?.includes('candy'));
  await pose();
  await shot('phone_staff');
  console.log('✓ the candy-cane staff is in hand');

  await page.context().close();
  page = await open({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  await square('pc');
  await pose();
  await shot('pc_staff');
  await page.evaluate(() => globalThis.HOLLOWMERE_NET.unequip(0));
  await sleep(1500);
  await pose();
  await shot('pc_pyjamas');
} catch (err) {
  failed = true;
  console.error('✗', err);
  try { await page?.screenshot({ path: `${OUT}/failed.png` }); } catch {}
} finally {
  await browser?.close();
  cleanup();
}
if (failed) process.exit(1);
console.log('✓ the fair plays through in a real browser');
