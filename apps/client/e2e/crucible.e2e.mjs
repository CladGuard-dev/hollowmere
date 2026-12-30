// The Ashen Crucible against the real server on two phone-sized screens. Needs what wardenry.e2e.mjs needs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { World, planCrucible } from '@hollowmere/world';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8099), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4199), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2534);
// Marks are not paid between two players at one address, so the second one plays from another of this machine's.
const OTHER_WEB_PORT = Number(process.env.E2E_OTHER_WEB_PORT ?? 4198);
const OTHER_ADDRESS = Object.values(networkInterfaces()).flat().find((n) => n.family === 'IPv4' && !n.internal)?.address ?? '127.0.0.1';
const OUT = process.env.E2E_SHOTS ?? '/tmp/crushots';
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

// The Ashen Crucible on two phones: the camp panel, a small staff test match, the counters and the match card.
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
  // make the characters, then stand them by the skiff with something in their pack
  for (const u of users) await (await open(u)).context().close();
  await stopped(() => {
    users.forEach((u, i) => {
      sql(`UPDATE characters SET x = ${237 + i * 2}, y = 909 WHERE id = ${u.cid}`);
      sql(`DELETE FROM character_deeds WHERE deed = 'E00' AND character_id = ${u.cid}`);
    });
  });
  // what each owns, to the last coin, before they cross and after they are home
  const owns = (u) => sql(`SELECT container, slot, item_key, qty FROM item_slots WHERE character_id = ${u.cid} ORDER BY 1, 2`);
  const pages = [];
  for (const u of users) pages.push(await open(u));
  const [a, b] = pages;
  for (const p of pages) { await tidy(p); await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(12, 0.7)); }
  await shot(a, '1_camp_shore');
  await a.evaluate(() => { const c = document.getElementById('chatin'); c.value = '/crucible min 2'; c.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
  for (const p of pages) {
    // a real press on the Marshal: find the middle of the patch of screen that is him, and tap it
    for (let go = 0; go < 4 && !(await p.$('#cru-camp.open [data-queue]')); go++) {
      const at = await p.evaluate(() => { const hit = []; for (let y = 60; y < 480; y += 5) for (let x = 20; x < 392; x += 5) if (globalThis.HOLLOWMERE_DEBUG.pickAt(x, y) === 'o:npc' && document.elementFromPoint(x, y)?.id === 'cv') hit.push([x, y]); if (!hit.length) return null; const mx = hit.reduce((s, h) => s + h[0], 0) / hit.length, my = hit.reduce((s, h) => s + h[1], 0) / hit.length; return hit.sort((a, b) => Math.hypot(a[0] - mx, a[1] - my) - Math.hypot(b[0] - mx, b[1] - my))[0]; });
      if (at) await p.touchscreen.tap(at[0], at[1]);
      else await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(10, 1.6));
      await sleep(12_000);
    }
    await p.waitForSelector('#cru-camp.open [data-queue]');
  }
  await shot(a, '2_camp_panel');
  await a.evaluate(() => { const card = document.querySelector('#cru-camp .cru-card'); card.scrollTop = card.scrollHeight; });
  await shot(a, '2b_camp_stall');
  await a.evaluate(() => { document.querySelector('#cru-camp .cru-card').scrollTop = 0; });
  const before = users.map(owns);
  for (const p of pages) await p.click('#cru-camp [data-queue]');
  console.log('✓ both joined');
  for (const p of pages) await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.crucible()?.state === 'ACTIVE', null, { polling: 500 });
  console.log('✓ both are over the water');
  await shot(a, '3_landed');
  const state = () => a.evaluate(() => globalThis.HOLLOWMERE_DEBUG.crucible());
  console.log('  state:', JSON.stringify(await state()));
  // open the nearest cache with a real tap, walking to it first if it is off the screen
  const cache = await a.evaluate(() => globalThis.HOLLOWMERE_DEBUG.nearest('cru'));
  console.log('  nearest cache', JSON.stringify(cache));
  if (cache) {
    const W = new World().W, cx = cache % W, cy = Math.floor(cache / W);
    await a.evaluate(([x, y]) => globalThis.HOLLOWMERE_DEBUG.walkTo(x, y + 3), [cx, cy]);
    await sleep(25_000);
    await a.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(8, 0.6));
    await shot(a, '3a_cache_shut');
    // the middle of the chest on screen, never a spot a button covers
    const at = await a.evaluate(() => { const hit = []; for (let y = 150; y < 620; y += 6) for (let x = 20; x < 392; x += 6) if (globalThis.HOLLOWMERE_DEBUG.pickAt(x, y) === 'o:cru' && document.elementFromPoint(x, y)?.id === 'cv') hit.push([x, y]); if (!hit.length) return null; const mx = hit.reduce((s, h) => s + h[0], 0) / hit.length, my = hit.reduce((s, h) => s + h[1], 0) / hit.length; return hit.sort((a, b) => Math.hypot(a[0] - mx, a[1] - my) - Math.hypot(b[0] - mx, b[1] - my))[0]; });
    if (at) await a.touchscreen.tap(at[0], at[1]);
    await sleep(12_000);
    await shot(a, '3b_cache');
    console.log('  after the cache:', JSON.stringify(await state()), at ? '' : '(no cache on screen)');
    // and a crate, for its picture
    const crate = planCrucible().containers.filter((c) => c.k === 'crate').sort((p, q) => Math.hypot(p.x - cx, p.y - cy) - Math.hypot(q.x - cx, q.y - cy))[0];
    await a.evaluate(([x, y]) => globalThis.HOLLOWMERE_DEBUG.walkTo(x, y + 2), [crate.x, crate.y]);
    await sleep(30_000);
    await shot(a, '3c_crate');
    await a.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(12, 0.7));
  }
  // into the sanctum, where the shrines and crypt chests stand
  const meet = async () => {
    await a.evaluate(() => globalThis.HOLLOWMERE_DEBUG.walkTo(80, 724));
    await b.evaluate(() => globalThis.HOLLOWMERE_DEBUG.walkTo(82, 724));
    await sleep(45_000);
  };
  await meet();
  await shot(a, '4_sanctum');
  // out past the ring once it has closed in, then back
  // in two legs: the server refuses one walk that is too long
  await a.evaluate(() => globalThis.HOLLOWMERE_DEBUG.walkTo(55, 718));
  await sleep(20_000);
  for (let i = 0; i < 20 && !(await state())?.outside; i++) {
    await a.evaluate(() => globalThis.HOLLOWMERE_DEBUG.walkTo(30, 716));
    await sleep(15_000);
  }
  await a.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.crucible()?.outside, null, { polling: 500, timeout: 30_000 });
  await shot(a, '6_gloom');
  await a.click('#cru-forfeit');
  await shot(a, '7_forfeit_confirm');
  await a.click('#cru-sure [data-no]');
  await meet();
  // and fight it out to a real death
  const over = () => a.$('#cru-end.open');
  for (let i = 0; i < 40 && !(await over()); i++) {
    await a.evaluate((n) => { globalThis.HOLLOWMERE_DEBUG.attackPlayer(n); document.querySelector('#cru-bar [data-act="heavy"]:not([disabled])')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }, users[1].name);
    await sleep(6000);
    if (i === 1 && !(await over())) { await shot(a, '5_fight'); await shot(b, '5b_fight_other'); }
  }
  await a.waitForSelector('#cru-end.open');
  await b.waitForSelector('#cru-end.open');
  await shot(a, '8_match_card_winner');
  await shot(b, '9_match_card_loser');
  console.log('  winner card:', (await a.textContent('#cru-end')).replace(/\s+/g, ' ').trim());
  console.log('  loser card:', (await b.textContent('#cru-end')).replace(/\s+/g, ' ').trim());
  for (const p of pages) await p.click('#cru-end button');
  await shot(a, '10_back_at_camp');
  await sleep(10_000);
  users.forEach((u, i) => {
    const after = owns(u), same = after === before[i];
    console.log(`${same ? '✓' : '✗'} ${u.name} has ${same ? 'exactly the same things as before' : 'DIFFERENT things'} (${before[i].trim().split('\n').length} stacks)`);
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
