// Kinship Ledger, split-chat Missives and the privacy selector, on two phone-sized screens and one desktop.
// Needs PostgreSQL and Redis, a build of the server and client, and Chromium. Pictures go to E2E_SHOTS.
//   node e2e/social.e2e.mjs
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import WebSocket from '../../server/node_modules/ws/wrapper.mjs';
import { buildApp } from '../../server/dist/app.js';
import { loadConfig } from '../../server/dist/config.js';
import { PROTOCOL_VERSION } from '../../../packages/shared/dist/index.js';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8098), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4198), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2598);
const OUT = process.env.E2E_SHOTS ?? '/tmp/social';
mkdirSync(OUT, { recursive: true });
const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const env = { ...process.env, NODE_ENV: 'test', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, LOGIN_RATE_LIMIT: '1000', WS_MAX_PER_IP: '20', JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}`, DATABASE_URL: process.env.DATABASE_URL ?? 'postgres://hollowmere:hollowmere@localhost:5432/hollowmere', REDIS_URL: process.env.REDIS_URL ?? 'redis://localhost:6379/9' };
execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
const { app, engine, gameplay, db } = await buildApp(loadConfig(env));
await app.listen({ port: SERVER_PORT, host: '127.0.0.1' });
engine.start();
const web = spawn('pnpm', ['exec', 'vite', 'preview', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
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
/** Someone with no screen, to fill the ledger. */
async function bot(a) {
  const ws = new WebSocket(`ws://127.0.0.1:${SERVER_PORT}/ws`);
  await new Promise((r) => ws.on('open', r));
  ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token: a.token }));
  await until(() => gameplay.social && engine.players.has(a.id));
  await sleep(700);
  let seq = 0;
  return { ...a, ws, social: async (body) => { ws.send(JSON.stringify({ t: 'social', seq: ++seq, ...body })); await sleep(150); await gameplay.social.idle(); } };
}

let browser;
try {
  await until(async () => { try { return (await fetch(`http://localhost:${WEB_PORT}/play.html`)).ok; } catch { return false; } });
  const me = await account(`Alistair${tag}`), friend = await account(`Gideon${tag}`);
  const deep = await account(`Rowena${tag}`), idle = await account(`Kaelen${tag}`), gone = await account(`Morrigan${tag}`), asker = await account(`Isolde${tag}`);
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const enter = async (a, size) => {
    const context = await browser.newContext(size);
    const page = await context.newPage();
    page.setDefaultTimeout(300_000);
    page.on('pageerror', (e) => failures.push(`page error: ${e.message}`));
    await page.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded', timeout: 600_000 });
    await page.fill('#le', a.email);
    await page.fill('#lp', a.password);
    await page.click('#do-login');
    await page.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { timeout: 300_000 });
    await until(() => engine.players.has(a.id));
    await page.waitForSelector('#kinbtn:not([hidden])');
    await sleep(2500);
    await page.evaluate(() => { for (const n of ['dlg', 'intro', 'sheet']) document.getElementById(n)?.classList.remove('open'); document.getElementById('intro')?.replaceChildren(); });
    return page;
  };
  const phone = { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const A = await enter(me, phone), B = await enter(friend, phone);
  const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });

  const [d, i, g] = [await bot(deep), await bot(idle), await bot(gone)];
  await A.click('#kinbtn');
  for (const who of [friend, deep, idle, gone]) {
    await A.fill('#kin .kadd input', who.name);
    await A.click('#kin .kadd button');
    await A.waitForSelector(`#kin .kn:text-is("${who.name}")`);
  }
  await d.social({ a: 'add', id: me.id });
  await (await bot(asker)).social({ a: 'add', id: me.id });
  const p = engine.players.get(me.id), deepY = engine.world.data.deepwildY;
  for (let y = deepY - 20, done = false; !done && y > 0; y--) for (let x = 600; x < 1600 && !done; x += 3) if (engine.world.passable(x, y)) { engine.teleport(deep.id, x, y); done = true; }
  g.ws.close();
  await until(() => !engine.players.has(gone.id));
  gameplay.social.live.get(idle.id).activeAt = 0;
  await sleep(6500);
  await shot(A, '1-ledger');
  const text = await A.textContent('#kin .klist');
  check(/In Deepwild/.test(text) && !/Depth/.test(text), 'the Deepwild shows without its depth');
  check((await A.locator('#kin .kr.asks').count()) === 1 && text.includes(asker.name), 'someone who added you is offered to add back');
  check(/Away/.test(text) && /Last seen/.test(text), 'away and offline friends say so');
  await A.click('#kin [data-do=close]');

  // both have to have added each other: A added B above, B adds A here
  await B.click('#kinbtn');
  await B.fill('#kin .kadd input', me.name);
  await B.click('#kin .kadd button');
  await B.click(`#kin [data-kin="${me.id}"]`);
  await B.click('#kin [data-do=whisper]');
  await B.fill('#chatin', 'Heading into the Deepwild, ready when you are.');
  await B.press('#chatin', 'Enter');
  await A.waitForSelector('#missives .ml');
  await shot(A, '2-missive-arrives');
  await A.click('#missives .ml');
  await A.fill('#chatin', 'Restocking at Thistlecombe, wait at the gate.');
  await shot(A, '3-replying');
  await A.press('#chatin', 'Enter');
  await B.waitForSelector('#missives .ml:has-text("wait at the gate")');
  check((await B.textContent('#missives')).includes(`[From ${me.name}]:`), 'B reads "From A" above the chat');
  await sleep(1200);
  await shot(A, '4-split-chat');
  check((await A.textContent('#missives')).includes(`[To ${friend.name}]:`), 'A reads "To B"');
  await A.click('#mischip button');

  // nothing of ours may lie over health, the quick buttons or the minimap
  const covered = (page) => page.evaluate(() => {
    const rect = (e) => e.getBoundingClientRect(), seen = (e) => e && rect(e).width > 0 && getComputedStyle(e).visibility !== 'hidden';
    const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const keep = ['#orbs .orb', '#mini', '#compass', '#emotebtn', '#emoteslots button', '#quickbar button'].flatMap((s) => [...document.querySelectorAll(s)]).filter(seen);
    const ours = ['#missives .ml', '#chat'].flatMap((s) => [...document.querySelectorAll(s)]).filter(seen);
    return keep.filter((k) => ours.some((o) => hit(rect(k), rect(o)))).map((k) => k.id || k.getAttribute('aria-label') || k.className);
  });
  const chatMin = (page, min) => page.evaluate((m) => { if (document.getElementById('chat').classList.contains('min') !== m) document.querySelector('#chat [data-f=min]').click(); }, min);
  for (const [width, height] of [[390, 780], [360, 780], [360, 640]]) {
    await A.setViewportSize({ width, height });
    await B.fill('#chatin', `fit check ${width} by ${height}, a long enough line to wrap twice over on a small screen`);
    await B.press('#chatin', 'Enter');
    await A.waitForSelector(`#missives .ml:has-text("${width} by ${height}")`);
    check(await A.locator('#missives .ml').count() === 1, `${width}x${height}: a phone shows only the newest`);
    for (const [state, set] of [['chat shut', async () => chatMin(A, true)], ['chat open', async () => chatMin(A, false)], ['reply bar open', async () => A.click('#missives .ml')]]) {
      await set();
      await sleep(1500);
      const over = await covered(A);
      check(!over.length, `${width}x${height}, ${state}: covers ${over.join(', ') || 'nothing'}`);
      await shot(A, `fit-${width}x${height}-${state.replaceAll(' ', '-')}`);
    }
    await A.click('#mischip button');
    await chatMin(A, true);
  }
  await A.setViewportSize({ width: 390, height: 780 });

  // the footer selector
  await A.evaluate(() => { if (document.getElementById('chat').classList.contains('min')) document.querySelector('#chat [data-f=min]').click(); });
  await shot(A, '5-privacy-footer');
  await A.click('#kinfoot [data-privacy=KIN_ONLY]');
  await A.waitForSelector('#kinfoot [data-privacy=KIN_ONLY][aria-pressed=true]');
  await A.click('#kinfoot [data-privacy=ON]');
  const box = async (sel) => A.locator(sel).boundingBox();
  for (const sel of ['#kinfoot [data-privacy=VEILED]', '#kinfoot .ksplit']) { const b = await box(sel); check(b && b.x >= 0 && b.x + b.width <= 390, `${sel} fits on the phone`); }

  // hold a Missive for the report menu (a fresh one: the split window lets them go after half a minute)
  await B.fill('#chatin', 'Still there?');
  await B.press('#chatin', 'Enter');
  await A.waitForSelector('#missives .ml:has-text("Still there?")');
  await A.locator('#missives .ml').first().click({ button: 'right' });
  await A.waitForSelector('#sheet.open');
  await shot(A, '6-hold-menu');
  check(/Report/.test(await A.textContent('#sheet')), 'holding a Missive offers Report');
  await A.click('#sheet button:text-is("Cancel")');

  // split off: Missives sit in the chat
  await A.click('#kinfoot .ksplit');
  await A.waitForSelector('#kinfoot .ksplit[aria-pressed=false]');
  await B.click('#kinbtn');
  await B.click('#kin [data-tab=kin]');
  await B.click(`#kin [data-kin="${me.id}"]`);
  await B.click('#kin [data-do=whisper]');
  await B.fill('#chatin', 'On my way.');
  await B.press('#chatin', 'Enter');
  await A.waitForSelector('#chatlog .mis:has-text("On my way.")');
  check(await A.locator('#missives .ml').count() === 0, 'with split chat off nothing floats');
  await A.click('#kinfoot .ksplit');

  // streamer mode: nothing on screen but a count
  await A.click('#tabs [data-t=menu]');
  await A.check('#ostream');
  await B.fill('#chatin', 'secret words');
  await B.press('#chatin', 'Enter');
  await A.waitForSelector('#kinbtn[data-n]');
  await A.click('#tabs [data-t=inv]').catch(() => {});
  await shot(A, '7-streamer');
  check(!(await A.textContent('#view')).includes('secret words'), 'streamer mode keeps the words off the screen');
  await A.click('#kinbtn');
  const hiddenText = await A.textContent('#kin');
  check(!hiddenText.includes(friend.name) && !hiddenText.includes('Realm 1'), 'streamer mode hides names and realm in the ledger');
  await A.click('#kin [data-do=close]');
  await A.click('#tabs [data-t=menu]');
  await A.uncheck('#ostream');
  await A.click('#kinbtn');
  await A.click('#kin [data-tab=talk]');
  await A.click(`#kin [data-talk="${friend.id}"]`);
  await shot(A, '8-history');
  check((await A.textContent('#kin .kmsgs')).includes('secret words'), 'the history keeps them');
  await A.click('#kin [data-tab=ward]');
  await A.fill('#kin .kadd input', friend.name);
  await A.click('#kin .kadd button');
  await A.waitForSelector('#kin [data-unward]');
  await shot(A, '9-ward-list');
  await A.click('#kin [data-do=close]');

  // desktop: Tab and R reply to the last one to write
  await A.context().close();
  await until(() => !engine.players.has(me.id));
  const C = await enter(me, { viewport: { width: 1280, height: 800 } });
  await C.click('#kinbtn');
  await C.click('#kin [data-tab=ward]');
  await C.click('#kin [data-unward]');
  // warding dropped them from the ledger, so they are offered to add back
  await C.click('#kin [data-tab=kin]');
  await C.click(`#kin [data-addback="${friend.id}"]`);
  await C.waitForSelector(`#kin [data-kin="${friend.id}"]`);
  await C.click('#kin [data-do=close]');
  await sleep(1500);
  await B.fill('#chatin', 'one more');
  await B.press('#chatin', 'Enter');
  await C.waitForSelector('#missives .ml:has-text("one more")');
  await C.evaluate(() => document.activeElement?.blur());
  await C.keyboard.press('r');
  check(await C.evaluate(() => document.activeElement?.id === 'chatin' && !document.getElementById('mischip').hidden), 'R replies while a Missive is unread');
  await C.click('#mischip button');
  await C.evaluate(() => document.activeElement?.blur());
  await C.keyboard.press('Tab');
  check(await C.evaluate(() => document.activeElement?.id === 'chatin' && !document.getElementById('mischip').hidden), 'Tab replies');
  await shot(C, '10-desktop');
  for (const x of [d, i]) x.ws.close();
} catch (err) {
  failures.push(String(err.stack ?? err));
} finally {
  await browser?.close();
  stopWeb();
  await app.close();
  smtp.close();
}
console.log(failures.length ? `FAILED\n${failures.join('\n')}` : 'all passed');
process.exit(failures.length ? 1 : 0);
