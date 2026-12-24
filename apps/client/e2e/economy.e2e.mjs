// The Exchange tax and the new-account limits as a player sees them, on a phone-sized screen and a PC one, against the real server.
// Needs PostgreSQL and Redis running (DATABASE_URL, REDIS_URL), a build of the server and client, psql and
// Chrome (CHROME_PATH). The price record in the pictures is sample data written by this script.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { loadGameData } from '@hollowmere/game-data';
import { World, safeSpots, spawnMonsters, resourceNodeKey, wardedGround } from '@hollowmere/world';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8096), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4196), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2531);
const OUT = process.env.E2E_SHOTS ?? '/tmp/econshots';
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
const creatures = spawnMonsters(world).map((s, i) => ({ id: 1e9 + i, x: s.x, y: s.y, range: npc.get(s.kind).range }));
/** A marked tile near a lone boar, for the safe-spot picture. */
function safeStand(x, y) {
  const found = safeSpots(world, { px: x - 1, py: y, near: 11, range: 7, mons: creatures.filter((m) => Math.abs(m.x - x) <= 24 && Math.abs(m.y - y) <= 24), open: (a, b) => world.passable(a, b) });
  if (!found.length) throw new Error(`no safe spot by ${x},${y}`);
  return found.sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y))[0];
}
function beside(x, y) {
  for (let r = 1; r < 6; r++) for (let dy = r; dy >= -r; dy--) for (let dx = -r; dx <= r; dx++) if (world.passable(x + dx, y + dy)) return [x + dx, y + dy];
  throw new Error(`nowhere to stand by ${x},${y}`);
}
function nearest(match, from = world.spawn) {
  let best = -1, far = Infinity;
  for (let i = 0; i < world.data.obj.length; i++) {
    const o = world.data.obj[i];
    if (!o || !match(o)) continue;
    const d = Math.hypot((i % W) - from.x, Math.floor(i / W) - from.y);
    if (d < far) (far = d), (best = i);
  }
  return { i: best, stand: beside(best % W, Math.floor(best / W)) };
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
  async function scene(screen, at, pack, { marks = {}, trusted = false } = {}) {
    const id = `${Date.now().toString(36).slice(-5)}${n++}`;
    const u = { name: `Ec${id}`, email: `ec${id}@example.com`, password: 'correct horse battery' };
    const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
    if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
    await api('/auth/verify-email', { token: await token(u.email) });
    const cid = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}')`;
    if (trusted) sql(`INSERT INTO renown_gate_passes (account_id) SELECT id FROM accounts WHERE display_name = '${u.name}'`);
    sql(`INSERT INTO character_deeds (character_id, deed, step, base, done) VALUES (${cid}, 'E00', 13, 0, true) ON CONFLICT (character_id, deed) DO UPDATE SET done = true, step = 13`); // through the starter courtyard
    sql(`UPDATE characters SET x = ${at[0]}, y = ${at[1]}, hitpoints = 40 WHERE id = ${cid}`);
    for (const [skill, xp] of Object.entries(SKILLS)) sql(`INSERT INTO character_skills (character_id, skill, xp) VALUES (${cid}, '${skill}', ${xp}) ON CONFLICT (character_id, skill) DO UPDATE SET xp = ${xp}`);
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
  const shot = async (p, name) => { await sleep(3000); await p.screenshot({ path: `${OUT}/${name}.png` }); console.log(`  picture: ${name}`); };
  const said = (p, re) => p.waitForFunction((s) => new RegExp(s).test(document.getElementById('chatlog').textContent), re.source, { timeout: 60_000 }).then(() => true, () => false);
  const interact = (p, i) => p.evaluate((x) => globalThis.HOLLOWMERE_NET.interact(x), i);
  const booth = nearest((o) => o.t === 'booth'), board = nearest((o) => o.t === 'board');
  // a yew in a warded village, well inside the wardens' ground
  const mossbank = world.data.settlements.find((s) => s.name === 'Mossbank');
  const yew = nearest((o) => resourceNodeKey(o) === 'yew_tree', mossbank);
  check(wardedGround(world.data, yew.i % W, Math.floor(yew.i / W)), 'the yew by Mossbank is warded');

  for (const [screen, tag] of [[PHONE, 'phone'], [PC, 'pc']]) {
    const p = await scene(screen, booth.stand, [['inventory', 'tin_ore', 1], ['inventory', 'tin_bar', 1], ['inventory', 'coins', 200]]);
    await interact(p, booth.i);
    await p.waitForSelector('#box [data-sell]');
    check(/keeps 1\.5% of every sale/.test(await p.textContent('#box')) && /New arrival/.test(await p.textContent('#box')), `${tag}: a new account is told the tax and the limit at the brokers`);
    await p.click('#box [data-sell="0"]');
    check(await said(p, /cannot sell the brokers raw goods/), `${tag}: raw ore is refused`);
    await p.locator('#box h2').scrollIntoViewIfNeeded(); // the note sits at the top
    await shot(p, `${tag}-new-brokers`);
    await p.context().close();

    const j = await scene(screen, world.spawn ? beside(world.spawn.x, world.spawn.y) : booth.stand, []);
    await j.click('#tabs [data-t="quests"]');
    await j.click('[data-j="quests"]');
    await j.waitForSelector('.dd-standing');
    await shot(j, `${tag}-new-journal`);
    await j.context().close();

    const w = await scene(screen, yew.stand, [['inventory', 'tin_axe', 1]]);
    await interact(w, yew.i);
    check(await said(w, /border warden/), `${tag}: the warden turns a new account from the yew`);
    await shot(w, `${tag}-warden`);
    await w.context().close();

    const q = await scene(screen, board.stand, [['inventory', 'iron_bar', 1], ['inventory', 'coins', 50]], { trusted: true });
    await interact(q, board.i);
    await q.waitForSelector('#box [data-llist]');
    const text = await q.textContent('#box');
    check(/keeps 1\.5% of every sale/.test(text) && !/New arrival/.test(text), `${tag}: a trusted account sees the tax and no limit`);
    await shot(q, `${tag}-board`);
    await q.context().close();
  }
} catch (e) {
  failed = true;
  console.error(e);
} finally {
  await browser?.close();
  cleanup();
}
console.log(failed ? 'FAILED' : 'PASSED');
process.exit(failed ? 1 : 0);
