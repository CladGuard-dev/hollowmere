// Every minigame but the Crucible (controller.e2e.mjs plays that) joined and left with a simulated Xbox pad.
//   DATABASE_URL (a throwaway hm_pad* database is wiped), REDIS_URL; build first. GAMES=vault,forge to pick some.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { World, spawnMonsters } from '../../../packages/world/dist/node.js';
import { xpForLevel } from '../../../packages/shared/dist/index.js';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8116), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 5416), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2616);
const SHOTS = process.env.E2E_SHOTS ?? '/tmp/padshots', PARTS = (process.env.PARTS ?? 'world,line,crucible').split(',');
const DATABASE_URL = process.env.DATABASE_URL ?? 'postgres://hollowmere:hollowmere@localhost:5432/hm_pad', REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379/9';
mkdirSync(SHOTS, { recursive: true });
const sql = (q) => execFileSync('psql', [DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qAtc', q], { encoding: 'utf8' }).trim();
if (new URL(DATABASE_URL).pathname.startsWith('/hm_pad')) sql('SET client_min_messages=warning; DROP SCHEMA IF EXISTS drizzle CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public;');

const world = new World(), spawns = spawnMonsters(world), LINE = world.data.deepwildY;
const cheb = (a, b, x, y) => Math.max(Math.abs(a - x), Math.abs(b - y));
const open = (x, y, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (!world.passable(x + i, y + j)) return false; return true; };
// beside something slow to die, on open ground south of the line
const prey = ['quarry_golem', 'bog_wyrm', 'bog_horror', 'wyvern'].flatMap((k) => spawns.filter((m) => m.kind === k && m.y > LINE + 60 && open(m.x, m.y, 2) && open(m.x + 4, m.y + 3, 1)))[0];
let gate; // open ground on both sides of the line, with nothing hostile by
for (let x = 300; x < world.data.W - 300 && !gate; x += 5) if (open(x, LINE + 3, 5) && open(x, LINE - 6, 5) && !spawns.some((m) => cheb(m.x, m.y, x, LINE) < 14)) gate = [x, LINE + 6];
console.log('  fight by', JSON.stringify(prey), 'line at', gate, LINE);

const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const env = { ...process.env, DATABASE_URL, REDIS_URL, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '0.0.0.0', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
const serve = () => spawn('node', ['../server/dist/main.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
let server = serve();
const lan = Object.values(networkInterfaces()).flat().find((n) => n.family === 'IPv4' && !n.internal)?.address ?? '127.0.0.1';
const web = spawn('pnpm', ['exec', 'vite', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
const cleanup = () => { server.kill(); try { process.kill(-web.pid); } catch {} smtp.close(); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cleanup(); process.exit(1); });
const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
const token = async (to) => { const mail = () => inbox.filter((m) => m.to === to).at(-1); for (let i = 0; i < 100 && !mail(); i++) await sleep(200); return mail().body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).match(/token=([A-Za-z0-9_-]{20,})/)[1]; };
const up = async () => { for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok) return; } catch {} await sleep(200); } throw new Error('the server did not start'); };
const stopped = async (change) => { const gone = new Promise((r) => server.once('exit', r)); server.kill(); await gone; change(); server = serve(); await up(); };

let failed = false, browser, page;
const check = (ok, what, more = '') => { if (!ok) failed = true; console.log(ok ? '✓' : '✗', what, ok ? '' : more); return ok; };
const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const now = () => page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.pad());
const down = (b, v = 1) => page.evaluate(([i, v]) => globalThis.__pad.set(i, v), [B[b], v]);
const lift = (b) => down(b, 0);
/** Held for a few frames by the page's own clock, so that a slow picture cannot turn a tap into a hold. */
const press = async (b, ms = 0) => { await page.evaluate(([i, ms]) => new Promise((done) => { globalThis.__pad.set(i, 1); const t = performance.now(); let n = 0; const go = () => (++n < 2 || performance.now() - t < ms ? requestAnimationFrame(go) : (globalThis.__pad.set(i, 0), requestAnimationFrame(() => requestAnimationFrame(done)))); requestAnimationFrame(go); }), [B[b], ms]); await sleep(150); };
const stick = (side, x, y) => page.evaluate(([i, x, y]) => globalThis.__pad.axis(i, x, y), [side === 'L' ? 0 : 2, x, y]);
const until = async (f, ms = 20_000) => { const end = Date.now() + ms; let d; while (Date.now() < end) { d = await now(); if (f(d)) return d; await sleep(120); } return null; };
/** Freezes the page on one fully drawn frame while the picture is taken, so that a hold does not run on behind it. */
/* drawing in software is a few frames a second, too slow to press buttons by: the world is only drawn for a picture */
const shot = async (name) => { await sleep(300); await snap(name); };
const SHAPE = process.env.PAD_SHAPE ? `${process.env.PAD_SHAPE}_` : ''; // PAD_SHAPE=up or side plays a part at a phone's size
const snap = async (name) => { name = SHAPE + name; await page.evaluate(() => globalThis.__snap()); await page.screenshot({ path: `${SHOTS}/${name}.png` }); await page.evaluate(() => globalThis.__thaw()); console.log('  picture:', name); };
const shown = (sel) => page.evaluate((s) => { const e = document.querySelector(s); return !!e && e.getBoundingClientRect().width > 2; }, sel);
const saw = () => page.evaluate(() => globalThis.__sent.splice(0));

const u = { name: `Pad${Date.now().toString(36).slice(-5)}`, password: 'correct horse battery' };
u.email = `${u.name.toLowerCase()}@example.com`;
/** Everything written on the pad's own furniture is on the screen, and no two labels of a wheel share a place. */
const tidy = (sel) => page.evaluate((sel) => {
  const seen = [...document.querySelectorAll(sel)].map((e) => [e.textContent.trim().slice(0, 24), e.getBoundingClientRect()]).filter(([, r]) => r.width > 0), bad = [];
  seen.forEach(([t, r], i) => {
    if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) bad.push(`${t} is cut off`);
    for (const [u, q] of seen.slice(i + 1)) if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 1) bad.push(`${t} is on ${u}`);
  });
  return seen.length ? bad : ['nothing there'];
}, sel);
const neat = async (sel, what) => { const bad = await tidy(sel); check(!bad.length, what, bad.join(', ')); };

const PHONE = { up: { width: 412, height: 860 }, side: { width: 860, height: 412 } };
async function enter(size = { width: 1180, height: 664 }) {
  execFileSync('redis-cli', ['-u', REDIS_URL, 'flushdb']);
  await page?.context().close();
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: 2, ...(size.width < 900 && { isMobile: true, hasTouch: true }) });
  page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on('pageerror', (e) => check(false, `page error: ${e.message}`, (e.stack ?? '').split('\n').slice(1, 4).join(' | ')));
  await page.addInitScript(() => {
    localStorage.setItem('hm_quality', 'low'); localStorage.setItem('hm_nowarn', '1');
    // midday, so that the pictures can be read
    const real = Date.now.bind(Date), off = 0.46 * 1_440_000 - (real() % 1_440_000); Date.now = () => real() + off;
    const pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e)', connected: false, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })), vibrationActuator: { playEffect: async (_, o) => { globalThis.__rumbles.push(o); } } };
    const raf = requestAnimationFrame.bind(globalThis); let held = [], state = 0, done = null;
    globalThis.requestAnimationFrame = (cb) => raf((t) => { if (state === 2) { held.push(cb); return; } cb(t); if (state === 1 && globalThis.__drawn) { state = 2; done(); } });
    globalThis.__snap = () => new Promise((r) => { done = r; globalThis.__drawn = false; state = 1; globalThis.__draw = true; });
    globalThis.__thaw = () => { globalThis.__draw = false; state = 0; const h = held; held = []; h.forEach((cb) => requestAnimationFrame(cb)); };
    globalThis.__rumbles = []; globalThis.__sent = [];
    const send = WebSocket.prototype.send; WebSocket.prototype.send = function (d) { try { const p = JSON.parse(d); if (p.t !== 'ping') globalThis.__sent.push(p); } catch {} return send.call(this, d); };
    navigator.getGamepads = () => [pad.connected ? pad : null];
    globalThis.__pad = { on() { pad.connected = true; dispatchEvent(new Event('gamepadconnected')); }, off() { pad.connected = false; dispatchEvent(new Event('gamepaddisconnected')); }, set(i, v) { pad.buttons[i] = { value: v, pressed: v > 0.5 }; }, axis(i, x, y) { pad.axes[i] = x; pad.axes[i + 1] = y; } };
  });
  await page.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' });
  await page.fill('#le', u.email); await page.fill('#lp', u.password); await page.click('#do-login');
  await page.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { polling: 200 });
  for (let i = 0; i < 4; i++) { await sleep(600); await page.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); }); }
  await page.evaluate(() => { const r = globalThis.__dbg.renderer, real = r.render.bind(r); r.render = (sc, cam) => { if (globalThis.__draw || sc !== globalThis.__dbg.scene) { real(sc, cam); if (cam === globalThis.__dbg.camera && !r.getRenderTarget()) globalThis.__drawn = true; } }; });
  await page.evaluate(() => globalThis.__pad.on());
  await press('B');
  console.log('  frames a second:', await page.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const go = () => (performance.now() - t > 2000 ? r(n / 2) : (n++, requestAnimationFrame(go))); go(); })));
}
const put = (x, y) => sql(`update characters set x=${x}, y=${y}, hitpoints=99 where name='${u.name}'`);

/* ---------- each minigame: joined, played a moment, left and come back from, all on the pad ---------- */
const at = (test) => { for (let y = 0; y < world.data.H; y++) for (let x = 0; x < world.data.W; x++) if (test(world.data.obj[y * world.data.W + x])) return [x, y]; throw new Error('not in the world'); };
const beside = ([x, y]) => [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [0, 2], [2, 0], [-2, 0]].map(([i, j]) => [x + i, y + j]).find(([a, b]) => world.passable(a, b));
const buttons = () => page.evaluate(() => [...document.querySelectorAll('.cru-veil.open button, #lb-veil.open button, [id$="-bar"] button, [id$="-quit"], [id$="-leave"], #lb-chip')].filter((e) => e.getBoundingClientRect().width > 2 && !e.disabled && getComputedStyle(e).visibility !== 'hidden').map((e) => e.textContent.trim().replace(/\s+/g, ' ')));
/** Steps the pad's choice about until it rests on a button that reads so, then presses A. */
async function choose(re) {
  const walk = ['DOWN', 'DOWN', 'DOWN', 'RIGHT', 'DOWN', 'LEFT', 'UP', 'RIGHT', 'UP', 'UP', 'LEFT', 'UP', 'RIGHT', 'RIGHT', 'DOWN', 'DOWN', 'LEFT', 'LEFT', 'UP', 'UP', 'UP', 'UP', 'DOWN', 'DOWN', 'DOWN', 'DOWN', 'DOWN', 'DOWN', 'DOWN', 'DOWN'];
  for (let i = 0; i <= walk.length; i++) {
    const f = await page.evaluate(() => document.querySelector('.pad-on')?.textContent.trim() ?? null);
    if (f && re.test(f.replace(/\s+/g, ' '))) { await press('A'); return true; }
    if (i < walk.length) await press(walk[i]);
  }
  console.log('  could not reach', String(re), 'among', JSON.stringify(await buttons()), 'choice on', (await now()).focus);
  return false;
}
const things = () => sql(`select string_agg(container||':'||slot||':'||item_key||':'||qty, ',' order by container, slot) from item_slots where character_id=(select id from characters where name='${u.name}')`);
const where = () => page.evaluate(() => { const d = globalThis.HOLLOWMERE_DEBUG; const p = d.me?.() ?? d.player?.(); return p ? [p.x, p.y] : null; });
const inClass = (c) => page.evaluate((c) => document.body.classList.contains(c), c);
const wait = async (f, ms = 60_000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await f()) return true; await sleep(400); } return false; };
const GAMES = [
  { id: 'crucible', skip: true },
  { id: 'longnight', npc: 'sexton', start: /go alone/i, cls: 'vigil', quit: /^flee/i, yes: /flee|yes/i },
  { id: 'vault', npc: 'vey', off: [1, 1], start: /^go down/i, cls: 'vlt', quit: /give up/i, yes: /give up/i },
  { id: 'gallows', npc: 'crane', start: /^ride/i, cls: 'gal', quit: /give up/i },
  { id: 'convoy', npc: 'hesk', start: /join|sign on|set out|take/i, cls: 'cvy', quit: /leave run/i, yes: /^leave$/i },
  { id: 'forge', npc: 'ulla', start: /rival|race|alone/i, cls: 'fw', quit: /^leave$/i, yes: /^leave$/i },
  { id: 'liarsbones', obj: 'bones' },
];

try {
  await up();
  const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
  if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
  await api('/auth/verify-email', { token: await token(u.email) });
  const ch = Number(sql(`select id from characters where name='${u.name}'`));
  sql(`insert into renown_gate_passes(account_id) select account_id from characters where id=${ch} on conflict do nothing`);
  for (const [skill, lv] of [['attack', 75], ['strength', 80], ['defence', 80], ['hitpoints', 99], ['ranged', 80], ['magic', 80]]) sql(`insert into character_skills(character_id,skill,xp) values (${ch},'${skill}',${xpForLevel(lv)}) on conflict (character_id,skill) do update set xp=excluded.xp`);
  browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--ignore-gpu-blocklist'] });
  await enter(PHONE.up);
  await stopped(() => sql(`delete from character_deeds where character_id=${ch} and deed='E00'`));
  for (const g of GAMES.filter((g) => !g.skip && (!process.env.GAMES || process.env.GAMES.split(',').includes(g.id)))) {
    console.log(`== ${g.id}`);
    try {
      const keeper = at((o) => (g.npc ? o?.t === 'npc' && o.k === g.npc : o?.t === g.obj)), spot = g.off ? [keeper[0] + g.off[0], keeper[1] + g.off[1]] : beside(keeper);
      await stopped(() => put(...spot));
      await enter(PHONE.up);
      const before = things();
      if (g.id === 'liarsbones') {
        await press('MENU');
        check(await choose(/play|dice table/i), 'the table opens from the pad', JSON.stringify(await buttons()));
        await sleep(1200);
        check(await choose(/take a seat/i), 'sits down', JSON.stringify(await buttons()));
        await sleep(1500);
        await choose(/deal/i); await sleep(2500);
        console.log('  table buttons:', JSON.stringify(await buttons()));
        await choose(/^leave|stand up/i); await sleep(800);
        if ((await buttons()).some((t) => /^leave$/i.test(t))) await choose(/^leave$/i);
        await sleep(1000);
        check(!(await buttons()).some((t) => /liar!|^claim/i.test(t)), 'leaves the table', JSON.stringify(await buttons()));
        for (let i = 0; i < 3; i++) await press('B');
      } else {
        await press('A');
        check(await wait(async () => (await buttons()).length > 0, 15_000), 'A talks and the camp panel opens', `ahead: ${(await now()).ahead}, at ${spot}`);
        console.log('  camp buttons:', JSON.stringify((await buttons()).slice(0, 6)));
        check(await choose(g.start), 'starts from the pad');
        await sleep(1500); if (!(await inClass(g.cls)) && (await buttons()).some((t) => /go down now/i.test(t))) await choose(/go down now/i);
        check(await wait(() => inClass(g.cls), 90_000), 'is taken into the game');
        await sleep(4000);
        for (let i = 0; i < 2 && !(await buttons()).some((t) => g.quit.test(t)); i++) await press('B');
        const here = JSON.stringify(saw());
        await stick('L', 0, -1); await sleep(2500); await stick('L', 0.9, 0); await sleep(2500); await stick('L', 0, 0);
        const sent = await saw();
        console.log('  in the game the stick sent:', [...new Set(sent.map((p) => p.t))].join(',') || 'nothing');
        console.log('  game buttons:', JSON.stringify(await buttons()));
        await shot(`${g.id}_in`);
        await press('MENU');
        check(await choose(g.quit), 'Menu reaches the way out');
        if (g.yes) { await sleep(800); check(await choose(g.yes), 'and confirms it'); }
        check(await wait(async () => !(await inClass(g.cls)), 40_000), 'is brought back');
        await sleep(2500);
        await shot(`${g.id}_after`);
        for (let i = 0; i < 3; i++) await press('B');
        check(await wait(async () => (await buttons()).filter((t) => !/dice table|liar/i.test(t)).length === 0, 10_000), 'and nothing is left over the screen', JSON.stringify(await buttons()));
      }
      await sleep(1500);
      await stopped(() => {});
      check(things() === before, 'has the same things as before', `${before} -> ${things()}`);
    } catch (e) { check(false, `${g.id} broke off: ${e.message}`); }
  }
} finally {
  await browser?.close().catch(() => {});
  cleanup();
}
console.log(failed ? 'FAILED' : '✓ finished');
process.exit(failed ? 1 : 0);
