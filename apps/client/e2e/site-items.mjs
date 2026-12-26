// The website's item pictures: every tradeable item, photographed from the game's own icon models and saved
// as a small webp under public/site/items. Run again when an item is added or redrawn.
//   node e2e/site-items.mjs      PORT=5421; ONLY_NEW=1 adds only the items that have no picture yet
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { loadGameData } from '@hollowmere/game-data';

const PORT = Number(process.env.PORT ?? 5421), OUT = new URL('../public/site/items/', import.meta.url);
const SIZE = 64;
const fresh = (k) => !existsSync(new URL(`${k}.webp`, OUT));
const keys = loadGameData().items.filter((i) => i.key !== 'coins' && i.tradeable !== false && i.value > 0).map((i) => i.key).filter((k) => !process.env.ONLY_NEW || fresh(k));
const web = spawn(new URL('../node_modules/.bin/vite', import.meta.url).pathname, ['--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
let browser, failed = false;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/play.html`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 200)); }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 412, height: 780 } });
  page.setDefaultTimeout(600_000);
  page.on('pageerror', (e) => { failed = true; console.error('PAGE ERROR', e.message); });
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  await page.goto(`http://localhost:${PORT}/play.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => globalThis.HM_SHOT && !document.getElementById('load'), null, { polling: 100 });
  await page.evaluate((all) => all.forEach((k) => globalThis.HM_SHOT.icon(k)), keys);
  await page.waitForFunction(() => !globalThis.HM_SHOT.iconsBusy(), null, { polling: 200 });
  const made = await page.evaluate(async ([all, size]) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    const out = [];
    for (const k of all) {
      const src = globalThis.HM_SHOT.icon(k);
      if (!src.startsWith('blob:')) continue; // only real pictures, never the flat stand-in
      const img = new Image();
      img.src = src;
      await img.decode();
      g.clearRect(0, 0, size, size);
      g.drawImage(img, 0, 0, size, size);
      out.push([k, c.toDataURL('image/webp', 0.8).split(',')[1]]);
    }
    return out;
  }, [keys, SIZE]);
  if (!process.env.ONLY_NEW) rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  let bytes = 0;
  for (const [k, data] of made) { const b = Buffer.from(data, 'base64'); bytes += b.length; writeFileSync(new URL(`${k}.webp`, OUT), b); }
  console.log(`${made.length} of ${keys.length} pictures, ${bytes} bytes`);
  if (made.length !== keys.length) { failed = true; console.error('missing', keys.filter((k) => !made.some((m) => m[0] === k)).join(' ')); }
} catch (e) { failed = true; console.error('FAILED', e.message); } finally { await browser?.close(); web.kill(); }
process.exit(failed ? 1 : 0);
