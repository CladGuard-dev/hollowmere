// Two-player combat check: player B fights a bear with each kind of weapon while player A watches.
// Real server, real database, two Chrome pages on the dev server (which gives the camera rig). Test gear,
// levels and ammunition are written straight into the database; the server has no way to grant them.
// Needs PostgreSQL and Redis (DATABASE_URL, REDIS_URL), psql and Chrome (CHROME_PATH). Build first.
//   node e2e/combat.e2e.mjs            pictures go to E2E_SHOTS (/tmp/combat)
// ONLY_STAFF=1 runs the staves alone, ONLY_WHIP=1 the whips alone.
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

// a duskbear standing in open country, and where the two players start: B five tiles west, A to the south
const world = new World();
const open = (x, y, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (world.object(x + i, y + j) || ![0, 2, 8, 10].includes(world.tile(x + i, y + j))) return false; return true; };
const spawns = spawnMonsters(world);
// the one with most room to itself, so that as little as possible wanders into the picture
const gap = (m) => Math.min(...spawns.filter((o) => o !== m).map((o) => Math.max(Math.abs(o.x - m.x), Math.abs(o.y - m.y))));
const bear = spawns.filter((m) => m.kind === 'duskbear' && m.y > world.data.deepwildY + 40 && open(m.x, m.y, 7)).map((m) => ({ ...m, gap: gap(m) })).sort((p, q) => q.gap - p.gap)[0];
if (!bear) throw new Error('no duskbear in open country');
const START = { A: [bear.x - 3, bear.y + 4], B: [bear.x - 6, bear.y] };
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

const LEVELS = { A: { attack: 99, strength: 99, defence: 99, hitpoints: 99 }, B: { attack: 99, strength: 99, defence: 99, hitpoints: 99, ranged: 20, magic: 20 } };
const PACK = ['tin_shortsword', 'tin_kite_shield', 'tin_twohander', 'ash_shortbow', 'ash_crossbow', 'ash_staff_water', 'ash_staff_fire', 'ash_staff_air', 'ash_staff_earth', 'ash_staff', 'tin_mace', 'bonespine_whip', 'stormrune_whip'];
const AMMO = ['tin_arrows', 'tin_bolts'];
// a long run means many bites: B eats between weapons so as not to die part way through
const FOOD = Array(12).fill('pike');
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
    const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
    if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
    await api('/auth/verify-email', { token: await token(u.email) });
    // these play as characters from before the starter courtyard, in the village
    execFileSync('psql', [process.env.DATABASE_URL, '-qtAc', "DELETE FROM character_deeds WHERE deed = 'E00'"]);
    const ch = Number(sql(`select id from characters where name='${u.name}'`));
    sql(`update characters set x=${START[who][0]}, y=${START[who][1]}, hitpoints=99 where id=${ch}`);
    for (const [skill, level] of Object.entries(LEVELS[who])) sql(`insert into character_skills(character_id,skill,xp) values (${ch},'${skill}',${xpForLevel(level)}) on conflict (character_id,skill) do update set xp=excluded.xp`);
    if (who !== 'B') continue;
    sql(`delete from item_slots where character_id=${ch}`);
    const rows = [...PACK.map((k, i) => ['inventory', i, k, 1]), ...AMMO.map((k, i) => ['inventory', PACK.length + i, k, 500]), ...FOOD.map((k, i) => ['inventory', PACK.length + AMMO.length + i, k, 1]), ...WORN.map(([slot, k]) => ['equipment', slot, k, 1])];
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
      // the game's day runs off the wall clock: hold it near noon so the pictures can be judged
      const real = Date.now.bind(Date);
      let off = 0;
      window.__noon = (day) => { off = 0.5 * day - (real() % day); };
      Date.now = () => real() + off;
      const now = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window);
      const clock = window.__clock = { frozen: null, trap: null, held: [] };
      // while the clock is stopped the server's news waits too, or a later strike would reset the pose being looked at
      Object.defineProperty(WebSocket.prototype, 'onmessage', { configurable: true, set(fn) { if (fn) this.addEventListener('message', (e) => { if (clock.frozen === null) fn.call(this, e); else clock.held.push(() => fn.call(this, e)); }); } });
      clock.thaw = () => { clock.frozen = null; clock.trap = null; for (const run of clock.held.splice(0)) run(); };
      performance.now = () => clock.frozen ?? now();
      window.requestAnimationFrame = (cb) => raf(() => {
        if (clock.trap && clock.frozen === null) { const t = clock.trap(); if (t !== null && now() >= t) { clock.frozen = t; clock.trap = null; } }
        cb(performance.now());
      });
    });
    await page.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' });
    await page.fill('#le', users[who].email);
    await page.fill('#lp', users[who].password);
    await page.click('#do-login');
    await page.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { polling: 200 });
    await page.evaluate(() => window.__noon(globalThis.HM_SHOT.dayMs));
    await page.addStyleTag({ content: '#intro,#dlg{display:none!important}#cv{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:9999!important}#ov{position:fixed!important;inset:0!important;z-index:10000!important;pointer-events:none}' });
  }
  const { A: a, B: b } = pages;
  const bree = users.B.name;
  /* each page sees B either as itself or as a remote player */
  const seenAs = { A: bree, B: null };
  const figure = (who) => pages[who].evaluate((n) => globalThis.HOLLOWMERE_DEBUG.figure(n), seenAs[who]);
  await a.waitForFunction((n) => globalThis.HOLLOWMERE_DEBUG.figure(n), bree, { polling: 200 });
  await b.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.mons().some((m) => m.srv && m.k === 'duskbear'), null, { polling: 200 });
  ok('both players are in, with the bear in sight');

  const eat = async () => {
    for (let i = 0; i < 12 && await b.evaluate(() => globalThis.HOLLOWMERE_DEBUG.hp() < 75 && globalThis.HOLLOWMERE_DEBUG.slot('pike') >= 0); i++) { await b.evaluate(() => globalThis.HOLLOWMERE_NET.item(globalThis.HOLLOWMERE_DEBUG.slot('pike'), 'eat')); await sleep(2000); }
  };
  const equip = async (key) => {
    await eat();
    await b.evaluate((k) => globalThis.HOLLOWMERE_NET.item(globalThis.HOLLOWMERE_DEBUG.slot(k), 'equip'), key);
    const shield = key.endsWith('shield');
    for (const who of ['A', 'B']) await pages[who].waitForFunction(([n, k, s]) => { const f = globalThis.HOLLOWMERE_DEBUG.figure(n); return s ? f?.worn.includes('offhand') : f?.held === k; }, [seenAs[who], key, shield], { polling: 100, timeout: 60_000 });
    await watch();
    await sleep(700);
    for (const who of ['A', 'B']) await aim(who);
  };
  const attack = async () => {
    await b.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.mons().some((m) => m.srv && m.k === 'duskbear' && !m.dead), null, { polling: 200, timeout: 90_000 });
    await b.evaluate(() => globalThis.HOLLOWMERE_DEBUG.attackNearest('duskbear'));
  };
  /* B is filmed from the side of the line to the bear; A from over their own shoulder, past B */
  const aim = async (who, over = false) => {
    await pages[who].evaluate(([n, who, over]) => {
      const D = globalThis.HOLLOWMERE_DEBUG, f = D.figure(n).feet, d = (m) => Math.hypot(m.x + 0.5 - f[0], m.y + 0.5 - f[2]);
      // the pictures are taken over many minutes: put the day back to noon for each
      window.__noon(globalThis.HM_SHOT.dayMs);
      // where the impact on screen is, if there is one (the bear it felled is no longer counted alive)
      const at = over && (D.bursts()[0]?.at || D.flights()[0]?.to);
      const m = at ? { x: at[0] - 0.5, y: at[2] - 0.5 } : D.mons().filter((q) => q.k === 'duskbear' && !q.dead).sort((p, q) => d(p) - d(q))[0];
      const [ax, ay] = D.pos();
      const yaw = who === 'A' ? Math.atan2(ax + 0.5 - f[0], ay + 0.5 - f[2]) + 0.32 : m ? Math.atan2(m.x + 0.5 - f[0], m.y + 0.5 - f[2]) + 1.45 : 0;
      const back = over && who === 'B' && m;
      globalThis.HM_SHOT.pose(back ? { yaw: Math.atan2(f[0] - m.x - 0.5, f[2] - m.y - 0.5) + (Math.hypot(m.x + 0.5 - f[0], m.y + 0.5 - f[2]) < 2.2 ? 0.85 : 0.22), pitch: 0.62, dist: 8 } : { yaw, pitch: who === 'A' ? 0.42 : 0.3, dist: who === 'A' ? 5 : 5.2 });
    }, [seenAs[who], who, over]);
  };
  /* A walks to a few tiles off B's side, on whichever side is clear */
  const watch = async () => {
    const [bx, by] = await b.evaluate(() => globalThis.HOLLOWMERE_DEBUG.pos());
    await a.evaluate(([x, y]) => globalThis.HOLLOWMERE_NET.move(x, y, false), [bx + 1, by + 3]);
    await a.waitForFunction(([x, y]) => { const p = globalThis.HOLLOWMERE_DEBUG.pos(); return Math.hypot(p[0] - x, p[1] - y) < 1.5; }, [bx + 1, by + 3], { polling: 200, timeout: 60_000 });
  };
  /* walking off ends the attack; the clock must be running */
  const step = async (x, y) => { await b.evaluate(([px, py]) => globalThis.HOLLOWMERE_NET.move(px, py, false), [x, y]); await b.waitForFunction(([px, py]) => { const p = globalThis.HOLLOWMERE_DEBUG.pos(); return p[0] === px && p[1] === py; }, [x, y], { polling: 200, timeout: 60_000 }); await sleep(1500); };
  /**
   * Stops a page's clock `after` ms past the next strike by B that it hears of ('swing'), or past the moment
   * the next arrow or spell leaves ('shot'), or `share` of the way through its flight ('flight'). `start` is
   * done once both pages are waiting, so a first shot is not missed.
   */
  const arm = (who, from, after) => pages[who].evaluate(([n, from, after]) => {
    const D = globalThis.HOLLOWMERE_DEBUG, armed = performance.now();
    let fixed = null;
    window.__clock.trap = () => {
      if (fixed !== null) return fixed;
      if (from === 'swing') { const s = D.swung(n); if (s > armed) fixed = s + (after <= 1 ? after * D.swingLength(n) : after); }
      else if (from === 'impact') { const f = D.flights().find((q) => q.t0 > armed); if (f) fixed = f.t0 + f.dur + after; }
      else if (from === 'burst') { const h = D.bursts().find((q) => q.t0 > armed); if (h) fixed = h.t0 + after; }
      else { const f = D.flights().find((q) => q.t0 > armed); if (f) fixed = f.t0 + (from === 'flight' ? after * f.dur : after); }
      return fixed;
    };
  }, [seenAs[who], from, after]);
  const frozen = async (who, from) => {
    const page = pages[who];
    for (let i = 0; ; i++) {
      if (await page.waitForFunction(() => window.__clock.frozen !== null, null, { polling: 50, timeout: 12_000 }).then(() => true, () => false)) break;
      if (i === 7) throw new Error(`no ${from} seen on ${who}`);
      if (who === 'B') { console.log('  (nothing yet: attacking again)'); await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.attackNearest('duskbear')); }
    }
    await aim(who, overShoulder);
    // two frames: shots are moved after the picture is drawn
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
    seen[who] = await page.evaluate((n) => { const D = globalThis.HOLLOWMERE_DEBUG; return { figure: D.figure(n), flights: D.flights(), splats: D.splats(), bursts: D.bursts(), mons: D.mons().filter((m) => m.k === 'duskbear') }; }, seenAs[who]);
  };
  const seen = {};
  let overShoulder = false;
  const thaw = (who) => pages[who].evaluate(() => window.__clock.thaw());
  const shot = async (who, name) => { await pages[who].screenshot({ path: `${SHOTS}/${name}_${who}.png` }); };
  /* both pages stopped at the same moment of the same strike */
  const both = async (from, after, name, more, start) => {
    for (const who of ['A', 'B']) { await aim(who); await arm(who, from, after); }
    await start?.();
    await Promise.all(['A', 'B'].map((w) => frozen(w, from)));
    for (const who of ['A', 'B']) { await shot(who, name); if (more) await more(who); }
    await Promise.all(['A', 'B'].map(thaw));
  };
  /* six paces west of the bear, so that the first shot has some way to fly */
  const standOff = async () => {
    const [x, y] = await b.evaluate(() => { const [px, py] = globalThis.HOLLOWMERE_DEBUG.pos(); const m = globalThis.HOLLOWMERE_DEBUG.mons().filter((q) => q.k === 'duskbear').sort((p, q) => Math.hypot(p.x - px, p.y - py) - Math.hypot(q.x - px, q.y - py))[0]; return [m.x, m.y]; });
    await step(x - 6, y);
    await watch();
  };

  /* the number over the bear is timed to the shot's arrival */
  const timed = (who, f, what) => { const nums = seen[who].splats.filter((q) => !q.me), off = Math.min(...nums.map((q) => Math.abs(q.t - (f.t0 + f.dur)))); check(off < 60, `${what}: on ${who} no damage number lands with the shot (nearest ${off.toFixed(0)} ms)`); };
  const PHONE = { width: 412, height: 780 }, WINDOW = { width: 640, height: 600 };
  const phone = async (take) => { for (const p of Object.values(pages)) await p.setViewportSize(PHONE); overShoulder = true; await take(); overShoulder = false; for (const p of Object.values(pages)) await p.setViewportSize(WINDOW); };
  const struck = (name, kind) => phone(() => both('burst', 100, `${name}_hit`, async (who) => check(seen[who].bursts.some((h) => h.kind === kind), `${name}: no ${kind} hit on ${who}`)));
  const carried = async (label, want) => {
    for (const who of ['A', 'B']) {
      const f = await figure(who);
      const good = f.weapon && f.held === want.key && !!f.two === !!want.two && (f.bow ?? null) === (want.bow ?? null) && f.worn.includes('offhand') === !!want.shield && (want.hand === undefined || f.hand === want.hand) && (!want.gripped || f.gripped);
      check(good, `${label}: player ${who} sees ${JSON.stringify(f)}`);
      /* the bow hand is always on a bow; the other two-handed weapons have both on them */
      if (want.gripped) check(Math.max(dist(f.hands[want.hand], f.grip), want.bow === 'shortbow' ? 0 : dist(f.hands[1 - want.hand], f.grip)) < 0.62, `${label}: a hand has left the weapon on ${who}: ${JSON.stringify(f)}`);
    }
    ok(`${label}: right weapon in hand on both screens`);
  };

  if (!process.env.ONLY_STAFF) {
  /* ---------- the whips: one hand, so a shield stays on, and the lash cracks out to the bear ---------- */
  await equip('tin_kite_shield');
  for (const [key, whip] of [['bonespine_whip', 'bonespine'], ['stormrune_whip', 'stormrune']]) {
    await equip(key);
    await carried(`${whip} whip`, { key, hand: 1, shield: true });
    for (const who of ['A', 'B']) check((await figure(who)).whip === whip, `${whip} whip: no moving lash on ${who}`);
    await shot('A', `whip_${whip}_carry`);
    await attack();
    await both('swing', 0.27, `whip_${whip}_windup`);
    await both('swing', 0.4, `whip_${whip}_crack`);
    await struck(`whip_${whip}`, `whip_${whip}`);
    await step(...START.B);
  }

  }
  if (!process.env.ONLY_STAFF && !process.env.ONLY_WHIP) {
  /* ---------- the one-handed sword, with a shield ---------- */
  await equip('tin_kite_shield');
  await equip('tin_shortsword');
  await carried('sword', { key: 'tin_shortsword', hand: 1, shield: true });
  await attack();
  await both('swing', 0.3, 'sword_windup');
  await both('swing', 0.6, 'sword_blow');
  await struck('sword', 'blade');
  await step(...START.B);

  /* ---------- two-handers: the shield must come off ---------- */
  await equip('tin_twohander');
  check(await b.evaluate(() => globalThis.HOLLOWMERE_DEBUG.eq8()[6] === null && globalThis.HOLLOWMERE_DEBUG.slot('tin_kite_shield') >= 0), 'the shield did not go back to the pack');
  await carried('two-hander', { key: 'tin_twohander', two: true, hand: 1, gripped: true });
  await shot('A', 'twohand_carry');
  await attack();
  await both('swing', 0.4, 'twohand_windup');
  await both('swing', 0.57, 'twohand_blow');
  await struck('twohand', 'blade');
  await step(...START.B);
  await equip('tin_mace');
  await carried('mace', { key: 'tin_mace', hand: 1 });
  await attack();
  await both('swing', 0.6, 'mace_blow');
  await struck('mace', 'blunt');
  await step(...START.B);

  /* ---------- bows ---------- */
  for (const [key, bow, hand, name] of [['ash_shortbow', 'shortbow', 1, 'shortbow'], ['ash_crossbow', 'crossbow', 0, 'crossbow']]) {
    await equip(key);
    await carried(name, { key, bow, hand, gripped: true });
    await shot('A', `${name}_carry`);
    await standOff();
    await both('shot', 70, `${name}_loose`, async (who) => {
      const [f] = seen[who].flights, fig = seen[who].figure;
      check(f && f.look === (bow === 'crossbow' ? 'bolt' : 'arrow'), `${name}: no ${bow === 'crossbow' ? 'bolt' : 'arrow'} in the air on ${who}: ${JSON.stringify(f)}`);
      if (f) check(dist(f.from, fig.grip) < 0.85, `${name}: on ${who} the shot starts ${dist(f.from, fig.grip).toFixed(2)} from the weapon`);
    }, attack);
    await both('flight', 0.96, `${name}_arrive`, async (who) => {
      const [f] = seen[who].flights, mon = seen[who].mons;
      check(f && dist(f.pos, f.to) < 0.6 && mon.some((m) => Math.hypot(m.x + 0.5 - f.to[0], m.y + 0.5 - f.to[2]) < 1.5), `${name}: on ${who} the shot does not reach the bear: ${JSON.stringify(f)}`);
      if (f) timed(who, f, name);
    });
    await both('swing', 0.9, `${name}_drawn`);
    await struck(name, 'arrow');
    await step(...START.B);
    ok(`${name}: the shot leaves the weapon and reaches the bear on both screens`);
  }

  }
  /* ---------- staves ---------- */
  for (const [key, el] of [['ash_staff_water', 'water'], ['ash_staff_fire', 'fire'], ['ash_staff_air', 'air'], ['ash_staff_earth', 'earth'], ['ash_staff', 'magic']].slice(0, process.env.ONLY_WHIP ? 0 : 5)) {
    await equip(key);
    await carried(`${el} staff`, { key, hand: 1 });
    await standOff();
    // the second cast is judged: by then B has turned to face the bear, however slow the frames are here
    await attack();
    // an attack on a bear that has just died or moved on does nothing, so ask again
    const since = await b.evaluate(() => performance.now());
    for (let i = 0; !(await b.waitForFunction((n) => globalThis.HOLLOWMERE_DEBUG.swung(null) > n, since, { polling: 100, timeout: 15_000 }).then(() => true, () => false)); i++) {
      if (i === 5) throw new Error(`${el} staff: B never cast`);
      await attack();
    }
    await both('shot', 80, `staff_${el}_cast`, async (who) => {
      const [f] = seen[who].flights, fig = seen[who].figure;
      check(f && f.spell && f.look === el, `${el} staff: wrong spell on ${who}: ${JSON.stringify(f)}`);
      // reach and height only: the figure may have turned a little since the spell left it
      const out = (p) => [Math.hypot(p[0] - fig.feet[0], p[2] - fig.feet[2]), p[1] - fig.feet[1]];
      const off = f ? Math.hypot(out(f.from)[0] - out(fig.head)[0], out(f.from)[1] - out(fig.head)[1]) : 0;
      if (f) check(off < 0.45, `${el} staff: on ${who} the spell starts ${off.toFixed(2)} from the head of the staff ${JSON.stringify({ from: f.from, head: fig.head, feet: fig.feet })}`);
      if (f) timed(who, f, `${el} staff`);
    });
    await phone(() => both('impact', 110, `staff_${el}_impact`, async (who) => check(seen[who].flights.some((f) => f.spell && f.bursting), `${el} staff: no burst on ${who}`)));
    await step(...START.B);
    ok(`${el} staff: the right spell leaves the staff on both screens`);
  }

  /* ---------- nothing left behind ---------- */
  await step(START.B[0] - 9, START.B[1]);
  await sleep(4000);
  // the bear may follow and be answered again, so a leftover is a shot or hit that should have finished
  let clean = true;
  for (const who of ['A', 'B']) {
    const left = await pages[who].evaluate(() => [...globalThis.HOLLOWMERE_DEBUG.flights(), ...globalThis.HOLLOWMERE_DEBUG.bursts()].filter((q) => performance.now() - q.t0 > (q.dur ?? 0) + 1500));
    clean = check(!left.length, `${who} still has ${left.length} shots about: ${JSON.stringify(left)}`) && clean;
  }
  if (clean) ok('no projectiles left over');
} catch (e) {
  fail(e.message.split('\n')[0]);
  console.error(e.stack.split('\n').filter((l) => l.includes('combat.e2e')).join('\n'));
  for (const [who, pg] of Object.entries(pages)) { try { await pg.evaluate(() => window.__clock.thaw()); await pg.screenshot({ path: `${SHOTS}/fail_${who}.png` }); console.error(who, await pg.evaluate(() => ({ online: globalThis.HOLLOWMERE_DEBUG?.online?.(), pos: globalThis.HOLLOWMERE_DEBUG?.pos(), log: document.getElementById('chatlog')?.textContent.slice(-300) }))); } catch (err) { console.error('shot failed', err.message); } }
} finally {
  await browser?.close();
  cleanup();
}
if (!failed) console.log('combat e2e passed');
process.exit(failed ? 1 : 0);
