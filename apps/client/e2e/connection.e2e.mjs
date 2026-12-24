// What a player sees when the connection is slow, goes dead, or is taken over by another device. A small
// relay between the web server and the game server delays or holds back everything, as a weak phone signal
// does. Needs PostgreSQL and Redis running (DATABASE_URL, REDIS_URL), a build of the server and client, psql
// and Chrome (CHROME_PATH).
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { connect, createServer } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8098), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4198), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2533), RELAY_PORT = SERVER_PORT + 100;
const OUT = process.env.E2E_SHOTS ?? '/tmp/connectionshots';
mkdirSync(OUT, { recursive: true });
const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const env = { ...process.env, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
const server = spawn('node', ['../server/dist/main.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });

// The relay. `delay` holds every piece back that long each way; `frozen` delivers nothing at all, and
// closes nothing, which is what a lost signal looks like from both ends.
const link = { delay: 0, frozen: false };
const relay = createServer((near) => {
  const far = connect(SERVER_PORT, '127.0.0.1');
  for (const [from, to] of [[near, far], [far, near]]) {
    let due = 0;
    from.on('data', (chunk) => {
      if (link.frozen) return;
      due = Math.max(due + 1, Date.now() + link.delay); // never out of order
      setTimeout(() => to.writable && to.write(chunk), due - Date.now());
    });
    from.on('close', () => { if (!link.frozen) setTimeout(() => to.destroy(), link.delay); });
    from.on('error', () => {});
  }
});
await new Promise((r) => relay.listen(RELAY_PORT, '127.0.0.1', r));
const web = spawn('pnpm', ['exec', 'vite', 'preview', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${RELAY_PORT}` }, stdio: 'ignore', detached: true });
const cleanup = () => { server.kill(); try { process.kill(-web.pid); } catch {} relay.close(); smtp.close(); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cleanup(); process.exit(1); });
const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
const token = async (to) => { const mail = () => inbox.filter((m) => m.to === to).at(-1); for (let i = 0; i < 100 && !mail(); i++) await sleep(200); if (!mail()) throw new Error(`no verification email reached ${to}`); const b = mail().body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))); return b.match(/token=([A-Za-z0-9_-]{20,})/)[1]; };
const answers = async (url) => { for (let i = 0; i < 300; i++) { try { if ((await fetch(url)).ok) return; } catch {} await sleep(200); } throw new Error(`nothing answers at ${url}`); };

let failed = false, page, browser;
const check = (ok, what) => { if (!ok) throw new Error(`failed: ${what}`); console.log(`✓ ${what}`); };
try {
  await answers(`http://127.0.0.1:${SERVER_PORT}/healthz`);
  await answers(`http://localhost:${WEB_PORT}/play.html`);
  const id = Date.now().toString(36).slice(-5);
  const u = { name: `Cal${id}`, email: `cal${id}@example.com`, password: 'correct horse battery' };
  const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
  if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
  await api('/auth/verify-email', { token: await token(u.email) });

  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const open = async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
    const p = await context.newPage();
    p.setDefaultTimeout(300_000);
    p.on('pageerror', (e) => { console.error('page error:', e.message); failed = true; });
    await p.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded', timeout: 600_000 });
    await p.fill('#le', u.email);
    await p.fill('#lp', u.password);
    await p.click('#do-login');
    await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { timeout: 300_000 });
    for (let i = 0; i < 4; i++) { await sleep(700); await p.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); }); }
    return p;
  };
  const shot = (name) => page.screenshot({ path: `${OUT}/${name}.png` });
  const state = () => page.evaluate(() => ({ net: document.getElementById('netst').textContent, veil: !!document.getElementById('lost') && !document.getElementById('lost').hidden, start: document.getElementById('login').classList.contains('open'), note: document.querySelector('#login .note')?.textContent ?? '', log: document.getElementById('chatlog').textContent }));
  /** Watches for this long and returns everything the connection label said. */
  const watch = async (ms) => { const seen = new Set(); for (const end = Date.now() + ms; Date.now() < end; await sleep(500)) { const s = await state(); seen.add(s.veil ? 'Reconnecting…' : s.net); } return [...seen]; };
  const waitFor = async (what, ms) => { const began = Date.now(); for (;;) { const s = await state(); if (what(s)) return Math.round((Date.now() - began) / 1000); if (Date.now() - began > ms) throw new Error(`still ${JSON.stringify({ ...s, log: s.log.slice(-160) })}`); await sleep(500); } };

  page = await open();
  link.delay = 3000; // six seconds there and back: a very poor signal
  const slow = await watch(45_000);
  check(slow.length === 1 && slow[0] === 'Online', `a very slow connection stays connected (${slow.join(', ')})`);
  link.delay = 0;
  await sleep(4000);

  link.frozen = true;
  const after = await waitFor((s) => s.veil, 45_000);
  check(after <= 25, `a dead connection is noticed (after ${after}s)`);
  await shot('phone_reconnecting');
  await sleep(20_000);
  link.frozen = false;
  const back = await waitFor((s) => !s.veil && s.net === 'Online', 90_000);
  check(true, `it comes back by itself when the signal returns (${back}s)`);

  const first = page;
  const second = await open();
  page = first;
  await waitFor((s) => s.start && s.note.includes('somewhere else'), 30_000);
  await shot('phone_signed_in_elsewhere');
  const s = await state();
  check(!s.log.includes('Discovered') && !s.log.includes('play offline'), 'the replaced screen says so on the start screen and does not carry on as an offline game');
  check(await second.evaluate(() => globalThis.HOLLOWMERE_DEBUG.online()), 'the new device stays connected');
  await first.fill('#le', u.email);
  await first.fill('#lp', u.password);
  await first.click('#do-login');
  await waitFor((x) => !x.start && x.net === 'Online', 90_000);
  check(true, 'and can take the character back by logging in');
} catch (e) {
  failed = true;
  console.error(e);
  await page?.screenshot({ path: `${OUT}/failure.png` }).catch(() => {});
} finally {
  await browser?.close();
  cleanup();
}
process.exit(failed ? 1 : 0);
