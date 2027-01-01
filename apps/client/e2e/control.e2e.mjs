// Deepwild control against the real server on a phone-sized screen: take a site, empty its vault, meet the wagon.
// Needs what wardenry.e2e.mjs needs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { controlSites, World } from '@hollowmere/world';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8099), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4199), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2534);
const OUT = process.env.E2E_SHOTS ?? '/tmp/controlshots';
mkdirSync(OUT, { recursive: true });
const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const env = { ...process.env, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
// holds outlive a restart, so an earlier run's must go before the server reads them
execFileSync('psql', [process.env.DATABASE_URL, '-qc', 'DELETE FROM control_sites'], { stdio: 'inherit' });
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
  // an ordinary player, put down beside Castellan Brannoc
  const world = new World().data;
  const mine = controlSites(new World())[0];
  const moved = sql(`UPDATE characters SET x = ${mine.x + 2}, y = ${mine.y + 2} WHERE account_id = (SELECT id FROM accounts WHERE display_name = '${u.name}') RETURNING 1`);
  if (!moved.trim()) throw new Error('no character to move yet');
  sql(`UPDATE accounts SET role = 'admin' WHERE display_name = '${u.name}'`);
  sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) VALUES ((SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}'), 'equipment', 6, 'tallow_lantern', 1) ON CONFLICT DO NOTHING`);
  /* strong enough that nothing out here starts on them */
  for (const skill of ['attack', 'strength', 'defence', 'hitpoints']) sql(`INSERT INTO character_skills (character_id, skill, xp) VALUES ((SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}'), '${skill}', 14000000) ON CONFLICT (character_id, skill) DO UPDATE SET xp = 14000000`);
  // and past the starting yard, which would otherwise keep a new character in
  sql(`DELETE FROM character_deeds WHERE deed = 'E00' AND character_id IN (SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}')`);
  browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const context = await browser.newContext({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await context.addInitScript(() => {
    const pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e)', connected: false, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })) };
    navigator.getGamepads = () => [pad.connected ? pad : null];
    // the server's word can be stopped, to take a picture of a moment that lasts a second
    const own = Object.getOwnPropertyDescriptor(WebSocket.prototype, 'onmessage');
    Object.defineProperty(WebSocket.prototype, 'onmessage', { ...own, set(fn) { globalThis.__ws = this; own.set.call(this, fn && ((ev) => { if (!globalThis.__hold) fn(ev); })); } });
    globalThis.__pad = { on() { pad.connected = true; dispatchEvent(new Event('gamepadconnected')); }, set(i, v) { pad.buttons[i] = { value: v, pressed: v > 0.5 }; } };
  });
  // which shaders are built once the game is up: the Bastion should need none (warm.js)
  await context.addInitScript(() => {
    globalThis.__linked = [];
    const P = WebGL2RenderingContext.prototype, link = P.linkProgram;
    P.linkProgram = function (program) {
      const src = this.getAttachedShaders(program).map((s) => this.getShaderSource(s)).join('\n');
      const name = (src.match(/#define SHADER_NAME (\w+)/) || [])[1] || '';
      const defs = [...new Set([...src.matchAll(/^#define (\w+)( .*)?$/gm)].map((m) => m[1]))].filter((d) => /^(USE_|FLAT|DOUBLE|FLIP|TONE|DEPTH)/.test(d));
      globalThis.__linked.push(`${name} ${defs.join(',').replace(/USE_/g, '')}`);
      return link.call(this, program);
    };
  });
  const p = await context.newPage();
  p.setDefaultTimeout(300_000);
  p.setDefaultNavigationTimeout(600_000);
  p.on('pageerror', (e) => { console.error('page error:', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); failed = true; });
  await p.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' });
  await p.fill('#le', u.email);
  await p.fill('#lp', u.password);
  await p.click('#do-login');
  await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { timeout: 300_000 });
  const tidy = () => p.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); });
  for (let i = 0; i < 4; i++) { await sleep(700); await tidy(); }
  const shot = async (name) => { await sleep(2500); await p.screenshot({ path: `${OUT}/${name}.png` }); console.log(`  picture: ${name}`); };
  const ctl = () => p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.control());
  const until = (fn, what) => p.waitForFunction(fn, null, { polling: 300, timeout: 150_000 }).then(() => check(true, what), () => check(false, what));
  const chat = (text) => p.evaluate((t) => { const c = document.getElementById('chatin'); c.value = t; c.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }, text);
  const tap = (sel) => p.evaluate((s) => document.querySelector(s)?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })), sel);
  await p.evaluate(() => { for (const n of ['dwgate', 'sheet']) document.getElementById(n)?.classList.remove('open'); });
  await until(() => globalThis.HOLLOWMERE_DEBUG.control().sites.length === 3, 'the three sites are told');
  await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(13, 0));
  await until(() => globalThis.HOLLOWMERE_DEBUG.control().sites[0][4] > 15, 'standing in the ring takes it');
  check(await p.isVisible('#ctl-panel'), 'the site panel shows');
  await shot('1_taking');
  // half way, from far enough off to see the whole ring
  await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(19, 0));
  await until(() => globalThis.HOLLOWMERE_DEBUG.control().sites[0][4] >= 48, 'half taken');
  await shot('1b_half');
  await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(13, 0));
  await until(() => { const s = globalThis.HOLLOWMERE_DEBUG.control().sites[0]; return s[3] && s[8]; }, 'taken after a minute');
  await chat('/vaults');
  await until(() => globalThis.HOLLOWMERE_DEBUG.control().sites[0][7] > 0, 'the vault is filled');
  await shot('2_held');
  await tap('#ctl-panel .bar');
  await shot('2b_open');
  await tap('#ctl-panel .take');
  await until(() => globalThis.HOLLOWMERE_DEBUG.control().sites[0][7] === 0, 'the vault is emptied');
  await chat('/wagon here');
  await until(() => globalThis.HOLLOWMERE_DEBUG.control().wagon, 'a wagon sets out');
  check(await p.isVisible('#ctl-wagon'), 'its direction shows');
  await shot('3_wagon');
  await p.setViewportSize({ width: 860, height: 412 });
  await shot('4_sideways');
  await p.setViewportSize({ width: 412, height: 860 });
  console.log('  state:', JSON.stringify(await ctl()));
  // each site from a little way off, its landmark whole
  for (const [i, site] of controlSites(new World()).entries()) {
    await p.goto('about:blank');
    await sleep(2500);
    sql(`UPDATE characters SET x = ${site.x}, y = ${site.y + 1} WHERE account_id = (SELECT id FROM accounts WHERE display_name = '${u.name}')`);
    await p.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' });
    await sleep(3000);
    if (await p.isVisible('#do-login')) {
      await p.fill('#le', u.email);
      await p.fill('#lp', u.password);
      await p.click('#do-login');
    }
    await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online() && globalThis.HOLLOWMERE_DEBUG.control().sites.length === 3, null, { timeout: 300_000 });
    for (let k = 0; k < 3; k++) { await sleep(700); await tidy(); }
    await p.evaluate(() => { for (const n of ['dwgate', 'sheet']) document.getElementById(n)?.classList.remove('open'); globalThis.HOLLOWMERE_DEBUG.view(18, 0); });
    // the whole screen to the world, so that the landmark and ring can be judged
    await p.addStyleTag({ content: '#side,#view > *:not(canvas){display:none!important} #app{grid-template-rows:minmax(0,1fr)!important;grid-template-columns:1fr!important}' });
    await p.evaluate(() => dispatchEvent(new Event('resize')));
    await shot(`5_far_${site.key}`);
  }
} catch (e) {
  console.error(e);
  failed = true;
} finally {
  await browser?.close();
  cleanup();
  process.exit(failed ? 1 : 0);
}
