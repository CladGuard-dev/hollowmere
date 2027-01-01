// The Bastion and its warband against the real server on a phone-sized screen: touch buttons, then a stand-in pad.
// Needs what wardenry.e2e.mjs needs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { planBastion, World } from '@hollowmere/world';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8099), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4199), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2534);
const OUT = process.env.E2E_SHOTS ?? '/tmp/bastionshots';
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
  // an ordinary player, put down beside Castellan Brannoc
  const world = new World().data;
  const keeper = world.obj.findIndex((o) => o?.t === 'npc' && o.k === 'brannoc');
  const moved = sql(`UPDATE characters SET x = ${keeper % world.W}, y = ${Math.floor(keeper / world.W) + 2} WHERE account_id = (SELECT id FROM accounts WHERE display_name = '${u.name}') RETURNING 1`);
  if (!moved.trim()) throw new Error('no character to move yet');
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
  const bst = () => p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.bastion());
  const wb = () => p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.warband());
  const until = (fn, what) => p.waitForFunction(fn, null, { polling: 300, timeout: 120_000 }).then(() => check(true, what), () => check(false, what));
  const tap = (sel) => p.evaluate((s) => document.querySelector(s)?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })), sel);

  const bag = () => sql(`SELECT container, slot, item_key, qty FROM item_slots WHERE character_id = (SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}') ORDER BY 1, 2`);
  const where = await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.pos());
  const before = bag();
  await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(10, 0));
  await shot('0_brannoc');
  await p.evaluate((i) => globalThis.HOLLOWMERE_DEBUG.use(i), keeper);
  await p.waitForSelector('#bst-camp.open [data-press]');
  await shot('0b_panel');
  const warmed = await p.evaluate(() => globalThis.__linked.length);
  await p.click('#bst-camp button:has-text("Defend")');
  await until(() => globalThis.HOLLOWMERE_DEBUG.bastion() && globalThis.HOLLOWMERE_DEBUG.warband(), 'in the Bastion with a warband');
  await tidy();
  await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(14, 0));
  await sleep(4000);
  check((await wb()).units.length === 3, 'three beasts');
  check(await p.isVisible('#wb-pips') && await p.isVisible('#wb-orders') && !(await p.isVisible('#wb-pad')), 'health strip and order buttons show, no pad glyphs on touch');
  await shot('1_ready');

  await tap('#wb-orders [data-order="hold"]');
  await until(() => globalThis.HOLLOWMERE_DEBUG.warband().units.every((x) => x[6] === 'HOLD_POSITION'), 'Hold button: they hold');
  await tap('#wb-orders [data-order="follow"]');
  await until(() => globalThis.HOLLOWMERE_DEBUG.warband().units.every((x) => x[6] !== 'HOLD_POSITION'), 'Follow button: they come back');
  const gate = planBastion().gate[1];
  await p.evaluate(([x, y]) => globalThis.HOLLOWMERE_DEBUG.walkTo(x, y), [gate.x, gate.y + 2]);
  await p.waitForSelector('#bst-bar [data-what="barricade"]', { timeout: 60_000 }).catch(() => {});
  await tap('#bst-bar [data-what="barricade"]');
  await until(() => globalThis.HOLLOWMERE_DEBUG.bastion().wall > 0, 'barricade built');
  await shot('2_barricade');
  const pad = planBastion().pads[0];
  await p.evaluate(([x, y]) => globalThis.HOLLOWMERE_DEBUG.walkTo(x, y), [pad.x, pad.y]);
  await p.waitForSelector('#bst-bar [data-what="fire"]', { timeout: 60_000 }).catch(() => {});
  await shot('2b_offers');
  await tap('#bst-bar [data-what="fire"]');
  await until(() => globalThis.HOLLOWMERE_DEBUG.bastion().pads[0] === 'fire', 'a fire tower built on the marked square');
  await shot('2c_tower');
  await p.setViewportSize({ width: 860, height: 412 });
  await shot('3b_sideways');
  await p.setViewportSize({ width: 412, height: 860 });
  /* the signal drops, as on a locked phone: the place is kept and they come back to it */
  await p.evaluate(() => { globalThis.__dropped = globalThis.__ws; globalThis.__ws.close(); });
  await until(() => globalThis.__ws !== globalThis.__dropped && globalThis.HOLLOWMERE_DEBUG.bastion() && globalThis.HOLLOWMERE_DEBUG.warband(), 'after a dropped signal, back in the Bastion with the warband');
  await sleep(3000);
  await shot('2d_back');
  check(await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.bastion().pads[0] === 'fire'), 'and what was built still stands');
  await tap('#bst-bar [data-bst="horn"]');
  await until(() => globalThis.HOLLOWMERE_DEBUG.bastion().left > 0, 'war horn: wave 1');
  await sleep(2500);
  /* an order given before a foe is in reach does nothing, so give it again until one is */
  let set = false;
  for (let i = 0; i < 30 && !set; i++) {
    await p.keyboard.press('z');
    set = await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.warband().target, null, { polling: 100, timeout: 3000 }).then(() => true, () => false);
  }
  check(set, 'Z: they are set on a foe');
  /* a foe can fall before it is looked at: keep setting them on the next */
  let ringed = false;
  for (let i = 0; i < 30 && !ringed; i++) {
    await p.keyboard.press('z');
    ringed = await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.ringed().at, null, { polling: 100, timeout: 3000 }).then(() => true, () => false);
  }
  check(ringed, 'the ring is under their foe');

  await p.evaluate(() => globalThis.__pad.on());
  const press = async (b) => { await p.evaluate((i) => new Promise((done) => { globalThis.__pad.set(i, 1); let n = 0; const go = () => (++n < 3 ? requestAnimationFrame(go) : (globalThis.__pad.set(i, 0), requestAnimationFrame(() => requestAnimationFrame(done)))); requestAnimationFrame(go); }), b); await sleep(300); };
  await press(0); // wake the pad
  await press(13);
  await until(() => globalThis.HOLLOWMERE_DEBUG.warband().units.every((x) => x[6] === 'HOLD_POSITION'), 'D-pad Down: hold');
  await press(14);
  await until(() => globalThis.HOLLOWMERE_DEBUG.warband().units.every((x) => x[6] !== 'HOLD_POSITION'), 'D-pad Left: follow');
  let padSet = false;
  for (let i = 0; i < 30 && !padSet; i++) {
    await press(12);
    padSet = await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.warband().target, null, { polling: 100, timeout: 3000 }).then(() => true, () => false);
  }
  check(padSet, 'D-pad Up: attack');
  check(await p.isVisible('#wb-pad') && !(await p.isVisible('#wb-orders')), 'with a pad the glyph hint replaces the buttons');
  await shot('4_pad');

  // let the defence run, attacking what is nearest
  const seen = new Set();
  const started = Date.now();
  while (Date.now() - started < Number(process.env.E2E_NIGHT_MS ?? 150_000)) {
    const s = await bst();
    if (!s) break;
    if (!s.wait && !s.down) await p.evaluate(() => { const D = globalThis.HOLLOWMERE_DEBUG; const m = D.foe(); if (m) { D.attackWild(m); } });
    else if (s.wait && s.wave) await tap('#bst-bar [data-bst="horn"]');
    await press(12);
    if (s.wave === 2 && s.left && !seen.has(2)) {
      await press(12);
      const got = await p.waitForFunction(() => { if (!globalThis.HOLLOWMERE_DEBUG.ringed().at) return false; return (globalThis.__hold = true); }, null, { polling: 'raf', timeout: 4000 }).then(() => true, () => false);
      if (got) { seen.add(2); check(true, 'ring in wave 2'); await shot('5_wave2'); await p.evaluate(() => { globalThis.__hold = false; }); }
    }
    console.log('  ', JSON.stringify({ wave: s.wave, left: s.left, hp: s.hp, core: s.core, wall: s.wall, beasts: (await wb())?.units.map((x) => x[4]) }));
    await sleep(3000);
  }
  const late = await p.evaluate((n) => globalThis.__linked.slice(n), warmed);
  console.log(`  shaders built in the Bastion: ${late.length}`, late.join('\n    '));
  await p.waitForSelector('#bst-end.open', { timeout: 60_000 }).catch(async () => { await tap('#bst-bar [data-bst="leave"]'); await sleep(300); await tap('#bst-bar [data-bst="leave"]'); await p.waitForSelector('#bst-end.open'); });
  await shot('6_end_card');
  console.log('  card:', (await p.textContent('#bst-end')).replace(/\s+/g, ' ').trim());
  await p.click('#bst-end button');
  await sleep(5000);
  check(!(await bst()) && !(await p.isVisible('#wb-pips')), 'arena and warband gone from the screen');
  const after = await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.pos());
  check(Math.hypot(after[0] - where[0], after[1] - where[1]) < 3, `back where they started (${where} then ${after})`);
  /* the Castellan's pay is the one thing that may be new */
  const own = (t) => t.split('\n').filter((l) => !l.includes('|coins|')).join('\n');
  check(own(bag()) === own(before), 'carrying the same things, and the pay');
  await shot('7_back');
} catch (e) {
  console.error(e);
  failed = true;
} finally {
  await browser?.close();
  cleanup();
  process.exit(failed ? 1 : 0);
}
