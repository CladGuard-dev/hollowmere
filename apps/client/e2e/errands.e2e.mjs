// The short quests' people and workplaces against the real server, on a phone-sized screen and then a PC
// one: an offer, a locked workplace, then each thing opened and used. Needs what quests.e2e.mjs needs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { World } from '@hollowmere/world';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8095), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4195), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2530);
const OUT = process.env.E2E_SHOTS ?? '/tmp/errandshots';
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
  const u = { name: `Err${id}`, email: `err${id}@example.com`, password: 'correct horse battery' };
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
  const journal = async () => { await page.click('#tabs [data-t=quests]'); if (!(await page.locator('#panel [data-j=quests].sel').count())) await page.locator('#panel [data-j=quests]').dispatchEvent('click'); /* the software renderer draws under a frame a second here, too slow for a steady-element click */ await page.waitForSelector('.dd-renown'); };
  const card = async (qid) => { const b = page.locator(`#panel [data-open=${qid}]`); if ((await b.getAttribute('aria-expanded')) !== 'true') await b.dispatchEvent('click'); await b.evaluate((e) => e.scrollIntoView({ block: 'start' })); };
  const check = (ok, what) => { if (!ok) throw new Error(`failed: ${what}`); console.log(`✓ ${what}`); };

  const world = new World();
  const find = (pred) => { for (let y = 0; y < world.H; y++) for (let x = 0; x < world.W; x++) { const o = world.object(x, y); if (o && pred(o)) return [x, y]; } throw new Error('not in the world'); };
  const works = (k) => find((o) => o.t === 'works' && o.k === k);
  const person = (k, home) => find((o) => o.t === 'npc' && o.k === k && o.home === home);
  const near = ([x, y], from = [[0, 1], [1, 0], [-1, 0], [0, -1]]) => from.map(([a, b]) => [x + a, y + b]).find(([a, b]) => world.passable(a, b));
  // A first visit settles the new character on the current map; after that it can be moved.
  page = await open(phone);
  await page.context().close();
  const at = async (spot, screen = phone, change = () => {}) => {
    await page.context().close().catch(() => {});
    await stopped(() => { execFileSync('redis-cli', ['flushall']); change(); sql(`UPDATE characters SET x = ${spot[0]}, y = ${spot[1]} WHERE id = ${cid}`); });
    page = await open(screen);
    await sleep(2500);
  };
  const tap = ([x, y]) => page.evaluate((i) => globalThis.HOLLOWMERE_DEBUG.use(i), y * world.W + x);
  const speak = (k, home) => page.evaluate(([k, h]) => globalThis.HOLLOWMERE_DEBUG.speak(k, h), [k, home]);
  const closeDlg = () => page.evaluate(() => document.getElementById('dlg').classList.remove('open'));
  const said = (text) => wait((t) => document.getElementById('chatlog').textContent.includes(t), text);
  const view = (y = 0.6, p = 0.95, d = 13) => page.evaluate(([y, p, d]) => globalThis.HOLLOWMERE_DEBUG.look(y, p, d), [y, p, d]);

  const miller = person('miller', 'Thistlecombe');
  await at(near(miller), phone, () => { sql(`DELETE FROM character_deeds WHERE deed = 'E00' AND character_id = ${cid}`); sql(`UPDATE character_skills SET xp = 40000 WHERE skill <> 'magic' AND character_id = ${cid}`); });
  await view();
  await shot('phone_01_thistlecombe');
  await speak('miller', 'Thistlecombe');
  await page.waitForSelector('#box [data-deed]:not([disabled])');
  await shot('phone_02_offer');
  await page.click('#box [data-deed]');
  await journal();
  await card('E01');
  check((await page.textContent('.dd-card .dd-unlock')).includes('hopper'), 'the journal says what the quest opens');
  await shot('phone_03_journal');
  await tap(works('hopper'));
  await said('Finish The Miller');
  check(true, 'the hopper is shut before the quest is done');

  const ten = ['E01', 'E04', 'E10', 'E11', 'E12', 'E14', 'E22', 'E27', 'E29', 'E36'];
  const give = [['potato', 4], ['linen_thread', 3]];
  await at(near(works('hopper')), phone, () => {
    for (const d of ten) sql(`INSERT INTO character_deeds (character_id, deed, step, base, done) VALUES (${cid}, '${d}', 9, 0, true) ON CONFLICT (character_id, deed) DO UPDATE SET done = true, step = 9`);
    let slot = 8;
    for (const [item, n] of give) for (let i = 0; i < n; i++) sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) VALUES (${cid}, 'inventory', ${slot++}, '${item}', 1) ON CONFLICT DO NOTHING`);
  });
  await view(0.6, 0.85, 9);
  await tap(works('hopper'));
  await page.waitForSelector('#box [data-make=mill_loaf]');
  await shot('phone_04_hopper_panel');
  await page.click('#box [data-make=mill_loaf]');
  await said("Miller's loaf");
  await closeDlg();
  check(true, 'the hopper makes a loaf');
  await tap(works('crock'));
  await said('You take 5');
  await shot('phone_05_crock');
  await tap(works('cellar'));
  await wait(() => document.getElementById('dlg').classList.contains('open'));
  await shot('phone_06_cellar_bank');
  await closeDlg();
  await tap(works('thistle_gap'));
  await said('come out in Fernwick');
  await view(-0.5, 0.95, 14);
  await shot('phone_07_gap_to_fernwick');
  check(true, "the courier's gap leads to Fernwick");

  // The rats, behind the Thistlecombe tavern.
  const s = world.data.settlements.find((x) => x.name === 'Thistlecombe');
  await at([s.x - 12, s.y + 11]);
  await view(0.3, 0.9, 11);
  await sleep(1500);
  await shot('phone_08_cellar_rats');

  const tour = [['09_tanner', person('tanner', 'Fernwick')], ['10_fletcher', person('fletcher', 'Fernwick')], ['11_brine_vat', works('brine_vat')], ['12_spinner', works('wheel')], ['13_shepherd_stile', works('larkhollow_stile')], ['14_mason', works('basin')], ['15_kestrel_stile', works('kestrel_stile')]];
  for (const [name, spot] of tour) {
    await at(near(spot));
    await view(0.6, 0.9, 10);
    await shot(`phone_${name}`);
  }

  await at(near(person('spinner', 'Larkhollow')), pc);
  await view(0.6, 0.9, 14);
  await shot('pc_1_larkhollow');
  await tap(works('wheel'));
  await page.waitForSelector('#box [data-make=spin_linen]');
  await shot('pc_2_wheel_panel');
  await closeDlg();
  await journal();
  await card('E12');
  await shot('pc_3_journal');
  await at(near(miller), pc);
  await view(0.6, 0.95, 17);
  await shot('pc_4_thistlecombe');
} catch (e) {
  failed = true;
  console.error(e);
  await page?.screenshot({ path: `${OUT}/failure.png` }).catch(() => {});
} finally {
  await browser?.close();
  cleanup();
}
process.exit(failed ? 1 : 0);
