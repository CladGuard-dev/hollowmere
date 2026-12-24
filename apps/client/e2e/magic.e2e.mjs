// The new magic played on a phone-sized screen and a PC one against the real server. Needs PostgreSQL and Redis
// running (DATABASE_URL, REDIS_URL), a build of the server and client, psql and Chrome (CHROME_PATH).
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { aetherVeins, loadWorld, placeAetherVeins, spawnMonsters, World } from '@hollowmere/world';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8097), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4197), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2531);
const OUT = process.env.E2E_SHOTS ?? '/tmp/magicshots';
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
  const u = { name: `Mag${id}`, email: `mag${id}@example.com`, password: 'correct horse battery' };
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
    p.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
    p.on('pageerror', (e) => { console.error('page error:', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); failed = true; });
    await p.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' });
    await p.fill('#le', u.email);
    await p.fill('#lp', u.password);
    await p.click('#do-login');
    await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online() && globalThis.HOLLOWMERE_DEBUG.magic(), null, { timeout: 300_000 });
    for (let i = 0; i < 4; i++) { await sleep(700); await p.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); }); }
    return p;
  };
  const phone = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
  const pc = { viewport: { width: 1366, height: 820 }, deviceScaleFactor: 1 };
  const wait = (fn, arg, timeout = 90_000) => page.waitForFunction(fn, arg, { timeout, polling: 200 });
  const shot = async (name) => { await sleep(2500); await page.screenshot({ path: `${OUT}/${name}.png` }); console.log(`  picture: ${name}`); };
  const close = () => page.evaluate(() => document.getElementById('dlg').classList.remove('open'));
  const tab = (t) => page.evaluate((t) => document.querySelector(`#tabs [data-t=${t}]`).click(), t);
  const magic = () => page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.magic());
  const count = (k) => Number(sql(`SELECT coalesce(sum(qty),0) FROM item_slots WHERE character_id = ${cid} AND item_key = '${k}'`));
  const enter = async (opts, at) => {
    if (page) { await page.context().close(); await sleep(2500); }
    sql(`UPDATE characters SET x = ${at.x}, y = ${at.y}, hitpoints = 60 WHERE id = ${cid}`);
    page = await open(opts);
  };

  const give = (container, slot, item, qty = 1) => sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) VALUES (${cid}, '${container}', ${slot}, '${item}', ${qty}) ON CONFLICT (character_id, container, slot) DO UPDATE SET item_key = '${item}', qty = ${qty}`);
  const skill = (s, xp) => sql(`INSERT INTO character_skills (character_id, skill, xp) VALUES (${cid}, '${s}', ${xp}) ON CONFLICT (character_id, skill) DO UPDATE SET xp = ${xp}`);
  sql(`DELETE FROM item_slots WHERE character_id = ${cid}`);
  for (const [s, xp] of [['magic', 14000000], ['hitpoints', 2000000], ['defence', 2000000], ['mining', 200000]]) skill(s, xp);
  give('equipment', 0, 'starwood_staff_fire');
  ['ember_shard', 'astral_shard'].forEach((k, i) => give('inventory', i, k, 400));
  give('inventory', 2, 'tin_pickaxe');
  ['sigil_splash', 'sigil_leech', 'sigil_swift', 'wraith_wick', 'fierce_fire_vial'].forEach((k, i) => give('inventory', 3 + i, k));

  /* a vein, mined */
  const tile = aetherVeins(world)[0], vx = tile % world.W, vy = (tile - vx) / world.W;
  const walkable = new World(world);
  const beside = [[0, 1], [-1, 0], [1, 0], [0, -1]].map(([dx, dy]) => ({ x: vx + dx, y: vy + dy })).find((p) => walkable.passable(p.x, p.y));
  await enter(phone, beside);
  await page.evaluate((i) => globalThis.HOLLOWMERE_DEBUG.use(i), tile);
  await wait(() => globalThis.HOLLOWMERE_DEBUG.slot('raw_aether') >= 0);
  console.log('✓ raw aether mined from a vein');
  await shot('phone_1_aether_vein');

  /* the sigils, side by side in the pack */
  sql(`DELETE FROM item_slots WHERE character_id = ${cid} AND container = 'inventory'`);
  ['sigil_blank', 'sigil_splash', 'sigil_pierce', 'sigil_leech', 'sigil_swift', 'sigil_save'].forEach((k, i) => give('inventory', i, k));
  await enter(phone, beside);
  await tab('pack');
  await shot('phone_7_sigil_pack');
  sql(`DELETE FROM item_slots WHERE character_id = ${cid} AND container = 'inventory'`);
  ['ember_shard', 'astral_shard'].forEach((k, i) => give('inventory', i, k, 400));
  ['sigil_splash', 'sigil_leech', 'sigil_swift', 'wraith_wick', 'fierce_fire_vial'].forEach((k, i) => give('inventory', 3 + i, k));
  ['sigil_pierce', 'sigil_save'].forEach((k, i) => give('inventory', 9 + i, k));

  /* spells against a creature */
  const wolf = spawnMonsters(walkable).find((m) => m.kind === 'thornwolf' && [1, 2, 3, 4].every((d) => walkable.passable(m.x - d, m.y)));
  await enter(phone, { x: wolf.x - 4, y: wolf.y });
  await tab('spells');
  await shot('phone_2_arcane_book');

  /* sigils into the staff, a wick on its crown, a vial on its orb: from the pack, by tapping */
  for (const slot of [3, 4, 5, 6, 7]) {
    await page.evaluate((i) => globalThis.HOLLOWMERE_NET.magic('use', { slot: i }), slot);
    await sleep(900);
  }
  await wait(() => { const m = globalThis.HOLLOWMERE_DEBUG.magic(); return m.sigils.length === 3 && m.wick && m.vial; });
  console.log('✓ sigils set, wick lit, vial coated');
  await page.click('[data-staff]');
  await shot('phone_3_sigils');
  await page.click('#panel [data-back]');
  // a tap casts; press and hold (a right-click here) says what a spell is; all of it on one screen
  const spare = await page.evaluate(() => { const p = document.getElementById('panel'); return p.scrollHeight - p.clientHeight; });
  if (spare > 1) throw new Error(`the spell grid scrolls by ${spare}px on a phone`);
  await page.click('[data-wyrd="bind_roots"]', { button: 'right' });
  await shot('phone_4_spell_card');
  await page.click('#panel [data-back]');
  await page.click('[data-wyrd="ward"]');
  await wait(() => globalThis.HOLLOWMERE_DEBUG.magic().ward > 0);
  console.log('✓ a ward is raised');
  await page.click('[data-wyrd="lesser_gilding"]');
  await shot('phone_5_gilding');
  await close();
  await page.click('[data-spell="8"]');
  await wait(() => globalThis.HOLLOWMERE_DEBUG.magic().spell === 8);
  const before = count('ember_shard');
  await page.evaluate(() => { globalThis.HOLLOWMERE_NET.attack(globalThis.HOLLOWMERE_DEBUG.foe()); });
  await wait(() => globalThis.HOLLOWMERE_DEBUG.magic().focus < globalThis.HOLLOWMERE_DEBUG.magic().max);
  await page.screenshot({ path: `${OUT}/phone_6_cataclysm.png` });
  await sleep(4000);
  if (!(count('ember_shard') < before)) throw new Error('no shards were spent');
  console.log('✓ a spell is cast and paid for');
  await enter(pc, { x: wolf.x - 4, y: wolf.y });
  await tab('spells');
  await page.click('[data-spell="5"]');
  await page.evaluate(() => { globalThis.HOLLOWMERE_NET.attack(globalThis.HOLLOWMERE_DEBUG.foe()); });
  await sleep(900);
  await shot('pc_1_fighting');
  await page.hover('[data-wyrd="mend"]');
  await shot('pc_2_spell_hover');
  console.log(failed ? '✗ page errors' : '✓ magic');
} catch (e) {
  failed = true;
  console.error(e);
  if (page) await page.screenshot({ path: `${OUT}/failure.png` }).catch(() => {});
} finally {
  if (browser) await browser.close();
  cleanup();
}
process.exit(failed ? 1 : 0);
