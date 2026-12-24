// Your Tale seen on a phone and a PC against the real server, with a stand-in for Anthropic's API.
// Needs the packages and server built, the client built, PostgreSQL and Redis (DATABASE_URL, REDIS_URL),
// psql and Chrome. E2E_THREE_DIR serves three.js where the CDN cannot be reached.
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8096), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4196), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2531);
const OUT = process.env.E2E_SHOTS ?? '/tmp/taleshots';
mkdirSync(OUT, { recursive: true });

const PAGE = `You came through Wren's gate with fish scale under your nails and a tin dagger you had beaten out yourself. It was not a good dagger. It was yours.

Then the Stone Warden. The first time, it put you down in the dirt and did not trouble to look. You got up somewhere warmer, spat, counted what you still had, and walked back. The second time you moved your feet.`;
let server, web, browser, page, smtp, api_, failed = false;
const cleanup = () => { server?.kill(); try { process.kill(-web.pid); } catch {} smtp?.close(); api_?.close(); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cleanup(); process.exit(1); });

try {
  let asks = 0;
  api_ = createServer((req, res) => { req.resume(); req.on('end', () => { asks++; setTimeout(() => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', content: [{ type: 'text', text: PAGE }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } })); }, 4000); }); });
  await new Promise((r) => api_.listen(0, '127.0.0.1', r));
  const inbox = [];
  smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
  await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
  const env = { ...process.env, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}`, ANTHROPIC_API_KEY: 'stand-in', ANTHROPIC_BASE_URL: `http://127.0.0.1:${api_.address().port}` };
  execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
  const serve = () => spawn('node', ['../server/dist/main.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
  const up = async () => { for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok) return; } catch {} await sleep(200); } throw new Error('the server did not start'); };
  server = serve();
  web = spawn('pnpm', ['exec', 'vite', 'preview', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
  const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
  const token = async (to) => { const mail = () => inbox.filter((m) => m.to === to).at(-1); for (let i = 0; i < 100 && !mail(); i++) await sleep(200); const b = mail().body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))); return b.match(/token=([A-Za-z0-9_-]{20,})/)[1]; };
  await up();

  const id = Date.now().toString(36).slice(-5);
  const u = { name: `Maud${id}`, email: `maud${id}@example.com`, password: 'correct horse battery' };
  const r = await api('/auth/register', { over13: true, email: u.email, password: u.password, displayName: u.name, mode: 'wayfarer' });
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
  const tale = async () => { await page.click('#tabs [data-t=quests]'); await page.click('#panel [data-j=tale]'); };

  page = await open(phone);
  await tale();
  await page.waitForSelector('.tale-h');
  check((await page.textContent('#panel')).includes('Nothing yet worth the ink'), 'a new traveller has no page');
  await shot('phone_1_empty');
  for (const [kind, subject] of [['quest', 'E00'], ['fell', 'Stone Warden'], ['boss', 'Stone Warden']]) sql(`INSERT INTO character_tale_facts (character_id, kind, subject) VALUES (${cid}, '${kind}', '${subject}')`);
  await page.click('#panel [data-j=story]');
  await page.click('#panel [data-j=tale]');
  await page.waitForSelector('#panel [role=status]');
  check(true, 'it says the page is being written');
  await shot('phone_2_writing', 200);
  await page.waitForSelector('.tale-page');
  check((await page.textContent('.tale-page')).includes('Stone Warden'), 'the page arrives by itself');
  check(asks === 1, 'the AI was asked once');
  await page.click('#panel [data-j=story]');
  await page.click('#panel [data-j=tale]');
  await sleep(1500);
  check(asks === 1 && (await page.locator('.tale-page').count()) === 1, 'and not again the same day');
  await shot('phone_3_page');
  await page.context().close();
  page = await open({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await tale();
  await page.waitForSelector('.tale-page');
  await shot('small_phone');
  await page.context().close();
  page = await open(pc);
  await tale();
  await page.waitForSelector('.tale-page');
  await shot('pc');
} catch (e) {
  failed = true;
  console.error(e);
  await page?.screenshot({ path: `${OUT}/failure.png` }).catch(() => {});
} finally {
  await browser?.close();
  cleanup();
}
process.exit(failed ? 1 : 0);
