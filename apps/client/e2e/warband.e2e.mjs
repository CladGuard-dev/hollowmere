// A warband out in the world against the real server on a phone-sized screen: choosing it, calling it, its orders, and the pad's LB chord and wheel.
// Needs what wardenry.e2e.mjs needs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { createRequire } from 'node:module';
import { chromium } from 'playwright-core';
import { PROTOCOL_VERSION } from '@hollowmere/shared';
import { World, spawnMonsters } from '@hollowmere/world';

const WebSocket = createRequire(new URL('../../server/package.json', import.meta.url))('ws');
const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8099), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4199), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2534);
const OUT = process.env.E2E_SHOTS ?? '/tmp/warbandshots';
mkdirSync(OUT, { recursive: true });
const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const env = { ...process.env, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
const server = spawn('node', ['../server/dist/main.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
const web = spawn('pnpm', ['exec', 'vite', 'preview', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
const cleanup = () => { server.kill(); try { process.kill(-web.pid); } catch {} smtp.close(); };
const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();

let failed = false, browser;
const check = (ok, what) => { console.log(`${ok ? '✓' : '✗'} ${what}`); if (!ok) failed = true; };
try {
  for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok) break; } catch {} await sleep(200); }
  const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' });
  const id = Date.now().toString(36).slice(-5);
  const u = { name: `Cole${id}`, email: `cole${id}@example.com`, password: 'correct horse battery' };
  if (process.env.REDIS_URL) execFileSync('redis-cli', ['-u', process.env.REDIS_URL, 'flushdb']);
  const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
  if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
  for (let i = 0; i < 100 && !inbox.length; i++) await sleep(200);
  const text = inbox.at(-1).body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  await api('/auth/verify-email', { token: text.match(/token=([A-Za-z0-9_-]{20,})/)[1] });
  // a seasoned keeper of companions, put down in the wild among creatures that start fights
  const world = new World();
  const W = world.data.W;
  const wild = spawnMonsters(world).filter((m) => ['thornwolf', 'boar', 'mudling', 'duskbear'].includes(m.kind) && m.y > world.data.deepwildY + 60);
  const open = (x, y) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (!world.passable(x + dx, y + dy)) return false; return true; };
  let spot = null;
  for (const m of wild) { for (let dx = 4; dx <= 8 && !spot; dx++) if (open(m.x + dx, m.y)) spot = [m.x + dx, m.y]; if (spot) break; }
  const me = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}')`;
  if (!sql(`UPDATE characters SET x = ${spot[0]}, y = ${spot[1]} WHERE id = ${me} RETURNING 1`).trim()) throw new Error('no character to move yet');
  sql(`DELETE FROM character_deeds WHERE deed = 'E00' AND character_id = ${me}`);
  for (const skill of ['companion', 'hitpoints', 'defence']) sql(`INSERT INTO character_skills (character_id, skill, xp) VALUES (${me}, '${skill}', 14000000) ON CONFLICT (character_id, skill) DO UPDATE SET xp = 14000000`);
  sql(`INSERT INTO character_beasts (character_id, data) VALUES (${me}, '{"trial": true}') ON CONFLICT (character_id) DO UPDATE SET data = '{"trial": true}'`);
  browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const context = await browser.newContext({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await context.addInitScript(() => {
    const pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e)', connected: false, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })) };
    navigator.getGamepads = () => [pad.connected ? pad : null];
    // the server's word can be stopped, to take a picture of a moment that lasts a second
    const own = Object.getOwnPropertyDescriptor(WebSocket.prototype, 'onmessage');
    Object.defineProperty(WebSocket.prototype, 'onmessage', { ...own, set(fn) { own.set.call(this, fn && ((ev) => { if (!globalThis.__hold) fn(ev); })); } });
    globalThis.__pad = { on() { pad.connected = true; dispatchEvent(new Event('gamepadconnected')); }, set(i, v) { pad.buttons[i] = { value: v, pressed: v > 0.5 }; } };
  });
  const p = await context.newPage();
  p.setDefaultTimeout(300_000);
  p.setDefaultNavigationTimeout(600_000);
  p.on('pageerror', (e) => { console.error('page error:', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); failed = true; });
  await p.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' });
  await p.fill('#le', u.email);
  await p.fill('#lp', u.password);
  await p.locator('#do-login').dispatchEvent('click');
  await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { timeout: 300_000 });
  const tidy = () => p.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); });
  for (let i = 0; i < 4; i++) { await sleep(700); await tidy(); }
  const shot = async (name) => { await sleep(2500); await p.screenshot({ path: `${OUT}/${name}.png` }); console.log(`  picture: ${name}`); };
  const wb = () => p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.warband());
  const until = (fn, what) => p.waitForFunction(fn, null, { polling: 300, timeout: 60_000 }).then(() => check(true, what), () => check(false, what));
  const tap = (sel) => p.evaluate((s) => document.querySelector(s)?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })), sel);
  await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(12, 0));
  const journal = async () => { await p.evaluate(() => { document.querySelector('#tabs button[data-t=quests]').click(); document.querySelector('[data-j=beasts]').click(); }); await p.waitForSelector('[data-bs="wb-out"]'); await sleep(800); };
  await journal();
  check(await p.locator('[data-wb]').count() === 5, 'five places at Companion 99');
  await p.locator('[data-wb="1"]').dispatchEvent('click');
  await sleep(1500);
  await shot('1_choose');
  await p.locator('[data-bs="wb-out"]').dispatchEvent('click');
  await until(() => globalThis.HOLLOWMERE_DEBUG.warband()?.units.length === 5, 'five beasts answer the call');
  await p.evaluate(() => { document.getElementById('sheet')?.classList.remove('open'); });
  await sleep(1500);
  const clear = await p.evaluate(() => {
    const r = (q) => document.querySelector(q).getBoundingClientRect();
    const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const pips = r('#wb-pips');
    return ['#orbs', '#mini', '#track', '#compass'].filter((q) => hit(pips, r(q)));
  });
  check(!clear.length, `the health pips stand clear beside the health orb (${clear})`);
  await shot('2_out');
  const wheelPick = async (a) => { await tap('#wb-orders [data-order="wheel"]'); await tap(`#wb-wheel [data-order="${a}"]`); };
  await tap('#wb-orders [data-order="wheel"]');
  check(await p.isVisible('#wb-wheel [data-order="flank"]') && await p.isVisible('#wb-wheel [data-order="dismiss"]'), 'Orders opens the wheel');
  await shot('2b_wheel');
  await tap('#wb-wheel [data-order="stance"]');
  check(!(await p.isVisible('#wb-wheel')), 'and a choice closes it');
  await wheelPick('stance');
  await sleep(1500);
  await tap('#wb-orders [data-order="attack"]');
  await until(() => globalThis.HOLLOWMERE_DEBUG.warband()?.target, 'attack: set on a wild creature');
  await wheelPick('flank');
  await sleep(2500);
  await p.evaluate(() => { document.getElementById('sheet')?.classList.remove('open'); });
  await shot('3_fight');
  console.log('  chat:', (await p.evaluate(() => document.getElementById('chat').textContent)).slice(-400), JSON.stringify(await wb()));
  await p.setViewportSize({ width: 860, height: 412 });
  await sleep(2000);
  await shot('3b_sideways');
  await tap('#wb-orders [data-order="wheel"]');
  await shot('3c_sideways_wheel');
  await tap('#wb-orders [data-order="wheel"]');
  await p.setViewportSize({ width: 412, height: 860 });
  await sleep(1500);
  /* a second keeper walks up: their beasts must show too */
  const o = { name: `Wren${id}`, email: `wren${id}@example.com`, password: 'correct horse battery' };
  await api('/auth/register', { email: o.email, password: o.password, displayName: o.name, over13: true, mode: 'wayfarer' });
  for (let i = 0; i < 100 && inbox.at(-1).to !== o.email; i++) await sleep(200);
  await api('/auth/verify-email', { token: inbox.at(-1).body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).match(/token=([A-Za-z0-9_-]{20,})/)[1] });
  const theirs = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${o.name}')`;
  const other = await api('/auth/login', { email: o.email, password: o.password });
  const join = () => new Promise((done, fail) => {
    const ws = new WebSocket(`ws://127.0.0.1:${SERVER_PORT}/ws`, { headers: { origin: env.PUBLIC_ORIGIN } });
    ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token: other.accessToken })));
    ws.on('message', (d) => JSON.parse(d).t === 'welcome' && done(ws));
    ws.on('error', fail);
  });
  /* put down beside us before they first come in */
  sql(`DELETE FROM character_deeds WHERE deed = 'E00' AND character_id = ${theirs}`);
  for (const skill of ['hitpoints', 'defence']) sql(`INSERT INTO character_skills (character_id, skill, xp) VALUES (${theirs}, '${skill}', 14000000) ON CONFLICT (character_id, skill) DO UPDATE SET xp = 14000000`);
  sql(`UPDATE characters SET x = ${spot[0] + 2}, y = ${spot[1]} WHERE id = ${theirs} RETURNING 1`);
  const friend = await join();
  await sleep(3000);
  friend.send(JSON.stringify({ t: 'wb', seq: 1, a: 'call' }));
  await until(() => globalThis.HOLLOWMERE_DEBUG.warbandSeen() >= 1, "another player's beast is seen");
  await shot('3d_friend');
  friend.close();
  await until(() => globalThis.HOLLOWMERE_DEBUG.warbandSeen() === 0, 'and goes when they do');
  await wheelPick('scatter');
  await until(() => globalThis.HOLLOWMERE_DEBUG.warband().units.some((x) => x[6] === 'FLANK_SCATTER'), 'scatter');
  await shot('4_scatter');

  await p.evaluate(() => globalThis.__pad.on());
  const set = (i, v) => p.evaluate(([i, v]) => globalThis.__pad.set(i, v), [i, v]);
  const frames = () => p.evaluate(() => new Promise((done) => { let n = 0; const go = () => (++n < 4 ? requestAnimationFrame(go) : done()); requestAnimationFrame(go); }));
  const press = async (i) => { await set(i, 1); await frames(); await set(i, 0); await frames(); await sleep(300); };
  await press(0);
  await set(4, 1); await frames();
  await press(13);
  await until(() => globalThis.HOLLOWMERE_DEBUG.warband().units.every((x) => x[6] === 'HOLD_POSITION' || !x[4]), 'LB + D-pad Down: hold');
  await press(15);
  check(!(await p.isVisible('#wb-wheel')), 'a tapped D-pad Right leaves no wheel behind');
  await set(15, 1); await frames(); await sleep(400);
  check(await p.isVisible('#wb-wheel'), 'LB + D-pad Right held: the order wheel');
  await shot('5_wheel');
  await set(15, 0); await set(4, 0); await frames();
  await p.keyboard.press('c');
  await sleep(1500);
  await journal();
  await p.locator('[data-bs="wb-out"]').dispatchEvent('click');
  await until(() => !globalThis.HOLLOWMERE_DEBUG.warband(), 'sent home');
  check(!(await p.isVisible('#wb-pips')), 'and gone from the screen');
} catch (e) {
  console.error(e);
  failed = true;
} finally {
  await browser?.close();
  cleanup();
  process.exit(failed ? 1 : 0);
}
