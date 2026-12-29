// The screen must never stop: a shield-bearer at work (theirs, or anyone's in view) once threw in the middle
// of a frame, and no frame was ever asked for again. Against the real server, in a real browser: the player
// chops a tree with a shield on, then stands among the wanderers for E2E_SOAK seconds. Needs what
// wares.e2e.mjs needs. E2E_SOAK defaults to 120.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8099), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4199), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2535);
const OUT = process.env.E2E_SHOTS ?? '/tmp/freezeshots', SOAK = Number(process.env.E2E_SOAK ?? 120);
mkdirSync(OUT, { recursive: true });
let server, web, browser, smtp, failed = false;
const cleanup = () => { server?.kill(); try { process.kill(-web.pid); } catch {} smtp?.close(); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cleanup(); process.exit(1); });

try {
  const inbox = [];
  smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push(b); cb(); }); } });
  await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
  const env = { ...process.env, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}`, WANDERERS_MAX: '30' };
  execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
  server = spawn('node', ['../server/dist/main.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
  web = spawn('pnpm', ['exec', 'vite', 'preview', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
  for (let i = 0; ; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok && (await fetch(`http://localhost:${WEB_PORT}/play.html`)).ok) break; } catch {} if (i > 300) throw new Error('the game did not start'); await sleep(200); }
  const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
  const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' });
  const id = Date.now().toString(36).slice(-5);
  const u = { name: `Stil${id}`, email: `still${id}@example.com`, password: 'correct horse battery' };
  const r = await api('/auth/register', { over13: true, email: u.email, password: u.password, displayName: u.name, mode: 'wayfarer' });
  if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
  for (let i = 0; i < 100 && !inbox.length; i++) await sleep(200);
  const token = inbox.at(-1).replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).match(/token=([A-Za-z0-9_-]{20,})/)[1];
  await api('/auth/verify-email', { token });
  const cid = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}')`;
  // through the teaching yard, an axe in the pack, a sword and a shield worn
  sql(`INSERT INTO character_deeds (character_id, deed, step, base, done) SELECT ${cid}, 'E00', 13, 0, true ON CONFLICT (character_id, deed) DO UPDATE SET done = true, step = 13`);
  sql(`DELETE FROM item_slots WHERE character_id = ${cid}`);
  sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) VALUES (${cid}, 'inventory', 0, 'iron_axe', 1), (${cid}, 'equipment', 0, 'iron_shortsword', 1), (${cid}, 'equipment', 6, 'iron_kite_shield', 1)`);
  for (const s of ['attack', 'defence', 'woodcutting']) sql(`INSERT INTO character_skills (character_id, skill, xp) VALUES (${cid}, '${s}', 100000) ON CONFLICT (character_id, skill) DO UPDATE SET xp = 100000`);
  const { World, WORLD_VERSION } = await import('../../../packages/world/dist/node.js');
  const world = new World();
  const town = world.data.settlements.find((o) => o.name === (process.env.E2E_TOWN ?? 'Hollowmere'));
  let at;
  for (let d = 1; !at && d < 20; d++) for (let j = d; !at && j >= -d; j--) for (let i = -d; i <= d; i++) if (world.passable(town.x + i, town.y + j)) { at = { x: town.x + i, y: town.y + j }; break; }
  sql(`UPDATE characters SET x = ${at.x}, y = ${at.y}, world_version = ${WORLD_VERSION} WHERE id = ${cid}`);

  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--enable-precise-memory-info'] });
  const page = await (await browser.newContext({ viewport: { width: 1100, height: 700 } })).newPage();
  const local = process.env.E2E_THREE_DIR;
  if (local) await page.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net/, (route) => {
    const url = route.request().url(), file = url.endsWith('three.min.js') ? 'build/three.min.js' : url.split('three@0.128.0/')[1];
    return route.fulfill({ path: `${local}/${file}`, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
  });
  await page.addInitScript(() => {
    localStorage.setItem('hm_quality', 'low');
    const raf = window.requestAnimationFrame.bind(window);
    window.frames_ = 0;
    window.requestAnimationFrame = (f) => raf((t) => { window.frames_++; f(t); });
  });
  page.setDefaultTimeout(300_000);
  page.setDefaultNavigationTimeout(600_000);
  const errors = [];
  page.on('pageerror', (e) => { if (errors.length < 5) console.error('page error:', e.message); errors.push(e.message); });
  await page.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' });
  await page.fill('#le', u.email);
  await page.fill('#lp', u.password);
  await page.click('#do-login');
  await page.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { timeout: 300_000 });
  for (let i = 0; i < 4; i++) { await sleep(700); await page.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); }); }
  const frames = () => page.evaluate(() => window.frames_);
  const alive = async (what) => {
    const a = await frames(); await sleep(5000); const b = await frames();
    if (b <= a || errors.length) { await page.screenshot({ path: `${OUT}/frozen.png` }); throw new Error(`failed: ${what}: ${b <= a ? 'the screen has stopped' : errors[0]}`); }
    return b - a;
  };
  await alive('after signing in');

  await page.evaluate(() => HOLLOWMERE_DEBUG.use(HOLLOWMERE_DEBUG.nearest('tree')));
  await page.waitForFunction(() => HOLLOWMERE_DEBUG.work().skill === 'woodcutting', null, { timeout: 120_000 });
  await sleep(5000);
  await alive('chopping a tree with a shield on');
  console.log('✓ the screen keeps drawing while a shield-bearer chops');
  await page.screenshot({ path: `${OUT}/chopping.png` });

  const seen = new Set();
  const end = Date.now() + SOAK * 1000;
  for (let turn = 0; Date.now() < end; turn++) {
    const n = await alive('among the wanderers');
    const s = await page.evaluate(() => ({ list: HOLLOWMERE_DEBUG.remotes().map((o) => ({ name: o.name, x: o.x, y: o.y, w: HOLLOWMERE_DEBUG.work(o.name).skill, shield: !!o.eq?.[6] })), mb: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6) }));
    for (const o of s.list) if (o.w && o.shield && o.w !== 'cooking') seen.add(`${o.name} ${o.w}`);
    // go and stand by whoever is at work with something on their off arm
    const want = s.list.find((o) => o.w && o.shield) ?? s.list.find((o) => o.shield) ?? s.list[turn % Math.max(1, s.list.length)];
    if (want && turn % 3 === 0) await page.evaluate((o) => HOLLOWMERE_DEBUG.walkTo(o.x + 2, o.y + 2), want);
    if (turn % 6 === 0) console.log(`  ${Math.round((end - Date.now()) / 1000)}s left, ${n} frames in 5s, ${s.list.length} in view, ${s.mb} MB`);
  }
  await page.screenshot({ path: `${OUT}/after-soak.png` });
  console.log(`✓ still drawing after ${SOAK}s; shield-bearers seen at work: ${[...seen].join(', ') || 'none'}`);
} catch (err) {
  failed = true;
  console.error(err.message ?? err);
} finally {
  await browser?.close();
  cleanup();
}
if (!failed) console.log('e2e passed');
process.exit(failed ? 1 : 0);
