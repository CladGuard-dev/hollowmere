// The toolbelt, quick bar, loadouts and loot filter in a real browser against a real local server, with
// pictures at phone and desktop sizes. Needs PostgreSQL (and psql) and Redis; run after `pnpm build`. It uses
// the Vite development server, which keeps the HM_SHOT hooks.
// Use a database that may be written to freely: DATABASE_URL, REDIS_URL, CHROME_PATH, SHOTS.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8197), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4197), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2597);
const OUT = process.env.SHOTS ?? '/tmp/toolbelt/shots';
mkdirSync(OUT, { recursive: true });
const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const env = { ...process.env, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: randomBytes(32).toString('hex'), SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'ignore' });
const server = spawn('node', ['../server/dist/main.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
const web = spawn('pnpm', ['exec', 'vite', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
const cleanup = () => { server.kill(); try { process.kill(-web.pid); } catch {} smtp.close(); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cleanup(); process.exit(1); });
const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-tAc', q]).toString().trim();
const token = async (to) => { const mail = () => inbox.filter((m) => m.to === to).at(-1); for (let i = 0; i < 100 && !mail(); i++) await sleep(200); const b = mail().body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))); return b.match(/token=([A-Za-z0-9_-]{20,})/)[1]; };

let failed = false, browser;
const ok = (t) => console.log(`✓ ${t}`);
const check = (cond, t) => { if (cond) ok(t); else { failed = true; console.log(`✗ ${t}`); } };
try {
  for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok) break; } catch {} await sleep(200); }
  const id = Date.now().toString(36).slice(-5);
  const user = { name: `Belt${id}`, email: `belt${id}@example.com`, password: `local-test-${randomBytes(9).toString('hex')}` };
  const r = await api('/auth/register', { email: user.email, password: user.password, displayName: user.name, over13: true, mode: 'wayfarer' });
  if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
  await api('/auth/verify-email', { token: await token(user.email) });
  // these play as characters from before the starter courtyard, in the village
  execFileSync('psql', [process.env.DATABASE_URL, '-qtAc', "DELETE FROM character_deeds WHERE deed = 'E00'"]);
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addInitScript(() => { try { localStorage.setItem('hm_quality', 'low'); localStorage.setItem('hm_mute', '1'); } catch {} });
  let page;
  const open = async (size) => {
    page = await context.newPage();
    await page.setViewportSize(size);
    page.setDefaultTimeout(120_000);
    page.setDefaultNavigationTimeout(300_000);
    page.on('pageerror', (e) => { console.log('page error:', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); failed = true; });
    await page.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG);
    if (!(await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.online()))) {
      await sleep(3000);
      if (!(await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.online()))) {
        await page.fill('#le', user.email);
        await page.fill('#lp', user.password);
        await page.click('#do-login');
      }
    }
    await page.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.online() && !document.getElementById('load'));
    await sleep(2500);
    // a new character is asked for a look, and may be told the opening story
    for (let i = 0; i < 6; i++) {
      await page.evaluate(() => { document.querySelector('#intro button:last-of-type')?.click(); if (document.getElementById('dlg').classList.contains('open')) document.querySelector('#box [data-close]')?.click(); });
      await sleep(500);
    }
  };
  const shot = async (name) => { await sleep(900); await page.screenshot({ path: `${OUT}/${name}.png` }); };
  const close = () => page.evaluate(() => { if (document.getElementById('dlg').classList.contains('open')) document.querySelector('#box [data-close]').click(); });

  await open({ width: 1280, height: 720 });
  // stand beside a bank and an anvil, with things to make and to wear
  const spot = await page.evaluate(() => {
    const { W, H, obj, start } = globalThis.HM_SHOT;
    const all = (t) => { const out = []; for (let i = 0; i < W * H; i++) { const o = obj[i]; if (o && (o.t === t || (t === 'bank' && (o.t === 'chest' || o.t === 'pavilion' || (o.t === 'npc' && o.k === 'banker'))))) out.push([i % W, (i / W) | 0]); } return out; };
    const d = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
    // the anvil nearest the home village, and the bank nearest that anvil
    const near = (list, p) => list.sort((a, b) => d(a, p) - d(b, p))[0];
    const anvil = near(all('anvil'), [start.x, start.y]), bank = near(all('bank'), anvil);
    const beside = ([x, y]) => [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1]].map(([i, j]) => [x + i, y + j]).find(([a, b]) => !obj[b * W + a]);
    return { at: beside(anvil), bankTile: bank[1] * W + bank[0] };
  });
  console.log('standing at', spot.at);
  await page.close();
  await sleep(2500);
  const cid = sql(`select id from characters where name='${user.name}'`);
  sql(`update characters set x=${spot.at[0]}, y=${spot.at[1]} where id=${cid}`);
  sql(`delete from item_slots where character_id=${cid}`);
  const put = (container, list) => list.forEach(([item, qty], i) => sql(`insert into item_slots(character_id,container,slot,item_key,qty) values (${cid},'${container}',${i},'${item}',${qty})`));
  put('inventory', [['tin_axe', 1], ['tin_pickaxe', 1], ['ash_logs', 1], ['ash_logs', 1], ['tin_bar', 1], ['tin_bar', 1], ['rough_gem', 1], ['leather_hide', 1], ['linen_cloth', 1], ['coins', 900]]);
  put('bank', [['tin_shortsword', 1], ['iron_bar', 6], ['oak_logs', 8], ['ash_logs', 20], ['minnow', 30], ['void_shard', 4], ['coins', 5000]]);
  sql(`insert into item_slots(character_id,container,slot,item_key,qty) values (${cid},'equipment',0,'tin_axe',1)`);

  await open({ width: 1280, height: 720 });
  await page.waitForFunction(() => !document.getElementById('quickbar').hidden);
  check(true, 'the quick bar is on by default on a wide screen');
  check(await page.locator('#quickbar button[data-belt]:not([data-belt=""])').count() === 8, 'it has eight tools');
  await shot('1280-bar');
  await page.keyboard.press('h');
  check(await page.evaluate(() => document.getElementById('quickbar').hidden), 'H hides it');
  await shot('1280-bar-hidden');
  await page.keyboard.press('h');
  await page.keyboard.press('3'); // fletching knife
  await page.waitForFunction(() => document.querySelector('#box h2')?.textContent.match(/Fletching|Crafting/));
  ok('key 3 opens fletching with the logs in the pack');
  await close();
  await page.keyboard.press('1');
  await page.waitForFunction(() => document.querySelector('#box h2')?.textContent === 'Anvil');
  ok('key 1 by the anvil opens forging');
  await page.click('[data-stab="tools"]');
  await shot('1280-anvil-tools');
  check(await page.locator('#box [data-make^="make_"]').count() === 7, 'the anvil Tools tab lists the seven spare tools');
  await close();

  /** Anything in the open dialog that spills sideways or is too small to tap, and what the bar covers. */
  const audit = () => page.evaluate(() => {
    const box = document.getElementById('box'), open = document.getElementById('dlg').classList.contains('open'), out = [];
    if (open) {
      if (box.scrollWidth > box.clientWidth + 1) out.push(`box spills ${box.scrollWidth - box.clientWidth}px`);
      for (const el of box.querySelectorAll('.in button:not(.slot), .in .bt-check, .in input[type=text]')) { const r = el.getBoundingClientRect(); if (r.height && r.height < 43.5) out.push(`short ${el.id || el.textContent.trim().slice(0, 20)} ${Math.round(r.height)}`); }
      return out;
    }
    const bar = document.getElementById('quickbar');
    if (bar.hidden) return out;
    const a = bar.getBoundingClientRect(), v = document.getElementById('view').getBoundingClientRect();
    if (a.left < v.left - 1 || a.right > v.right + 1) out.push(`bar wider than the view: ${a.left}..${a.right} in ${v.left}..${v.right}`);
    for (const sel of ['#chat', '#mini', '#orbs', '#track', '#hint', '#side', '#dwbadge']) {
      const el = document.querySelector(sel); if (!el) continue;
      const b = el.getBoundingClientRect(); if (!b.width || !b.height) continue;
      const x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (x > 1 && y > 1) out.push(`bar covers ${sel} by ${Math.round(x)}x${Math.round(y)}`);
    }
    const s = bar.querySelector('button').getBoundingClientRect();
    if (s.width < 43.5 || s.height < 43.5) out.push(`bar button ${s.width}x${s.height}`);
    return out;
  });
  const clean = async (what) => { const found = await audit(); check(!found.length, `${what}${found.length ? `: ${found.join('; ')}` : ''}`); };

  // drops in the open, beside the anvil: rare ones lit and named, a cheap one hidden
  const sizes = { 360: { width: 360, height: 640 }, 412: { width: 412, height: 915 }, 1280: { width: 1280, height: 720 } };
  const DROPS = [['voidalloy_longsword', 2, 1], ['void_shard', -2, 1], ['tin_bar', 1, 2], ['ash_logs', -1, 2], ['minnow', 0, 3]];
  await page.click('#tabs [data-t=menu]'); await page.click('#oloot'); await page.check('#lf-low');
  await page.fill('#lf-name', 'Ash logs'); await page.click('[data-add=hide]');
  await page.evaluate(() => { document.querySelector('#box [data-close]').click(); });
  await page.click('#tabs [data-t=pack]');
  for (const [w, size] of Object.entries(sizes)) {
    await page.setViewportSize(size);
    await page.evaluate((d) => globalThis.HM_SHOT.drops(d), DROPS);
    await shot(`${w}-drops`);
  }
  check(await page.evaluate(() => document.getElementById('chatlog').textContent.includes('A rare find lies on the ground')), 'a rare find is announced');
  await page.evaluate(() => globalThis.HM_SHOT.drops([]));
  await page.setViewportSize(sizes[1280]);

  // loadouts: two saved through the real buttons, then a swap
  const bankOpen = async () => { await page.evaluate((t) => globalThis.HOLLOWMERE_NET.interact(t), spot.bankTile); await page.waitForSelector('#bload'); };
  await bankOpen();
  await page.click('#bload');
  await page.waitForSelector('#bt-save');
  await page.click('#bt-save');
  await page.waitForSelector('[data-swap="0"]');
  await page.click('#bt-manage'); await page.click('[data-rename="0"]'); await page.fill('#bt-name', 'Gathering kit'); await page.click('[data-named="0"]');
  await page.waitForFunction(() => document.querySelector('#box .bt-row .nm').textContent === 'Gathering kit');
  await page.click('#bt-manage');
  ok('a loadout is saved and renamed');
  await page.evaluate(() => { globalThis.HOLLOWMERE_NET.bank('deposit_all'); });
  await sleep(1500);
  await page.click('#bt-save');
  await page.waitForSelector('[data-swap="1"]');
  await page.click('[data-swap="0"]');
  await page.waitForSelector('.bt-row.on');
  await page.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.inv().includes('tin_axex1'));
  ok('one tap swaps back to the first loadout');

  for (const [w, size] of Object.entries(sizes)) {
    await page.setViewportSize(size);
    await close();
    await page.evaluate(() => { document.getElementById('chatlog').scrollTop = 1e9; });
    const wantBar = w === '1280';
    if (w !== '1280') check(await page.evaluate(() => !document.getElementById('quickbar').hidden) , `${w}: (bar state follows the saved choice)`);
    await page.evaluate(() => { if (document.getElementById('quickbar').hidden) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', bubbles: true })); });
    await clean(`${w}: the bar covers nothing`);
    await shot(`${w}-bar`);
    await page.keyboard.press('h'); await shot(`${w}-bar-hidden`); await page.keyboard.press('h');
    await page.click('#tabs [data-t=pack]');
    await page.click('#opbelt');
    await page.waitForSelector('.bt-card');
    await clean(`${w}: toolbelt panel`);
    await shot(`${w}-belt`);
    await page.evaluate(() => { const b = document.getElementById('box'); b.scrollTop = 1e6; });
    await shot(`${w}-belt-end`);
    await close();
    await bankOpen();
    await shot(`${w}-bank`);
    await page.click('#bload');
    await page.waitForSelector('[data-swap="0"]');
    await clean(`${w}: loadouts`);
    await shot(`${w}-loadouts`);
    await page.click('#bt-manage');
    await clean(`${w}: loadouts, managing`);
    await shot(`${w}-loadouts-manage`);
    await page.click('#bt-manage');
    await close();
    await page.click('#tabs [data-t=menu]');
    await shot(`${w}-settings`);
    await page.click('#oloot');
    await page.waitForSelector('#lf-name');
    if (w === '1280') {
      await page.fill('#lf-name', 'Void shard'); await page.click('[data-add=show]');
    }
    await clean(`${w}: loot filter`);
    await shot(`${w}-loot`);
    await page.evaluate(() => { document.getElementById('box').scrollTop = 1e6; });
    await shot(`${w}-loot-end`);
    await close();
  }

  // the choice and the filter come back with the character
  await page.setViewportSize(sizes[360]);
  await page.keyboard.press('h');
  await sleep(1500);
  await page.close();
  await sleep(1500);
  await open(sizes[1280]);
  check(await page.evaluate(() => document.getElementById('quickbar').hidden), 'a hidden bar stays hidden after logging in again');
  await page.click('#tabs [data-t=menu]'); await page.click('#oloot');
  check(await page.inputValue('#lf-min') === '10' && await page.isChecked('#lf-low'), 'the loot filter is kept with the character');
  check(sql(`select count(*) from character_presets where character_id=${cid}`) === '2', 'two loadouts are stored');

  // a phone that has never chosen
  const fresh = await browser.newContext({ viewport: sizes[360], hasTouch: true, isMobile: true });
  const offline = await fresh.newPage();
  offline.setDefaultTimeout(300_000);
  offline.on('pageerror', (e) => { console.log('page error (offline):', e.message); failed = true; });
  await offline.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' });
  await offline.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG && !document.getElementById('load'));
  check(await offline.evaluate(() => document.getElementById('quickbar').hidden), 'the bar is off by default on a small phone');
} catch (e) {
  failed = true;
  console.log('FAILED:', e.message);
  for (const p of browser?.contexts()[0]?.pages() ?? []) console.log('chat:', await p.evaluate(() => document.getElementById('chatlog').textContent.slice(-300)).catch(() => ''));
} finally {
  await browser?.close();
  cleanup();
}
process.exit(failed ? 1 : 0);
