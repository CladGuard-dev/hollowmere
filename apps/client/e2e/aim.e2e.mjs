// How often a press lands on the creature or person under it, standing and on the move, at computer and phone
// size and three zooms, against the real server. Prints a table; SCREENS=computer,phone and E2E_ONLY=rats narrow it.
// Needs what feel.e2e.mjs needs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { loadGameData } from '@hollowmere/game-data';
import { World } from '@hollowmere/world';

const SCREENS = (process.env.SCREENS ?? 'computer,phone').split(',');
const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8095), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4195), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2530);
const OUT = process.env.E2E_SHOTS ?? '/tmp/aimshots';
const ONLY = process.env.E2E_ONLY?.split(',');
mkdirSync(OUT, { recursive: true });
const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const env = { ...process.env, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
const server = spawn('node', ['../server/dist/main.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
const web = spawn('pnpm', ['exec', 'vite', 'preview', ...(process.env.DIST ? ['--outDir', process.env.DIST] : []), '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
const cleanup = () => { server.kill(); try { process.kill(-web.pid); } catch {} smtp.close(); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cleanup(); process.exit(1); });
const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
const token = async (to) => { const mail = () => inbox.filter((m) => m.to === to).at(-1); for (let i = 0; i < 100 && !mail(); i++) await sleep(200); if (!mail()) throw new Error(`no verification email reached ${to}`); const b = mail().body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))); return b.match(/token=([A-Za-z0-9_-]{20,})/)[1]; };
const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' });

const world = new World(), data = loadGameData(), W = world.W;
const npc = new Map(data.npcs.map((n) => [n.key, n]));
function beside(x, y) {
  for (let r = 1; r < 6; r++) for (let dy = r; dy >= -r; dy--) for (let dx = -r; dx <= r; dx++) if (world.passable(x + dx, y + dy)) return [x + dx, y + dy];
  throw new Error(`nowhere to stand by ${x},${y}`);
}
const PHONE = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const PC = { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 };
const SKILLS = { fishing: 4470, mining: 2411, woodcutting: 2411, ranged: 388, hitpoints: 13034431, defence: 13034431 }; // levels 20, 15, 15, 5, 40, 40
let failed = false, browser;
const check = (ok, what) => { console.log(`${ok ? '  ok  ' : '  FAIL'} ${what}`); if (!ok) failed = true; };
try {
  for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok) break; } catch {} await sleep(200); }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  let n = 0;
  /** A fresh character standing at `at` with these things, logged in on `screen` with these markers on. */
  async function scene(screen, at, pack, marks = {}) {
    const id = `${Date.now().toString(36).slice(-5)}${n++}`;
    const u = { name: `Fl${id}`, email: `fl${id}@example.com`, password: 'correct horse battery' };
    const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
    if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
    await api('/auth/verify-email', { token: await token(u.email) });
    const cid = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}')`;
    sql(`UPDATE characters SET x = ${at[0]}, y = ${at[1]}, hitpoints = 99 WHERE id = ${cid}`);
    for (const [skill, xp] of Object.entries(SKILLS)) sql(`INSERT INTO character_skills (character_id, skill, xp) VALUES (${cid}, '${skill}', ${xp}) ON CONFLICT (character_id, skill) DO UPDATE SET xp = ${xp}`);
    sql(`DELETE FROM character_deeds WHERE deed = 'E00'`); // a village character, not a newcomer
    sql(`DELETE FROM item_slots WHERE character_id = ${cid}`);
    for (const [slot, [container, item, qty]] of pack.entries()) sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) VALUES (${cid}, '${container}', ${container === 'equipment' ? 0 : slot}, '${item}', ${qty})`);

    const context = await browser.newContext(screen);
    const p = await context.newPage();
    const local = process.env.E2E_THREE_DIR; // where the CDN cannot be reached, an unpacked copy of three@0.128.0
    if (local) await p.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net/, (route) => {
      const url = route.request().url(), file = url.endsWith('three.min.js') ? 'build/three.min.js' : url.split('three@0.128.0/')[1];
      return route.fulfill({ path: `${local}/${file}`, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
    });
    await p.addInitScript((m) => {
      const real = Date.now.bind(Date), DAY = 24 * 60_000, off = (((13 / 24) * DAY - (real() % DAY)) + DAY) % DAY;
      Date.now = () => real() + off; // early afternoon, so the pictures are lit
      localStorage.setItem('hm_marks', JSON.stringify(m));
      localStorage.setItem('hm_quality', 'medium');
    }, marks);
    p.setDefaultTimeout(300_000);
    p.setDefaultNavigationTimeout(600_000);
    p.on('pageerror', (e) => { console.error('page error:', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); failed = true; });
    await p.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' });
    await p.fill('#le', u.email);
    await p.fill('#lp', u.password);
    await p.click('#do-login');
    await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { timeout: 300_000 });
    for (let i = 0; i < 4; i++) { await sleep(700); await p.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); }); }
    return p;
  }
  const debug = (p, fn, arg) => p.evaluate(fn, arg);
  const PLACES = { mudlings: [1248, 1248], boars: [1299, 1099], wolves: [1118, 617], rats: [1288, 1223] };
  const LAG = 220; // ms between seeing where a thing is and the press landing
  const total = {};
  const add = (k, hit) => { const t = (total[k] ??= [0, 0]); t[1]++; if (hit) t[0]++; };
  const report = () => { for (const [k, [h, n]] of Object.entries(total).sort()) console.log(k.startsWith('miss:') ? `${k}: ${n}` : `${k}: ${h}/${n} = ${(100 * h / n).toFixed(1)}%`); };
  for (const [screenName, screen] of [['computer', PC], ['phone', PHONE]].filter(([n]) => SCREENS.includes(n))) for (const [place, at] of Object.entries(PLACES)) {
    if (ONLY && !ONLY.includes(place)) continue;
    const p = await scene(screen, beside(...at), [], {});
    // a second player, walking to and fro beside us
    const o = await scene({ viewport: { width: 500, height: 500 } }, beside(at[0] + 3, at[1] + 1), [], {});
    await sleep(4000);
    let dir = 0;
    for (const dist of [6, 10.5, 18]) {
      await debug(p, (d) => globalThis.HOLLOWMERE_DEBUG.view(d), dist);
      for (let round = 0; round < 3; round++) {
        dir ^= 1;
        await debug(o, (t) => globalThis.HOLLOWMERE_DEBUG.walkTo(t[0], t[1]), beside(at[0] + (dir ? -3 : 3), at[1] + 2));
        await sleep(900);
        const r = await debug(p, async (lag) => {
          const D = globalThis.HOLLOWMERE_DEBUG, figs = D.aim(14), now = [], late = [];
          for (const f of figs) for (const [x, y] of f.pts) now.push([f.id, f.moving, D.pickAt(x, y)]);
          await new Promise((res) => setTimeout(res, lag));
          for (const f of figs) for (const [x, y] of f.pts) late.push([f.id, f.moving, D.pickAt(x, y)]);
          // open ground well away from every figure must stay a walk, not an attack or a duel
          const all = D.aim(60, true).flatMap((f) => f.pts), open = [];
          const c = document.getElementById('cv').getBoundingClientRect();
          for (let x = c.left + 30; x < c.right - 30; x += 37) for (let y = c.top + c.height * 0.3; y < c.top + c.height * 0.75; y += 37) {
            if (document.elementFromPoint(x, y)?.id !== 'cv') continue;
            const d = Math.min(1e9, ...all.map(([a, b]) => Math.hypot(a - x, b - y)));
            if (d > 45) open.push([Math.round(d), D.pickAt(x, y)]);
          }
          return { now, late, open, n: figs.length };
        }, LAG);
        for (const [when, list] of [['still-aim', r.now], ['moving-aim', r.late]]) for (const [id, moving, got] of list) {
          const who = id[0] === 'p' ? 'player' : 'monster';
          const k = `${screenName} ${who} ${when} zoom${dist}`;
          add(k, got === id || (id[0] === 'm' && got[0] === 'm')); // any creature in a heap counts
          if (got !== id && !(id[0] === 'm' && got[0] === 'm')) add(`miss:${screenName} ${who} -> ${got}`, false);
        }
        for (const [, got] of r.open) add(`${screenName} open-ground zoom${dist} stays out of fights`, !/^[mp]/.test(got));
      }
    }
    if (screenName === 'computer') await p.screenshot({ path: `${OUT}/aim-${place}.png` });
    await p.context().close(); await o.context().close();
    console.log(`done ${screenName} ${place}`);
    report();
  }
} finally {
  await browser?.close();
  cleanup();
}
process.exit(0);
