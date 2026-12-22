// Contact sheets of every item icon on the pack's own slot, and the screens that show them on a phone.
//   node e2e/icons.mjs <outDir> [sheets|screens|perf ...]      PORT=5291
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { loadGameData, METALS, HIDES, FABRICS, WOODS } from '@hollowmere/game-data';

const [out = '/tmp/icons/shots', ...only] = process.argv.slice(2);
const want = (n) => !only.length || only.includes(n);
const PORT = Number(process.env.PORT ?? 5291);
mkdirSync(out, { recursive: true });
const items = loadGameData().items;
const byLook = (family, piece, heavy) => Array.from({ length: 8 }, (_, t) => items.find((i) => i.look?.family === family && i.look.piece === piece && i.look.tier === t + 1 && !!i.look.heavy === heavy && !/wardenfire/.test(i.key))?.key ?? null);
const ARMOUR = ['head', 'body', 'legs', 'hands', 'feet', 'offhand', 'back'];
const armour = (family) => ARMOUR.flatMap((p) => [false, true].map((h) => [`${h ? 'heavy' : 'light'} ${p}`, byLook(family, p, h)]));
const row = (family, piece, label = piece) => [label, byLook(family, piece, false)];
const SHEETS = {
  metal_armour: armour('metal'),
  hide_armour: armour('hide'),
  fabric_armour: armour('fabric'),
  weapons: [...['dagger', 'shortsword', 'longsword', 'mace', 'battleaxe', 'twohander'].map((p) => row('metal', p)), ...['shortbow', 'longbow', 'crossbow'].map((p) => row('wood', p))],
  staves: ['staff', 'staff_fire', 'staff_water', 'staff_air', 'staff_earth'].map((p) => row('wood', p)),
  materials: [row('wood', 'logs'), row('wood', 'shafts'), row('metal', 'bar'), row('metal', 'arrowheads'), row('metal', 'arrows'), row('metal', 'bolts'), row('hide', 'material', 'hide'), row('fabric', 'material', 'cloth'), row('fabric', 'thread'),
    row('metal', 'axe'), row('metal', 'pickaxe'), row('metal', 'harpoon')],
};
const listed = new Set(Object.values(SHEETS).flatMap((rows) => rows.flatMap((r) => r[1])));
const rest = items.map((i) => i.key).filter((k) => !listed.has(k));
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
SHEETS.other = chunk(rest, 8).map((r) => ['', r]);
// the offline game's older kit is defined in the client, not in the game data
SHEETS.offline = [['', ['pine', 'ash', 'rust_ore', 'grey_ore', 'dusk_ore', 'rust_bar', 'grey_bar', 'dusk_bar']], ['', ['burnt_fish', 'burnt', 'pelt', 'letter', 'hearthstone', 'ember', 'gem', 'ember_shield']], ['', ['worn_hatchet', 'worn_pick', 'dusk_hatchet', 'dusk_pick', 'tinderbox', 'net', 'rod', 'hammer']], ['', ['ember_blade', 'rust_sword', 'grey_dagger', 'dusk_axe', 'rust_mace', 'grey_spear', 'dusk_helm', 'rust_plate']], ['', ['grey_shield', 'dusk_shield', 'coins', null, null, null, null, null]]];

const web = spawn('pnpm', ['exec', 'vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-web.pid); } catch {} };
let failed = false, browser;
async function open(viewport, dpr) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: dpr, ignoreHTTPSErrors: true });
  page.setDefaultTimeout(240_000);
  page.on('pageerror', (e) => { failed = true; console.error('PAGE ERROR', e.message, (e.stack ?? '').split('\n')[1]); });
  page.on('console', (m) => { if (m.type() === 'error' || m.text().startsWith('icon ')) console.log(m.text()); });
  await page.addInitScript(() => { localStorage.setItem('hm_quality', 'medium'); window.requestAnimationFrame = () => 0; });
  await page.goto(`http://localhost:${PORT}/play.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => globalThis.HM_SHOT && document.getElementById('login') && !document.getElementById('load'), null, { polling: 100 });
  await page.waitForTimeout(800);
  await page.addStyleTag({ content: '#login,#intro,#load{display:none!important}#dlg.open{display:flex!important}' });
  return page;
}
const idle = (page) => page.waitForFunction(() => !globalThis.HM_SHOT.iconsBusy?.(), null, { polling: 100 });
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/play.html`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 200)); }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--ignore-gpu-blocklist'] });
  if (want('sheets')) {
    for (const dpr of [1, 3]) {
      const page = await open({ width: 560, height: 800 }, dpr);
      for (const [name, rows] of Object.entries(SHEETS)) {
        if (process.env.SHEET && !process.env.SHEET.split(',').includes(name)) continue;
        await page.evaluate((keys) => keys.forEach((k) => k && globalThis.HM_SHOT.icon(k)), rows.flatMap((r) => r[1]));
        await idle(page);
        await page.evaluate(([rows]) => {
          document.getElementById('sheet_t')?.remove();
          const d = document.createElement('div');
          d.id = 'sheet_t';
          d.style.cssText = 'position:absolute;left:0;top:0;z-index:999999;background:#2a1b10;padding:6px;font:600 9px Manrope;color:#f1e6cc';
          d.innerHTML = rows.map(([label, keys]) => `<div style="display:flex;gap:5px;margin-bottom:5px;align-items:center">${label ? `<div style="width:56px">${label}</div>` : ''}${keys.map((k) => (k ? `<div class="slot" style="width:51px;height:51px;flex:none"><img src="${globalThis.HM_SHOT.icon(k)}" alt=""></div>` : '<div style="width:51px"></div>')).join('')}</div>`).join('');
          document.body.appendChild(d);
          document.body.style.overflow = 'visible';
        }, [rows]);
        await page.waitForTimeout(200);
        await page.locator('#sheet_t').screenshot({ path: `${out}/${name}_${dpr}x.png` });
        console.log(name, `${dpr}x`, JSON.stringify(await page.evaluate(() => globalThis.HM_SHOT.iconStats?.())));
      }
      await page.close();
    }
  }
  if (want('screens')) {
    const page = await open({ width: 412, height: 780 }, 3);
    const m = METALS[4].k, h = HIDES[2].k, f = FABRICS[3].k, w = WOODS[2].k;
    const pack = [`${m}_longsword`, `${m}_full_helm`, `${m}_platebody`, `${m}_platelegs`, `${m}_heavy_gauntlets`, `${m}_sabatons`, `${m}_kite_shield`,
      `${w}_longbow`, `${h}_coif`, `${h}_ranger_body`, `${h}_chaps`, `${h}_vambraces`, `${h}_boots`, `${h}_quiver`,
      `${w}_staff_fire`, `${f}_wizard_hat`, `${f}_robe_top`, `${f}_robe_bottoms`, `${f}_spellbook`, `${m}_arrows`, `${w}_logs`,
      'coins', `${METALS[0].k}_ore`, `${METALS[2].k}_bar`, 'pike', 'fire_orb', `${h}_hide`, `${m}_pickaxe`];
    const bank = items.map((i) => i.key).filter((_, i) => i % 3 === 0).slice(0, 140);
    await page.evaluate(([p, b]) => { globalThis.HM_SHOT.stock(p, b); globalThis.HM_SHOT.tab('pack'); }, [pack, bank]);
    const shot = async (n) => { await idle(page); await page.waitForTimeout(300); await page.screenshot({ path: `${out}/${n}.png` }); console.log(n); };
    await shot('phone_pack');
    await page.evaluate(([m]) => { globalThis.HM_SHOT.wear([`${m}_longsword`, `${m}_full_helm`, `${m}_platebody`, `${m}_platelegs`, `${m}_heavy_gauntlets`, `${m}_sabatons`, `${m}_kite_shield`, `${m}_heavy_cloak`]); globalThis.HM_SHOT.tab('gear'); }, [m]);
    await shot('phone_equipment');
    await page.evaluate(() => globalThis.HM_SHOT.openBank());
    await shot('phone_bank');
    await page.evaluate(() => globalThis.HM_SHOT.openShop());
    await shot('phone_shop');
    await page.close();
  }
  if (only.includes('lost')) { // a lost WebGL context must leave the flat icons, and pictures must come back
    const page = await open({ width: 412, height: 780 }, 1);
    const r = await page.evaluate(async () => {
      const h = globalThis.HM_SHOT, wait = (ms) => new Promise((f) => setTimeout(f, ms));
      const ext = (document.getElementById('cv').getContext('webgl2') ?? document.getElementById('cv').getContext('webgl')).getExtension('WEBGL_lose_context');
      const show = (k) => { const i = document.createElement('img'); i.src = h.icon(k); document.body.appendChild(i); return i; };
      const before = show('coins');
      while (h.iconsBusy()) await wait(50);
      ext.loseContext();
      await wait(200);
      const during = show('hammer');
      await wait(800);
      const out = { before: before.src.slice(0, 5), during: during.getAttribute('src').slice(0, 10) };
      ext.restoreContext();
      for (let i = 0; i < 100 && h.iconsBusy(); i++) await wait(50);
      return { ...out, after: during.src.slice(0, 5), made: h.iconStats().made, failed: h.iconStats().failed };
    });
    console.log('LOST', JSON.stringify(r));
    await page.close();
  }
  if (want('perf')) {
    const page = await open({ width: 412, height: 780 }, 3);
    const r = await page.evaluate(async (all) => {
      const h = globalThis.HM_SHOT;
      h.stock([], all);
      let worst = 0, last = performance.now(), run = true;
      const tick = () => { const now = performance.now(); worst = Math.max(worst, now - last); last = now; if (run) setTimeout(tick, 0); };
      const base = async () => { worst = 0; last = performance.now(); run = true; tick(); await new Promise((f) => setTimeout(f, 1500)); run = false; return worst; };
      const quiet = await base();
      await new Promise((f) => setTimeout(f, 50));
      worst = 0; last = performance.now(); run = true; tick();
      const t0 = performance.now();
      h.openBank();
      const open = performance.now() - t0;
      // the gap that ends here is the bank itself being laid out; what follows is pictures arriving
      await new Promise((f) => setTimeout(f, 400));
      const first = worst;
      worst = 0;
      while (h.iconsBusy?.()) await new Promise((f) => setTimeout(f, 50));
      run = false;
      const whileDrawingMs = +worst.toFixed(1);
      worst = Math.max(first, worst);
      return { whileDrawingMs, items: all.length, quietGapMs: +quiet.toFixed(1), openCallMs: +open.toFixed(1), longestGapMs: +worst.toFixed(1), allReadyMs: Math.round(performance.now() - t0), ...h.iconStats?.() };
    }, items.map((i) => i.key));
    console.log('PERF', JSON.stringify(r));
    await page.close();
  }
} catch (e) { failed = true; console.error('FAILED', e.message); } finally { await browser?.close(); stop(); }
process.exit(failed ? 1 : 0);
