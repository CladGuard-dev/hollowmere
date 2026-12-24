// How it feels to move and tap, on a phone-sized screen, against the real server.
// Needs PostgreSQL and Redis running (DATABASE_URL, REDIS_URL), a build of the server and client, psql and
// Chrome (CHROME_PATH).
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { loadGameData } from '@hollowmere/game-data';
import { World } from '@hollowmere/world';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8095), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4195), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2530);
const OUT = process.env.E2E_SHOTS ?? '/tmp/feelshots';
const ONLY = process.env.E2E_ONLY?.split(',');
mkdirSync(OUT, { recursive: true });
const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const env = { ...process.env, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
const server = spawn('node', ['../server/dist/main.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
const web = spawn('pnpm', ['exec', 'vite', 'preview', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
const cleanup = () => { server.kill(); try { process.kill(-web.pid); } catch {} smtp.close(); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cleanup(); process.exit(1); });
const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
const token = async (to) => { const mail = () => inbox.filter((m) => m.to === to).at(-1); for (let i = 0; i < 100 && !mail(); i++) await sleep(200); if (!mail()) throw new Error(`no verification email reached ${to}`); const b = mail().body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))); return b.match(/token=([A-Za-z0-9_-]{20,})/)[1]; };
const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' });

const world = new World(), data = loadGameData(), W = world.W;
const npc = new Map(data.npcs.map((n) => [n.key, n]));
function beside(x, y) {
  for (let r = 1; r < 6; r++) for (let dy = r; dy >= -r; dy--) for (let dx = -r; dx <= r; dx++) if (world.passable(x + dx, y + dy)) return [x + dx, y + dy];
  throw new Error(`nowhere to stand by ${x},${y}`);
}
const PHONE = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const PC = { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 };
const SKILLS = { fishing: 4470, mining: 2411, woodcutting: 2411, ranged: 388, hitpoints: 37224, defence: 37224 }; // levels 20, 15, 15, 5, 40, 40
let failed = false, browser;
const check = (ok, what) => { console.log(`${ok ? '  ok  ' : '  FAIL'} ${what}`); if (!ok) failed = true; };
try {
  for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok) break; } catch {} await sleep(200); }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  let n = 0;
  /** A fresh character standing at `at` with these things, logged in on `screen` with these markers on. */
  async function scene(screen, at, pack, marks = {}) {
    const id = `${Date.now().toString(36).slice(-5)}${n++}`;
    const u = { name: `Fl${id}`, email: `fl${id}@example.com`, password: 'correct horse battery' };
    const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
    if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
    await api('/auth/verify-email', { token: await token(u.email) });
    const cid = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}')`;
    sql(`UPDATE characters SET x = ${at[0]}, y = ${at[1]}, hitpoints = 40 WHERE id = ${cid}`);
    for (const [skill, xp] of Object.entries(SKILLS)) sql(`INSERT INTO character_skills (character_id, skill, xp) VALUES (${cid}, '${skill}', ${xp}) ON CONFLICT (character_id, skill) DO UPDATE SET xp = ${xp}`);
    sql(`DELETE FROM character_deeds WHERE deed = 'E00'`); // a village character, not a newcomer
    sql(`DELETE FROM item_slots WHERE character_id = ${cid}`);
    for (const [slot, [container, item, qty]] of pack.entries()) sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) VALUES (${cid}, '${container}', ${container === 'equipment' ? 0 : slot}, '${item}', ${qty})`);

    const context = await browser.newContext(screen);
    const p = await context.newPage();
    const local = process.env.E2E_THREE_DIR; // where the CDN cannot be reached, an unpacked copy of three@0.128.0
    if (local) await p.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net/, (route) => {
      const url = route.request().url(), file = url.endsWith('three.min.js') ? 'build/three.min.js' : url.split('three@0.128.0/')[1];
      return route.fulfill({ path: `${local}/${file}`, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
    });
    await p.addInitScript((m) => {
      const real = Date.now.bind(Date), DAY = 24 * 60_000, off = (((13 / 24) * DAY - (real() % DAY)) + DAY) % DAY;
      Date.now = () => real() + off; // early afternoon, so the pictures are lit
      localStorage.setItem('hm_marks', JSON.stringify(m));
      localStorage.setItem('hm_quality', 'medium');
    }, marks);
    p.setDefaultTimeout(300_000);
    p.setDefaultNavigationTimeout(600_000);
    p.on('pageerror', (e) => { console.error('page error:', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); failed = true; });
    await p.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' });
    await p.fill('#le', u.email);
    await p.fill('#lp', u.password);
    await p.click('#do-login');
    await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { timeout: 300_000 });
    for (let i = 0; i < 4; i++) { await sleep(700); await p.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); }); }
    return p;
  }
  const debug = (p, fn, arg) => p.evaluate(fn, arg);
  const p = await scene(PHONE, beside(world.spawn.x, world.spawn.y), [], {});

  // Running: the drawn figure only ever crosses ground it could walk on, and arrives where the server has it.
  const from = await debug(p, () => globalThis.HOLLOWMERE_DEBUG.pos());
  let to = null;
  for (let r = 14; r > 6 && !to; r--) for (let a = 0; a < 16 && !to; a++) {
    const x = Math.round(from[0] + r * Math.cos(a / 16 * 6.283)), y = Math.round(from[1] + r * Math.sin(a / 16 * 6.283));
    const path = world.passable(x, y) && world.pathTo(from[0], from[1], x, y);
    if (path && path.length >= r + 3 && path.length < 30) to = [x, y]; // a way with corners in it
  }
  check(!!to, `a walk round things from ${from} to ${to}`);
  await p.click('#runb');
  await debug(p, (t) => { const seen = (globalThis.seen = []); const look = () => { seen.push(globalThis.HOLLOWMERE_DEBUG.drawn()); if (seen.length < 4000) requestAnimationFrame(look); }; look(); globalThis.HOLLOWMERE_DEBUG.walkTo(t[0], t[1]); }, to);
  await p.waitForFunction((t) => { const [x, y] = globalThis.HOLLOWMERE_DEBUG.drawn(); return Math.hypot(x - t[0], y - t[1]) < 0.01; }, to, { timeout: 120_000 });
  const seen = await debug(p, () => globalThis.seen);
  const inside = seen.filter(([x, y]) => !world.passable(Math.round(x), Math.round(y)));
  check(inside.length === 0, `drawn on open ground in all ${seen.length} frames (${inside.length} inside something)`);
  const jump = Math.max(...seen.slice(1).map(([x, y], i) => Math.hypot(x - seen[i][0], y - seen[i][1])));
  check(jump < 2, `longest step between two frames ${jump.toFixed(2)} tiles (software drawing is slow)`);

  // A tap on water or a wall walks up to it instead of refusing.
  await sleep(1500);
  const here = await debug(p, () => globalThis.HOLLOWMERE_DEBUG.pos());
  let shut = null;
  for (let r = 2; r < 25 && !shut; r++) for (let dy = -r; dy <= r && !shut; dy++) for (let dx = -r; dx <= r && !shut; dx++) {
    const x = here[0] + dx, y = here[1] + dy;
    if (world.tile(x, y) === 1 && world.pathTo(here[0], here[1], x, y)?.length > 1) shut = [x, y];
  }
  if (shut) {
    await debug(p, (t) => globalThis.HOLLOWMERE_DEBUG.walkTo(t[0], t[1]), shut);
    await p.waitForFunction((h) => { const [x, y] = globalThis.HOLLOWMERE_DEBUG.pos(); return x !== h[0] || y !== h[1]; }, here, { timeout: 60_000 });
    check(true, `walked towards the water at ${shut}`);
  } else console.log('  --  no water near enough to try');

  // A thumb that lands beside a townsperson still talks to them.
  const npcs = [];
  for (let i = 0; i < world.data.obj.length; i++) if (world.data.obj[i]?.t === 'npc') npcs.push([i % W, Math.floor(i / W)]);
  const far = ([x, y]) => Math.hypot(x - world.spawn.x, y - world.spawn.y);
  const who = npcs.sort((a, b) => far(a) - far(b))[0];
  const q = await scene(PHONE, beside(who[0], who[1]), [], {});
  await sleep(2500);
  let tried = 0, hit = 0;
  for (const off of [-24, 24]) {
    const at = await debug(q, (n) => globalThis.HOLLOWMERE_DEBUG.screen(n[0], n[1], 0.8), who);
    const box = await q.locator('#cv').boundingBox();
    await debug(q, () => (document.getElementById('hint').textContent = ''));
    await q.touchscreen.tap(box.x + at[0] + off, box.y + at[1]);
    await sleep(600);
    const hint = await q.locator('#hint').textContent();
    tried++; if (hint.startsWith('Talk to')) hit++;
    console.log(`  tap ${off}px beside: "${hint}"`);
    await sleep(1500);
    await debug(q, () => { for (const n of ['dlg', 'sheet']) document.getElementById(n).classList.remove('open'); });
  }
  check(hit === tried, `near misses that reached them: ${hit} of ${tried}`);
  await q.screenshot({ path: `${OUT}/phone-npc.png` });

  // Buttons too small for a thumb, tab by tab.
  const small = () => q.evaluate(() => [...document.querySelectorAll('button')].flatMap((b) => {
    const r = b.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(b).visibility === 'hidden') return [];
    // what a thumb can press: the box, or the wider unseen area round it
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight || !b.contains(document.elementFromPoint(x, y))) return [];
    let up = 0, down = 0, left = 0, right = 0;
    while (up < 30 && b.contains(document.elementFromPoint(x, y - up - 1))) up++;
    while (down < 30 && b.contains(document.elementFromPoint(x, y + down + 1))) down++;
    while (left < 30 && b.contains(document.elementFromPoint(x - left - 1, y))) left++;
    while (right < 30 && b.contains(document.elementFromPoint(x + right + 1, y))) right++;
    const w = left + right + 1, h = up + down + 1;
    return Math.min(w, h) < 34 ? [`${b.id || b.dataset.f || b.textContent.trim().slice(0, 18) || b.className} ${w}x${h}`] : [];
  }));
  for (const tab of ['pack', 'gear', 'skills', 'quests', 'combat', 'spells', 'map', 'menu']) {
    await q.click(`#tabs [data-t=${tab}]`);
    await sleep(700);
    const s = await small();
    console.log(`  ${tab}: ${s.length ? s.join(', ') : 'every button is thumb sized'}`);
    await q.screenshot({ path: `${OUT}/phone-${tab}.png` });
  }
  // the narrowest phones: the chat's bar still fits
  await q.setViewportSize({ width: 360, height: 740 });
  await sleep(2000);
  check(await q.evaluate(() => { const bar = document.querySelector('#chat .bar2').getBoundingClientRect(); return [...document.querySelectorAll('#chat .bar2 > *')].every((e) => e.getBoundingClientRect().right <= bar.right + 1); }), 'narrow phone: every chat button is inside the bar');
  await q.screenshot({ path: `${OUT}/phone-narrow.png` });
} finally {
  await browser?.close();
  cleanup();
}
process.exit(failed ? 1 : 0);
