// A Wardenry contract taken from a Warden Master and read in the Bounty Ledger, on a phone-sized screen and
// a PC one, against the real server. Needs PostgreSQL and Redis running (DATABASE_URL, REDIS_URL), a build of the server
// and client, psql and Chrome (CHROME_PATH). E2E_THREE_DIR serves three.js where the CDN cannot be reached.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { World } from '@hollowmere/world';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8095), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4195), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2530);
const OUT = process.env.E2E_SHOTS ?? '/tmp/wardenshots';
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
  const u = { name: `War${id}`, email: `war${id}@example.com`, password: 'correct horse battery' };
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

  const world = new World();
  const beside = (test) => { for (let y = 0; y < world.H; y++) for (let x = 0; x < world.W; x++) { const o = world.object(x, y); if (o && test(o)) return [[0, 1], [1, 0], [-1, 0], [0, -1]].map(([a, b]) => [x + a, y + b]).find(([a, b]) => world.passable(a, b)); } };
  const garrick = beside((o) => o.k === 'warden' && o.master === 'garrick'), maren = beside((o) => o.k === 'warden' && o.master === 'maren');
  page = await open(phone);
  await page.context().close();
  const place = (at) => sql(`UPDATE characters SET x = ${at[0]}, y = ${at[1]} WHERE id = ${cid}`);
  await stopped(() => {
    place(garrick);
    // new characters start in the courtyard; this one has left it
    sql(`DELETE FROM character_deeds WHERE deed = 'E00' AND character_id = ${cid}`);
    sql(`UPDATE character_skills SET xp = 40000 WHERE skill IN ('attack','strength','defence','hitpoints') AND character_id = ${cid}`);
  });

  page = await open(phone);
  await shot('phone_1_garrick_stands');
  await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.speak('warden', 'Thistlecombe'));
  await page.waitForSelector('#box [data-wd=take]');
  await shot('phone_2_garrick');
  await page.click('#box [data-wd=take]');
  await page.waitForSelector('#box .wd-card .wd-face');
  check(await page.locator('#box .wd-face').evaluate((e) => e.src.startsWith('data:image') && e.naturalWidth > 0), 'the creature has a portrait');
  await shot('phone_3_contract');
  await page.click('#box [data-close]');
  await wait(() => document.querySelector('#track .tw'));
  check(true, 'the contract shows in the tracker');
  await page.evaluate(() => document.querySelector('#track .tw').click());
  await page.waitForSelector('#panel .wd-card');
  await shot('phone_4_ledger');
  await page.locator('#panel .wd-slots').evaluate((e) => e.scrollIntoView({ block: 'start' }));
  await shot('phone_5_ledger_lower');
  await page.click('#panel [data-wd=pin]').catch(() => {});
  await shot('phone_6_pinned');
  await page.context().close();

  await stopped(() => {
    place(maren);
    sql(`UPDATE character_wardenry SET marks = 140, streak = 6, done = 11, contract = '{"master":"maren","key":"quarry_golem","total":30,"left":12}' WHERE character_id = ${cid}`);
    sql(`UPDATE character_skills SET xp = 30000 WHERE skill = 'wardenry' AND character_id = ${cid}`);
  });
  page = await open(pc);
  await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.speak('warden', 'Kestrelgate'));
  await page.waitForSelector('#box .wd-card .wd-face');
  await shot('pc_1_maren');
  await page.click('#box [data-close]');
  await page.evaluate(() => document.querySelector('#track .tw').click());
  await page.waitForSelector('#panel .wd-card');
  await shot('pc_2_ledger');
  await page.context().close();

  // the last three masters, and buying their gear
  const [orin, vex, high] = ['orin', 'vex', 'high_warden'].map((m) => beside((o) => o.k === 'warden' && o.master === m));
  check(orin && vex && high, 'Orin, Vex and the High Warden stand in the world');
  await stopped(() => {
    place(orin);
    sql(`INSERT INTO renown_gate_passes (account_id) SELECT id FROM accounts WHERE display_name = '${u.name}' ON CONFLICT DO NOTHING`);
    sql(`UPDATE character_wardenry SET marks = 600, contract = NULL WHERE character_id = ${cid}`);
    sql(`UPDATE character_skills SET xp = 2000000 WHERE skill IN ('attack','strength','defence','hitpoints','wardenry') AND character_id = ${cid}`);
  });
  page = await open(phone);
  await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.speak('warden', 'Mossbank'));
  await page.waitForSelector('#box [data-wd=buy][data-key=satchel]');
  await shot('phone_7_orin');
  await page.click('#box [data-wd=buy][data-key=satchel]');
  await page.waitForSelector('#box [data-wd=stow]');
  await page.click('#box [data-wd=buy][data-key=hook]');
  await page.waitForSelector('#box .wd-piece.wd-own >> nth=1');
  await page.locator('#box .wd-gear').evaluate((e) => e.scrollIntoView({ block: 'end' }));
  await shot('phone_8_gear');
  await page.locator('#box [data-wd=take]').evaluate((e) => { e.scrollIntoView({ block: 'start' }); e.click(); });
  await page.waitForSelector('#box .wd-card .wd-face');
  await page.locator('#box .wd-card').evaluate((e) => e.scrollIntoView({ block: 'start' }));
  await shot('phone_9_orin_contract');
  await page.context().close();

  await stopped(() => place(high));
  page = await open(pc);
  await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.speak('warden', 'Stonereach'));
  await page.waitForSelector('#box .wd-gear');
  await shot('pc_3_high_warden');
  await page.locator('#box .wd-gear').evaluate((e) => e.scrollIntoView({ block: 'end' }));
  await shot('pc_4_gear');
  await page.click('#box [data-close]');
  await page.getByRole('button', { name: 'Open the toolbelt' }).click();
  await page.waitForSelector('#bt-ledger');
  await shot('pc_5_belt');
  await page.click('#bt-ledger');
  await page.waitForSelector('#panel .wd-gear');
  check(true, 'the Bounty Ledger opens from the toolbelt');
} catch (e) {
  console.error('FAILED', e.message);
  failed = true;
  await page?.screenshot({ path: `${OUT}/failure.png` }).catch(() => {});
} finally {
  await browser?.close();
  cleanup();
}
process.exit(failed ? 1 : 0);
