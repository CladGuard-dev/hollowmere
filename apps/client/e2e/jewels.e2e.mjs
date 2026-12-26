// Necklaces and rings against the real server, at phone and computer size: cast them at a furnace, wear and remove
// them, the panel's totals against the server's own sum, a fight, and every requirement refused. Needs what magic.e2e.mjs needs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { loadWorld, placeAetherVeins, World } from '@hollowmere/world';
import { loadGameData, JEWELS } from '@hollowmere/game-data';
import { spawnMonsters } from '@hollowmere/world';
import { Combat } from '../../server/dist/engine/combat.js';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8098), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4198), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2532);
const OUT = process.env.E2E_SHOTS ?? '/tmp/jewelshots';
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
  const u = { name: `Jewel${id}`, email: `jewel${id}@example.com`, password: 'correct horse battery' };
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
  const ok = (cond, what) => { console.log(`${cond ? '✓' : '✗'} ${what}`); if (!cond) failed = true; };
  const SLOTS = { weapon: 0, head: 1, body: 2, legs: 3, hands: 4, feet: 5, offhand: 6, back: 7, neck: 8, ring: 9, utility: 10 };
  const skills = (xp) => { for (const s of GD.skills) sql(`INSERT INTO character_skills (character_id, skill, xp) VALUES (${cid}, '${s.id}', ${xp}) ON CONFLICT (character_id, skill) DO UPDATE SET xp = ${xp}`); };
  const pack = (...list) => { sql(`DELETE FROM item_slots WHERE character_id = ${cid} AND container = 'inventory'`); list.forEach(([k, n = 1], i) => give(i, k, n)); };
  const wearing = (map) => { sql(`DELETE FROM item_slots WHERE character_id = ${cid} AND container = 'equipment'`); for (const [slot, k] of Object.entries(map)) sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) VALUES (${cid}, 'equipment', ${SLOTS[slot]}, '${k}', 1)`); };
  const at = (x, y) => sql(`UPDATE characters SET x = ${x}, y = ${y}, hitpoints = 90 WHERE id = ${cid}`);
  const stored = (container) => sql(`SELECT slot || ':' || item_key || ':' || qty FROM item_slots WHERE character_id = ${cid} AND container = '${container}' ORDER BY slot`).trim().split('\n').filter(Boolean).map((r) => { const [slot, item, qty] = r.split(':'); return { slot: Number(slot), item, qty: Number(qty) }; });
  const worn = (slot) => stored('equipment').find((s) => s.slot === SLOTS[slot])?.item;
  const until = async (fn, ms = 60_000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(500)) if (await fn()) return true; return false; };

  const walkable = new World(world);
  const beside = (t) => { const i = walkable.data.obj.findIndex((o) => o?.t === t), x = i % walkable.W, y = (i - x) / walkable.W; return { i, ...[[0, 1], [-1, 0], [1, 0], [0, -1]].map(([dx, dy]) => ({ x: x + dx, y: y + dy })).find((p) => walkable.passable(p.x, p.y)) }; };
  const furnace = beside('furnace');
  const foe = spawnMonsters(walkable).find((m) => (m.def?.key ?? m.kind ?? m.key) === 'mudling') ?? spawnMonsters(walkable)[0];
  console.log('foe', JSON.stringify(foe).slice(0, 120));
  const sizes = { phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }, computer: { viewport: { width: 1366, height: 820 }, deviceScaleFactor: 1 } };

  /* what the panel says, and what the server itself would add up from what it has stored */
  const panelTotals = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.eqstats div')].map((d) => [d.querySelector('span').textContent, Number(d.querySelector('b').textContent.replace(/[+,]/g, ''))])));
  const serverTotals = () => {
    const self = { gp: { itemOpen: () => true, data: new Map([[1, { inv: { equipment: stored('equipment').map((s) => ({ item: s.item, qty: 1 })) } }]]) }, game: GD };
    const b = (stat) => Combat.prototype.bonus.call(self, 1, stat);
    return { 'Melee accuracy': b('accuracy'), Strength: b('strength'), 'Ranged accuracy': b('rangedAccuracy'), 'Ranged strength': b('rangedStrength'), 'Magic accuracy': b('magicAccuracy'), 'Magic damage': b('magicDamage'), Defence: b('defence'), 'Magic defence': b('magicDefence') };
  };
  const tab = async (t) => { await page.click(`#tabs [data-t=${t}]`); await sleep(900); };
  const tap = async (key) => { await tab('pack'); const i = await page.evaluate((k) => globalThis.HOLLOWMERE_DEBUG.slot(k), key); if (i < 0) throw new Error(`${key} is not in the pack`); const redraws = await page.evaluate(() => new Promise((done) => { let n = 0; const m = new MutationObserver(() => n++); m.observe(document.getElementById('panel'), { childList: true }); setTimeout(() => { m.disconnect(); done(n); }, 3000); })); if (redraws > 3) console.log(`  the pack redrew ${redraws} times in 3s`); await page.evaluate((i) => document.querySelector(`#panel [data-p="${i}"]`).click(), i); await sleep(2500); };
  const said = () => page.evaluate(() => document.getElementById('chat').textContent);
  const sameTotals = async (what) => { await tab('gear'); const a = await panelTotals(), b = Object.fromEntries(Object.entries(serverTotals()).map(([k, v]) => [k, Math.round(v * 10) / 10])); ok(JSON.stringify(a) === JSON.stringify(b), `${what}: panel totals match the server (${b['Melee accuracy']} accuracy, ${b.Strength} strength, ${b.Defence} defence)${JSON.stringify(a) === JSON.stringify(b) ? '' : ` panel ${JSON.stringify(a)} server ${JSON.stringify(b)}`}`); };
  const leave = async () => { await page.context().close(); await sleep(16_000); }; // the server writes the character away

  for (const [size, opts] of Object.entries(sizes).filter(([n]) => !process.env.E2E_ONLY || process.env.E2E_ONLY === n)) {
    console.log(`--- ${size}`);
    /* limited uses: the count shows, a part-used piece is not bought, a dull one is recharged at the furnace */
    skills(15_000_000);
    wearing({ ring: 'cobalt_thornback_ring~7' });
    pack(['black_steel_torc~0'], ['blacksteel_bar'], ['chisel'], ['black_steel_torc~40']);
    at(furnace.x, furnace.y);
    page = await open(opts);
    await sleep(3000);
    await tab('gear');
    ok(/7 left/.test(await page.evaluate(() => document.getElementById('panel').textContent)), 'the gear panel says how many uses are left');
    await wait(() => !document.querySelector('#panel img[src*="#ic-"]'), null, 240_000);
    await shot(`${size}_uses_gear`);
    await page.evaluate((i) => globalThis.HOLLOWMERE_DEBUG.use(i), furnace.i);
    await page.waitForSelector('#dlg.open [data-make=recharge_black_steel_torc]', { timeout: 60_000 });
    await shot(`${size}_recharge`);
    await page.click('#dlg [data-make=recharge_black_steel_torc]');
    ok(await until(() => stored('inventory').some((s) => s.item === 'black_steel_torc') && !stored('inventory').some((s) => s.item === 'blacksteel_bar')), 'recharged the dull torc for a bar, and the part-used one was left alone');
    ok(stored('inventory').some((s) => s.item === 'black_steel_torc~40'), 'the part-used torc still has 40');
    await leave();
    if (process.env.E2E_USES) continue;
    /* make, wear, remove */
    skills(15_000_000);
    wearing({});
    pack(['neck_mould'], ['ring_mould'], ['tongs'], ['tin_bar', 1], ['copper_ore', 2], ['tin_ore', 1], ['copper_ore', 1]);
    at(furnace.x, furnace.y);
    page = await open(opts);
    await sleep(3000);
    await page.evaluate((i) => globalThis.HOLLOWMERE_DEBUG.use(i), furnace.i);
    await page.waitForSelector('#dlg.open [data-make=cast_tin_cord_pendulum]', { timeout: 60_000 });
    await shot(`${size}_furnace`);
    await page.click('#dlg [data-make=cast_tin_cord_pendulum]');
    ok(await until(() => stored('inventory').some((s) => s.item === 'tin_cord_pendulum')), 'cast a necklace at the furnace');
    await page.click('#dlg [data-make=cast_copper_coin_band]');
    ok(await until(() => stored('inventory').some((s) => s.item === 'copper_coin_band')), 'cast a ring at the furnace');
    await page.click('#dlg [data-smelt]');
    ok(await until(() => stored('inventory').some((s) => /_bar$/.test(s.item))), `smelting with moulds in the pack makes a bar, not jewellery (${stored('inventory').map((s) => s.item).join(', ')})`);
    await tap('tin_cord_pendulum');
    await tap('copper_coin_band');
    ok(await until(() => worn('neck') === 'tin_cord_pendulum' && worn('ring') === 'copper_coin_band'), 'wore both');
    await sameTotals('necklace and ring');
    await page.click('#panel [data-u="8"]');
    ok(await until(() => !worn('neck')), 'took the necklace off');
    await page.click('#panel [data-u="9"]');
    ok(await until(() => !worn('ring') && stored('inventory').some((s) => s.item === 'copper_coin_band')), 'took the ring off, back in the pack');
    await sameTotals('both removed');
    await leave();

    /* refusals: a level, Renown, the second ring */
    skills(0);
    sql(`DELETE FROM character_deeds WHERE character_id = ${cid}`);
    wearing({});
    pack(['solari_signet'], ['ring_of_reckless_fury'], ['copper_coin_band'], ['iron_reclaim_band'], ['neck_mould'], ['tin_bar', 1]);
    at(furnace.x, furnace.y);
    page = await open(opts);
    await sleep(3000);
    await tap('solari_signet');
    ok(!worn('ring') && /You need Defence 75/.test(await said()), 'Defence 75 ring refused at level 1');
    await page.evaluate((i) => globalThis.HOLLOWMERE_DEBUG.use(i), furnace.i);
    await page.waitForSelector('#dlg.open [data-make=cast_tin_cord_pendulum]', { timeout: 60_000 });
    const shut = await page.locator('#dlg [data-make=cast_tin_cord_pendulum]').isDisabled();
    ok(shut && !stored('inventory').some((s) => s.item === 'tin_cord_pendulum'), 'casting is shut below Crafting 5');
    await leave();
    skills(15_000_000);
    pack(['ring_of_reckless_fury'], ['copper_coin_band'], ['iron_reclaim_band']);
    page = await open(opts);
    await sleep(3000);
    await tap('ring_of_reckless_fury');
    ok(!worn('ring') && /You need 120 Renown/.test(await said()), '120 Renown ring refused at 0 Renown');
    await tap('copper_coin_band');
    await tap('iron_reclaim_band');
    ok(worn('ring') === 'iron_reclaim_band' && !worn('utility'), 'below 150 Renown a second ring takes the first one\'s place');
    await tab('gear');
    ok(await page.locator('#panel .slot.locked').count() === 1, 'the second ring slot shows locked');
    await leave();
    for (const d of GD.deeds) sql(`INSERT INTO character_deeds (character_id, deed, done) VALUES (${cid}, '${d.id}', true) ON CONFLICT (character_id, deed) DO UPDATE SET done = true`);
    wearing({ ring: 'duellists_signet' });
    pack(['copper_coin_band'], ['red_oath_ring']);
    page = await open(opts);
    await sleep(3000);
    await tap('copper_coin_band');
    ok(worn('ring') === 'duellists_signet' && worn('utility') === 'copper_coin_band', 'at 150 Renown or more the second ring goes on the other hand');
    await tap('red_oath_ring');
    ok(worn('ring') === 'red_oath_ring' && worn('utility') === 'copper_coin_band', 'a second fighting ring replaces the first, never fills the second slot');
    await sameTotals('two rings');
    await leave();

    /* a full set, and a fight in it */
    wearing({ weapon: 'cobalt_longsword', head: 'cobalt_full_helm', body: 'cobalt_platebody', legs: 'cobalt_platelegs', hands: 'cobalt_gauntlets', feet: 'cobalt_greaves', offhand: 'coffinlid_shield', back: 'faction_sanctum_cloak', neck: 'voidalloy_sovereign_collar', ring: 'ring_of_reckless_fury', utility: 'copper_coin_band' });
    pack(['pike', 1]);
    at(furnace.x, furnace.y);
    page = await open(opts);
    await sleep(3000);
    await sameTotals('full set');
    await wait(() => !document.querySelector('#panel img[src*="#ic-"]'), null, 240_000);
    await shot(`${size}_full_set`);
    await leave();
    at(foe.x, foe.y + 1);
    const xp = () => Number(sql(`SELECT coalesce(sum(xp),0) FROM character_skills WHERE character_id = ${cid} AND skill IN ('attack','strength','defence')`).trim());
    const before = xp();
    page = await open(opts);
    await sleep(3000);
    await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.fightNearest());
    await sleep(6000);
    await shot(`${size}_fight`);
    await sleep(14_000);
    await page.context().close();
    ok(await until(() => xp() > before, 40_000), `fought in the full set: combat XP rose by ${xp() - before}`);
    await sleep(12_000);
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
