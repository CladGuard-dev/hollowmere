// A quest taken on, worked and handed in on a phone-sized screen against the real server, then the journal
// looked at on a PC one. Needs PostgreSQL and Redis running (DATABASE_URL, REDIS_URL), a build of the server
// and client, psql and Chrome (CHROME_PATH). E2E_THREE_DIR serves three.js where the CDN cannot be reached.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { World } from '@hollowmere/world';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8094), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4194), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2529);
const OUT = process.env.E2E_SHOTS ?? '/tmp/questshots';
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
  // these play as characters from before the starter courtyard, in the village
  execFileSync('psql', [process.env.DATABASE_URL, '-qtAc', "DELETE FROM character_deeds WHERE deed = 'E00'"]);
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

  // Stand the new character beside the Duskwater innkeeper, with the fishing a quest asks for and logs in the bank.
  const world = new World();
  let stand;
  for (let y = 0; y < world.H && !stand; y++) for (let x = 0; x < world.W && !stand; x++) {
    const o = world.object(x, y);
    if (o?.t === 'npc' && o.k === 'inn' && o.home === 'Duskwater') stand = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [x + a, y + b]).find(([a, b]) => world.passable(a, b));
  }
  // A first visit settles the new character on the current map; after that it can be moved.
  page = await open(phone);
  await page.context().close();
  await stopped(() => {
    sql(`UPDATE characters SET x = ${stand[0]}, y = ${stand[1]} WHERE id = ${cid}`);
    sql(`UPDATE character_skills SET xp = 1200 WHERE skill = 'fishing' AND character_id = ${cid}`);
    sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) VALUES (${cid}, 'bank', 0, 'ash_logs', 40)`);
  });

  page = await open(phone);
  await journal();
  check((await page.textContent('.dd-renown b')).trim() === '0', 'a new character has no Renown');
  await card('E02');
  check(await page.locator('.dd-card .dd-no').count() > 0, 'a locked quest shows what is missing');
  await shot('phone_1_journal_locked');
  await card('E03');
  await shot('phone_2_journal_ready');
  await card('E07');
  check(await page.locator('.dd-card li.dd-stored', { hasText: 'in your bank' }).count() === 1, 'logs in the bank get the amber tick');
  await page.locator('li.dd-stored').evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await shot('phone_3_journal_bank_tick');
  await card('E03');
  await page.click('#panel [data-pin="E03:-1"]');
  check((await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.pin()?.label)) === 'The innkeeper in Duskwater', 'the start can be pinned');
  await shot('phone_4_map_pin');

  await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.speak('inn', 'Duskwater'));
  await page.waitForSelector('#box [data-deed]');
  await shot('phone_5_offer');
  await page.click('#box [data-deed]');
  await journal();
  await wait(() => document.querySelector('#track .tq')?.textContent.includes('Net 8 minnows'));
  check(true, 'taking it on puts it in the tracker');
  const foot = await page.evaluate(() => Math.max(...['track', 'fairhud'].map((id) => document.getElementById(id)?.getBoundingClientRect().bottom ?? 0)));
  console.log(`  the cards at top left end at ${Math.round(foot)}px`);
  await card('E03');
  check((await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.pin()?.step)) === 0, 'the pin moves on to the first step by itself');
  await page.click('#panel [data-pin="E03:0"]'); // off
  await page.click('#panel [data-pin="E03:0"]'); // and on again, which opens the map there
  await shot('phone_6_step_pin_on_map');
  await page.click('#tabs [data-t=pack]');
  await shot('phone_7_world_beacon');

  // The catching itself is covered by the server tests: here the count is set and the fish put in the pack.
  await page.context().close();
  await stopped(() => {
    sql(`UPDATE character_deeds SET step = 1 WHERE deed = 'E03' AND character_id = ${cid}`);
    sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) SELECT ${cid}, 'inventory', g, 'raw_minnow', 1 FROM generate_series(20, 27) g`);
  });
  page = await open(phone);
  await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.speak('inn', 'Duskwater'));
  await page.waitForSelector('#box [data-deed]:not([disabled])');
  await shot('phone_8_hand_over');
  await page.click('#box [data-deed]');
  await wait(() => document.getElementById('chatlog').textContent.includes('Quest complete: Duskwater Driftnets'));
  await page.evaluate(() => document.getElementById('dlg').classList.remove('open'));
  await journal();
  await wait(() => document.querySelector('.dd-renown b').textContent.trim() === '1');
  check(await page.evaluate(() => !globalThis.HOLLOWMERE_DEBUG.inv().some((s) => s.startsWith('raw_minnow'))), 'the minnows were taken and 1 Renown given');
  await card('E03');
  await shot('phone_9_journal_done');
  await page.locator('#panel').evaluate((e) => e.scrollTo(0, 0));
  await shot('phone_10_journal_top');

  await page.context().close();
  page = await open(pc);
  await journal();
  await card('E07');
  await shot('pc_1_journal');
  await page.click('#panel [data-pin="E07:0"]');
  await shot('pc_2_map_pin');
  await page.click('#tabs [data-t=quests]');
  await page.click('#panel [data-j=ach]');
  check((await page.textContent('#panel')).includes('Favour'), 'the old points read as Favour');
  await shot('pc_3_favour');
} catch (e) {
  failed = true;
  console.error(e);
  await page?.screenshot({ path: `${OUT}/failure.png` }).catch(() => {});
} finally {
  await browser?.close();
  cleanup();
}
process.exit(failed ? 1 : 0);
