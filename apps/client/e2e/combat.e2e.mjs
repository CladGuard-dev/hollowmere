// Two-player combat check: player B fights a bear with each kind of weapon while player A watches.
// Real server, real database, two Chrome pages on the dev server (which gives the camera rig). Test gear,
// levels and ammunition are written straight into the database; the server has no way to grant them.
// Needs PostgreSQL and Redis (DATABASE_URL, REDIS_URL), psql and Chrome (CHROME_PATH). Build first.
//   node e2e/combat.e2e.mjs            pictures go to E2E_SHOTS (/tmp/combat)
// A database whose name starts with hm_combat is emptied first, so every run is a fresh one.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { World, spawnMonsters } from '../../../packages/world/dist/node.js';
import { xpForLevel } from '../../../packages/shared/dist/index.js';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8093), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 5393), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2593);
const SHOTS = process.env.E2E_SHOTS ?? '/tmp/combat';
const DATABASE_URL = process.env.COMBAT_DATABASE_URL ?? 'postgres://hollowmere:hollowmere@localhost:5432/hm_combat';
const REDIS_URL = process.env.COMBAT_REDIS_URL ?? 'redis://localhost:6379/8';
mkdirSync(SHOTS, { recursive: true });
const sql = (q) => execFileSync('psql', [DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qAtc', q], { encoding: 'utf8' }).trim();
if (new URL(DATABASE_URL).pathname.startsWith('/hm_combat')) sql('SET client_min_messages=warning; DROP SCHEMA IF EXISTS drizzle CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public;');

const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const env = { ...process.env, DATABASE_URL, REDIS_URL, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
const server = spawn('node', ['../server/dist/main.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
const web = spawn('pnpm', ['exec', 'vite', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
const cleanup = () => { server.kill(); try { process.kill(-web.pid); } catch {} smtp.close(); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cleanup(); process.exit(1); });
const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
const token = async (to) => { const mail = () => inbox.filter((m) => m.to === to).at(-1); for (let i = 0; i < 100 && !mail(); i++) await sleep(200); if (!mail()) throw new Error(`no verification email reached ${to}`); const b = mail().body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))); return b.match(/token=([A-Za-z0-9_-]{20,})/)[1]; };

// a duskbear standing in open country, and where the two players start: B five tiles west, A to the south
const world = new World();
const open = (x, y, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (world.object(x + i, y + j) || ![0, 2, 8, 10].includes(world.tile(x + i, y + j))) return false; return true; };
const bear = spawnMonsters(world).filter((m) => m.kind === 'duskbear' && m.y > world.data.deepwildY + 40 && open(m.x, m.y, 7))[0];
if (!bear) throw new Error('no duskbear in open country');
const START = { A: [bear.x - 3, bear.y + 4], B: [bear.x - 6, bear.y] };
const LEVELS = { A: { attack: 99, strength: 99, defence: 99, hitpoints: 99 }, B: { attack: 40, strength: 1, defence: 99, hitpoints: 99, ranged: 20, magic: 20 } };
const PACK = ['tin_shortsword', 'tin_kite_shield', 'tin_twohander', 'ash_shortbow', 'ash_crossbow', 'ash_staff_water', 'ash_staff_fire', 'tin_battleaxe', 'tin_mace'];
const AMMO = ['tin_arrows', 'tin_bolts'];
const WORN = [[2, 'leather_reinforced_body'], [3, 'leather_heavy_chaps'], [5, 'leather_heavy_boots'], [7, 'leather_heavy_cloak']];

let failed = false;
const fail = (what) => { failed = true; console.error('✗', what); };
const check = (ok, what) => { if (!ok) fail(what); return ok; };
const ok = (what) => console.log('✓', what);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
let browser;
const pages = {};
try {
  for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok && (await fetch(`http://localhost:${WEB_PORT}/play.html`)).ok) break; } catch {} await sleep(200); }
  const id = Date.now().toString(36).slice(-5);
  const users = {};
  for (const [who, n] of [['A', 'Ash'], ['B', 'Bree']]) {
    const u = users[who] = { name: `${n}${id}`, email: `${n.toLowerCase()}${id}@example.com`, password: 'correct horse battery' };
    const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, mode: 'wayfarer' });
    if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
    await api('/auth/verify-email', { token: await token(u.email) });
    const ch = Number(sql(`select id from characters where name='${u.name}'`));
    sql(`update characters set x=${START[who][0]}, y=${START[who][1]}, hitpoints=99 where id=${ch}`);
    for (const [skill, level] of Object.entries(LEVELS[who])) sql(`insert into character_skills(character_id,skill,xp) values (${ch},'${skill}',${xpForLevel(level)}) on conflict (character_id,skill) do update set xp=excluded.xp`);
    if (who !== 'B') continue;
    sql(`delete from item_slots where character_id=${ch}`);
    const rows = [...PACK.map((k, i) => ['inventory', i, k, 1]), ...AMMO.map((k, i) => ['inventory', PACK.length + i, k, 500]), ...WORN.map(([slot, k]) => ['equipment', slot, k, 1])];
    sql(`insert into item_slots(character_id,container,slot,item_key,qty) values ${rows.map(([c, s, k, q]) => `(${ch},'${c}',${s},'${k}',${q})`).join(',')}`);
  }
  ok('test gear, levels and ammunition written to the database');

  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--ignore-gpu-blocklist'] });
  for (const who of ['A', 'B']) {
    const page = pages[who] = await browser.newPage({ viewport: { width: 640, height: 600 } });
    page.setDefaultTimeout(300_000);
    page.setDefaultNavigationTimeout(600_000);
    page.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
    page.on('pageerror', (e) => fail(`page error (${who}): ${e.message} ${(e.stack || '').split('\n')[1]}`));
    // a clock the test can stop, so that a picture or a measurement is of one chosen moment of an attack
    await page.addInitScript(() => {
      localStorage.setItem('hm_quality', 'medium');
      const now = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window);
      const clock = window.__clock = { frozen: null, trap: null };
      performance.now = () => clock.frozen ?? now();
      window.requestAnimationFrame = (cb) => raf(() => {
        if (clock.trap && clock.frozen === null) { const t = clock.trap(); if (t !== null && now() >= t) { clock.frozen = t; clock.trap = null; } }
        cb(performance.now());
      });
    });
    await page.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' });
    await page.click('#go-login');
    await page.fill('#le', users[who].email);
    await page.fill('#lp', users[who].password);
    await page.click('#do-login');
    await page.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { polling: 200 });
    await page.addStyleTag({ content: '#intro,#dlg{display:none!important}#cv{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:9999!important}#ov{position:fixed!important;inset:0!important;z-index:10000!important;pointer-events:none}' });
  }
  const { A: a, B: b } = pages;
  const bree = users.B.name;
  /* each page sees B either as itself or as a remote player */
  const seenAs = { A: bree, B: null };
  const figure = (who) => pages[who].evaluate((n) => globalThis.HOLLOWMERE_DEBUG.figure(n), seenAs[who]);
  await a.waitForFunction((n) => globalThis.HOLLOWMERE_DEBUG.figure(n), bree, { polling: 200 });
  await b.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.mons().some((m) => m.srv && m.k === 'duskbear'), null, { polling: 200 });
  await a.evaluate(() => globalThis.HM_SHOT.pose({ yaw: 0.12, pitch: 0.34, dist: 8 }));
  await b.evaluate(() => globalThis.HM_SHOT.pose({ yaw: 0.45, pitch: 0.34, dist: 6.5 }));
  ok('both players are in, with the bear in sight');

  const equip = async (key) => {
    await b.evaluate((k) => globalThis.HOLLOWMERE_NET.item(globalThis.HOLLOWMERE_DEBUG.slot(k), 'equip'), key);
    const shield = key.endsWith('shield');
    for (const who of ['A', 'B']) await pages[who].waitForFunction(([n, k, s]) => { const f = globalThis.HOLLOWMERE_DEBUG.figure(n); return s ? f?.worn.includes('offhand') : f?.held === k; }, [seenAs[who], key, shield], { polling: 100, timeout: 60_000 });
    await sleep(700);
  };
  const attack = async () => {
    await b.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.mons().some((m) => m.srv && m.k === 'duskbear' && !m.dead), null, { polling: 200, timeout: 90_000 });
    await b.evaluate(() => globalThis.HOLLOWMERE_DEBUG.attackNearest('duskbear'));
  };
  /* walking off ends the attack; the clock must be running */
  const step = async (x, y) => { await b.evaluate(([px, py]) => globalThis.HOLLOWMERE_NET.move(px, py, false), [x, y]); await b.waitForFunction(([px, py]) => { const p = globalThis.HOLLOWMERE_DEBUG.pos(); return p[0] === px && p[1] === py; }, [x, y], { polling: 200, timeout: 60_000 }); await sleep(1500); };
  /**
   * Stops a page's clock `after` ms past the next strike by B that it hears of ('swing'), or past the moment
   * the next arrow or spell leaves ('shot'), or `share` of the way through its flight ('flight').
   */
  const freeze = async (who, from, after) => {
    const page = pages[who];
    await page.evaluate(([n, from, after]) => {
      const D = globalThis.HOLLOWMERE_DEBUG, armed = performance.now();
      let fixed = null;
      window.__clock.trap = () => {
        if (fixed !== null) return fixed;
        if (from === 'swing') { const s = D.swung(n); if (s > armed) fixed = s + (after <= 1 ? after * D.swingLength(n) : after); }
        else { const f = D.flights().find((q) => q.t0 > armed); if (f) fixed = f.t0 + (from === 'flight' ? after * (f.dur ?? 450) : after); }
        return fixed;
      };
    }, [seenAs[who], from, after]);
    await page.waitForFunction(() => window.__clock.frozen !== null, null, { polling: 50, timeout: 90_000 });
    // two frames: shots are moved after the picture is drawn
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
  };
  const thaw = (who) => pages[who].evaluate(() => { window.__clock.frozen = null; });
  const shot = async (who, name) => { await pages[who].screenshot({ path: `${SHOTS}/${name}_${who}.png` }); };
  /* both pages stopped at the same moment of the same strike */
  const both = async (from, after, name, more) => {
    await Promise.all(['A', 'B'].map((w) => freeze(w, from, after)));
    for (const who of ['A', 'B']) { await shot(who, name); if (more) await more(who); }
    await Promise.all(['A', 'B'].map(thaw));
  };

  const carried = async (label, want) => {
    for (const who of ['A', 'B']) {
      const f = await figure(who);
      const good = f.weapon && f.held === want.key && !!f.two === !!want.two && (f.bow ?? null) === (want.bow ?? null) && f.worn.includes('offhand') === !!want.shield && (want.hand === undefined || f.hand === want.hand) && (!want.gripped || f.gripped);
      check(good, `${label}: player ${who} sees ${JSON.stringify(f)}`);
      if (want.gripped) check(Math.max(dist(f.hands[0], f.grip), dist(f.hands[1], f.grip)) < 0.62, `${label}: a hand has left the weapon on ${who}: ${JSON.stringify(f)}`);
    }
    ok(`${label}: right weapon in hand on both screens`);
  };

  /* ---------- the one-handed sword, with a shield ---------- */
  await equip('tin_kite_shield');
  await equip('tin_shortsword');
  await carried('sword', { key: 'tin_shortsword', hand: 1, shield: true });
  await attack();
  await both('swing', 0.3, 'sword_windup');
  await both('swing', 0.6, 'sword_blow');
  await step(...START.B);

  /* ---------- two-handers: the shield must come off ---------- */
  await equip('tin_twohander');
  check(await b.evaluate(() => globalThis.HOLLOWMERE_DEBUG.eq8()[6] === null && globalThis.HOLLOWMERE_DEBUG.slot('tin_kite_shield') >= 0), 'the shield did not go back to the pack');
  await carried('two-hander', { key: 'tin_twohander', two: true, hand: 1, gripped: true });
  await shot('A', 'twohand_carry');
  await attack();
  await both('swing', 0.4, 'twohand_windup');
  await both('swing', 0.57, 'twohand_blow');
  await step(...START.B);

  /* ---------- bows ---------- */
  for (const [key, bow, hand, name] of [['ash_shortbow', 'shortbow', 1, 'shortbow'], ['ash_crossbow', 'crossbow', 0, 'crossbow']]) {
    await equip(key);
    await carried(name, { key, bow, hand, gripped: true });
    await shot('A', `${name}_carry`);
    await attack();
    await both('shot', 70, `${name}_loose`, async (who) => {
      const [f] = await pages[who].evaluate(() => globalThis.HOLLOWMERE_DEBUG.flights()), fig = await figure(who);
      check(f && f.look === (bow === 'crossbow' ? 'bolt' : 'arrow'), `${name}: no ${bow === 'crossbow' ? 'bolt' : 'arrow'} in the air on ${who}: ${JSON.stringify(f)}`);
      if (f) check(dist(f.from, fig.grip) < 0.85, `${name}: on ${who} the shot starts ${dist(f.from, fig.grip).toFixed(2)} from the weapon`);
    });
    await both('flight', 0.96, `${name}_arrive`, async (who) => {
      const [f] = await pages[who].evaluate(() => globalThis.HOLLOWMERE_DEBUG.flights());
      const mon = (await pages[who].evaluate(() => globalThis.HOLLOWMERE_DEBUG.mons())).filter((m) => m.k === 'duskbear');
      check(f && dist(f.pos, f.to) < 0.6 && mon.some((m) => Math.hypot(m.x + 0.5 - f.to[0], m.y + 0.5 - f.to[2]) < 0.75), `${name}: on ${who} the shot does not reach the bear: ${JSON.stringify(f)}`);
    });
    await both('swing', 0.9, `${name}_drawn`);
    await step(...START.B);
    ok(`${name}: the shot leaves the weapon and reaches the bear on both screens`);
  }

  /* ---------- staves ---------- */
  for (const [key, el] of [['ash_staff_water', 'water'], ['ash_staff_fire', 'fire']]) {
    await equip(key);
    await carried(`${el} staff`, { key, hand: 1 });
    await attack();
    await both('shot', 80, `staff_${el}_cast`, async (who) => {
      const [f] = await pages[who].evaluate(() => globalThis.HOLLOWMERE_DEBUG.flights()), fig = await figure(who);
      check(f && f.spell && f.look === el, `${el} staff: wrong spell on ${who}: ${JSON.stringify(f)}`);
      if (f) check(dist(f.from, fig.head) < 0.45, `${el} staff: on ${who} the spell starts ${dist(f.from, fig.head).toFixed(2)} from the head of the staff`);
    });
    await both('shot', 450, `staff_${el}_impact`);
    await step(...START.B);
    ok(`${el} staff: the right spell leaves the staff on both screens`);
  }

  /* ---------- nothing left behind ---------- */
  await step(START.B[0] - 9, START.B[1]);
  await sleep(4000);
  for (const who of ['A', 'B']) { const left = await pages[who].evaluate(() => globalThis.HOLLOWMERE_DEBUG.flights()); check(!left.length, `${who} still has ${left.length} shots about: ${JSON.stringify(left)}`); }
  ok('no projectiles left over');
} catch (e) {
  fail(e.message.split('\n')[0]);
  for (const [who, pg] of Object.entries(pages)) { try { await pg.evaluate(() => { window.__clock.frozen = null; window.__clock.trap = null; }); await pg.screenshot({ path: `${SHOTS}/fail_${who}.png` }); console.error(who, await pg.evaluate(() => ({ online: globalThis.HOLLOWMERE_DEBUG?.online?.(), pos: globalThis.HOLLOWMERE_DEBUG?.pos(), log: document.getElementById('chatlog')?.textContent.slice(-300) }))); } catch (err) { console.error('shot failed', err.message); } }
} finally {
  await browser?.close();
  cleanup();
}
if (!failed) console.log('combat e2e passed');
process.exit(failed ? 1 : 0);
