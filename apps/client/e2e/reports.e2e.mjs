// Sorted reports on the admin page, on a phone, against the real server with a stand-in for Anthropic's API.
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
const OUT = process.env.E2E_SHOTS ?? '/tmp/reportshots';
mkdirSync(OUT, { recursive: true });

let server, web, browser, page, smtp, api_, failed = false;
const cleanup = () => { server?.kill(); try { process.kill(-web.pid); } catch {} smtp?.close(); api_?.close(); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cleanup(); process.exit(1); });

try {
  let asks = 0;
  api_ = createServer((req, res) => { req.resume(); req.on('end', () => { asks++; setTimeout(() => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', content: [{ type: 'text', text: '{"rank":"urgent","why":"Asks another player where they live."}' }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } })); }, 4000); }); });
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
  const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' });
  sql('UPDATE reports SET handled_at = now() WHERE handled_at IS NULL');
  const make = async (name) => {
    const u = { name: `${name}${id}`, email: `${name.toLowerCase()}${id}@example.com`, password: 'correct horse battery' };
    const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, mode: 'wayfarer', over13: true });
    if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
    await api('/auth/verify-email', { token: await token(u.email) });
    return u;
  };
  const u = await make('Maud'), other = await make('Osric');
  sql(`UPDATE accounts SET role = 'admin' WHERE display_name = '${u.name}'`);
  const login = await api('/auth/login', { email: u.email, password: u.password });
  const filed = await (await fetch(`http://127.0.0.1:${SERVER_PORT}/reports`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${login.accessToken}` }, body: JSON.stringify({ name: other.name, category: 'harassment', note: 'kept asking where I live' }) })).json();
  if (!filed.ok) throw new Error(`report failed: ${JSON.stringify(filed)}`);
  console.log('filed', Date.now());
  for (let i = 0; i < 100 && !sql(`SELECT 1 FROM reports WHERE urgency IS NOT NULL AND handled_at IS NULL`).trim(); i++) await sleep(200);
  console.log('ranked', Date.now(), 'asks', asks);

  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const check = (ok, what) => { if (!ok) throw new Error(`failed: ${what}`); console.log(`✓ ${what}`); };
  const context = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  page = await context.newPage();
  page.on('pageerror', (e) => { console.error('page error:', e.message); failed = true; });
  await page.goto(`http://localhost:${WEB_PORT}/admin.html#reports`);
  await page.fill('#email', u.email);
  await page.fill('#pass', u.password);
  await page.click('#login button[type=submit], #login button');
  await page.waitForSelector('.rcard.urgent');
  check((await page.textContent('.rcard.urgent .rank')).includes('Asks another player where they live.'), 'the report is ranked, with a reason');
  check(asks === 1, 'the AI was asked once');
  await sleep(800);
  await page.screenshot({ path: `${OUT}/phone_reports.png` });
} catch (e) {
  failed = true;
  console.error(e);
  await page?.screenshot({ path: `${OUT}/failure.png` }).catch(() => {});
} finally {
  await browser?.close();
  cleanup();
}
process.exit(failed ? 1 : 0);
