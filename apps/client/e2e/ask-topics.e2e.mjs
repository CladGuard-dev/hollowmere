// Asking an innkeeper and Elder Mabry about things on a phone, against the real server.
// Needs the packages and server built, the client built, PostgreSQL and Redis (DATABASE_URL, REDIS_URL),
// psql and Chrome. E2E_THREE_DIR serves three.js where the CDN cannot be reached.
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8098), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4198), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2533);
const OUT = process.env.E2E_SHOTS ?? '/tmp/topicshots';
mkdirSync(OUT, { recursive: true });

let server, web, browser, page, smtp, failed = false;
const cleanup = () => { server?.kill(); try { process.kill(-web.pid); } catch {} smtp?.close(); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cleanup(); process.exit(1); });

try {
  const inbox = [];
  smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
  await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
  const env = { ...process.env, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
  execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
  const serve = () => spawn('node', ['../server/dist/main.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
  const up = async () => { for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok) return; } catch {} await sleep(200); } throw new Error('the server did not start'); };
  server = serve();
  web = spawn('pnpm', ['exec', 'vite', 'preview', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
  const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
  const token = async (to) => { const mail = () => inbox.filter((m) => m.to === to).at(-1); for (let i = 0; i < 100 && !mail(); i++) await sleep(200); const b = mail().body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))); return b.match(/token=([A-Za-z0-9_-]{20,})/)[1]; };
  await up();

  const id = Date.now().toString(36).slice(-5);
  const u = { name: `Edda${id}`, email: `edda${id}@example.com`, password: 'correct horse battery' };
  const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, mode: 'wayfarer', over13: true });
  if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
  await api('/auth/verify-email', { token: await token(u.email) });
  const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' });
  const cid = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}')`;

  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const open = async (opts) => {
    const context = await browser.newContext(opts);
    const p = await context.newPage();
    const local = process.env.E2E_THREE_DIR;
    if (local) await p.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net/, (route) => {
      const url = route.request().url(), file = url.endsWith('three.min.js') ? 'build/three.min.js' : url.split('three@0.128.0/')[1];
      return route.fulfill({ path: `${local}/${file}`, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
    });
    p.setDefaultTimeout(300_000);
    p.setDefaultNavigationTimeout(600_000);
    p.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
    p.on('pageerror', (e) => { console.error('page error:', e.message); failed = true; });
    await p.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' });
    await p.fill('#le', u.email);
    await p.fill('#lp', u.password);
    await p.click('#do-login');
    await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { timeout: 300_000 });
    for (let i = 0; i < 4; i++) { await sleep(700); await p.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); }); }
    return p;
  };
  const phone = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
  const pc = { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 };
  const shot = async (name, wait = 1500) => { await sleep(wait); await page.screenshot({ path: `${OUT}/${name}.png` }); console.log(`  picture: ${name}`); };
  const check = (ok, what) => { if (!ok) throw new Error(`failed: ${what}`); console.log(`✓ ${what}`); };

  // past the courtyard and into the village, between the innkeeper and Mabry
  page = await open(phone);
  const at = await page.evaluate(() => ({ inn: globalThis.HOLLOWMERE_DEBUG.npcAt('inn', 'Hollowmere'), elder: globalThis.HOLLOWMERE_DEBUG.npcAt('elder', 'Hollowmere') }));
  await page.context().close();
  server.kill();
  await sleep(1500);
  sql(`INSERT INTO character_deeds (character_id, deed, step, base, done) VALUES (${cid}, 'E00', 0, 0, true) ON CONFLICT (character_id, deed) DO UPDATE SET done = true`);
  sql(`UPDATE characters SET x = ${at.inn[0]}, y = ${at.inn[1] + 1} WHERE id = ${cid}`);
  server = serve();
  await up();
  page = await open(phone);
  const shut = () => page.evaluate(() => document.getElementById('dlg').classList.remove('open'));
  await shut();
  // someone with work to offer says that first: "Something else" goes on to the rest of them
  const past = async () => {
    await page.waitForFunction(() => document.querySelector('#dlg.open [data-ask]') || [...document.querySelectorAll('#dlg.open button')].some((b) => b.textContent === 'Something else'));
    const other = page.locator('#dlg button', { hasText: 'Something else' });
    if (await other.count()) await other.click();
    await page.waitForSelector('[data-ask]');
  };
  await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.speak('inn', 'Hollowmere'));
  await past();
  await page.click('[data-ask="town"]');
  check(/Small, muddy and ours/.test(await page.innerText('#dlg')), 'the innkeeper talks about the place');
  await shot('phone_1_inn');
  await shut();
  await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.speak('elder', 'Hollowmere'));
  await past();
  await page.click('[data-ask="next"]');
  check(/Find Wren, here in the village/.test(await page.innerText('#dlg')), 'Mabry says what to do next, in his own words');
  await shot('phone_2_mabry');
  await page.context().close();
} catch (e) {
  failed = true;
  console.error(e);
  await page?.screenshot({ path: `${OUT}/failure.png` }).catch(() => {});
} finally {
  await browser?.close();
  cleanup();
}
process.exit(failed ? 1 : 0);
