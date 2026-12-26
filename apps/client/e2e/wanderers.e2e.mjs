// Wanderers on a phone and a PC against the real server: who they are on screen, what one says when spoken to,
// and what they cost to draw. Needs the packages and server built, the client built, PostgreSQL and Redis
// (DATABASE_URL, REDIS_URL), psql and Chrome. E2E_THREE_DIR serves three.js where the CDN cannot be reached.
// E2E_COST=1 also measures drawing with and without them (on the development site, which has the counters).
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8098), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4198), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2533);
const OUT = process.env.E2E_SHOTS ?? '/tmp/wandershots';
mkdirSync(OUT, { recursive: true });
const BASE = 2_000_000_000;

let server, web, browser, smtp, failed = false;
const cleanup = () => { server?.kill(); try { process.kill(-web.pid); } catch {} smtp?.close(); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cleanup(); process.exit(1); });

try {
  const inbox = [];
  smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
  await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
  const env = { ...process.env, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
  execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
  const serve = async (max) => {
    if (server) { server.kill(); await new Promise((r) => server.once('exit', r)); }
    server = spawn('node', ['../server/dist/main.js'], { env: { ...env, WANDERERS_MAX: String(max) }, stdio: ['ignore', 'ignore', 'inherit'] });
    for (let i = 0; ; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok) break; } catch {} if (i > 300) throw new Error('the server did not start'); await sleep(200); }
  };
  await serve(16);
  web = spawn('pnpm', ['exec', 'vite', ...(process.env.E2E_COST ? [] : ['preview']), '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
  for (let i = 0; ; i++) { try { if ((await fetch(`http://localhost:${WEB_PORT}/play.html`)).ok) break; } catch {} if (i > 300) throw new Error('the site did not start'); await sleep(200); }
  const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
  const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' });
  const tag = Date.now().toString(36).slice(-5);
  const u = { name: `Maud${tag}`, email: `maud${tag}@example.com`, password: 'correct horse battery' };
  const r = await api('/auth/register', { over13: true, email: u.email, password: u.password, displayName: u.name, mode: 'wayfarer' });
  if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
  for (let i = 0; i < 100 && !inbox.length; i++) await sleep(200);
  const token = inbox.at(-1).body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).match(/token=([A-Za-z0-9_-]{20,})/)[1];
  await api('/auth/verify-email', { token });
  // beside the middle of a town
  const { World, WORLD_VERSION } = await import('../../../packages/world/dist/node.js');
  const world = new World();
  const stand = (name) => {
    const s = world.data.settlements.find((o) => o.name === name);
    for (let d = 1; d < 20; d++) for (let j = d; j >= -d; j--) for (let i = -d; i <= d; i++) if (world.passable(s.x + i, s.y + j)) return { x: s.x + i, y: s.y + j };
  };
  // through the teaching yard, where no wanderer goes
  sql(`INSERT INTO character_deeds (character_id, deed, step, base, done) SELECT c.id, 'E00', 13, 0, true FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}' ON CONFLICT (character_id, deed) DO UPDATE SET done = true, step = 13`);
  const put = (name) => { const at = stand(name); sql(`UPDATE characters SET x = ${at.x}, y = ${at.y}, world_version = ${WORLD_VERSION} WHERE account_id = (SELECT id FROM accounts WHERE display_name = '${u.name}')`); };

  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const open = async (opts, quality) => {
    const context = await browser.newContext(opts);
    const p = await context.newPage();
    if (quality) await p.addInitScript((q) => localStorage.setItem('hm_quality', q), quality);
    const local = process.env.E2E_THREE_DIR;
    if (local) await p.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net/, (route) => {
      const url = route.request().url(), file = url.endsWith('three.min.js') ? 'build/three.min.js' : url.split('three@0.128.0/')[1];
      return route.fulfill({ path: `${local}/${file}`, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
    });
    p.setDefaultTimeout(300_000);
    p.setDefaultNavigationTimeout(600_000);
    p.on('pageerror', (e) => { console.error('page error:', e.message); failed = true; });
    await p.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' });
    await p.fill('#le', u.email);
    await p.fill('#lp', u.password);
    await p.click('#do-login');
    await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { timeout: 300_000 });
    for (let i = 0; i < 4; i++) { await sleep(700); await p.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); }); }
    return p;
  };
  const check = (ok, what) => { if (!ok) throw new Error(`failed: ${what}`); console.log(`✓ ${what}`); };
  const wanderers = (p) => p.evaluate((base) => HOLLOWMERE_DEBUG.remotes().filter((o) => o.id >= base).map((o) => ({ name: o.name, x: o.x, y: o.y })), BASE);
  const cost = async (p) => p.evaluate(() => {
    const times = [];
    for (let i = 0; i < 12; i++) times.push(HM_SHOT.frame(performance.now()));
    times.sort((a, b) => a - b);
    const { calls, tris } = HM_SHOT.info();
    return { calls, tris, cpuMs: Math.round(times[6] * 10) / 10 };
  });

  const PHONE = { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
  // walk up to whichever wanderer is nearest until one is close
  const approach = async (p, range = 3) => {
    for (let i = 0; i < 90; i++) {
      const at = await p.evaluate(() => HOLLOWMERE_DEBUG.pos());
      const far = (o) => Math.max(Math.abs(o.x - at[0]), Math.abs(o.y - at[1]));
      const list = (await wanderers(p)).sort((a, b) => far(a) - far(b));
      if (list.length && far(list[0]) <= range) return list[0];
      if (list.length && i % 4 === 0) await p.evaluate((o) => HOLLOWMERE_DEBUG.walkTo(o.x + 1, o.y + 1), list[0]);
      await sleep(1500);
    }
    throw new Error('no wanderer came near');
  };
  for (const town of (process.env.E2E_TOWNS ?? 'Hollowmere,Aldermere').split(',').filter(Boolean)) {
    put(town);
    const phone = await open(PHONE);
    await phone.waitForFunction((base) => HOLLOWMERE_DEBUG.remotes().some((o) => o.id >= base), BASE, { timeout: 120_000 });
    await sleep(20_000);
    const near = await approach(phone);
    console.log(`✓ ${town}: met ${near.name}`);
    await phone.screenshot({ path: `${OUT}/${town}-phone.png` });
    // spoken to by name, they answer
    await phone.evaluate((name) => { const box = document.getElementById('chatin'); box.hidden = false; const field = box.matches('input') ? box : box.querySelector('input'); field.value = `Hail ${name}`; field.form ? field.form.requestSubmit() : field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }, near.name);
    await phone.waitForFunction((name) => document.getElementById('chatlog').textContent.includes(`${name}:`), near.name, { timeout: 15_000 }).then(() => console.log(`✓ ${near.name} answered`), () => { failed = true; console.error(`failed: no answer from ${near.name}`); });
    await phone.screenshot({ path: `${OUT}/${town}-phone-hail.png` });
    await phone.evaluate((name) => HOLLOWMERE_DEBUG.inspect(name), near.name);
    await sleep(800);
    await phone.screenshot({ path: `${OUT}/${town}-phone-inspect.png` });
    await phone.context().close();
  }

  // frames for a time-lapse: a few wanderers about, with the panels put away
  if (process.env.E2E_CLIP) {
    put(process.env.E2E_CLIP_TOWN ?? 'Aldermere');
    const pc = await open({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 }, 'low');
    await pc.addStyleTag({ content: '#chat,#emotebtn,#emoteslots,#toolbelt,#quickbar,#deedpin,#fairpin{display:none!important}' });
    for (let i = 0; i < 100; i++) {
      const at = await pc.evaluate(() => HOLLOWMERE_DEBUG.pos());
      const close = (await wanderers(pc)).filter((o) => Math.max(Math.abs(o.x - at[0]), Math.abs(o.y - at[1])) <= 7);
      if (close.length >= 3 || (i > 60 && close.length >= 2)) break;
      await sleep(1500);
    }
    mkdirSync(`${OUT}/clip`, { recursive: true });
    const view = await pc.locator('#view').boundingBox();
    const clip = { x: view.x, y: view.y, width: Math.floor(view.width / 2) * 2, height: Math.floor(view.height / 2) * 2 };
    const stamps = [];
    for (let i = 0; i < Number(process.env.E2E_CLIP); i++) {
      // the camera keeps with the player, so the player keeps with a wanderer
      if (i % 3 === 0) {
        const at = await pc.evaluate(() => HOLLOWMERE_DEBUG.pos());
        const [next] = (await wanderers(pc)).sort((a, b) => Math.hypot(a.x - at[0], a.y - at[1]) - Math.hypot(b.x - at[0], b.y - at[1]));
        if (next && Math.hypot(next.x - at[0], next.y - at[1]) > 3) await pc.evaluate((o) => HOLLOWMERE_DEBUG.walkTo(o.x + 2, o.y + 2), next);
      }
      await pc.screenshot({ path: `${OUT}/clip/${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 88, clip }); stamps.push(Date.now());
    }
    console.log('clip frames per second', (stamps.length - 1) / ((stamps.at(-1) - stamps[0]) / 1000));
    await pc.context().close();
  }

  // what they add to a phone's drawing, at the same spot with and without them
  for (const max of process.env.E2E_COST ? [0, 16, 0, 16] : []) {
    await serve(max);
    put('Hollowmere');
    const phone = await open(PHONE);
    await sleep(40_000);
    console.log('cost', JSON.stringify({ wanderersMax: max, inView: (await wanderers(phone)).length, ...(await cost(phone)) }));
    await phone.context().close();
  }
} catch (err) {
  failed = true;
  console.error(err);
} finally {
  await browser?.close();
  cleanup();
}
if (!failed) console.log('e2e passed');
process.exit(failed ? 1 : 0);
