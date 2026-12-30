// Phase 5 on a phone: the factions fighting in the crossfire and a champion walking in.
// Needs what sanctum.e2e.mjs needs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { World, CROSSFIRE } from '@hollowmere/world';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8099), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4199), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2534);
const OUT = process.env.E2E_SHOTS ?? '/tmp/arenashots';
const ONLY = process.env.E2E_ONLY?.split(',');
mkdirSync(OUT, { recursive: true });
const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const env = { ...process.env, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
const server = spawn('node', ['../server/dist/main.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
const web = spawn('pnpm', ['exec', 'vite', 'preview', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
const cleanup = () => { server.kill(); try { process.kill(-web.pid); } catch {} smtp.close(); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cleanup(); process.exit(1); });
const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
const token = async (to) => { const mail = () => inbox.filter((m) => m.to === to).at(-1); for (let i = 0; i < 100 && !mail(); i++) await sleep(200); if (!mail()) throw new Error(`no verification email reached ${to}`); const b = mail().body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))); return b.match(/token=([A-Za-z0-9_-]{20,})/)[1]; };
const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' });

const world = new World(), W = world.W;
const idx = (s) => s.y * W + s.x;
function beside(x, y) {
  for (let r = 1; r < 6; r++) for (let dy = r; dy >= -r; dy--) for (let dx = -r; dx <= r; dx++) if (world.passable(x + dx, y + dy)) return [x + dx, y + dy];
  throw new Error(`nowhere to stand by ${x},${y}`);
}
const PHONE = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const PC = { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 };
const SKILLS = Object.fromEntries(['attack', 'strength', 'defence', 'hitpoints', 'smithing', 'magic', 'ranged'].map((k) => [k, 13034431])); // level 99
let failed = false, browser;
const check = (ok, what) => { console.log(`${ok ? '  ok  ' : '  FAIL'} ${what}`); if (!ok) failed = true; };
try {
  for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok) break; } catch {} await sleep(200); }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  let n = 0;
  /** A fresh character standing at `at` with these things, logged in on `screen` with these markers on. */
  async function scene(screen, at, pack, deeds = ['S06']) {
    execFileSync('redis-cli', ['flushall']); // many sign-ups from one address: clear the rate limit of this throwaway Redis
    const id = `${Date.now().toString(36).slice(-5)}${n++}`;
    const u = { name: `Fo${id}`, email: `fo${id}@example.com`, password: 'correct horse battery' };
    const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
    if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
    await api('/auth/verify-email', { token: await token(u.email) });
    const cid = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}')`;
    sql(`DELETE FROM character_deeds WHERE character_id = ${cid} AND deed = 'E00'`); // not a new arrival: skip the courtyard
    sql(`UPDATE characters SET x = ${at[0]}, y = ${at[1]}, hitpoints = 99 WHERE id = ${cid}`);
    for (const [skill, xp] of Object.entries(SKILLS)) sql(`INSERT INTO character_skills (character_id, skill, xp) VALUES (${cid}, '${skill}', ${xp}) ON CONFLICT (character_id, skill) DO UPDATE SET xp = ${xp}`);
    sql(`DELETE FROM item_slots WHERE character_id = ${cid}`);
    for (const [slot, [container, item, qty, worn = 0]] of pack.entries()) sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) VALUES (${cid}, '${container}', ${container === 'equipment' ? worn : slot}, '${item}', ${qty})`);

    for (const d of deeds) sql(`INSERT INTO character_deeds (character_id, deed, step, base, done) VALUES (${cid}, '${d}', 0, 0, false)`);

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
    }, {});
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
  const view = (p, pose) => p.evaluate((o) => globalThis.HOLLOWMERE_DEBUG.look(o.yaw, o.pitch, o.dist), pose);
  const shot = async (p, name) => { await sleep(3000); await p.screenshot({ path: `${OUT}/${name}.png` }); console.log(`  picture: ${name}`); };
  const marks = async (p) => { await sleep(2500); return p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.marks()); };
  const want = (name) => !ONLY || ONLY.includes(name);

  const p = await scene(PHONE, [CROSSFIRE.x, CROSSFIRE.y + 6], [['equipment', 'sun_relicblade', 1]]);
  await view(p, { yaw: 0, pitch: 1.0, dist: 20 });
  await sleep(8000);
  await shot(p, '1_crossfire');
  // the champion walks in at one of its side's posts: go and look
  let champion;
  for (let i = 0; i < 40 && !champion; i++) { await sleep(1000); champion = await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.mons().find((m) => /^champion_/.test(m.k)) ?? null); }
  check(!!champion, 'a champion walks into the fighting');
  console.log(JSON.stringify(champion));
  await p.evaluate((m) => globalThis.HOLLOWMERE_DEBUG.walkTo(m.x, m.y + 3), champion);
  await sleep(6000);
  await view(p, { yaw: 0.3, pitch: 0.75, dist: 11 });
  await shot(p, '3_champion');
  await p.context().close();
} finally {
  await browser?.close();
  cleanup();
}
process.exit(failed ? 1 : 0);
