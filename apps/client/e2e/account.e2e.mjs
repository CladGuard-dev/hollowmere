// The My Account page in a real browser, against the real server: every button, on a phone and a computer.
// Needs PostgreSQL and Redis (DATABASE_URL, REDIS_URL), Chrome (CHROME_PATH), and both apps built.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8093), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4193), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2528);
const SHOTS = process.env.E2E_SHOTS ?? '/tmp/t/account';
mkdirSync(SHOTS, { recursive: true });
const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))) }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const env = { ...process.env, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}`, LOGIN_RATE_LIMIT: '100' };
execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
const server = spawn('node', ['../server/dist/main.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
const web = spawn('pnpm', ['exec', 'vite', 'preview', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
const cleanup = () => { server.kill(); try { process.kill(-web.pid); } catch {} smtp.close(); };
const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
const waitFor = async (what, fn) => { for (let i = 0; i < 100; i++) { const v = await fn(); if (v) return v; await sleep(200); } throw new Error(`timed out: ${what}`); };
const mailed = (to, re) => waitFor(`mail to ${to}`, () => inbox.filter((m) => m.to === to).map((m) => m.body.match(re)?.[1]).filter(Boolean).at(-1));
const site = `http://localhost:${WEB_PORT}`;

let failed = false;
try {
  await waitFor('server', () => fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`).then((r) => r.ok, () => false));
  await waitFor('website', () => fetch(site).then((r) => r.ok, () => false));
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : {});
  for (const [screen, options] of [['phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ['computer', { viewport: { width: 1280, height: 900 } }]]) {
    const id = `${screen[0]}${Date.now().toString(36).slice(-5)}`;
    const email = `${id}@example.com`, next = `new-${id}@example.com`, password = 'correct horse battery', newer = 'another long secret';
    await api('/auth/register', { email, password, displayName: `Ash${id}`, over13: true });
    await api('/auth/verify-email', { token: await mailed(email, /token=([\w-]{20,})/) });
    const context = await browser.newContext(options);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const note = async (form, text) => { await page.locator(`${form} .note.good, ${form}.note.good`).filter({ hasText: text }).waitFor(); };
    const signIn = async (e, p) => { await page.fill('#s-email', e); await page.fill('#s-pass', p); await page.click('#f-signin [type=submit]'); await page.locator('#devices li').first().waitFor(); };
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const step = (what) => console.log(`✓ ${screen}: ${what}`);

    await page.goto(`${site}/account`);
    await signIn(email, password);
    await page.locator('#d-mail', { hasText: email }).waitFor();
    if (await wide() > 0) throw new Error(`${screen}: the page scrolls sideways`);
    await page.screenshot({ path: `${SHOTS}/${screen}-account.png`, fullPage: true });
    step('signs in and shows the character');

    await page.fill('#p-old', 'not the password');
    await page.fill('#p-new', newer); await page.fill('#p-new2', newer);
    await page.click('#f-pass [type=submit]');
    await page.locator('#f-pass .note.bad', { hasText: 'not your current password' }).waitFor();
    await sleep(1100);
    await page.fill('#p-old', password);
    await page.click('#f-pass [type=submit]');
    await note('#f-pass', 'Password changed');
    step('changes the password, and refuses a wrong one');

    await api('/auth/login', { email, password: newer });
    await page.reload();
    await page.locator('#devices li').nth(1).waitFor();
    await sleep(1100);
    await page.click('#end-others');
    await note('#devnote', 'signed out');
    await waitFor('one device', async () => (await page.locator('#devices li').count()) === 1);
    step('signs out other devices and stays signed in');

    const [file] = await Promise.all([page.waitForEvent('download'), (async () => { await page.fill('#x-pass', newer); await page.click('#f-export [type=submit]'); })()]);
    if (JSON.parse(readFileSync(await file.path(), 'utf8')).account.email !== email) throw new Error('wrong file downloaded');
    step('downloads the data');

    await page.fill('#em-new', next); await page.fill('#em-pass', newer);
    await page.click('#f-email [type=submit]');
    await note('#f-email', 'Check the new address');
    const link = await mailed(next, /(\/account#email=[\w.-]+)/);
    await page.goto(site + link);
    await page.click('#confirmgo');
    await note('#confirm', 'Your email is changed');
    await page.screenshot({ path: `${SHOTS}/${screen}-confirm-email.png` });
    await page.click('#confirmback');
    await page.locator('#d-mail', { hasText: next }).waitFor();
    step('changes the email through the emailed link');

    await page.click('#signout');
    await page.locator('#f-signin').waitFor();
    if (await page.inputValue('#em-new') !== '') throw new Error('an address stayed in a box after logging out');
    await signIn(next, newer);
    await page.click('#my-data summary');
    await page.fill('#k-pass', newer);
    await page.click('#f-delete [type=submit]');
    await note('#f-delete', 'emailed you a link');
    await page.goto(site + await mailed(next, /(\/account#delete=[\w.-]+)/));
    await page.locator('#confirmgo', { hasText: 'Delete for good' }).waitFor();
    await page.screenshot({ path: `${SHOTS}/${screen}-confirm-delete.png` });
    await page.click('#confirmgo');
    await note('#confirm', 'deleted');
    const again = await api('/auth/login', { email: next, password: newer });
    if (!again.error) throw new Error('a deleted account can still sign in');
    step('deletes the account only after the emailed link');
    if (errors.length) throw new Error(`page errors: ${errors.join('; ')}`);
    await context.close();
  }
  await browser.close();
} catch (e) { console.error(e); failed = true; }
cleanup();
process.exit(failed ? 1 : 0);
