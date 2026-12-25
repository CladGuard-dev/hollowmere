// The Emotes tab and every emote being played, on a phone and a PC, against the real server, with a second
// player watching. Needs the packages and server built, the client built, PostgreSQL and Redis (DATABASE_URL,
// REDIS_URL), psql and Chrome. E2E_THREE_DIR serves three.js where the CDN cannot be reached.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8097), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4197), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2532);
const OUT = process.env.E2E_SHOTS ?? '/tmp/emoteshots';
const ONLY = process.env.E2E_ONLY?.split(',');
mkdirSync(OUT, { recursive: true });

let server, web, browser, smtp, failed = false;
const cleanup = () => { server?.kill(); try { process.kill(-web.pid); } catch {} smtp?.close(); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cleanup(); process.exit(1); });

try {
  const inbox = [];
  smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
  await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
  const env = { ...process.env, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
  execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
  server = spawn('node', ['../server/dist/main.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
  web = spawn('pnpm', ['exec', 'vite', 'preview', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
  for (let i = 0; ; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok) break; } catch {} if (i > 300) throw new Error('the server did not start'); await sleep(200); }
  const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
  const token = async (to) => { const mail = () => inbox.filter((m) => m.to === to).at(-1); for (let i = 0; i < 100 && !mail(); i++) await sleep(200); const b = mail().body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))); return b.match(/token=([A-Za-z0-9_-]{20,})/)[1]; };
  const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' });
  const tag = Date.now().toString(36).slice(-5);
  const register = async (name) => {
    const u = { name: `${name}${tag}`, email: `${name.toLowerCase()}${tag}@example.com`, password: 'correct horse battery' };
    const r = await api('/auth/register', { over13: true, email: u.email, password: u.password, displayName: u.name, mode: 'wayfarer' });
    if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
    await api('/auth/verify-email', { token: await token(u.email) });
    return u;
  };
  const u = await register('Maud'), other = await register('Wren');
  const cid = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}')`;

  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const open = async (who, opts) => {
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
    await p.fill('#le', who.email);
    await p.fill('#lp', who.password);
    await p.click('#do-login');
    await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { timeout: 300_000 });
    for (let i = 0; i < 4; i++) { await sleep(700); await p.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); }); }
    return p;
  };
  const check = (ok, what) => { if (!ok) throw new Error(`failed: ${what}`); console.log(`✓ ${what}`); };

  // a new character first; then the records that open the rest
  let phone = await open(u, { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const state = (p) => p.evaluate(() => HOLLOWMERE_DEBUG.emotes());
  const box = await phone.locator('#emotebtn').boundingBox();
  check(box && box.width >= 44 && box.height >= 44, 'the phone has a 44 px button for emotes');
  check(!(await phone.locator('#emotetab').isVisible()), 'the phone tab row is left as it was');
  await phone.locator('#emotebtn').tap();
  await phone.waitForSelector('.em-grid img[src]');
  await phone.waitForFunction(() => document.querySelectorAll('.em-grid img[src]').length === 13);
  check((await state(phone)).open.length === 5, 'a new character has the five starter emotes');
  await phone.screenshot({ path: `${OUT}/phone_tab_new.png` });
  await phone.context().close();

  sql(`UPDATE character_skills SET xp = 20000 WHERE character_id = ${cid} AND skill IN ('smithing', 'cooking')`);
  sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) VALUES (${cid}, 'equipment', 6, 'festival_lantern', 1)`);
  sql(`INSERT INTO character_counters (character_id, key, value) VALUES (${cid}, 'kill_vaelen', 1) ON CONFLICT DO NOTHING`);
  // Renown comes from finished deeds, so enough of them are marked done
  for (const [kind, n] of [['E', 40], ['T', 40], ['S', 19]]) sql(`INSERT INTO character_deeds (character_id, deed, step, done) SELECT ${cid}, '${kind}' || lpad(i::text, 2, '0'), 0, true FROM generate_series(1, ${n}) i ON CONFLICT DO NOTHING`);
  sql(`INSERT INTO character_wardenry (character_id, done) VALUES (${cid}, 10) ON CONFLICT (character_id) DO UPDATE SET done = 10`);
  sql(`INSERT INTO fair_players (character_id, year, done_year) VALUES (${cid}, 2026, 2026) ON CONFLICT (character_id) DO UPDATE SET done_year = 2026`);
  await sleep(1500);

  const pc = await open(u, { viewport: { width: 1280, height: 760 }, deviceScaleFactor: 2 });
  await pc.click('#emotetab');
  await pc.waitForFunction(() => document.querySelectorAll('.em-grid img[src]').length === 13);
  await pc.waitForFunction(() => HOLLOWMERE_DEBUG.emotes().open.length === 13, null, { timeout: 30_000 }).catch(async () => { throw new Error(`open: ${JSON.stringify(await state(pc))}`); });
  check(true, 'every record opens its emote');
  await pc.screenshot({ path: `${OUT}/pc_tab.png` });

  const watcher = await open(other, { viewport: { width: 900, height: 700 } });
  await watcher.waitForFunction((n) => HOLLOWMERE_DEBUG.remotes().some((r) => r.name === n), u.name);
  const ids = ['TIP_HAT', 'HEARTH_WAVE', 'SHRUG_BOG', 'COIN_FLIP', 'CHECK_LEDGER', 'WHET_BLADE', 'BREW_TOAST', 'LANTERN_SWEEP', 'CHALK_MARK', 'WARDEN_SALUTE', 'RELIC_KNEEL', 'CHRONICLE_FLOURISH', 'SOLSTICE_JINGLE'].filter((i) => !ONLY || ONLY.includes(i));

  // Pictures of the play: the figure is held at one moment of each, so slow software drawing cannot miss it.
  const AT = { TIP_HAT: 0.55, HEARTH_WAVE: 0.42, SHRUG_BOG: 0.52, COIN_FLIP: 0.46, CHECK_LEDGER: 0.55, WHET_BLADE: 0.55, BREW_TOAST: 0.6, LANTERN_SWEEP: 0.7, CHALK_MARK: 0.72, WARDEN_SALUTE: 0.5, RELIC_KNEEL: 0.55, CHRONICLE_FLOURISH: 0.76, SOLSTICE_JINGLE: 0.52 };
  const playAll = async (p, label, prefix, clip) => {
    for (const id of ids) {
      await p.evaluate((t) => HOLLOWMERE_DEBUG.holdEmote(t), AT[id]);
      // the two on one knee are seen better from the side
      await p.evaluate((y) => HOLLOWMERE_DEBUG.look(y, 0.32, 5), id === 'CHALK_MARK' || id === 'RELIC_KNEEL' ? 1.15 : 0.25);
      await p.click(`.em-grid [data-em=${id}]`);
      await p.waitForFunction((id) => HOLLOWMERE_DEBUG.emotes().active.some(([k, e]) => k === 'me' && e === id), id);
      await sleep(1800);
      await p.screenshot({ path: `${OUT}/${prefix}_${id}.png`, clip: id === 'CHALK_MARK' || id === 'RELIC_KNEEL' ? { ...clip, y: clip.y + 80 } : clip });
      await p.evaluate(() => HOLLOWMERE_DEBUG.holdEmote(null));
      await p.waitForFunction(() => !HOLLOWMERE_DEBUG.emotes().active.some(([k]) => k === 'me'), null, { timeout: 30_000 });
      console.log(`✓ ${label}: ${id} played and ended`);
      await sleep(1800);
    }
  };
  // turn the camera to the front of the figure, and close
  const face = (p) => p.evaluate(() => HOLLOWMERE_DEBUG.look(0.25, 0.32, 4.6));
  // step clear of the one watching, who came in on the same spot
  await pc.evaluate(() => { const [x, y] = HOLLOWMERE_DEBUG.pos(); HOLLOWMERE_DEBUG.walkTo(x, y + 2); });
  await sleep(3000);
  await face(pc);
  await sleep(1500);
  await watcher.evaluate(() => { window.__seen = new Set(); setInterval(() => HOLLOWMERE_DEBUG.emotes().active.forEach(([, e]) => window.__seen.add(e)), 60); });
  const v = await pc.locator('#view').boundingBox();
  await playAll(pc, 'PC', 'pc', { x: v.x + v.width / 2 - 170, y: v.y + v.height / 2 - 250, width: 340, height: 370 });
  const seen = await watcher.evaluate(() => [...window.__seen]);
  check(ids.every((i) => seen.includes(i)), `another player saw all of them (${seen.length})`);
  await watcher.context().close();

  // quickbind: put one in slot 4, then play it with its key
  const idle = async (p) => { await p.waitForFunction(() => !HOLLOWMERE_DEBUG.emotes().active.some(([k]) => k === 'me'), null, { timeout: 30_000 }); await sleep(1800); };
  const playing = (p, id) => p.waitForFunction((id) => HOLLOWMERE_DEBUG.emotes().active.some(([k, e]) => k === 'me' && e === id), id, { timeout: 30_000 });
  await pc.click('.em-grid [data-em=CHRONICLE_FLOURISH]');
  await idle(pc);
  await pc.click('.em-binds [data-bind="3"]');
  check((await pc.locator('.em-info').innerText()).includes('Slot 4'), 'the chosen emote takes quickbind slot 4');
  await pc.evaluate(() => document.activeElement?.blur());
  await pc.keyboard.press('Shift+Digit4');
  await playing(pc, 'CHRONICLE_FLOURISH');
  check(true, 'Shift+4 plays it');
  await idle(pc);

  // slash commands, and walking cuts an emote short
  await pc.fill('#chatin', '/wave');
  await pc.press('#chatin', 'Enter');
  await pc.waitForFunction(() => HOLLOWMERE_DEBUG.emotes().active.some(([, e]) => e === 'HEARTH_WAVE'));
  check(true, '/wave performs the wave');
  await pc.evaluate(() => { const [x, y] = HOLLOWMERE_DEBUG.pos(); HOLLOWMERE_DEBUG.walkTo(x + 3, y); });
  await pc.waitForFunction(() => HOLLOWMERE_DEBUG.emotes().active.length === 0, null, { timeout: 1900 });
  check(true, 'walking off ends it');
  await pc.context().close();
  await sleep(1500);

  phone = await open(u, { viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await phone.locator('#emotebtn').tap();
  await phone.waitForFunction(() => document.querySelectorAll('.em-grid img[src]').length === 13 && HOLLOWMERE_DEBUG.emotes().open.length === 13);
  await phone.screenshot({ path: `${OUT}/phone_tab.png` });
  await face(phone);
  await sleep(1500);
  const pv = await phone.locator('#view').boundingBox();
  await playAll(phone, 'phone', 'phone', { x: pv.x + pv.width / 2 - 130, y: pv.y + pv.height / 2 - 185, width: 260, height: 270 });
  await phone.locator('.em-grid [data-em=CHRONICLE_FLOURISH]').tap();
  await sleep(1200);
  await phone.screenshot({ path: `${OUT}/phone_playing.png` });
  await phone.locator('#emotebtn').tap();
  check(!(await phone.locator('.em-grid').count()), 'the button closes the tab again');
  await idle(phone);
  const slot = phone.locator('#emoteslots [data-slot="0"]');
  const sb = await slot.boundingBox();
  check(sb && sb.width >= 44 && sb.height >= 44, 'the phone has 44 px quickbind slots on screen');
  await slot.tap();
  await playing(phone, 'TIP_HAT');
  check(true, 'tapping a slot plays it with the tab shut');
  await idle(phone);
  const clear = () => phone.evaluate(() => {
    const r = (id) => document.getElementById(id).getBoundingClientRect();
    const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const s = r('emoteslots');
    return !hit(s, r('chat')) && !hit(s, r('emotebtn'));
  });
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.locator('#emotebtn').tap();
  await sleep(1500);
  await phone.screenshot({ path: `${OUT}/phone_small.png` });
  check(await clear(), 'the slots lie clear of the chat and the button (phone_small)');
  await phone.setViewportSize({ width: 844, height: 390 });
  await sleep(2500);
  await phone.screenshot({ path: `${OUT}/phone_sideways.png` });
  check(await clear(), 'the slots lie clear of the chat and the button (phone_sideways)');
} catch (e) {
  console.error(e.message ?? e);
  failed = true;
} finally {
  await browser?.close();
  cleanup();
}
process.exit(failed ? 1 : 0);
