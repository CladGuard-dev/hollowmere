// A whole outing with a simulated Xbox controller, against the real server: walking, a fight, the satchel, the
// Deepwild line, streamer mode, and a Crucible match. No mouse and no taps once signed in.
//   DATABASE_URL (a throwaway hm_pad* database is wiped), REDIS_URL; build first. Pictures go to E2E_SHOTS.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { World, spawnMonsters } from '../../../packages/world/dist/node.js';
import { xpForLevel } from '../../../packages/shared/dist/index.js';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8113), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 5413), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2613);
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

try {
  await up();
  const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
  if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
  await api('/auth/verify-email', { token: await token(u.email) });
  const ch = Number(sql(`select id from characters where name='${u.name}'`));
  sql(`update accounts set role='admin' where display_name='${u.name}'`);
  sql(`insert into renown_gate_passes(account_id) select account_id from characters where id=${ch} on conflict do nothing`);
  for (const [skill, lv] of [['attack', 75], ['strength', 80], ['defence', 80], ['hitpoints', 99], ['ranged', 80], ['magic', 80]]) sql(`insert into character_skills(character_id,skill,xp) values (${ch},'${skill}',${xpForLevel(lv)}) on conflict (character_id,skill) do update set xp=excluded.xp`);
  sql(`delete from item_slots where character_id=${ch}`);
  const inv = [['palefin', 1], ['minnow', 1], ['true_fire_vial', 1], ['nightwatch_draught', 1], ['silk_wick', 1], ['tallow_lantern', 1], ['ash_staff_fire', 1], ['duskiron_longsword', 1], ['spoil_key', 1], ['tin_arrows', 60], ['coins', 184230], ['chalkbone_buckler', 1], ['hearthstone', 1], ['bonespine_whip', 1]];
  const known = new Set(JSON.parse(execFileSync('node', ['-e', "import('../../packages/game-data/dist/index.js').then(g=>console.log(JSON.stringify(g.loadGameData().items.map(i=>i.key))))"], { encoding: 'utf8' })));
  const pack = inv.filter(([k]) => known.has(k)), jewels = [...known];
  const wear = [[0, 'blightthorn_whip'], [8, jewels.find((k) => k === 'gloomstone_lantern_torc')], [9, jewels.find((k) => /signet/.test(k))]].filter(([, k]) => k);
  sql(`insert into item_slots(character_id,container,slot,item_key,qty) values ${[...pack.map(([k, n], i) => `(${ch},'inventory',${i},'${k}',${n})`), ...wear.map(([s, k]) => `(${ch},'equipment',${s},'${k}',1)`)].join(',')}`);
  sql("delete from character_deeds where deed = 'E00'");
  const start = { world: [prey.x + 4, prey.y + 3], up: [prey.x + 4, prey.y + 3], side: [prey.x + 4, prey.y + 3], line: gate, crucible: [239, 909] };
  put(...start[PARTS[0]]);
  browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--ignore-gpu-blocklist'] });
  await enter(PHONE[process.env.PAD_SHAPE ?? PARTS[0]]);

  if (PARTS.includes('world')) {
    let d = await now();
    check(d.mode === 'GAMEPAD', 'pressing a button puts the controller in hand', JSON.stringify(d));
    check(await shown('#pad-bar'), 'the button prompts are on screen');
    // walking follows the camera, and stops when the stick comes back
    await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(10.5, 0));
    const from = d.at;
    await stick('L', 0, 1); await sleep(2600); await stick('L', 0, 0);
    d = await now(); await sleep(1500);
    const rest = await now();
    check(d.at[1] - from[1] >= 2 && Math.abs(d.at[0] - from[0]) <= 1, 'pulling the stick back walks towards the camera', JSON.stringify([from, d.at]));
    check(cheb(...rest.at, ...d.at) <= 2, 'and letting go stops', JSON.stringify([d.at, rest.at]));
    await stick('L', 0.1, 0.1); await saw(); await sleep(700); await stick('L', 0, 0);
    check(!(await saw()).some((p) => p.t === 'move'), 'a stick resting in the dead zone does nothing');
    const yaw = (await now()).yaw; await stick('R', 1, 0); const turned = await until((x) => x.yaw < yaw - 0.3, 4000); await stick('R', 0, 0);
    check(!!turned, 'the right stick turns the camera');
    await press('RS'); await sleep(900);
    await shot('1_world');
    // the wheel
    await down('LT'); await sleep(500); await stick('R', -1, 0); await sleep(300); await shot('2_wheel');
    await press('B'); await stick('R', 0, 0); await lift('LT'); await sleep(300);
    // the satchel, by category
    await press('LT'); await sleep(400);
    check(await shown('#pad-satchel'), 'a quick tap of LT opens the satchel');
    await shot('3_satchel');
    await press('RB'); await sleep(300); await shot('3b_consumables');
    await press('Y'); await press('UP'); await press('RB'); await press('RB');
    check(/Spoil Key/.test(await page.textContent('#pad-satchel .grid')), 'LB and RB jump to the Spoil Keys');
    // dropping something dear must be held
    await press('LB'); await press('LB'); await press('LB'); // Equipped
    const n = await page.evaluate(() => [...document.querySelectorAll('#pad-satchel .grid button')].findIndex((b) => /Bonespine/.test(b.textContent)));
    for (let i = 0; i < 16 && !/Bonespine/.test((await now()).focus ?? ''); i++) await press(await page.evaluate((n) => { const a = document.querySelector('.pad-on').getBoundingClientRect(), b = document.querySelectorAll('#pad-satchel .grid button')[n].getBoundingClientRect(); return b.x > a.x + 9 ? 'RIGHT' : b.x < a.x - 9 ? 'LEFT' : b.y > a.y ? 'DOWN' : 'UP'; }, n));
    check(n >= 0 && /Bonespine/.test((await now()).focus ?? ''), 'the D-pad reaches the whip', JSON.stringify(await now()));
    await press('X'); await sleep(400);
    for (let i = 0; i < 8 && !/^Drop/.test((await now()).focus ?? ''); i++) await press('RIGHT');
    check(/^Drop/.test((await now()).focus ?? ''), 'X opens its options, and Drop can be chosen', JSON.stringify(await now()));
    await saw(); await press('A', 250); await sleep(900);
    check(!(await saw()).some((p) => p.action === 'drop') && await shown('#sheet.open'), 'letting go of Drop early does nothing at all');
    await down('A'); await until((x) => x.hold > 0.5, 3000); await snap('4_hold'); await sleep(1200); await lift('A');
    check((await saw()).filter((p) => p.t === 'item' && p.action === 'drop').length === 1, 'holding it drops it, once');
    await press('B'); await sleep(300); if (await shown('#pad-satchel')) await press('B');
    // streamer mode from the pad
    await page.evaluate(() => { globalThis.__pad.set(8, 1); globalThis.__pad.set(9, 1); }); await sleep(400); await page.evaluate(() => { globalThis.__pad.set(8, 0); globalThis.__pad.set(9, 0); }); await sleep(500);
    check((await now()).streamer && /•••/.test(await page.textContent('#side')), 'View and Menu together hide the coins', await page.textContent('#pts'));
    await sleep(700);
    await page.evaluate(() => { globalThis.__pad.set(8, 1); globalThis.__pad.set(9, 1); }); await sleep(400); await page.evaluate(() => { globalThis.__pad.set(8, 0); globalThis.__pad.set(9, 0); }); await sleep(400);
    check(!(await now()).streamer, 'and again shows them');
    // a fight
    const foe = await page.evaluate((k) => (globalThis.HOLLOWMERE_DEBUG.wild(k)?.sid ?? globalThis.HOLLOWMERE_DEBUG.foe()), prey.kind);
    await page.evaluate((id) => globalThis.HOLLOWMERE_DEBUG.attackWild(id), foe);
    d = await until((x) => x.context === 'COMBAT_DEEPWILD', 30_000);
    check(!!d, 'a fight switches the layout', JSON.stringify(await now()));
    await press('RS'); d = await now();
    check(d.lock !== null, 'pressing the right stick locks the nearest threat', JSON.stringify(d));
    await saw(); await press('X'); await press('X'); await sleep(300);
    check((await saw()).filter((p) => p.t === 'special').length === 1, 'two quick presses of X ask for one special');
    await sleep(1200); await press('A'); await sleep(1800); await shot('5_fight');
    await down('LT'); await sleep(600);
    check((await saw()).some((p) => p.t === 'style' && p.style === 'defence'), 'holding LT takes the Defensive stance');
    await shot('6_guard'); await lift('LT'); await sleep(300);
    check((await saw()).some((p) => p.t === 'style' && p.style !== 'defence'), 'and letting go gives the old one back');
    await press('LEFT'); await sleep(1400);
    check(await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.pad() && globalThis.__sent.some((p) => p.action === 'equip')), 'left on the D-pad takes up the staff');
    await saw(); await press('RB'); await sleep(300);
    check((await saw()).some((p) => p.t === 'magic' && p.action === 'spell'), 'with a staff in hand RB steps through its spells');
    const before = await now();
    await press('Y'); await sleep(1400); const sent = await saw();
    check(sent.some((p) => p.action === 'equip'), 'Y goes back to the last weapon', JSON.stringify([before, sent, await page.textContent('#pad-toast')]));
    // the pad is pulled out mid-stride
    await stick('L', 0, 1); await sleep(900); await saw(); await page.evaluate(() => globalThis.__pad.off()); await sleep(700);
    const last = (await saw()).filter((p) => p.t === 'move').at(-1);
    d = await now();
    check(last && cheb(last.to.x, last.to.y, ...d.at) <= 2 && d.mode !== 'GAMEPAD' && !(await shown('#pad-bar')), 'unplugging it stops you and puts the prompts away', JSON.stringify([last, d]));
  }

  if (PARTS[0] === 'up' || PARTS[0] === 'side') {
    const way = PARTS[0] === 'up' ? 'upright' : 'sideways';
      await neat('#pad-bar span:not(.pg)', `${way}: the button bar fits`); await shot(`p_${way}_1_world`);
      for (const t of ['LT', 'RT']) {
        await down(t); await sleep(500); await stick('R', 1, 0); await sleep(300);
        await neat('#pad-wheel>svg, #cru-top>*', `${way}: the ${t} wheel fits`); check((await page.textContent('#pad-wheel .hubt')).trim().length > 3, `${way}: its middle names the choice`); await shot(`p_${way}_2_wheel_${t}`);
        await press('B'); await stick('R', 0, 0); await lift(t); await sleep(300);
      }
      await press('LT'); await sleep(400);
      await neat('#pad-satchel nav span:not(.pg), #pad-satchel .keys>span', `${way}: the satchel's tabs and keys fit`); await shot(`p_${way}_3_satchel`);
      for (let i = 0; i < 30 && !/Bonespine/.test((await now()).focus ?? ''); i++) await press(i % 10 === 9 ? 'DOWN' : 'RIGHT');
      await press('X'); await sleep(400);
      for (let i = 0; i < 8 && !/^Drop/.test((await now()).focus ?? ''); i++) await press(way === 'upright' ? 'DOWN' : 'RIGHT');
      check(/^Drop/.test((await now()).focus ?? ''), `${way}: Drop can be reached`, JSON.stringify(await now()));
      await down('A'); await until((x) => x.hold > 0.4, 3000); await neat('#pad-hold', `${way}: the hold ring fits`); await snap(`p_${way}_4_hold`); await lift('A');
      await press('B'); await sleep(300); if (await shown('#pad-satchel')) await press('B');
      await page.evaluate((k) => globalThis.HOLLOWMERE_DEBUG.attackWild(globalThis.HOLLOWMERE_DEBUG.wild(k)?.sid ?? globalThis.HOLLOWMERE_DEBUG.foe()), prey.kind);
      await until((x) => x.context === 'COMBAT_DEEPWILD', 20_000); await press('RS'); await sleep(900);
      await neat('#pad-bar span:not(.pg)', `${way}: the fighting bar fits`); await shot(`p_${way}_6_bar`); await down('LT'); await sleep(500);
      await neat('#pad-four>div', `${way}: the four quick choices fit`); await shot(`p_${way}_5_fight`); await lift('LT');
  }

  if (PARTS.includes('line')) {
    if (PARTS[0] !== 'line') { await stopped(() => put(...gate)); await enter(); }
    await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(10.5, 0));
    await stick('L', 0, -1);
    for (let i = 0; i < 60 && !(await shown('#dwwarn.open')); i++) await sleep(150);
    check(await shown('#dwwarn.open'), 'walking at the Deepwild line with the stick is stopped, though the warning was switched off');
    await stick('L', 0, 0); await sleep(500);
    let d = await now();
    check(d.at[1] >= LINE, 'on the safe side', JSON.stringify([d.at, LINE]));
    for (let i = 0; i < 4 && (await now()).focus !== 'dw-enter'; i++) await press(i % 2 ? 'LEFT' : 'RIGHT');
    for (let i = 0; i < 4 && (await now()).focus !== 'dw-enter'; i++) await press(i % 2 ? 'UP' : 'DOWN');
    await press('A', 200); await sleep(900);
    check(await shown('#dwwarn.open'), 'a tap of A does not cross');
    await down('A'); await until((x) => x.hold > 0.5, 3000); await snap('7_line'); await sleep(1200); await lift('A');
    check(!(await shown('#dwwarn.open')), 'holding A does');
    await stick('L', 0, -1); d = await until((x) => x.at[1] < LINE - 2, 15_000); await stick('L', 0, 0);
    check(!!d && (await now()).context === 'COMBAT_DEEPWILD', 'and the stick then walks in', JSON.stringify(await now()));
    await sleep(1500); await press('VIEW'); await sleep(300);
    check(/Your mark/.test(await page.textContent('#pad-card')), 'View shows the depth and your mark');
    await shot('8_depth'); await press('B');
    await stick('L', 0, 1); await until((x) => x.at[1] > LINE + 1, 20_000); await stick('L', 0, 0); await sleep(500);
    await stick('L', 0, -1); for (let i = 0; i < 60 && !(await shown('#dwwarn.open')); i++) await sleep(150); await stick('L', 0, 0);
    check(await shown('#dwwarn.open'), 'coming back out, the next trip is asked about again');
    await press('B'); await sleep(300);
    check(!(await shown('#dwwarn.open')), 'B turns back');
    await press('MENU'); await sleep(400);
    await page.evaluate(() => document.querySelector('#padset').scrollIntoView({ block: 'start' })); await page.evaluate(() => { document.querySelector('#padset details').open = true; });
    await shot('9_settings');
    const oath = await page.evaluate(() => !!document.querySelector('#ooath'));
    if (oath) {
      for (let i = 0; i < 40 && (await now()).focus !== 'ooath'; i++) await press('UP');
      for (let i = 0; i < 20 && (await now()).focus !== 'ooath'; i++) await press('DOWN');
      if (check((await now()).focus === 'ooath', 'the D-pad reaches the Red Oath', JSON.stringify(await now()))) {
        await saw(); await press('A', 200); await sleep(600);
        check(!(await saw()).some((p) => p.t === 'dwset'), 'a tap does not swear it');
        await press('A', 1400); await sleep(400);
        check((await saw()).some((p) => p.t === 'dwset' && p.oath === true), 'a hold does');
      }
    }
    await press('B');
  }

  if (PARTS.includes('crucible')) {
    if (PARTS[0] !== 'crucible') { await stopped(() => put(239, 909)); await enter(); }
    await page.evaluate(() => { const c = document.getElementById('chatin'); c.value = '/crucible min 1'; c.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    let d = await until((x) => /Cael/.test(x.ahead ?? ''), 6000);
    if (!d) { await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.speak('cael')); } else await press('A');
    await page.waitForSelector('#cru-camp.open [data-queue]', { timeout: 20_000 });
    check(!!d, 'A speaks to the Ferryman', JSON.stringify(await now()));
    for (let i = 0; i < 8 && !/Join/.test((await now()).focus ?? ''); i++) await press(i < 4 ? 'DOWN' : 'UP');
    await press('A');
    await page.waitForFunction(() => /ACTIVE|SHRINKING/.test(globalThis.HOLLOWMERE_DEBUG.crucible()?.state ?? ''), null, { polling: 400, timeout: 90_000 });
    await sleep(1500);
    check((await now()).context === 'CRUCIBLE', 'the island has its own layout', JSON.stringify(await now()));
    await neat('#pad-bar span:not(.pg), #cru-top, #cru-bar button, #cru-forfeit, #chat', 'its button bar and its own buttons keep clear of each other'); await shot('9b_crucible');
    await press('VIEW'); await sleep(200); await neat('#pad-card', 'the Gloom map fits'); await shot('10_gloom_map'); await press('VIEW');
    await down('LT'); await sleep(500); await stick('R', 1, 0); await sleep(300); await neat('#pad-wheel>svg', 'the vials wheel fits'); await shot('10b_vials'); await press('B'); await stick('R', 0, 0); await lift('LT'); await sleep(300);
    await down('RT'); await sleep(500); await stick('R', 0, -1); await sleep(300); await shot('11_strikes'); await press('B'); await stick('R', 0, 0); await lift('RT');
    await press('MENU'); await sleep(400);
    check(await shown('#cru-sure.open'), 'Menu asks about forfeiting');
    for (let i = 0; i < 3 && (await now()).focus !== 'Forfeit'; i++) await press('RIGHT');
    await saw(); await press('A', 200); await sleep(900);
    check(!(await saw()).some((p) => p.a === 'forfeit'), 'a tap does not forfeit');
    await down('A'); await until((x) => x.hold > 0.5, 3000); await neat('#pad-hold', 'the hold ring fits'); await snap('12_forfeit'); await sleep(1200); await lift('A');
    check((await saw()).filter((p) => p.a === 'forfeit').length === 1, 'a hold does');
  }
} catch (e) {
  failed = true;
  console.error(e);
  await page?.screenshot({ path: `${SHOTS}/error.png` }).catch(() => {});
} finally {
  await browser?.close();
  cleanup();
  process.exit(failed ? 1 : 0);
}
