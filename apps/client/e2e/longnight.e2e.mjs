// The Long Night against the real server on two phone-sized screens. Needs what wardenry.e2e.mjs needs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { World } from '@hollowmere/world';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8099), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4199), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2534);
// Marks are not paid between two players at one address, so the second one plays from another of this machine's.
const OTHER_WEB_PORT = Number(process.env.E2E_OTHER_WEB_PORT ?? 4198);
const OTHER_ADDRESS = Object.values(networkInterfaces()).flat().find((n) => n.family === 'IPv4' && !n.internal)?.address ?? '127.0.0.1';
const OUT = process.env.E2E_SHOTS ?? '/tmp/nightshots';
mkdirSync(OUT, { recursive: true });
const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const env = { ...process.env, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '0.0.0.0', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
const serve = () => spawn('node', ['../server/dist/main.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
let server = serve();
const web = spawn('pnpm', ['exec', 'vite', 'preview', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
const other = spawn('pnpm', ['exec', 'vite', 'preview', '--port', String(OTHER_WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://${OTHER_ADDRESS}:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
const cleanup = () => { server.kill(); for (const w of [web, other]) try { process.kill(-w.pid); } catch {} smtp.close(); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cleanup(); process.exit(1); });
const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
const token = async (to) => {
  const mail = () => inbox.filter((m) => m.to === to).at(-1);
  for (let i = 0; i < 100 && !mail(); i++) await sleep(200);
  const text = mail().body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  return text.match(/token=([A-Za-z0-9_-]{20,})/)[1];
};
const up = async () => { for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok) return; } catch {} await sleep(200); } throw new Error('the server did not start'); };
// The server holds a character in memory, so a change made straight in the database needs it stopped.
const stopped = async (change) => { const gone = new Promise((r) => server.once('exit', r)); server.kill(); await gone; change(); server = serve(); await up(); };

let failed = false, browser;
try {
  await up();
  const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' });
  const users = [];
  for (const who of ['Ash', 'Bram']) {
    const id = Date.now().toString(36).slice(-5);
    const u = { name: `${who}${id}`, email: `${who.toLowerCase()}${id}@example.com`, password: 'correct horse battery' };
    const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
    if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
    await api('/auth/verify-email', { token: await token(u.email) });
    u.cid = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}')`;
    users.push(u);
  }
  sql(`UPDATE accounts SET role = 'admin' WHERE display_name = '${users[0].name}'`);
  browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const open = async (u, port = u === users[0] ? WEB_PORT : OTHER_WEB_PORT) => {
    if (process.env.REDIS_URL) execFileSync('redis-cli', ['-u', process.env.REDIS_URL, 'flushdb']);
    const context = await browser.newContext({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const p = await context.newPage();
    p.setDefaultTimeout(300_000);
    p.setDefaultNavigationTimeout(600_000);
    p.on('pageerror', (e) => { console.error('page error:', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); failed = true; });
    await p.goto(`http://localhost:${port}/play.html`, { waitUntil: 'domcontentloaded' });
    await p.fill('#le', u.email);
    await p.fill('#lp', u.password);
    await p.click('#do-login');
    await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { timeout: 300_000 });
    for (let i = 0; i < 4; i++) { await sleep(700); await p.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); }); }
    return p;
  };
  const shot = async (p, name) => { await sleep(2500); await p.screenshot({ path: `${OUT}/${name}.png` }); console.log(`  picture: ${name}`); };
  const tidy = (p) => p.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); });
  const world = new World();
  const at = world.data.obj.findIndex((o) => o?.t === 'npc' && o.k === 'sexton');
  const sx = at % world.W, sy = Math.floor(at / world.W);
  // make the characters, then stand them by the Sexton with something in their pack
  for (const u of users) await (await open(u)).context().close();
  await stopped(() => {
    users.forEach((u, i) => {
      sql(`UPDATE characters SET x = ${sx - 1 + i * 2}, y = ${sy + 2} WHERE id = ${u.cid}`);
      sql(`DELETE FROM character_deeds WHERE deed = 'E00' AND character_id = ${u.cid}`);
      sql(`INSERT INTO character_counters (character_id, key, value) SELECT ${u.cid}, 'vigil_marks', 90 ON CONFLICT DO NOTHING`);
    });
  });
  const owns = (u) => sql(`SELECT container, slot, item_key, qty FROM item_slots WHERE character_id = ${u.cid} ORDER BY 1, 2`);
  const pages = [];
  for (const u of users) pages.push(await open(u));
  const [a, b] = pages;
  for (const p of pages) { await tidy(p); await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(11, 0.75)); }
  await shot(a, '1_sexton_plot');
  for (const p of pages) {
    await p.evaluate((i) => globalThis.HOLLOWMERE_DEBUG.use(i), at);
    await p.waitForSelector('#vig-camp.open [data-go]');
  }
  await shot(a, '2_panel');
  await a.evaluate(() => { const c = document.querySelector('#vig-camp .cru-card'); c.scrollTop = c.scrollHeight; });
  await shot(a, '2b_chest');
  await a.evaluate(() => { document.querySelector('#vig-camp .cru-card').scrollTop = 0; });
  const before = users.map(owns);
  for (const p of pages) await p.click('#vig-camp [data-go="join"]');
  await a.waitForSelector('#vig-camp [data-go="begin"]');
  await a.click('#vig-camp [data-go="begin"]');
  const state = (p) => p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.longNight());
  for (const p of pages) await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.longNight(), null, { polling: 500 });
  console.log('✓ both are in the chapel');
  await sleep(8000);
  await shot(a, '3_dusk');
  const tap = (p, sel) => p.evaluate((s) => document.querySelector(s)?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })), sel);
  await tap(a, '#vig-bar [data-act="take"]');
  await a.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.longNight().timber > 0, null, { polling: 500 });
  console.log('✓ timber taken');
  await shot(a, '3b_timber');
  // keep the night going: fight what comes, feed the lowest fire, board the weakest door
  const taken = new Set();
  const started = Date.now();
  while (Date.now() - started < Number(process.env.E2E_NIGHT_MS ?? 240_000)) {
    for (const p of pages) {
      const s = await state(p);
      if (!s || s.down) continue;
      const fire = s.fires.indexOf(Math.min(...s.fires)), door = s.doors.indexOf(Math.min(...s.doors));
      const chore = s.fires[fire] < 45 ? `#vig-top [data-fire="${fire}"]` : s.doors[door] < 55 ? `#vig-top [data-door="${door}"]` : null;
      if (chore) await tap(p, s.timber ? chore : '#vig-bar [data-act="take"]');
      else {
        await p.evaluate(() => { const D = globalThis.HOLLOWMERE_DEBUG; const m = D.foe(); if (m) D.attackWild(m); });
        await tap(p, '#vig-bar [data-act="special"]:not([disabled])');
      }
      if (s.hp < 55) await tap(p, '#vig-bar [data-act="bandage"]:not([disabled])');
    }
    const s = await state(a);
    if (!s) break;
    if (s.wave && !s.lull && !taken.has(s.wave)) {
      taken.add(s.wave);
      await sleep(5000);
      await shot(a, `4_wave${s.wave}`);
      if (s.wave === 2) await shot(b, '4b_other_phone');
      console.log('  state:', JSON.stringify(await state(a)));
    }
    await sleep(2500);
  }
  if (await state(a)) {
    await a.click('#vig-quit');
    await shot(a, '5_flee_confirm');
    await a.click('#vig-sure [data-yes]');
  }
  if (await state(b)) {
    await b.click('#vig-quit');
    await b.click('#vig-sure [data-yes]');
  }
  await a.waitForSelector('#vig-end.open');
  await shot(a, '6_end_card');
  console.log('  card:', (await a.textContent('#vig-end')).replace(/\s+/g, ' ').trim());
  for (const p of pages) await p.click('#vig-end button');
  await sleep(6000);
  await shot(a, '7_back');
  users.forEach((u, i) => {
    const after = owns(u), same = after === before[i];
    console.log(`${same ? '✓' : '✗'} ${u.name} has ${same ? 'exactly the same things as before' : 'DIFFERENT things'}`);
    if (!same) { console.log(before[i], after); failed = true; }
  });
  console.log('✓ finished');
} catch (e) {
  console.error(e);
  failed = true;
} finally {
  await browser?.close();
  cleanup();
  process.exit(failed ? 1 : 0);
}
