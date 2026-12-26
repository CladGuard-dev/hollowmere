// The hearthwares on a phone-sized screen against the real server: every pack picture, the work outfits worn,
// the menus and words that go with them, and the anvil's list. Needs what magic.e2e.mjs needs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { loadWorld, placeAetherVeins, World } from '@hollowmere/world';
import { loadGameData, wareItems, WARE_SKILL, WORK_SETS } from '@hollowmere/game-data';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8097), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4197), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2531);
const OUT = process.env.E2E_SHOTS ?? '/tmp/waresshots';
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
  const u = { name: `Ware${id}`, email: `ware${id}@example.com`, password: 'correct horse battery' };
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
  const GD = loadGameData();
  sql(`DELETE FROM item_slots WHERE character_id = ${cid}`);
  for (const s of GD.skills.map((s) => s.id)) sql(`INSERT INTO character_skills (character_id, skill, xp) VALUES (${cid}, '${s}', 15000000) ON CONFLICT (character_id, skill) DO UPDATE SET xp = 15000000`);
  const walkable = new World(world);
  const range = walkable.data.obj.findIndex((o) => o?.t === 'range'), rx = range % walkable.W, ry = (range - rx) / walkable.W;
  const beside = [[0, 1], [-1, 0], [1, 0], [0, -1]].map(([dx, dy]) => ({ x: rx + dx, y: ry + dy })).find((p) => walkable.passable(p.x, p.y));
  const pack = ['gibbet_charm', 'walking_hearth', 'sextons_maul', 'keepers_crook', 'gibbet_hook', 'owlsight_loop'];
  const supplies = wareItems.filter((i) => i.feed || i.treat).slice(0, 2).map((i) => i.key);
  const fill = () => { sql(`DELETE FROM item_slots WHERE character_id = ${cid} AND container = 'inventory'`); [...supplies, ...pack].forEach((k, i) => give(i, k)); };
  fill();
  sql(`UPDATE characters SET x = ${beside.x}, y = ${beside.y}, hitpoints = 60 WHERE id = ${cid}`);

  const only = process.env.E2E_ONLY?.split(',') ?? ['icons', 'worn', 'menus', 'anvil'];
  /* every new picture, one row to a skill */
  if (only.includes('icons')) {
  page = await open({ viewport: { width: 1120, height: 900 }, deviceScaleFactor: 2 });
  const skills = GD.skills.map((s) => [s.name, wareItems.filter((i) => WARE_SKILL[i.key] === s.id).map((i) => [i.key, i.name])]);
  await page.evaluate((skills) => {
    for (const [half, list] of [['a', skills.slice(0, 10)], ['b', skills.slice(10)]]) {
      const d = document.createElement('div');
      d.id = `sheet_${half}`;
      d.style.cssText = 'position:absolute;left:0;top:0;width:1120px;z-index:999999;background:#1d130c;padding:8px;font:600 10px Manrope,sans-serif;color:#f1e6cc;text-align:center';
      if (half === 'b') d.style.top = '3000px';
      d.innerHTML = list.map(([skill, items]) => `<div style="font-size:14px;color:#f0c869;margin:6px 0 2px;text-align:left">${skill}</div><div style="display:grid;grid-template-columns:repeat(10,1fr);gap:4px">${items.map(([k, n]) => `<div><div class="slot" style="width:72px;height:72px;margin:auto"><img style="width:66px;height:66px" src="${globalThis.HOLLOWMERE_DEBUG.icon(k)}" alt=""></div>${n}</div>`).join('')}</div>`).join('');
      document.body.appendChild(d);
    }
  }, skills);
  await wait(() => !document.querySelector('[id^=sheet_] img[src*="#ic-"]'), null, 400_000);
  await sleep(1500);
  for (const half of ['a', 'b']) await page.locator(`#sheet_${half}`).screenshot({ path: `${OUT}/icons_${half}.png` });
  console.log('  picture: icons');
  await page.context().close();
  }

  /* the outfits, worn, out in the open */
  if (only.includes('worn')) {
  // open ground: nothing standing within three paces
  const open3 = (x, y) => { for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (!walkable.passable(x + i, y + j)) return false; return true; };
  let spot;
  for (let r = 4; !spot && r < 60; r++) for (let j = -r; !spot && j <= r; j++) for (let i = -r; i <= r; i++) if (open3(rx + i, ry + j)) { spot = { x: rx + i, y: ry + j }; break; }
  await sleep(20_000);
  sql(`UPDATE characters SET x = ${spot.x}, y = ${spot.y} WHERE id = ${cid}`);
  const EQ = ['weapon', 'head', 'body', 'legs', 'hands', 'feet', 'offhand', 'back'];
  for (const id of process.env.E2E_SETS?.split(',') ?? WORK_SETS.map((w) => w.id)) {
    await sleep(20_000); // the server writes the character away
    sql(`DELETE FROM item_slots WHERE character_id = ${cid} AND container = 'equipment'`);
    for (const i of wareItems.filter((i) => i.set === id)) sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) VALUES (${cid}, 'equipment', ${EQ.indexOf(i.equip.slot)}, '${i.key}', 1)`);
    page = await open(phone);
    await sleep(5000);
    await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.look(Math.PI, 0.25, 5));
    await shot(`worn_${id}`);
    await page.context().close();
  }
  sql(`UPDATE characters SET x = ${beside.x}, y = ${beside.y} WHERE id = ${cid}`);
  sql(`DELETE FROM item_slots WHERE character_id = ${cid} AND container = 'equipment'`);
  }

  /* menus and words */
  if (only.includes('menus')) {
  await sleep(20_000);
  fill();
  page = await open(phone);
  await page.evaluate(() => document.querySelector('#tabs [data-t=pack]').click());
  await wait(() => !document.querySelector('#panel img[src*="#ic-"]'), null, 240_000);
  await shot('pack');
  const menu = (i) => page.evaluate((i) => document.querySelectorAll('#panel .slot')[i].dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })), i);
  await menu(0);
  await shot('menu_supply');
  await page.getByText('Examine', { exact: true }).click();
  await menu(supplies.length + 1);
  await page.getByText('Examine', { exact: true }).click();
  await shot('examine');
  await page.context().close();
  }
  if (only.includes('anvil')) {
  const anvil = walkable.data.obj.findIndex((o) => o?.t === 'anvil'), ax = anvil % walkable.W, ay = (anvil - ax) / walkable.W;
  const at = [[0, 1], [-1, 0], [1, 0], [0, -1]].map(([dx, dy]) => ({ x: ax + dx, y: ay + dy })).find((p) => walkable.passable(p.x, p.y));
  await sleep(20_000);
  sql(`UPDATE characters SET x = ${at.x}, y = ${at.y} WHERE id = ${cid}`);
  page = await open(phone);
  await page.evaluate((i) => globalThis.HOLLOWMERE_DEBUG.use(i), anvil);
  await wait(() => document.querySelector('#dlg.open [data-stab=wares]'));
  await page.locator('[data-stab=wares]').click();
  await shot('anvil_wares');
  console.log('✓ the anvil lists its hearthwares');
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
