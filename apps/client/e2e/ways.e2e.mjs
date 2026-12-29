// Showing the way, on a phone-sized screen against the real server: the lit path out of the courtyard, Thistlecombe
// marked on leaving it, requirement lines that lead to the bank, and the ledger's counter beside a second pin.
// Needs what quests.e2e.mjs needs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { TILE, World, wardName } from '@hollowmere/world';
import { sentryPosts } from '../src/sentry-posts.js';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8097), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4197), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2532);
const OUT = process.env.E2E_SHOTS ?? '/tmp/waysshots';
mkdirSync(OUT, { recursive: true });
const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const env = { ...process.env, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
const serve = () => spawn('node', ['../server/dist/main.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
let server = serve();
const web = spawn('pnpm', ['exec', 'vite', 'preview', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
const cleanup = () => { server.kill(); try { process.kill(-web.pid); } catch {} smtp.close(); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cleanup(); process.exit(1); });
const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
const token = async (to) => { const mail = () => inbox.filter((m) => m.to === to).at(-1); for (let i = 0; i < 100 && !mail(); i++) await sleep(200); if (!mail()) throw new Error(`no verification email reached ${to}`); const b = mail().body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))); return b.match(/token=([A-Za-z0-9_-]{20,})/)[1]; };

const up = async () => { for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok) return; } catch {} await sleep(200); } throw new Error('the server did not start'); };
// The server holds a character in memory, so a change made straight in the database needs it stopped.
const stopped = async (change) => { const gone = new Promise((r) => server.once('exit', r)); server.kill(); await gone; change(); server = serve(); await up(); };
let failed = false, page, browser;
try {
  await up();
  const id = Date.now().toString(36).slice(-5);
  const u = { name: `Wen${id}`, email: `wen${id}@example.com`, password: 'correct horse battery' };
  const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
  if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
  await api('/auth/verify-email', { token: await token(u.email) });
  const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' });
  const cid = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}')`;

  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const open = async (opts) => {
    const context = await browser.newContext(opts);
    const p = await context.newPage();
    const local = process.env.E2E_THREE_DIR;
    if (local) await p.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net/, (route) => {
      const u = route.request().url(), file = u.endsWith('three.min.js') ? 'build/three.min.js' : u.split('three@0.128.0/')[1];
      return route.fulfill({ path: `${local}/${file}`, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
    });
    p.setDefaultTimeout(300_000);
    p.setDefaultNavigationTimeout(600_000);
    p.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
    p.on('pageerror', (e) => { console.error('page error:', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); failed = true; });
    await p.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' });
    await p.fill('#le', u.email);
    await p.fill('#lp', u.password);
    await p.click('#do-login');
    await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { timeout: 300_000 });
    for (let i = 0; i < 4; i++) { await sleep(700); await p.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); }); }
    return p;
  };
  const phone = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
  const pc = { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 };
  const wait = (fn, arg, timeout = 90_000) => page.waitForFunction(fn, arg, { timeout, polling: 200 });
  const shot = async (name) => { await sleep(1500); await page.screenshot({ path: `${OUT}/${name}.png` }); console.log(`  picture: ${name}`); };
  const journal = async () => { await page.click('#tabs [data-t=quests]'); if (!(await page.locator('#panel [data-j=quests].sel').count())) await page.click('#panel [data-j=quests]'); await page.waitForSelector('.dd-renown'); };
  const card = async (qid) => { const b = page.locator(`#panel [data-open=${qid}]`); if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click(); await b.evaluate((e) => e.scrollIntoView({ block: 'start' })); };
  const check = (ok, what) => { if (!ok) throw new Error(`failed: ${what}`); console.log(`✓ ${what}`); };

  const debug = (fn) => page.evaluate(`globalThis.HOLLOWMERE_DEBUG.${fn}`);
  const toWorld = async () => { await page.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); }); await page.click('#tabs [data-t=pack]'); await page.evaluate(() => { document.getElementById('sheet')?.classList.remove('open'); for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); }); };

  // A new arrival: the path leads from the gate of the courtyard to the guide.
  page = await open(phone);
  await page.context().close();
  // at the step that sends them to the rat pen, across the yard
  await stopped(() => sql(`UPDATE character_deeds SET step = 9 WHERE deed = 'E00' AND character_id = ${cid}`));
  page = await open(phone);
  await wait(() => globalThis.HOLLOWMERE_DEBUG.path() > 2, null);
  check(true, 'a new arrival has a lit path');
  await shot('1_courtyard_path');
  await page.context().close();

  // Everything but the last word with Wren done: finishing it marks Thistlecombe.
  const world = new World();
  await stopped(() => sql(`UPDATE character_deeds SET step = 11 WHERE deed = 'E00' AND character_id = ${cid}`));
  page = await open(phone);
  await journal();
  await wait(() => document.querySelector('#track')?.textContent.includes('ready'));
  await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.speak('wren', "Wayfarer's Reach"));
  await wait(() => globalThis.HOLLOWMERE_DEBUG.pin()?.label?.includes('Thistlecombe'));
  check(true, 'leaving the courtyard marks Thistlecombe');
  await toWorld();
  await sleep(2500);
  check(await debug('path()') > 2, 'and lights the way there');
  await shot('2_to_thistlecombe');
  await page.click('#tabs [data-t=menu]');
  await page.click('#pathbtn');
  await toWorld();
  await sleep(800);
  check(await debug('path()') === 0, 'the path can be switched off');
  await page.click('#tabs [data-t=menu]');
  await page.click('#pathbtn');
  await page.context().close();

  // Requirement lines: logs in the bank are amber and can be walked to; missing things say where they come from.
  let stand;
  for (let y = 0; y < world.H && !stand; y++) for (let x = 0; x < world.W && !stand; x++) {
    const o = world.object(x, y);
    if (o?.t === 'npc' && o.k === 'warden' && o.home === 'Thistlecombe') stand = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [x + a, y + b]).find(([a, b]) => world.passable(a, b));
  }
  await stopped(() => {
    sql(`UPDATE characters SET x = ${stand[0]}, y = ${stand[1]} WHERE id = ${cid}`);
    sql(`DELETE FROM item_slots WHERE container = 'bank' AND character_id = ${cid}`);
    sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) VALUES (${cid}, 'bank', 0, 'ash_logs', 40)`);
  });
  page = await open(phone);
  await journal();
  await card('E07');
  await page.locator('.dd-card [data-go]').first().evaluate((e) => e.scrollIntoView({ block: 'center' }));
  check(await page.locator('.dd-card li.dd-stored', { hasText: 'in your bank' }).count() === 1, 'logs in the bank are amber');
  await shot('3_journal_ways');
  await page.locator('.dd-card li.dd-stored [data-go]').click();
  check((await debug('pin()?.label')) === 'Your bank', 'the amber line leads to the bank');
  await toWorld();
  await sleep(2500);
  await shot('4_way_to_bank');

  // A contract from Warden Garrick stands beside the quest pin, with what answers its weakness.
  await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.speak('warden', 'Thistlecombe'));
  await page.waitForSelector('#box [data-wd=take]');
  await page.click('#box [data-wd=take]');
  await wait(() => globalThis.HOLLOWMERE_DEBUG.pins()[1]);
  check(await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.pins().every(Boolean)), 'the quest pin and the contract pin stand together');
  await shot('5_ledger_offer');
  await toWorld();
  await sleep(2500);
  await shot('6_two_pins');
  await page.click('#tabs [data-t=quests]');
  await page.click('#panel [data-j=warden]');
  await page.locator('.wd-card').first().evaluate((e) => e.scrollIntoView());
  await shot('7_ledger');
  await page.context().close();

  // A border sentry: a new arrival with nothing taking them to Stonereach is turned back at its edge, first on the
  // road, where the posts stand, then off it, where one steps out.
  const posts = sentryPosts(world).filter((p) => p.zone === 'Stonereach' && p.x < 2030);
  const town = world.data.settlements.find((s) => s.name === 'Stonereach');
  const edgeNear = (from, onRoad) => {
    let best, far = 1e9;
    for (let y = town.y - 62; y <= town.y + 62; y++) for (let x = town.x - 62; x <= town.x + 62; x++) {
      if (wardName(world.data, x, y) || !wardName(world.data, x + 1, y) || !world.passable(x, y) || !world.passable(x + 1, y) || !world.canStep(x, y, 1, 0)) continue;
      if (onRoad !== [TILE.PATH, TILE.ROAD, TILE.PAVING, TILE.BRIDGE].includes(world.tile(x, y))) continue;
      const d = Math.hypot(x - from[0], y - from[1]);
      if (d < far && (onRoad || d > 14)) { far = d; best = [x, y]; }
    }
    return best;
  };
  const saved = async () => { let at; await stopped(() => { at = sql(`SELECT x || ',' || y FROM characters WHERE id = ${cid}`).trim(); }); return at; };
  const road = edgeNear([posts[0].x, posts[0].y], true);
  for (const [name, edge] of [['8_sentry_road', road], ['9_sentry_off_road', edgeNear(road, false)]]) {
    await stopped(() => sql(`UPDATE characters SET x = ${edge[0]}, y = ${edge[1]} WHERE id = ${cid}`));
    page = await open(phone);
    await toWorld();
    await wait(() => true);
    await sleep(3000);
    await debug(`walkTo(${edge[0] + 1},${edge[1]})`);
    await wait(() => document.body.textContent.includes('A sentry halts you'));
    await sleep(1000);
    check((await debug('sentries()')).some(([x, y]) => Math.hypot(x - edge[0], y - edge[1]) <= 4), `a sentry can be seen beside them (${name})`);
    await shot(name);
    await page.context().close();
    const at = await saved();
    check(at === `${edge[0]},${edge[1]}`, `and they are turned back (saved at ${at})`);
  }

  // Speed on a phone-sized screen, lit path on against off, turn and turn about on the same spot.
  await stopped(() => sql(`UPDATE characters SET x = ${stand[0]}, y = ${stand[1]} WHERE id = ${cid}`));
  page = await open(phone);
  await journal();
  await card('E07');
  await page.locator('.dd-card li.dd-stored [data-go]').click();
  await toWorld();
  await sleep(8000);
  const frames = () => page.evaluate(() => new Promise((done) => { const gaps = []; let last; const tick = (t) => { if (last) gaps.push(t - last); last = t; if (gaps.length < 80) requestAnimationFrame(tick); else done(gaps); }; requestAnimationFrame(tick); }));
  const all = { on: [], off: [] };
  for (let round = 0; round < 8; round++) {
    const which = round % 2 ? 'off' : 'on';
    check((await debug('path()') > 2) === (which === 'on'), `path ${which}`);
    all[which].push(...await frames());
    await page.click('#tabs [data-t=menu]');
    await page.click('#pathbtn');
    await toWorld();
    await sleep(2500);
  }
  for (const [k, v] of Object.entries(all)) { v.sort((a, b) => a - b); console.log(`speed: path ${k}: median frame ${v[v.length >> 1].toFixed(1)} ms, 90th ${v[Math.floor(v.length * 0.9)].toFixed(1)} ms, ${v.length} frames`); }
} catch (e) {
  failed = true;
  console.error(e);
  await page?.screenshot({ path: `${OUT}/failure.png` }).catch(() => {});
} finally {
  await browser?.close();
  cleanup();
}
process.exit(failed ? 1 : 0);
