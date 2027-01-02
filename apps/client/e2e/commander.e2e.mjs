// Commander Mode against the real server on a phone-sized screen: command a squad from the war map, then fight in one.
// Needs what wardenry.e2e.mjs needs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';
import { World } from '@hollowmere/world';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8099), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4199), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2534);
const OUT = process.env.E2E_SHOTS ?? '/tmp/commandershots';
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
  // an ordinary player, put down beside Marshal Cael
  const data = new World().data;
  const at = data.obj.findIndex((o) => o?.t === 'npc' && o.k === 'cael');
  const moved = sql(`UPDATE characters SET x = ${(at % data.W) + 1}, y = ${Math.floor(at / data.W) + 1} WHERE account_id = (SELECT id FROM accounts WHERE display_name = '${u.name}') RETURNING 1`);
  if (!moved.trim()) throw new Error('no character to move yet');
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
  /* the server's word passes through here, so a picture can be given things to show that nobody built */
  let extra = null;
  await p.routeWebSocket(/\/ws/, (ws) => {
    const server = ws.connectToServer();
    server.onMessage((msg) => {
      if (extra && typeof msg === 'string' && msg.includes('"cmd"')) {
        const q = JSON.parse(msg);
        if (q.t === 'cmd' && q.on) return ws.send(JSON.stringify({ ...q, things: [...q.things, ...extra.things], pings: [...q.pings, ...extra.pings] }));
      }
      ws.send(msg);
    });
  });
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
  const shot = async (name, wait = 2500) => { await sleep(wait); await p.screenshot({ path: `${OUT}/${name}.png` }); console.log(`  picture: ${name}`); };
  const state = () => p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.commander());
  const until = (fn, what) => p.waitForFunction(fn, null, { polling: 300, timeout: 150_000 }).then(() => check(true, what), () => check(false, what));
  const chat = (text) => p.evaluate((t) => { const c = document.getElementById('chatin'); c.value = t; c.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }, text);
  const press = (sel) => p.evaluate((s) => { const b = document.querySelector(s); b?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); b?.click(); }, sel);
  const byText = (scope, text) => p.evaluate(([s, t]) => [...document.querySelectorAll(`${s} button`)].find((b) => b.textContent.trim() === t)?.click(), [scope, text]);
  /* a tap on the war map at a square of the island */
  const tapAt = (x, y) => p.evaluate(([x, y]) => {
    const c = document.querySelector('#cmd-view canvas'), r = c.getBoundingClientRect(), s = globalThis.HOLLOWMERE_DEBUG.commander(), W = c.width, H = c.height, tall = H > W, side = s.team ? -1 : 1;
    const k = tall ? Math.min(W / 36.8, H / 64) : Math.min(W / 64, H / 44.8), C = { x: 80, y: 716 };
    const px = tall ? W / 2 + (y - C.y) * side * k : W / 2 + (x - C.x) * side * k, py = tall ? H / 2 - (x - C.x) * side * k : H / 2 + (y - C.y) * side * k;
    c.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: r.left + (px * r.width) / W, clientY: r.top + (py * r.height) / H }));
  }, [x, y]);
  await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.commanderAsk('open'));
  await until(() => document.querySelector('#cmd-camp.open'), 'the war table opens');
  await shot('1_camp');
  await byText('#cmd-camp', 'Command');
  await until(() => globalThis.HOLLOWMERE_DEBUG.commander()?.role === 'commander', 'the match starts with them commanding');
  check(await p.isVisible('#cmd-map'), 'the war map covers the screen');
  await until(() => globalThis.HOLLOWMERE_DEBUG.commander().units.filter((u) => u[3]).length === 4, 'three sworn and a hound answer');
  check((await state()).foes.length === 0, 'the enemy is hidden at the start');
  await sleep(6000);
  await shot('2_map');
  const mine = (await state()).units.find((x) => x[3] && x[4] === 1);
  // a barrage first, while there is essence and nobody dying
  await until(() => globalThis.HOLLOWMERE_DEBUG.commander().essence >= 60, 'essence for a barrage');
  await press('#cmd-bar [data-a="barrage"]');
  await tapAt(mine[0] + 5, mine[1] - 2);
  /* the warning lasts less than a software-drawn screenshot takes, so the map itself is copied in the page */
  const warned = await p.evaluate(() => new Promise((done) => {
    const t0 = performance.now();
    const look = () => {
      if ((globalThis.HOLLOWMERE_DEBUG.commander()?.barrages.length ?? 0) > 0) return requestAnimationFrame(() => requestAnimationFrame(() => done(document.querySelector('#cmd-view canvas').toDataURL())));
      if (performance.now() - t0 > 20_000) return done(null);
      setTimeout(look, 50);
    };
    look();
  }));
  check(!!warned, 'the barrage is warned of');
  if (warned) writeFileSync(`${OUT}/4_barrage.png`, Buffer.from(warned.split(',')[1], 'base64'));
  // send them for the nearest cache
  const start = await state();
  const near = [...start.caches].sort((a, b) => Math.hypot(a[0] - mine[0], a[1] - mine[1]) - Math.hypot(b[0] - mine[0], b[1] - mine[1]))[0];
  await press('#cmd-bar [data-a="loot"]');
  await tapAt(near[0], near[1]);
  await until(() => globalThis.HOLLOWMERE_DEBUG.commander().pings.length > 0, 'a ping lands');
  await until(() => globalThis.HOLLOWMERE_DEBUG.commander().essence >= 45, 'they fetch the cache and essence builds');
  const now = (await state()).units.find((x) => x[3] && x[4] === 1) ?? mine;
  await press('#cmd-bar [data-a="ward"]');
  await tapAt(now[0] + 6, now[1] - 4);
  await press('#cmd-bar [data-a="wall"]');
  await tapAt(now[0] + 4, now[1]);
  await until(() => { const t = globalThis.HOLLOWMERE_DEBUG.commander()?.things ?? []; return t.some((x) => x[1] === 'ward') && t.some((x) => x[1] === 'wall'); }, 'a ward and a wall go up');
  await press('#cmd-bar [data-a="defend"]');
  await tapAt(now[0] + 2, now[1]);
  await until(() => globalThis.HOLLOWMERE_DEBUG.commander()?.units.some((u) => !u[3]), 'the enemy comes into sight');
  await shot('3_fight');
  await p.setViewportSize({ width: 860, height: 412 });
  await shot('5_sideways');
  await p.setViewportSize({ width: 412, height: 860 });
  await press('#cmd-top [data-a="leave"]');
  await until(() => !globalThis.HOLLOWMERE_DEBUG.commander(), 'leaving brings them home');
  await until(() => document.querySelector('#cmd-end.open'), 'the result card shows');
  await byText('#cmd-end', 'Back to camp');
  // and again as a fighter
  await sleep(3000);
  await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.commanderAsk('open'));
  await until(() => document.querySelector('#cmd-camp.open'), 'the war table opens again');
  await byText('#cmd-camp', 'Fight');
  await until(() => globalThis.HOLLOWMERE_DEBUG.commander()?.role === 'fighter', 'they cross as a fighter');
  await until(() => globalThis.HOLLOWMERE_DEBUG.commander().pings.length > 0, 'the simple commander gives an order');
  check(await p.isVisible('#cmd-hud'), 'the fighter panel shows');
  await sleep(4000);
  check((await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.commanderGear()))?.[0] === 'iron_shortsword', 'they wear the Reaver’s iron');
  await shot('6_fighter');
  await until(() => globalThis.HOLLOWMERE_DEBUG.commander().foes.length > 0, 'the fighter meets the enemy');
  // walk out to meet them
  for (let i = 0; i < 20; i++) {
    const s = await state();
    const me = s.units.find((u) => u[3] && u[4] === 0), near = s.units.filter((u) => !u[3]).sort((a, b) => Math.abs(a[0] - me[0]) - Math.abs(b[0] - me[0]))[0];
    if (near && Math.max(Math.abs(near[0] - me[0]), Math.abs(near[1] - me[1])) <= 5) break;
    const to = near ?? [80, 716];
    await p.evaluate(([x, y]) => globalThis.HOLLOWMERE_DEBUG.walkTo(x, y), [to[0], to[1]]);
    await sleep(2500);
  }
  await shot('7_melee');
  await p.setViewportSize({ width: 860, height: 412 });
  await shot('8_fighter_sideways');
  await p.setViewportSize({ width: 412, height: 860 });
  // what a commander can set down, stood about the fighter for a picture
  const here = (await state())?.units.find((u) => u[3] && u[4] === 0);
  if (here) {
    const [x, y] = here;
    extra = { things: [[9001, 'ward', x - 2, y - 2, 100, 1], [9002, 'shrine', x + 2, y - 2, 100, 1], [9003, 'wall', x + 2, y + 2, 100, 1]], pings: [['attack', x - 1, y - 4], ['defend', x - 3, y + 1]] };
    await shot('9_built', 4000);
    extra = null;
  }
  // and by one of the island's graves
  const graves = data.obj.flatMap((o, i) => (o?.t === 'cru' && o.k === 'crypt' ? [[i % data.W, Math.floor(i / data.W)]] : []));
  const from = (await state())?.units.find((u) => u[3] && u[4] === 0);
  if (from) {
    const [gx, gy] = graves.sort((a, b) => Math.hypot(a[0] - from[0], a[1] - from[1]) - Math.hypot(b[0] - from[0], b[1] - from[1]))[0];
    await p.evaluate(([x, y]) => globalThis.HOLLOWMERE_DEBUG.walkTo(x, y), [gx, gy + 2]);
    await shot('10_grave', 9000);
  }
  console.log('  state:', JSON.stringify(await state()).slice(0, 600));
} catch (e) {
  console.error(e);
  failed = true;
} finally {
  await browser?.close();
  cleanup();
  process.exit(failed ? 1 : 0);
}
