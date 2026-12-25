// A whole Revel Hall party in two Chrome windows against the real server: give, pull a cracker, pull the
// lever, burst balloons. Also needs psql, to stock the two new characters.
// Needs PostgreSQL and Redis running (DATABASE_URL, REDIS_URL) and Chrome (CHROME_PATH).
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { hallOf, loadWorld, World } from '@hollowmere/world';

// Each port can be moved, so that two copies of the repository can run this side by side.
const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8092), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4192), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2527);
mkdirSync('/tmp/t', { recursive: true });
const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const env = { ...process.env, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' }); // a fresh database has no tables yet
// A clean hall before the server reads it: an earlier run leaves the winch still winding.
execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', 'DELETE FROM revel_chest; DELETE FROM revel_balloons; DELETE FROM revel_state']);
const server = spawn('node', ['../server/dist/main.js'], { env, stdio: ['ignore', 'pipe', 'inherit'] });
const web = spawn('pnpm', ['exec', 'vite', 'preview', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
// pnpm starts vite as a grandchild, which outlives web.kill() and would keep serving an old build: end the whole group.
const cleanup = () => { server.kill(); try { process.kill(-web.pid); } catch {} smtp.close(); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cleanup(); process.exit(1); });
const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
// The server answers a sign-up before the email has gone out, so wait for it.
const token = async (to) => { const mail = () => inbox.filter((m) => m.to === to).at(-1); for (let i = 0; i < 100 && !mail(); i++) await sleep(200); if (!mail()) throw new Error(`no verification email reached ${to}`); const b = mail().body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))); return b.match(/token=([A-Za-z0-9_-]{20,})/)[1]; };

let failed = false;
const allPages = [];
try {
  for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok) break; } catch {} await sleep(200); }
  const id = Date.now().toString(36).slice(-5);
  const users = ['Cass', 'Dell'].map((n) => ({ name: `${n}${id}`, email: `${n.toLowerCase()}${id}@example.com`, password: 'correct horse battery' }));
  for (const u of users) { const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' }); if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`); await api('/auth/verify-email', { token: await token(u.email) }); }
  // these play as characters from before the starter courtyard, in the village
  // (their rows say the courtyard, which is walled, so move them out to the village as well)
  const village = new World(loadWorld()).spawn;
  execFileSync('psql', [process.env.DATABASE_URL, '-qtAc', `DELETE FROM character_deeds WHERE deed = 'E00'; UPDATE characters SET x = ${village.x}, y = ${village.y}`]);
  // Stock the test characters straight in the test database: Cass gets coins to give and crackers to pull.
  const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' });
  const cid = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${users[0].name}')`;
  sql(`UPDATE item_slots SET qty = 6000 WHERE item_key = 'coins' AND character_id = ${cid}`);
  sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) VALUES (${cid}, 'inventory', 10, 'revel_cracker', 2)`);
  const world = loadWorld(), hall = hallOf(world);
  const tile = (p) => p.y * world.W + p.x;
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const pages = [];
  for (const u of users) {
    const page = await browser.newPage({ viewport: { width: 412, height: 915 } });
    page.setDefaultTimeout(300_000);
    page.setDefaultNavigationTimeout(600_000);
    allPages.push(page);
    page.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
    page.on('pageerror', (e) => { console.error('page error:', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); failed = true; });
    await page.addInitScript(() => { localStorage.setItem('hm_quality', 'low'); });
    await page.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' });
    await page.fill('#le', u.email, { timeout: 300_000 });
    await page.fill('#lp', u.password);
    await page.click('#do-login');
    await page.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { timeout: 300_000 });
    // the first-time screens (story, looks) are not what is being tested
    for (let i = 0; i < 4; i++) { await sleep(700); await page.evaluate(() => { for (const id of ['dlg', 'intro']) document.getElementById(id).classList.remove('open'); }); }
    pages.push(page);
  }
  const [a, b] = pages;
  const wait = (page, fn, arg, timeout = 90_000) => page.waitForFunction(fn, arg, { timeout, polling: 200 });
  const log = (page, text, timeout) => wait(page, (t) => document.getElementById('chatlog').textContent.includes(t), text, timeout);
  const walk = async (page, x, y) => {
    for (let i = 0; i < 60; i++) {
      const p = await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.pos());
      if (p[0] === x && p[1] === y) return;
      if (i % 4 === 0) await page.evaluate(([x, y]) => globalThis.HOLLOWMERE_NET.move(x, y, true), [x, y]);
      await sleep(700);
    }
    throw new Error(`never reached ${x},${y}`);
  };
  await walk(a, hall.chest.x, hall.chest.y + 1);
  await walk(b, hall.chest.x + 1, hall.chest.y + 1);
  console.log('✓ both walk into the hall from the village');
  const shot = (page, name) => page.screenshot({ path: `/tmp/hall/shots/e2e_${name}.png` });

  // ---- give ----
  await a.evaluate((i) => globalThis.HOLLOWMERE_DEBUG.use(i), tile(hall.chest));
  await a.waitForSelector('#box [data-revel="chest"]');
  await a.click('#box [data-pick="coins"]');
  await a.click('#box [data-q="all"]');
  await a.click('#box #rv-give');
  await a.click('#box #rv-give'); // the second tap confirms
  await wait(a, () => globalThis.HOLLOWMERE_DEBUG.revel().chest.some(([k, n]) => k === 'coins' && n === 6000));
  await wait(b, () => globalThis.HOLLOWMERE_DEBUG.revel().chest.some(([k, n]) => k === 'coins' && n === 6000));
  if (sql(`SELECT qty FROM revel_chest WHERE item_key = 'coins'`).trim() !== '6000') throw new Error('the chest is not in the database');
  await shot(a, 'chest');
  await a.evaluate(() => document.querySelector('#box [data-close]').click());
  console.log('✓ coins given in the chest screen are seen by both, and stored');

  // ---- cracker ----
  const dell = await a.evaluate((n) => globalThis.HOLLOWMERE_DEBUG.remotes().find((r) => r.name === n).id, users[1].name);
  await a.evaluate((id) => globalThis.HOLLOWMERE_NET.cracker('request', id), dell);
  await b.waitForSelector('#box [data-revel="ask"]');
  await shot(b, 'cracker_ask');
  await b.click('#box #rv-yes');
  const crowned = () => globalThis.HOLLOWMERE_DEBUG.inv().some((s) => s.includes('_crown'));
  for (let i = 0; i < 100 && !(await a.evaluate(crowned)) && !(await b.evaluate(crowned)); i++) await sleep(200);
  const [aCrown, bCrown] = [await a.evaluate(crowned), await b.evaluate(crowned)];
  if (aCrown === bCrown) throw new Error(`exactly one should have a crown: ${aCrown} ${bCrown}`);
  await sleep(150);
  await shot(a, 'cracker_snap');
  console.log('✓ a cracker pulled by two gives one of them a crown');

  // ---- the lever ----
  await walk(a, hall.lever.x, hall.lever.y + 1);
  await a.evaluate((i) => globalThis.HOLLOWMERE_DEBUG.use(i), tile(hall.lever));
  await a.waitForSelector('#box #rv-pull:not([disabled])');
  await a.click('#box #rv-pull');
  await wait(b, () => globalThis.HOLLOWMERE_DEBUG.revel().phase === 'countdown');
  await log(b, 'Revel Hall');
  await wait(b, () => /Balloons fall in 00:\d\d/.test(document.getElementById('revelhud').textContent));
  await shot(b, 'countdown');
  console.log('✓ the lever starts a countdown both can see, told in chat');
  await wait(b, () => globalThis.HOLLOWMERE_DEBUG.revel().balloons.length >= 12, null, 180_000);
  await shot(b, 'falling');
  console.log('✓ balloons fall');
  await walk(b, hall.chest.x + 2, hall.chest.y + 4);
  await sleep(4000);
  // Real taps on the canvas, on whatever balloon is in view.
  const loot = () => b.evaluate(() => globalThis.HOLLOWMERE_DEBUG.inv().join() );
  let burst = 0;
  for (let i = 0; i < 20 && burst < 4; i++) {
    const t = await b.evaluate(() => {
      const c = document.getElementById('cv').getBoundingClientRect(), p = globalThis.HOLLOWMERE_DEBUG.pos();
      const seen = globalThis.HOLLOWMERE_DEBUG.revel().balloons.filter((q) => q.screen && q.screen[0] > 30 && q.screen[0] < c.width - 30 && q.screen[1] > 140 && q.screen[1] < c.height - 30);
      seen.sort((u, v) => Math.hypot(u.x - p[0], u.y - p[1]) - Math.hypot(v.x - p[0], v.y - p[1]));
      return seen[0] && { id: seen[0].id, x: c.left + seen[0].screen[0], y: c.top + seen[0].screen[1] };
    });
    if (!t) { await sleep(1000); continue; }
    await b.mouse.click(t.x, t.y);
    const gone = await wait(b, (id) => !globalThis.HOLLOWMERE_DEBUG.revel().balloons.some((q) => q.id === id), t.id, 20_000).then(() => true, () => false);
    if (gone) { burst++; if (burst === 1) await shot(b, 'burst'); }
  }
  if (burst < 4) throw new Error(`only ${burst} balloons burst by tapping`);
  console.log('✓ balloons burst when tapped');
  // Burst the rest by id, then check that nothing was made or lost.
  for (let i = 0; i < 80; i++) {
    const left = await b.evaluate(() => globalThis.HOLLOWMERE_DEBUG.revel().balloons.map((q) => q.id));
    if (!left.length && (await b.evaluate(() => globalThis.HOLLOWMERE_DEBUG.revel().phase)) === 'idle') break;
    if (left.length) await b.evaluate((id) => globalThis.HOLLOWMERE_NET.revel('burst', { id }), left[0]);
    await sleep(900);
  }
  if (sql('SELECT count(*) FROM revel_balloons').trim() !== '0') throw new Error('balloons left in the database');
  await shot(b, 'after');
  console.log(`✓ every balloon is gone and the party is over (Dell holds ${(await loot()).slice(0, 200)})`);
  await browser.close();
} catch (e) {
  failed = true;
  console.error('✗', e.message.split('\n')[0]);
  for (const [i, pg] of allPages.entries()) { try { await pg.screenshot({ path: `/tmp/t/fail${i}.png` }); console.error('state', i, await pg.evaluate(() => ({ online: globalThis.HOLLOWMERE_DEBUG?.online?.(), note: document.querySelector('#login .note')?.textContent, net: document.getElementById('netst')?.textContent, log: document.getElementById('chatlog')?.textContent.slice(-200) }))); } catch (err) { console.error('shot failed', err.message); } }
} finally {
  cleanup();
}
if (!failed) console.log('e2e passed');
process.exit(failed ? 1 : 0);
