// The living world on a phone-sized screen against the real server: wagons and ferries (and a ride), the
// noticeboard, the dark with and without a lantern, a shortcut shut and open, and what a guard says.
// Needs what quests.e2e.mjs needs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { World, exposureAt } from '@hollowmere/world';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8097), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4197), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2532);
const OUT = process.env.E2E_SHOTS ?? '/tmp/livingshots';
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

  const world = new World();
  const find = (pred) => { for (let i = 0; i < world.W * world.H; i++) { const o = world.data.obj[i]; if (o && pred(o)) return { x: i % world.W, y: Math.floor(i / world.W), o }; } };
  const beside = (s) => { for (let r = 1; r <= 4; r++) for (const [a, b] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) if (world.passable(s.x + a * r, s.y + b * r)) return [s.x + a * r, s.y + b * r]; };
  sql(`DELETE FROM character_deeds WHERE deed = 'E00' AND character_id = ${cid}`);
  sql(`UPDATE character_skills SET xp = 100000 WHERE character_id = ${cid} AND skill IN ('attack','strength','defence','hitpoints')`);
  sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) VALUES (${cid}, 'inventory', 27, 'coins', 500)`);
  const at = async ([x, y], more) => {
    if (page) await page.context().close();
    await stopped(() => { sql(`UPDATE characters SET x = ${x}, y = ${y}, hitpoints = 40 WHERE id = ${cid}`); more?.(); });
    page = await open(phone);
    await toWorld();
    await sleep(3000);
  };
  const tap = (s) => page.evaluate((i) => globalThis.HOLLOWMERE_DEBUG.use(i), s.y * world.W + s.x);

  for (const [kind, home, to] of [['wagon', 'Hollowmere', 'Thistlecombe'], ['ferry', 'Fernwick', 'Cinderlea']]) {
    const s = find((o) => o.t === 'transit' && o.k === kind && o.home === home);
    await at(beside(s));
    // a wider look at it from two sides, for judging the model
    for (const [i, yaw] of [0.7, 2.4, 3.9, 5.5].entries()) {
      await page.evaluate((y) => globalThis.HOLLOWMERE_DEBUG.look(y, 0.62, 11), yaw);
      await shot(`1_${kind}_${i}`);
    }
    await tap(s);
    await page.waitForSelector(`#box [data-to=${to}]`);
    await shot(`2_${kind}_stop`);
    await page.click(`#box [data-to=${to}]`);
    await wait((t) => document.body.textContent.includes(`You arrive at ${t}`), to, 150_000);
    check(true, `the ${kind} carries them to ${to}`);
    await sleep(2500);
    await shot(`3_${kind}_arrived`);
  }

  if (process.env.E2E_STOPS_ONLY) throw new Error('stops only');
  const sign = find((o) => o.t === 'signpost' && o.home === 'Thistlecombe');
  await at(beside(sign));
  await tap(sign);
  await page.waitForSelector('#box h3');
  check((await page.locator('#box h3').textContent()).includes('Notices'), 'the signpost shows the notices');
  await shot('4_notices');

  let deep;
  for (let y = world.data.deepwildY - 12; y > 300 && !deep; y--) for (let x = 1400; x < 1700 && !deep; x++) if (world.passable(x, y) && exposureAt(world.data, x, y) === 'dark') deep = [x, y];
  await at(deep);
  await wait(() => document.querySelector('#exposure.bad'));
  check(true, 'the dark tells them to carry a light');
  await shot('5_dark');
  await at(deep, () => sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) VALUES (${cid}, 'equipment', 6, 'tallow_lantern', 1)`));
  await wait(() => document.querySelector('#exposure.on:not(.bad)'));
  check(true, 'a lantern holds it off');
  await shot('6_lantern');

  const gap = find((o) => o.t === 'works' && o.k === 'kestrel_stile');
  await at(beside(gap));
  await shot('7_shortcut_shut');
  await at(beside(gap), () => sql(`INSERT INTO character_deeds (character_id, deed, step, done) VALUES (${cid}, 'E22', 99, true) ON CONFLICT DO NOTHING`));
  await shot('8_shortcut_open');

  const reeve = find((o) => o.t === 'npc' && o.k === 'reeve' && o.home === 'Thistlecombe');
  await at(beside(reeve));
  await wait(() => document.querySelector('.bark:not([hidden])'), null, 60_000);
  check(true, 'a guard has something to say');
  await shot('9_bark');
} catch (e) {
  failed = true;
  console.error(e);
  await page?.screenshot({ path: `${OUT}/failure.png` }).catch(() => {});
} finally {
  await browser?.close();
  cleanup();
}
process.exit(failed ? 1 : 0);
