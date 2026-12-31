// Pictures of the main game screens at phone size, to judge the interface style.
// Needs PostgreSQL and Redis, a build of the server and client, and Chromium. Pictures go to E2E_SHOTS.
//   node e2e/ui.e2e.mjs
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import WebSocket from '../../server/node_modules/ws/wrapper.mjs';
import { buildApp } from '../../server/dist/app.js';
import { loadConfig } from '../../server/dist/config.js';
import { PROTOCOL_VERSION } from '../../../packages/shared/dist/index.js';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8117), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4217), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2617);
const OUT = process.env.E2E_SHOTS ?? '/tmp/ui';
mkdirSync(OUT, { recursive: true });
const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const env = { ...process.env, NODE_ENV: 'test', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, LOGIN_RATE_LIMIT: '1000', WS_MAX_PER_IP: '20', JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}`, DATABASE_URL: process.env.DATABASE_URL ?? 'postgres://hollowmere:hollowmere@localhost:5432/hollowmere', REDIS_URL: process.env.REDIS_URL ?? 'redis://localhost:6379/9' };
execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
const { app, engine, gameplay, db } = await buildApp(loadConfig(env));
await app.listen({ port: SERVER_PORT, host: '127.0.0.1' });
engine.start();
const web = spawn('pnpm', ['exec', 'vite', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
const stopWeb = () => { try { process.kill(-web.pid); } catch {} };
const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
const until = async (fn, ms = 60_000) => { for (const end = Date.now() + ms; ; await sleep(100)) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error('timed out'); } };
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log(ok ? '✓' : '✗', what); };

const tag = Date.now().toString(36).slice(-3);
async function account(name) {
  const email = `${name.toLowerCase()}@example.com`, password = 'correct horse battery';
  const r = await api('/auth/register', { email, password, displayName: name, over13: true, mode: 'wayfarer' });
  if (r.error) throw new Error(JSON.stringify(r));
  const mail = await until(() => inbox.find((m) => m.to === email));
  await api('/auth/verify-email', { token: mail.body.replace(/=\r?\n/g, '').replace(/=3D/g, '=').match(/token=([A-Za-z0-9_-]{20,})/)[1] });
  const [row] = await db.execute(`select c.id, c.account_id from characters c where c.name = '${name}'`);
  await db.execute(`delete from character_deeds where character_id = ${row.id}`);
  await db.execute(`insert into renown_gate_passes(account_id) values (${row.account_id}) on conflict do nothing`);
  const { accessToken } = await api('/auth/login', { email, password });
  return { name, email, password, id: Number(row.account_id), token: accessToken };
}
let browser;
try {
  await until(async () => { try { return (await fetch(`http://localhost:${WEB_PORT}/play.html`)).ok; } catch { return false; } });
  const me = await account(`Alistair${tag}`);
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const context = await browser.newContext({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  page.setDefaultTimeout(300_000);
  page.on('pageerror', (e) => failures.push(`page error: ${e.message}`));
  const close = () => page.evaluate(() => { for (const n of ['dlg', 'intro', 'sheet', 'ctx']) document.getElementById(n)?.classList.remove('open'); document.getElementById('intro')?.replaceChildren(); });
  const enterWorld = async () => {
  await page.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded', timeout: 600_000 });
    await page.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online() || document.querySelector('#login.open #le'), null, { timeout: 300_000 });
    if (await page.$('#login.open #le')) { await page.fill('#le', me.email); await page.fill('#lp', me.password); await page.click('#do-login'); }
    await page.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { timeout: 300_000 });
    await sleep(6000);
  await close();
  };
  await page.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded', timeout: 600_000 });
  await page.waitForSelector('#login.open #le', { timeout: 300_000 });
  await sleep(2500); await page.screenshot({ path: `${OUT}/login.png` });
  if (process.env.FORCE_DARK) await (await context.newCDPSession(page)).send('Emulation.setAutoDarkModeOverride', { enabled: true });
  await enterWorld();
  // EXTRA=1: only the screens that the main round does not show
  if (process.env.EXTRA) {
    const snap = async (name) => { await sleep(1500); await page.screenshot({ path: `${OUT}/${name}.png`, timeout: 300_000 }); console.log(name); };
    const tab = (t) => page.evaluate((t) => document.querySelector(`#tabs [data-t=${t}]`).click(), t);
    await tab('skills'); await page.setViewportSize({ width: 412, height: 2500 }); await sleep(2000);
    await (await page.$('#pwrap')).screenshot({ path: `${OUT}/all-skills.png`, timeout: 300_000 }); console.log('all-skills');
    await page.setViewportSize({ width: 412, height: 860 });
    await tab('pack'); await page.evaluate(() => document.getElementById('opbelt').click()); await snap('toolbelt'); await close();
    await tab('skills'); await page.evaluate(() => document.querySelector('.sk[data-g=mining]').click()); await snap('skill-guide');
    await page.keyboard.press('Escape'); await close();
    await tab('map'); await sleep(1500); await page.evaluate(() => document.getElementById('mbig').click()); await snap('bigmap');
    // the loading screen, held by not letting the game's own script arrive
    const held = await context.newPage();
    await held.route(/\/src\/game\.js/, () => {});
    await held.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'commit', timeout: 600_000 });
    await held.waitForSelector('#load .lframe', { timeout: 300_000 }); await sleep(4000);
    await held.screenshot({ path: `${OUT}/loading.png`, timeout: 300_000 }); console.log('loading');
    await browser.close(); stopWeb(); await app.close(); smtp.close(); process.exit(failures.length ? 1 : 0);
  }
  const shot = async (name) => { await sleep(900); await page.screenshot({ path: `${OUT}/${name}.png`, timeout: 300_000 }); console.log(name); };
  for (const t of ['pack', 'gear', 'skills', 'quests', 'combat', 'spells', 'menu']) {
    await page.evaluate((t) => document.querySelector(`#tabs [data-t=${t}]`)?.click(), t);
    await shot(t);
    await close();
  }
  await page.evaluate(() => document.querySelector('#tabs [data-t=pack]').click());
  await page.evaluate(() => { const H = globalThis.HM_SHOT; H.stock(['iron_longsword', 'iron_platebody', 'tin_shortsword', 'yew_longbow'], ['iron_full_helm', 'iron_platelegs', 'iron_gauntlets', 'iron_greaves', 'iron_kiteshield']); });
  await page.waitForFunction(() => !globalThis.HM_SHOT.iconsBusy(), null, { timeout: 300_000 }); await page.evaluate(() => document.querySelector('#tabs [data-t=pack]').click());
  await shot('pack-full');
  for (const [name, fn] of [['bank', 'openBank']]) {
    await page.evaluate((fn) => { const H = globalThis.HM_SHOT; H[fn](); }, fn);
    await sleep(500); await page.waitForFunction(() => !globalThis.HM_SHOT.iconsBusy(), null, { timeout: 300_000 }); await page.evaluate((fn) => globalThis.HM_SHOT[fn](), fn);
    await shot(name);
    await close();
  }
  // stand beside the trader and the guide, then talk to each; a rich purse tests the pack heading
  for (const [name, who] of [['talk', 'guide'], ['shop', 'trader'], ['exchange', 'broker'], ['minigame', 'sexton'], ['minigame2', 'vey']]) {
    const at = await page.evaluate((k) => globalThis.HOLLOWMERE_DEBUG.npcAt(k), who);
    if (!at) { console.log('nobody', who); continue; }
    await page.goto('about:blank');
    await sleep(2500);
    await db.execute(`update characters set x = ${at[0]}, y = ${at[1] + 1} where name = '${me.name}'`);
    await enterWorld();
    await page.evaluate((k) => globalThis.HOLLOWMERE_DEBUG.speak(k), who);
    try { await page.waitForSelector('#dlg.open', { timeout: 60_000 }); await sleep(2500); await shot(name); } catch { console.log(name, 'never opened'); }
    await close();
  }
  await page.evaluate(() => { const H = globalThis.HM_SHOT; H.stock(['coins', 'iron_longsword'], []); document.querySelector('#tabs [data-t=pack]').click(); });
  await sleep(900);
  // the game writes the heading again on its own, so the long figure is put in just before the picture
  await page.evaluate(() => { const b = document.querySelector('#ptitle small'); const set = () => { if (b.textContent !== '1,028,105,000 coins · 17 free') b.textContent = '1,028,105,000 coins · 17 free'; }; set(); new MutationObserver(() => { const n = document.querySelector('#ptitle small'); if (n && n.textContent !== '1,028,105,000 coins · 17 free') n.textContent = '1,028,105,000 coins · 17 free'; }).observe(document.getElementById('ptitle'), { childList: true, subtree: true, characterData: true }); });
  await shot('rich');
  await page.evaluate(() => document.getElementById('kinbtn')?.click());
  await shot('kin');
  await page.evaluate(() => { document.getElementById('kin')?.classList.remove('open'); document.getElementById('bigmap').hidden = false; });
  await shot('bigmap');
  await page.evaluate(() => { document.getElementById('bigmap').hidden = true; document.getElementById('forum').classList.add('open'); });
  await shot('forum');
  await page.evaluate(() => document.getElementById('forum').classList.remove('open'));
  for (const n of ['index', 'wiki', 'scores', 'exchange', 'help', 'account', 'status']) {
    await page.goto(`http://localhost:${WEB_PORT}/${n}.html`, { waitUntil: 'load', timeout: 600_000 });
    await sleep(2500); await page.screenshot({ path: `${OUT}/web-${n}.png` }); console.log('web', n);
  }
  await page.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded', timeout: 600_000 });
  await page.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { timeout: 300_000 });
  await sleep(5000); await close();
  await page.setViewportSize({ width: 860, height: 390 });
  await page.evaluate(() => document.querySelector('#tabs [data-t=pack]').click());
  await sleep(3000); await shot('landscape');
  await page.evaluate(() => { const c = document.getElementById('emberchip'); if (c) { c.hidden = false; c.innerHTML = '<b>Ember Hour</b>in 4h 34m'; } const n = document.querySelector('#ptitle small'); if (n) n.textContent = '1,028,105,000 coins · 17 free'; });
  await shot('crowded');
  // nothing has grown: the world keeps the size it had
  console.log(JSON.stringify(await page.evaluate(() => ['view', 'side', 'chat'].map((n) => [n, Math.round(document.getElementById(n).offsetWidth), Math.round(document.getElementById(n).offsetHeight)]))));
} finally {
  await browser?.close();
  stopWeb(); engine.stop?.(); await app.close(); smtp.close();
}
if (failures.length) console.error(failures);
process.exit(failures.length ? 1 : 0);
