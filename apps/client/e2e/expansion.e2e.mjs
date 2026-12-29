// The skill expansion on a phone-sized screen against the real server: its pack pictures, a dish made beside a range,
// and the screens that list what is new. Needs what magic.e2e.mjs needs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { loadWorld, placeAetherVeins, World } from '@hollowmere/world';
import { expansionItems } from '../../../packages/game-data/dist/expansion.js';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8097), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4197), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2531);
const OUT = process.env.E2E_SHOTS ?? '/tmp/expansionshots';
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

let failed = false, page, browser;
try {
  for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok) break; } catch {} await sleep(200); }
  const id = Date.now().toString(36).slice(-5);
  const u = { name: `Exp${id}`, email: `exp${id}@example.com`, password: 'correct horse battery' };
  const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
  if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
  await api('/auth/verify-email', { token: await token(u.email) });
  const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' });
  const cid = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}')`;
  sql(`DELETE FROM character_deeds WHERE deed = 'E00'`); // a village character, not a newcomer
  const world = loadWorld();
  placeAetherVeins(world);
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const open = async (opts) => {
    const context = await browser.newContext(opts);
    const p = await context.newPage();
    // Where the CDN cannot be reached, E2E_THREE_DIR names an unpacked copy of three@0.128.0 to serve instead.
    const local = process.env.E2E_THREE_DIR;
    if (local) await p.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net/, (route) => {
      const u = route.request().url(), file = u.endsWith('three.min.js') ? 'build/three.min.js' : u.split('three@0.128.0/')[1];
      return route.fulfill({ path: `${local}/${file}`, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
    });
    // The day is 24 real minutes long; setHour(h) moves this page's clock so a picture can be taken at that hour.
    await p.addInitScript(() => {
      const real = Date.now.bind(Date), DAY = 24 * 60_000;
      let off = 0;
      Date.now = () => real() + off;
      globalThis.setHour = (h) => { off = (((h / 24) * DAY - (real() % DAY)) + DAY) % DAY; };
      globalThis.setHour(13);
    });
    p.setDefaultTimeout(300_000);
    p.setDefaultNavigationTimeout(600_000);
    p.on('console', (m) => { if (m.type() === 'error' || m.text().startsWith('icon ')) console.error('console:', m.text()); });
    p.on('pageerror', (e) => { console.error('page error:', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); failed = true; });
    await p.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' });
    await p.fill('#le', u.email);
    await p.fill('#lp', u.password);
    await p.click('#do-login');
    await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { timeout: 300_000 });
    for (let i = 0; i < 4; i++) { await sleep(700); await p.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); }); }
    return p;
  };
  const phone = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
  const pc = { viewport: { width: 1366, height: 820 }, deviceScaleFactor: 1 };
  const wait = (fn, arg, timeout = 90_000) => page.waitForFunction(fn, arg, { timeout, polling: 200 });
  const shot = async (name) => { await sleep(2500); await page.screenshot({ path: `${OUT}/${name}.png` }); console.log(`  picture: ${name}`); };
  const give = (slot, item, qty = 1) => sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) VALUES (${cid}, 'inventory', ${slot}, '${item}', ${qty})`);
  sql(`DELETE FROM item_slots WHERE character_id = ${cid}`);
  for (const s of ['cooking', 'firemaking', 'farming', 'draughtcraft', 'hitpoints']) sql(`INSERT INTO character_skills (character_id, skill, xp) VALUES (${cid}, '${s}', 15000000) ON CONFLICT (character_id, skill) DO UPDATE SET xp = 15000000`);
  ['raw_boar', 'potato', 'raw_bear', 'pumpkin', 'gravewheat', 'raw_drake', 'blood_beet', 'ember_pepper', 'ash_logs', 'ash_logs', 'boar_roast', 'drake_steak', 'potash', 'ember_pitch', 'corpse_balm', 'lily_of_the_grave', 'corpse_lily', 'seed_nightcap', 'corpse_lily_seed', 'wyrm_marrow', 'drake_sinew', 'void_plate'].forEach((k, i) => give(i, k));

  const walkable = new World(world);
  const range = walkable.data.obj.findIndex((o) => o?.t === 'range'), rx = range % walkable.W, ry = (range - rx) / walkable.W;
  const beside = [[0, 1], [-1, 0], [1, 0], [0, -1]].map(([dx, dy]) => ({ x: rx + dx, y: ry + dy })).find((p) => walkable.passable(p.x, p.y));
  sql(`UPDATE characters SET x = ${beside.x}, y = ${beside.y}, hitpoints = 60 WHERE id = ${cid}`);
  page = await open(phone);
  await page.evaluate(() => document.querySelector('#tabs [data-t=pack]').click());
  await wait(() => !document.querySelector('#panel img[src*="#ic-"]'), null, 240_000);
  await shot('1_pack');

  /* tap the boar, ask what can be made of it, make the stew */
  await page.evaluate(() => document.querySelector('#panel .slot').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
  await shot('2_menu');
  await page.getByText('Prepare…', { exact: true }).click();
  await shot('3_prepare');
  await page.locator('[data-make="cook_poachers_stew"]').click();
  await wait(() => globalThis.HOLLOWMERE_DEBUG.slot('poachers_stew') >= 0);
  console.log('✓ a stew made beside the range, from the pack');
  await page.evaluate(() => document.getElementById('dlg').classList.remove('open'));

  /* every new thing's picture, on the pack's own slot */
  const keys = [...expansionItems.map((i) => i.key)];
  await page.evaluate((keys) => keys.forEach((k) => globalThis.HOLLOWMERE_DEBUG.icon(k)), keys);
  await sleep(8000);
  await page.evaluate((keys) => {
    const d = document.createElement('div');
    d.id = 'sheet_t';
    d.style.cssText = 'position:fixed;left:0;top:0;width:100%;z-index:999999;background:#2a1b10;padding:6px;display:grid;grid-template-columns:repeat(5,1fr);gap:4px;font:600 8.5px Manrope,sans-serif;color:#f1e6cc;text-align:center';
    d.innerHTML = keys.map(([k, n]) => `<div><div class="slot" style="width:58px;height:58px;margin:auto"><img src="${globalThis.HOLLOWMERE_DEBUG.icon(k)}" alt=""></div>${n}</div>`).join('');
    document.body.appendChild(d);
  }, expansionItems.map((i) => [i.key, i.name]));
  // pictures are drawn a few at a time and swapped in, so wait for the last of them
  await wait(() => !document.querySelector('#sheet_t img[src*="#ic-"]'), null, 240_000);
  await sleep(1500);
  await page.locator('#sheet_t').screenshot({ path: `${OUT}/0_new_items.png` });
  console.log('  picture: 0_new_items');

  /* the high gathering grounds: stand by each, take a picture, tap it and get the goods */
  sql(`INSERT INTO renown_gate_passes (account_id) SELECT id FROM accounts WHERE display_name = '${u.name}'`); // the far north bars new arrivals
  for (const s of ['woodcutting', 'mining', 'fishing']) sql(`INSERT INTO character_skills (character_id, skill, xp) VALUES (${cid}, '${s}', 15000000) ON CONFLICT (character_id, skill) DO UPDATE SET xp = 15000000`);
  for (const [name, kind, product] of [['4_gallows_oak', 'gallows', 'gallows_logs'], ['5_marrowstone', 'marrow', 'marrowstone'], ['6_lantern_deep', 'lantern', 'raw_lanternjaw']]) { // the southernmost of each, where the creatures are mildest
    await page.context().close();
    await sleep(20_000); // the server writes the character away
    const at = walkable.data.obj.findLastIndex((o) => o?.k === kind), x = at % walkable.W, y = (at - x) / walkable.W;
    const by = [[0, 1], [-1, 0], [1, 0], [0, -1]].map(([dx, dy]) => ({ x: x + dx, y: y + dy })).find((p) => walkable.passable(p.x, p.y));
    sql(`UPDATE characters SET x = ${by.x}, y = ${by.y} WHERE id = ${cid}`);
    sql(`DELETE FROM item_slots WHERE character_id = ${cid} AND container = 'inventory'`);
    give(0, { gallows: 'voidalloy_axe', marrow: 'voidalloy_pickaxe', lantern: 'voidalloy_harpoon' }[kind]); // the belt was emptied above
    page = await open(phone);
    await sleep(6000);
    const to = await page.evaluate(([x, y]) => globalThis.HOLLOWMERE_DEBUG.screen(x, y, 0.4), [x, y]);
    await shot(name);
    await page.touchscreen.tap(to[0], to[1]);
    await wait((k) => globalThis.HOLLOWMERE_DEBUG.slot(k) >= 0, product, 240_000);
    await shot(`${name}_got`);
    console.log(`✓ ${product} gathered by tapping`);
  }
} catch (e) {
  failed = true;
  console.error(e);
  if (page) await page.screenshot({ path: `${OUT}/failure.png` }).catch(() => {});
} finally {
  await browser?.close();
  cleanup();
}
process.exit(failed ? 1 : 0);
