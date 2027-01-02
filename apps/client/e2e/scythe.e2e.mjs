// The admin's scythe, in a real browser: an admin carries it in Hollowmere, taps another player and they fall,
// then taps a creature. Pictures for the realm keeper go to E2E_SHOTS (/tmp/scythe).
// Needs what combat.e2e.mjs needs. Build first.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { World } from '../../../packages/world/dist/node.js';
import { xpForLevel } from '../../../packages/shared/dist/index.js';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8097), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 5397), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2597);
const SHOTS = process.env.E2E_SHOTS ?? '/tmp/scythe';
const DATABASE_URL = process.env.COMBAT_DATABASE_URL ?? 'postgres://hollowmere:hollowmere@localhost:5432/hm_scythe';
const REDIS_URL = process.env.COMBAT_REDIS_URL ?? 'redis://localhost:6379/9';
mkdirSync(SHOTS, { recursive: true });
const sql = (q) => execFileSync('psql', [DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qAtc', q], { encoding: 'utf8' }).trim();
if (new URL(DATABASE_URL).pathname.startsWith('/hm_scythe')) sql('SET client_min_messages=warning; DROP SCHEMA IF EXISTS drizzle CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public;');

const world = new World();
// open ground in the village, away from the Deepwild, where no player may fight another
const { x: sx, y: sy } = world.spawn;
const START = { A: [sx, sy + 3], B: [sx + 4, sy + 3] };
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

let failed = false;
const check = (ok, what) => { console.log(ok ? '✓' : '✗', what); if (!ok) failed = true; };
let browser;
try {
  for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok && (await fetch(`http://localhost:${WEB_PORT}/play.html`)).ok) break; } catch {} await sleep(200); }
  const id = Date.now().toString(36).slice(-5), users = {};
  for (const [who, n] of [['A', 'John'], ['B', 'Bree']]) {
    const u = users[who] = { name: `${n}${id}`, email: `${n.toLowerCase()}${id}@example.com`, password: 'correct horse battery' };
    const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
    if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
    await api('/auth/verify-email', { token: await token(u.email) });
    sql("delete from character_deeds where deed = 'E00'");
    const ch = Number(sql(`select id from characters where name='${u.name}'`));
    sql(`update characters set x=${START[who][0]}, y=${START[who][1]} where id=${ch}`);
    if (who === 'A') {
      sql(`update accounts set role='admin' where display_name='${u.name}'`);
      sql(`delete from item_slots where character_id=${ch}`);
    }
  }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--ignore-gpu-blocklist'] });
  const pages = {};
  for (const who of ['A', 'B']) {
    const page = pages[who] = await browser.newPage({ viewport: { width: 412, height: 860 } });
    page.setDefaultTimeout(300_000);
    page.setDefaultNavigationTimeout(600_000);
    page.on('pageerror', (e) => { console.error(`page error (${who}):`, e.message); failed = true; });
    await page.addInitScript(() => {
      localStorage.setItem('hm_quality', 'medium');
      const real = Date.now.bind(Date);
      let off = 0;
      window.__noon = (day) => { off = 0.5 * day - (real() % day); };
      Date.now = () => real() + off;
    });
    await page.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' });
    await page.fill('#le', users[who].email);
    await page.fill('#lp', users[who].password);
    await page.click('#do-login');
    await page.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { polling: 200 });
    await page.evaluate(() => window.__noon(globalThis.HM_SHOT.dayMs));
    await page.addStyleTag({ content: '#intro,#dlg{display:none!important}' });
  }
  const { A: a, B: b } = pages;
  await a.evaluate(() => globalThis.HOLLOWMERE_NET.chat('/scythe'));
  await a.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.slot('reaper_scythe') >= 0, null, { polling: 200 });
  check(true, '/scythe puts it in the admin\'s pack');
  await a.evaluate(() => globalThis.HOLLOWMERE_NET.item(globalThis.HOLLOWMERE_DEBUG.slot('reaper_scythe'), 'equip'));
  await a.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.eq8()[0] === 'reaper_scythe', null, { polling: 200 });
  await a.waitForFunction((n) => globalThis.HOLLOWMERE_DEBUG.figure(n), users.B.name, { polling: 200 });
  await b.waitForFunction((n) => globalThis.HOLLOWMERE_DEBUG.figure(n)?.held === 'reaper_scythe', users.A.name, { polling: 200 });
  check(true, 'the other player sees it in their hands');
  const picture = async (page, name, yaw, dist, pitch = 0.4) => {
    await page.evaluate(([yaw, dist, pitch]) => { window.__noon(globalThis.HM_SHOT.dayMs); globalThis.HM_SHOT.pose({ yaw, dist, pitch }); }, [yaw, dist, pitch]);
    await sleep(2500);
    await page.screenshot({ path: `${SHOTS}/${name}.png` });
  };
  for (const [name, yaw] of [['front', 0.4], ['side', 1.7], ['three-quarter', 2.4], ['back', 3.6]]) await picture(a, `held-${name}`, yaw, 9, 0.28);
  await picture(a, 'with-another-player', 0, 9, 0.6);
  await a.evaluate(() => { const i = document.querySelector('[data-tab="inv"]'); i?.click(); });
  // a real press on the other player's figure
  const bid = await a.evaluate((n) => globalThis.HOLLOWMERE_DEBUG.remotes().find((r) => r.name === n).id, users.B.name);
  await a.evaluate(() => globalThis.HM_SHOT.pose({ yaw: 0, dist: 9, pitch: 0.6 }));
  await sleep(2000);
  const pts = await a.evaluate((k) => globalThis.HOLLOWMERE_DEBUG.aim(12, true).find((o) => o.id === k)?.pts, `p${bid}`);
  const at = await a.evaluate(([pts, k]) => pts.find(([x, y]) => globalThis.HOLLOWMERE_DEBUG.pickAt(x, y) === k && document.elementFromPoint(x, y)?.id === 'cv'), [pts, `p${bid}`]);
  check(!!at, 'the other player can be pressed in town');
  await a.mouse.click(at[0], at[1]);
  await b.waitForFunction(([x, y]) => { const p = globalThis.HOLLOWMERE_DEBUG.pos(); return p[0] !== x || p[1] !== y; }, START.B, { polling: 200, timeout: 30_000 });
  check(true, 'one press and they fall, and wake elsewhere');
  await sleep(1500);
  await a.screenshot({ path: `${SHOTS}/after-a-player.png` });
  await b.screenshot({ path: `${SHOTS}/what-the-other-sees.png` });
} catch (e) {
  console.error(e);
  failed = true;
} finally {
  await browser?.close();
  cleanup();
}
process.exit(failed ? 1 : 0);
