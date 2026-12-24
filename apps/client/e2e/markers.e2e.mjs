// Ground markers and the Exchange's price charts, on a phone-sized screen and a PC one, against the real server.
// Needs PostgreSQL and Redis running (DATABASE_URL, REDIS_URL), a build of the server and client, psql and
// Chrome (CHROME_PATH). The price record in the pictures is sample data written by this script.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { loadGameData } from '@hollowmere/game-data';
import { World, safeSpots, spawnMonsters } from '@hollowmere/world';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8094), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4194), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2529);
const OUT = process.env.E2E_SHOTS ?? '/tmp/markshots';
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
  async function scene(screen, at, pack, marks = {}) {
    const id = `${Date.now().toString(36).slice(-5)}${n++}`;
    const u = { name: `Mk${id}`, email: `mk${id}@example.com`, password: 'correct horse battery' };
    execFileSync('redis-cli', ['flushall']); // more sign-ups here than one address is allowed
    const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
    if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
    await api('/auth/verify-email', { token: await token(u.email) });
    // these play as characters from before the starter courtyard, in the village
    execFileSync('psql', [process.env.DATABASE_URL, '-qtAc', "DELETE FROM character_deeds WHERE deed = 'E00'"]);
    const cid = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}')`;
    sql(`INSERT INTO renown_gate_passes (account_id) SELECT id FROM accounts WHERE display_name = '${u.name}'`); // the Exchange part sells metal, which a new arrival may not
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
  const view = (p, pose) => p.evaluate((o) => globalThis.HOLLOWMERE_DEBUG.look(o.yaw, o.pitch, o.dist), pose);
  const shot = async (p, name) => { await sleep(3000); await p.screenshot({ path: `${OUT}/${name}.png` }); console.log(`  picture: ${name}`); };
  const marks = async (p) => { await sleep(2500); return p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.marks()); };
  const want = (name) => !ONLY || ONLY.includes(name);

  for (const [screen, tag] of [[PHONE, 'phone'], [PC, 'pc']]) {
    const look = { yaw: 0.55, pitch: 0.95, dist: tag === 'phone' ? 15 : 14 };
    if (want('fishing')) {
      const p = await scene(screen, beside(824, 1551), [['inventory', 'fishing_rod', 1]], { fish: true });
      await view(p, look);
      const m = await marks(p);
      check(m.resources.some((r) => r.state === 'ready') && m.resources.some((r) => r.state === 'locked' && r.level > 20), `${tag}: fishing spots, some open and some above the player's level`);
      await shot(p, `${tag}-fishing`);
      await p.context().close();
    }
    if (want('resources')) {
      const p = await scene(screen, beside(1316, 1372), [['inventory', 'tin_pickaxe', 1], ['inventory', 'tin_axe', 1]], { nodes: true });
      await view(p, look);
      const m = await marks(p);
      check(m.resources.some((r) => r.state === 'ready') && m.resources.some((r) => r.level > 15), `${tag}: ore and trees, some open and some locked`);
      await shot(p, `${tag}-resources`);
      await p.context().close();
    }
    if (want('safe')) {
      const stand = safeStand(1696, 898);
      const p = await scene(screen, stand, [['equipment', 'ash_shortbow', 1], ['inventory', 'tin_arrows', 100]], { safe: true });
      await view(p, look);
      const m = await marks(p);
      check(m.safe.length > 0, `${tag}: ${m.safe.length} safe tiles with a bow in hand`);
      await shot(p, `${tag}-safe-spots`);
      await p.context().close();
    }
    if (want('boss')) {
      const [wx, wy] = world.data.warden;
      const p = await scene(screen, beside(wx, wy + 8), [], { boss: true });
      await view(p, { yaw: 0, pitch: 1.05, dist: 20 });
      const m = await marks(p);
      check(m.boss.length > 20, `${tag}: the Warden can strike ${m.boss.length} marked tiles`);
      await shot(p, `${tag}-boss-reach`);
      if (tag === 'phone') {
        // on the narrowest phones the fourth round button must not lie on the boxes down the left
        await p.setViewportSize({ width: 360, height: 740 });
        await sleep(2500);
        const under = await p.evaluate(() => {
          const b = document.getElementById('mko').getBoundingClientRect();
          return [...document.querySelectorAll('#view div, #view button, #view canvas#mini')].filter((el) => !el.closest('#orbs') && el.id !== 'view' && !el.querySelector('#mko'))
            .filter((el) => { const s = getComputedStyle(el), r = el.getBoundingClientRect(); return s.visibility !== 'hidden' && s.pointerEvents !== 'none' && r.width && r.height && r.width < 320 && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top; })
            .map((el) => el.id || el.className);
        });
        check(under.length === 0, `narrow phone: the markers button is clear of other boxes ${under.join(' ')}`);
        await shot(p, 'phone-narrow');
        await p.setViewportSize(PHONE.viewport);
        await p.click('#mko');
        await shot(p, 'phone-markers-panel');
        await p.click('[data-mark="boss"]');
        check((await marks(p)).boss.length === 0, 'switching boss reach off clears it');
      }
      await p.context().close();
    }
    if (want('exchange')) {
      const booth = nearest((o) => o.t === 'booth');
      // sample record: three days of hourly broker prices for iron bars, ending where the brokers really start
      const value = data.itemMap.get('iron_bar').value, ask = Math.ceil(value * 1.1), bid = Math.floor(value * 0.9);
      sql(`DELETE FROM exchange_price_history WHERE item = 'iron_bar'`);
      sql(`INSERT INTO exchange_price_history (item, hour, ask, bid, ask_high, ask_low, stock)
        SELECT 'iron_bar', date_trunc('hour', now()) - (h || ' hours')::interval, v.a, v.b, v.a + 2, v.a - 2, 25
        FROM generate_series(1, 72) h, LATERAL (SELECT round(${ask} * (1 + 0.14 * sin(h / 7.0) + 0.05 * sin(h / 2.3)))::int AS a, round(${bid} * (1 + 0.14 * sin(h / 7.0) + 0.05 * sin(h / 2.3)))::int AS b) v`);
      const p = await scene(screen, booth.stand, [['inventory', 'iron_bar', 1], ['inventory', 'iron_bar', 1], ['inventory', 'coins', 5000]]);
      await p.evaluate((i) => globalThis.HOLLOWMERE_NET.interact(i), booth.i);
      await p.waitForSelector('#box [data-chart="iron_bar"]');
      await p.click('#box [data-sell]');
      await p.waitForFunction(() => /Last traded \d/.test(document.querySelector('#box [data-chart="iron_bar"]')?.textContent ?? ''));
      await shot(p, `${tag}-exchange-list`);
      await p.click('#box [data-chart="iron_bar"]');
      await p.waitForSelector('#box .pp svg');
      check(/sold to the brokers/.test(await p.textContent('#box .pplast')), `${tag}: the chart says what iron bars last traded at`);
      const box = await p.locator('#box .pp svg').boundingBox();
      await p.mouse.click(box.x + box.width * 0.6, box.y + box.height / 2);
      check(/to buy/.test(await p.textContent('#box .pp .tip')), `${tag}: a tap on the chart reads a price`);
      await shot(p, `${tag}-exchange-chart`);
      await p.click('#box [data-ppdays="30"]');
      await p.waitForSelector('#box .pp svg');
      await p.click('#box [data-ppclose]');
      check((await p.locator('#box .pp').count()) === 0, `${tag}: the chart closes`);
      const board = nearest((o) => o.t === 'board');
      await p.context().close();
      const q = await scene(screen, board.stand, [['inventory', 'iron_bar', 1], ['inventory', 'coins', 50]]);
      await q.evaluate((i) => globalThis.HOLLOWMERE_NET.interact(i), board.i);
      await q.waitForSelector('#box [data-llist]');
      await q.click('#box [data-chart="iron_bar"]');
      await q.waitForSelector('#box .pp svg');
      await shot(q, `${tag}-board-chart`);
      await q.context().close();
    }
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
