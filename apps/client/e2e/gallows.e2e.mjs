// Gallows Run against the real server on a phone-sized screen. Needs what wardenry.e2e.mjs needs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { BOGS, FENCES, GALLOWS, MAIN, SHORTCUTS, STONES, World, pointOn } from '@hollowmere/world';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8099), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4199), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2534);
// Marks are not paid between two players at one address, so the second one plays from another of this machine's.
const OTHER_WEB_PORT = Number(process.env.E2E_OTHER_WEB_PORT ?? 4198);
const OTHER_ADDRESS = Object.values(networkInterfaces()).flat().find((n) => n.family === 'IPv4' && !n.internal)?.address ?? '127.0.0.1';
const OUT = process.env.E2E_SHOTS ?? '/tmp/galshots';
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

// The board, a ride steered through real presses, the ghost on the second ride, and the page at the end.
let failed = false, browser;
try {
  await up();
  const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' });
  const users = [];
  for (const who of ['Ash']) {
    const id = Date.now().toString(36).slice(-5);
    const u = { name: `${who}${id}`, email: `${who.toLowerCase()}${id}@example.com`, password: 'correct horse battery' };
    const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
    if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
    await api('/auth/verify-email', { token: await token(u.email) });
    u.cid = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}')`;
    users.push(u);
  }
  browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const open = async (u, port = u === users[0] ? WEB_PORT : OTHER_WEB_PORT) => {
    if (process.env.REDIS_URL) execFileSync('redis-cli', ['-u', process.env.REDIS_URL, 'flushdb']);
    const context = await browser.newContext({ viewport: { width: 412, height: 860 }, deviceScaleFactor: Number(process.env.E2E_SCALE ?? 1), hasTouch: true, isMobile: true });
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
  const W = new World();
  const at = W.data.obj.findIndex((o) => o?.t === 'npc' && o.k === 'crane'), cx = at % W.W, cy = Math.floor(at / W.W);
  console.log('  Hob Crane stands at', cx, cy);
  await stopped(() => {
    sql(`UPDATE characters SET x = ${cx}, y = ${cy + 2} WHERE id = ${users[0].cid}`);
    sql(`DELETE FROM character_deeds WHERE deed = 'E00' AND character_id = ${users[0].cid}`);
    sql(`DELETE FROM gallows_runs`);
  });
  const a = await open(users[0]);
  await tidy(a);
  await a.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(11, 0.7));
  await shot(a, '1_steward');
  for (let go = 0; go < 4 && !(await a.$('#gal-camp.open .cru-card')); go++) {
    const hit = await a.evaluate(() => { const h = []; for (let y = 60; y < 700; y += 5) for (let x = 20; x < 392; x += 5) if (globalThis.HOLLOWMERE_DEBUG.pickAt(x, y) === 'o:npc' && document.elementFromPoint(x, y)?.id === 'cv') h.push([x, y]); if (!h.length) return null; const mx = h.reduce((s, q) => s + q[0], 0) / h.length, my = h.reduce((s, q) => s + q[1], 0) / h.length; return h.sort((p, q) => Math.hypot(p[0] - mx, p[1] - my) - Math.hypot(q[0] - mx, q[1] - my))[0]; });
    if (hit) await a.touchscreen.tap(hit[0], hit[1]);
    await sleep(10_000);
  }
  await a.waitForSelector('#gal-camp.open .cru-card');
  await shot(a, '2_board_empty');
  // a rider in the page: hold the middle, round the stones, leap what comes, by the same keys a player has
  const pilot = () => a.evaluate(([fences, stones, bogs]) => {
    let held = null;
    const key = (type, k) => dispatchEvent(new KeyboardEvent(type, { key: k }));
    clearInterval(globalThis.pilot);
    globalThis.pilot = setInterval(() => {
      const s = globalThis.HOLLOWMERE_DEBUG.gallows();
      if (!s) return;
      const r = s.ride;
      let aim = 0;
      for (const o of stones) if (o.br === r.br && o.s > r.s && o.s - r.s < 9) aim = o.u > 0 ? o.u - 1.8 : o.u + 1.8;
      for (const b of bogs) if (b.br === r.br && b.u1 - b.u0 < 9 && r.s > b.s0 - 6 && r.s < b.s1) aim = b.u0 < -5 ? b.u1 + 1.2 : b.u0 - 1.2;
      const want = r.u > aim + 0.4 ? 'ArrowLeft' : r.u < aim - 0.4 ? 'ArrowRight' : null;
      if (want !== held) { if (held) key('keyup', held); if (want) key('keydown', want); held = want; }
      const soon = 3.6;
      const jumps = [...fences.filter((f) => f.br === r.br && r.u >= f.u0 && r.u <= f.u1).map((f) => f.s), ...bogs.filter((b) => b.br === r.br && b.s1 - b.s0 < 4).map((b) => b.s0)];
      if (!r.air && jumps.some((at) => at > r.s && at - r.s < soon)) key('keydown', ' ');
    }, 25);
  }, [FENCES, STONES, BOGS]);
  const state = () => a.evaluate(() => globalThis.HOLLOWMERE_DEBUG.gallows());
  const until = (s) => a.waitForFunction((s) => (globalThis.HOLLOWMERE_DEBUG.gallows()?.ride.s ?? 0) > s && globalThis.HOLLOWMERE_DEBUG.gallows().ride.br < 0, s, { polling: 60 });
  await a.click('#gal-camp .cru-btn.on:has-text("Ride")');
  await a.waitForFunction(() => !!globalThis.HOLLOWMERE_DEBUG.gallows());
  await sleep(1200);
  await a.screenshot({ path: `${OUT}/3_countdown.png` });
  // the thumb itself: a drag turns, a tap leaps
  await a.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.gallows()?.goIn < -600, null, { polling: 100 });
  await a.mouse.move(200, 700);
  await a.mouse.down();
  await a.mouse.move(245, 700, { steps: 4 });
  await sleep(500);
  await a.mouse.up();
  let s = await state();
  console.log(`${s.ride.u > 0.3 ? '✓' : '✗'} a drag to the right turned right (u ${s.ride.u.toFixed(2)})`);
  if (!(s.ride.u > 0.3)) failed = true;
  // sent from inside the page: through the harness, a slow software renderer stretches a tap into a hold
  await a.evaluate(() => { const pad = document.getElementById('gal-pad'); for (const type of ['pointerdown', 'pointerup']) pad.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 9, clientX: 200, clientY: 700 })); });
  const leapt = await a.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.gallows()?.asked > 0, null, { polling: 30, timeout: 5000 }).then(() => true, () => false);
  console.log(`${leapt ? '✓' : '✗'} a tap leapt`);
  if (!leapt) failed = true;
  const fps = await a.evaluate(() => new Promise((done) => { let n = 0; const from = performance.now(); const go = () => (++n < 20 ? requestAnimationFrame(go) : done(20000 / (performance.now() - from))); requestAnimationFrame(go); }));
  console.log('  frames a second here:', fps.toFixed(1));
  await pilot();
  for (const [at, name] of [[26, '4_hurdle'], [92, '5_heather'], [150, '6_bog'], [262, '7_fork'], [430, '9_far_side']]) {
    if (at === 262) {
      await until(262);
      await a.screenshot({ path: `${OUT}/${name}.png` });
      continue;
    }
    await until(at);
    await a.screenshot({ path: `${OUT}/${name}.png` });
    console.log('  picture:', name, JSON.stringify((await state()).ride));
  }
  await a.waitForSelector('#gal-end.open', { timeout: 200_000 });
  await shot(a, '10_page');
  console.log('  page:', (await a.textContent('#gal-end')).replace(/\s+/g, ' ').trim());
  // again, with the ghost of that ride to chase
  await a.click('#gal-end button');
  await a.click('#gal-camp .cru-btn.on:has-text("Ride")');
  await a.waitForFunction(() => !!globalThis.HOLLOWMERE_DEBUG.gallows()?.ghost);
  // hold back a moment so the ghost is out in front
  await a.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.gallows()?.ride.n > 150, null, { polling: 60 });
  await a.screenshot({ path: `${OUT}/11_ghost.png` });
  await a.click('#gal-quit');
  await a.waitForFunction(() => !globalThis.HOLLOWMERE_DEBUG.gallows());
  await sleep(6000);
  await shot(a, '12_back');
  for (let go = 0; go < 4 && !(await a.$('#gal-camp.open .cru-card')); go++) {
    const hit = await a.evaluate(() => { const h = []; for (let y = 60; y < 700; y += 5) for (let x = 20; x < 392; x += 5) if (globalThis.HOLLOWMERE_DEBUG.pickAt(x, y) === 'o:npc' && document.elementFromPoint(x, y)?.id === 'cv') h.push([x, y]); return h[h.length >> 1] ?? null; });
    if (hit) await a.touchscreen.tap(hit[0], hit[1]);
    await sleep(10_000);
  }
  await shot(a, '13_board');
  console.log('✓ finished');
} catch (e) {
  console.error(e);
  failed = true;
} finally {
  await browser?.close();
  cleanup();
  process.exit(failed ? 1 : 0);
}
