// The Palehythe boat on a phone-sized screen against the real server: tap it, land on the island, open the
// journal, row back. Same needs as tales.e2e.mjs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { World, inPalehythe, spawnMonsters } from '@hollowmere/world';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8095), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4195), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2530);
const OUT = process.env.E2E_SHOTS ?? '/tmp/paleshots';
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
// Signing in again and again would otherwise meet the sign-in limit.
const flush = () => execFileSync('redis-cli', ['-u', process.env.REDIS_URL, 'flushall'], { stdio: 'ignore' });
// The server holds a character in memory, so a change made straight in the database needs it stopped.
const stopped = async (change) => { const gone = new Promise((r) => server.once('exit', r)); server.kill(); await gone; change(); flush(); server = serve(); await up(); };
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
  // The ground streams in over several seconds without a graphics card: a still-black view packs down to almost nothing.
  const drawn = async () => {
    const { width } = page.viewportSize(), clip = { x: 0, y: 170, width: Math.min(width, 900), height: 150 };
    for (let i = 0; i < 100 && (await page.screenshot({ clip })).length < 60_000; i++) await sleep(2000);
    await sleep(4000);
  };
  const journal = async () => { await page.click('#tabs [data-t=quests]'); if (!(await page.locator('#panel [data-j=quests].sel').count())) await page.click('#panel [data-j=quests]'); await page.waitForSelector('.dd-renown'); };
  const card = async (qid) => { const b = page.locator(`#panel [data-open=${qid}]`); if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click(); await b.evaluate((e) => e.scrollIntoView({ block: 'start' })); };
  const check = (ok, what) => { if (!ok) throw new Error(`failed: ${what}`); console.log(`✓ ${what}`); };

  const world = new World();
  const i = world.data.obj.findIndex((o) => o?.t === 'hythe' && o.k === 'out');
  const boat = { x: i % world.W, y: Math.floor(i / world.W) };
  page = await open(phone);
  await page.context().close();
  await stopped(() => {
    sql(`DELETE FROM character_deeds WHERE deed = 'E00' AND character_id = ${cid}`);
    sql(`UPDATE characters SET x = ${boat.x + 1}, y = ${boat.y}, hitpoints = 80 WHERE id = ${cid}`);
    sql(`UPDATE character_skills SET xp = 1500000 WHERE character_id = ${cid}`);
  });
  page = await open(phone);
  const back = world.data.obj.findIndex((o) => o?.t === 'hythe' && o.k === 'back');
  const at = () => page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.pos());
  await drawn();
  await shot('1_jetty');
  /* membership is free for now: an ordinary player below combat level 50 is turned away, and one above it is not */
  await page.context().close();
  await stopped(() => sql(`UPDATE character_skills SET xp = 0 WHERE character_id = ${cid} AND skill <> 'hitpoints'`));
  page = await open(phone);
  await drawn();
  await page.evaluate((n) => globalThis.HOLLOWMERE_DEBUG.use(n), i);
  await sleep(8000);
  check(!inPalehythe(...(await at())), 'a player below combat level 50 is not rowed out');
  await shot('1b_closed');
  await page.context().close();
  await stopped(() => sql(`UPDATE character_skills SET xp = 1500000 WHERE character_id = ${cid}`));
  page = await open(phone);
  await drawn();
  await page.evaluate((n) => globalThis.HOLLOWMERE_DEBUG.use(n), i);
  await wait(() => globalThis.HOLLOWMERE_DEBUG.pos()[1] > 1696 && globalThis.HOLLOWMERE_DEBUG.pos()[0] < 244);
  check(inPalehythe(...(await at())), `the boat rows out to the island (${await at()})`);
  await drawn();
  await shot('2_landed');
  const talk = () => page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.speak('ferrywoman', 'Palehythe'));
  check(!!(await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.npcAt('ferrywoman', 'Palehythe'))), 'the journal can point the way to people on the island');
  await talk();
  await sleep(6000);
  await shot('3_ferrywoman');
  await page.evaluate(() => { for (const n of ['dlg']) document.getElementById(n).classList.remove('open'); });
  await page.evaluate((n) => globalThis.HOLLOWMERE_DEBUG.use(n), back);
  await wait(() => !(globalThis.HOLLOWMERE_DEBUG.pos()[0] < 244));
  check(!inPalehythe(...(await at())), `and back again (${await at()})`);
  await drawn();
  await shot('4_home');

  /* every ordinary thing that lives on the island has to show up: stand beside one of each and look */
  const spawns = spawnMonsters(world);
  for (const kind of ['tallow_drowned', 'wick_crawler', 'blank_townsman', 'ledger_hound', 'pumice_scribe', 'erased_shade']) {
    const at = spawns.find((m) => m.kind === kind);
    await page.context().close();
    await stopped(() => sql(`UPDATE characters SET x = ${at.x}, y = ${at.y}, hitpoints = 99 WHERE id = ${cid}`));
    page = await open(phone);
    const seen = await wait((k) => globalThis.HOLLOWMERE_DEBUG.mons().some((m) => m.k === k), kind, 20_000).then(() => true, () => false);
    check(seen, `${kind} is there to be fought`);
    if (kind === 'blank_townsman') { await drawn(); await shot('5_townsmen'); }
  }
} catch (e) {
  failed = true;
  console.error(e);
  await page?.screenshot({ path: `${OUT}/failure.png` }).catch(() => {});
} finally {
  await browser?.close();
  cleanup();
}
process.exit(failed ? 1 : 0);
