// Phase 4 on a phone-sized screen against the real server: lighting a fire and cooking beside it, feeding it,
// a worn weapon, and repairing it at an anvil.
// Needs what quests.e2e.mjs needs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { World, exposureAt } from '@hollowmere/world';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8098), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4198), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2533);
const OUT = process.env.E2E_SHOTS ?? '/tmp/hearthshots';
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
  const u = { name: `Ember${id}`, email: `ember${id}@example.com`, password: 'correct horse battery' };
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
  const W = world.W;
  let anvil;
  for (let i = 0; i < world.W * world.H; i++) if (world.data.obj[i]?.t === 'anvil' && world.data.obj[i]) { const c = { x: i % W, y: Math.floor(i / W) }; if (!anvil || Math.hypot(c.x - 1500, c.y - 1500) < Math.hypot(anvil.x - 1500, anvil.y - 1500)) anvil = c; }
  const me = sql(`SELECT x, y FROM characters WHERE id = ${cid}`).trim().split('|').map(Number);
  anvil = undefined;
  for (let i = 0; i < world.W * world.H; i++) if (world.data.obj[i]?.t === 'anvil') { const c = { x: i % W, y: Math.floor(i / W) }; if (!anvil || Math.hypot(c.x - me[0], c.y - me[1]) < Math.hypot(anvil.x - me[0], anvil.y - me[1])) anvil = c; }
  const spot = [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1]].map(([a, b]) => [anvil.x + a, anvil.y + b]).find(([x, y]) => world.passable(x, y) && !world.data.obj[y * W + x]);
  sql(`DELETE FROM character_deeds WHERE deed = 'E00' AND character_id = ${cid}`);
  sql(`UPDATE character_skills SET xp = 2000000 WHERE character_id = ${cid} AND skill IN ('attack','strength','defence','hitpoints','cooking','firemaking')`);
  sql(`DELETE FROM item_slots WHERE character_id = ${cid} AND container = 'inventory'`);
  const items = [['tinderbox', 1], ['ash_logs', 1], ['ash_logs', 1], ['ash_logs', 1], ...Array(8).fill(['raw_minnow', 1]), ['gloomstone_longsword~w85', 1], ['coins', 20000], ['gloomstone_bar', 1], ['gloomstone_bar', 1], ['gloomstone_axe~w100', 1], ['gloomstone_mace', 1]];
  items.forEach(([k, n], i) => sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) VALUES (${cid}, 'inventory', ${i}, '${k}', ${n})`));
  await stopped(() => {
    sql(`UPDATE characters SET x = ${spot[0]}, y = ${spot[1]}, hitpoints = 20 WHERE id = ${cid}`);
  });
  page = await open(phone);
  await toWorld();
  await sleep(3000);
  const pack = async () => { await page.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); }); await page.click('#tabs [data-t=pack]'); };
  const slot = async (k) => page.locator(`#panel [data-p="${await debug(`slot('${k}')`)}"]`);
  const choose = async (label) => { await page.locator('button:visible', { hasText: label }).first().dispatchEvent('click'); };

  // three more people, each with a log, logged in before the fire is lit: it does not burn for ever
  const fire = spot[1] * W + spot[0], others = [];
  const stand = [];
  for (let r = 1; r <= 2; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = spot[0] + dx, y = spot[1] + dy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) === r && world.passable(x, y) && !world.data.obj[y * W + x]) stand.push([x, y]);
  }
  const me0 = { ...u };
  for (let n = 0; n < 3; n++) {
    execFileSync('redis-cli', ['flushall']);
    const o = { name: `Oak${id}${n}`, email: `oak${id}${n}@example.com`, password: u.password };
    await api('/auth/register', { email: o.email, password: o.password, displayName: o.name, over13: true, mode: 'wayfarer' });
    await api('/auth/verify-email', { token: await token(o.email) });
    const oid = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${o.name}')`;
    const [x, y] = stand[n * 2 % stand.length];
    sql(`DELETE FROM character_deeds WHERE deed = 'E00' AND character_id = ${oid}`);
    sql(`UPDATE characters SET x = ${x}, y = ${y} WHERE id = ${oid}`);
    sql(`DELETE FROM item_slots WHERE character_id = ${oid} AND container = 'inventory'`);
    sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) VALUES (${oid}, 'inventory', 0, 'ash_logs', 1)`);
    Object.assign(u, o);
    const p = await open({ viewport: { width: 360, height: 640 } });
    others.push(p);
  }
  Object.assign(u, me0);
  await pack();
  await (await slot('ash_logs')).dispatchEvent('click');
  await choose('Light');
  await sleep(2500);
  // the three others feed it
  for (const p of others) { await p.evaluate((i) => globalThis.HOLLOWMERE_DEBUG.use(i), fire); await sleep(1200); }
  await sleep(2000);
  await toWorld();
  await debug(`walkTo(${stand[1][0]}, ${stand[1][1]})`); // off the flames, to see them
  await debug('look(0.6, 0.7, 8)');
  await sleep(3500);
  await shot('8_fire_company');
  for (const p of others) await p.context().close();
  await toWorld();
  await page.evaluate((i) => globalThis.HOLLOWMERE_DEBUG.use(i), spot[1] * W + spot[0]);
  await wait(() => document.getElementById('boosts')?.textContent.includes('By the hearth'));
  check(true, 'cooking beside the fire joins its company');
  await toWorld();
  await shot('3_hearth');

  const logs = () => sql(`SELECT count(*) FROM item_slots WHERE character_id = ${cid} AND item_key = 'ash_logs'`).trim();
  const before = logs();
  await page.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); });
  const at = await page.evaluate(() => { const c = document.querySelector('#view canvas'), r = c.getBoundingClientRect(); for (let y = r.top + r.height * 0.25; y < r.top + r.height * 0.8; y += 9) for (let x = r.left + 30; x < r.right - 30; x += 9) if (document.elementFromPoint(x, y) === c && globalThis.HOLLOWMERE_DEBUG.pickAt(x, y) === 'o:fire') return [x, y]; return null; });
  check(!!at, 'the fire can be pressed');
  await page.mouse.click(at[0], at[1], { button: 'right' });
  await page.waitForSelector('#ctx.open');
  await shot('4_fire_menu');
  await choose('Add a log');
  for (let i = 0; i < 60 && Number(logs()) === Number(before); i++) await sleep(500);
  check(Number(logs()) === Number(before) - 1, 'a log goes on the fire');

  await pack();
  await (await slot('gloomstone_longsword~w85')).click({ button: 'right' });
  await choose('Examine');
  await sleep(600);
  await shot('5_examine_worn');
  await toWorld();
  await page.evaluate((i) => globalThis.HOLLOWMERE_DEBUG.use(i), anvil.y * W + anvil.x);
  await page.waitForSelector('#box [data-fix="gloomstone_longsword~w85"]:not([disabled])');
  check(true, 'the anvil offers the repair');
  await shot('6_repair');
  await page.click('#box [data-fix="gloomstone_longsword~w85"]');
  await page.waitForSelector('#box [data-fix="gloomstone_longsword~w85"]', { state: 'detached' });
  check(sql(`SELECT count(*) FROM item_slots WHERE character_id = ${cid} AND item_key = 'gloomstone_longsword'`).trim() === '1', 'the sword is as good as new');
  await shot('7_repaired');
} catch (e) {
  failed = true;
  console.error(e);
  await page?.screenshot({ path: `${OUT}/failure.png` }).catch(() => {});
} finally {
  await browser?.close();
  cleanup();
}
process.exit(failed ? 1 : 0);
