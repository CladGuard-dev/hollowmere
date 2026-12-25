// A new character played through Wayfarer's Reach by tapping, on a phone-sized screen against the real
// server, and looked at on a PC one. Needs PostgreSQL and Redis running (DATABASE_URL, REDIS_URL), a build of
// the server and client, psql and Chrome (CHROME_PATH). E2E_THREE_DIR serves three.js where the CDN cannot be reached.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { World, courtyardOf } from '@hollowmere/world';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8096), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4196), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2531);
const OUT = process.env.E2E_SHOTS ?? '/tmp/courtshots';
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
  const u = { name: `Arr${id}`, email: `arr${id}@example.com`, password: 'correct horse battery' };
  const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
  if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
  await api('/auth/verify-email', { token: await token(u.email) });

  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const open = async (opts) => {
    const context = await browser.newContext(opts);
    const p = await context.newPage();
    const local = process.env.E2E_THREE_DIR;
    if (local) await p.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net/, (route) => {
      const u = route.request().url(), file = u.endsWith('three.min.js') ? 'build/three.min.js' : u.split('three@0.128.0/')[1];
      return route.fulfill({ path: `${local}/${file}`, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
    });
    // every ground marker on, to see them and the courtyard together
    await p.addInitScript(() => localStorage.setItem('hm_marks', JSON.stringify({ nodes: true, fish: true, safe: true, boss: true })));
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

  const world = new World(), court = courtyardOf(world.data);
  const tile = (name) => court.marks[name][1] * world.W + court.marks[name][0];
  const dbg = (fn, arg) => page.evaluate(fn, arg);
  const use = (name) => dbg((i) => globalThis.HOLLOWMERE_DEBUG.use(i), tile(name));
  const closeAll = () => dbg(() => { for (const n of ['dlg', 'intro', 'sheet']) document.getElementById(n)?.classList.remove('open'); });
  const step = (text, timeout = 240_000) => wait((t) => document.querySelector('#track b')?.textContent.includes(t), text, timeout).then(() => console.log(`✓ now: ${text}`));
  const tab = (t) => page.click(`#tabs [data-t=${t}]`);
  const has = (item) => wait((k) => globalThis.HOLLOWMERE_DEBUG.inv().some((s) => s.startsWith(k + 'x')), item, 240_000);
  const slot = (item) => dbg((k) => globalThis.HOLLOWMERE_DEBUG.slot(k), item);
  const packTap = async (item, choose) => { await tab('pack'); await page.click(`#panel [data-p="${await slot(item)}"]`); if (choose) await page.locator('#sheet button', { hasText: choose }).click(); };
  const talk = async () => { await use('guide'); await page.waitForSelector('#dlg.open'); };

  page = await open(phone);
  await step('Talk to Wren the Guide', 60_000);
  check(await dbg(([a, b]) => Math.abs(globalThis.HOLLOWMERE_DEBUG.pos()[0] - a) < 2 && Math.abs(globalThis.HOLLOWMERE_DEBUG.pos()[1] - b) < 2, [court.spawn.x, court.spawn.y]), 'a new character wakes in the courtyard');
  await sleep(6000);
  await shot('phone_01_arrival');
  await talk();
  await shot('phone_02_wren');
  await closeAll();
  await step('Chop an ash log');
  await use('tree');
  await has('ash_logs');
  await shot('phone_03_chopping');
  await step('Light a fire');
  await packTap('ash_logs', 'Light');
  await step('Catch a minnow');
  await use('pond');
  await has('raw_minnow');
  await shot('phone_04_spring');
  await step('Cook the minnow');
  await use('fire');
  await step('Mine a lump of tin ore');
  await use('rock');
  await has('tin_ore');
  await step('Smelt a tin bar');
  await use('furnace');
  await has('tin_bar');
  await step('Forge a tin dagger');
  await use('anvil');
  await sleep(4000);
  await use('anvil');
  await page.waitForSelector('#box [data-make=forge_tin_dagger]');
  await shot('phone_05_anvil');
  await page.click('#box [data-make=forge_tin_dagger]');
  await has('tin_dagger');
  await closeAll();
  await step('Wield your tin dagger');
  await packTap('tin_dagger');
  await step('Kill a courtyard rat');
  await closeAll();
  await dbg(([x, y]) => globalThis.HOLLOWMERE_DEBUG.walkTo(x, y), [court.marks.pen[0], court.marks.pen[1] + 3]);
  await sleep(5000);
  await tab('pack');
  await shot('phone_06_rat_pen');
  await dbg(() => globalThis.HOLLOWMERE_DEBUG.attackNearest('courtyard_rat'));
  await step('Put something in the bank chest');
  await use('chest');
  await page.waitForSelector('#box #da');
  await shot('phone_07_bank');
  await page.click('#box #da');
  await closeAll();
  await step('Open your Journal');
  await tab('quests');
  await page.click('#panel [data-j=quests]');
  await step("Tell Wren you're ready");
  await page.click('#panel [data-open=E00]').catch(() => {});
  await shot('phone_08_journal');
  await tab('pack');
  await use('gate');
  await wait(() => document.getElementById('chatlog').textContent.includes('The gate is shut fast'));
  check(true, 'the gate stays shut until Wren is told');
  await shot('phone_09_gate_shut');
  await talk();
  await wait(() => document.getElementById('chatlog').textContent.includes('Quest complete: The Wayfarer'));
  await shot('phone_10_complete');
  await closeAll();
  await step('Speak to Elder Mabry');
  await use('gate');
  await wait(([y]) => globalThis.HOLLOWMERE_DEBUG.pos()[1] < y, [court.y0]);
  check(true, 'the gate lets them out, and the village story carries on');
  await sleep(5000);
  await shot('phone_11_outside');
  await tab('quests');
  await page.click('#panel [data-j=quests]');
  await page.waitForSelector('.dd-renown');
  check((await page.textContent('.dd-renown b')).trim() === '1', 'the arrival paid 1 Renown');
  await shot('phone_12_renown');
  await page.context().close();

  // A second new character, only to be looked at on a PC screen.
  u.name = `Pcr${id}`; u.email = `pcr${id}@example.com`;
  await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
  await api('/auth/verify-email', { token: await token(u.email) });
  page = await open(pc);
  await sleep(8000);
  await shot('pc_1_arrival');
  await dbg(([x, y]) => globalThis.HOLLOWMERE_DEBUG.walkTo(x, y), [court.marks.pen[0], court.marks.pen[1] + 6]);
  await sleep(6000);
  await page.mouse.move(400, 380);
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 500);
  await sleep(5000);
  await shot('pc_2_whole_yard');
  await tab('map');
  await shot('pc_3_map');
  await page.context().close();

  // A character from before the courtyard: no free Renown, and the yard is theirs to visit if they like.
  u.name = `Old${id}`; u.email = `old${id}@example.com`;
  await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
  await api('/auth/verify-email', { token: await token(u.email) });
  const cid = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}')`;
  await stopped(() => execFileSync('psql', [env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qc', `DELETE FROM character_deeds WHERE character_id = ${cid}; UPDATE characters SET x = ${court.outside.x}, y = ${court.outside.y} WHERE id = ${cid}`]));
  page = await open(phone);
  await sleep(6000);
  await journal();
  check((await page.textContent('.dd-renown b')).trim() === '0', 'an older character gets no free Renown');
  await card('E00');
  await shot('phone_13_old_journal');
  await page.click('#panel [data-pin="E00:-1"]');
  await tab('pack');
  await shot('phone_14_old_pin');
  await use('gate');
  await wait(([y]) => globalThis.HOLLOWMERE_DEBUG.pos()[1] > y, [court.y0]);
  check(true, 'the gate lets an older character in');
  await use('guide');
  await page.waitForSelector('#dlg.open');
  await shot('phone_15_old_offer');
  await page.locator('#box button.sel').click();
  await wait(() => document.getElementById('chatlog').textContent.includes('Quest started: The Wayfarer'));
  check(true, 'they take the quest up by choice');
  await closeAll();
  await use('gate');
  await wait(([y]) => globalThis.HOLLOWMERE_DEBUG.pos()[1] < y, [court.y0]);
  check(true, 'and can walk out again part way through');
  await sleep(4000);
  await shot('phone_16_old_outside');
} catch (e) {
  failed = true;
  console.error(e);
  await page?.screenshot({ path: `${OUT}/failure.png` }).catch(() => {});
} finally {
  await browser?.close();
  cleanup();
}
process.exit(failed ? 1 : 0);
