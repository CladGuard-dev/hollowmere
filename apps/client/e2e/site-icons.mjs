// The item pictures on the New player guide, photographed from the game's own icon models (src/icons.js).
//   node e2e/site-icons.mjs      writes public/site/items/<key>.webp for the items the guide shows; PORT=5411
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { guideBlocks } from '../scripts/site-data.mjs';

const PORT = Number(process.env.PORT ?? 5411);
const out = new URL('../public/site/items/', import.meta.url);
const { icons } = guideBlocks();
const web = spawn('pnpm', ['exec', 'vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
let browser;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/play.html`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 200)); }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 560, height: 700 }, ignoreHTTPSErrors: true });
  page.setDefaultTimeout(240_000);
  page.on('pageerror', (e) => console.error('PAGE ERROR', e.message));
  await page.addInitScript(() => { localStorage.setItem('hm_quality', 'low'); window.requestAnimationFrame = () => 0; });
  await page.goto(`http://localhost:${PORT}/play.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => globalThis.HM_SHOT && !document.getElementById('load'), null, { polling: 100 });
  await page.evaluate((keys) => keys.forEach((k) => globalThis.HM_SHOT.icon(k)), icons);
  await page.waitForFunction(() => !globalThis.HM_SHOT.iconsBusy?.(), null, { polling: 100 });
  const pictures = await page.evaluate(async (keys) => Promise.all(keys.map(async (k) => {
    const img = new Image();
    img.src = globalThis.HM_SHOT.icon(k);
    await img.decode();
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    c.getContext('2d').drawImage(img, 0, 0, 96, 96);
    return [k, c.toDataURL('image/webp', 0.86), img.src.startsWith('blob:')];
  })), icons);
  mkdirSync(out, { recursive: true });
  for (const f of readdirSync(out)) rmSync(new URL(f, out));
  for (const [k, url, drawn] of pictures) {
    if (!drawn) console.warn('flat drawing, no model:', k);
    writeFileSync(new URL(`${k}.webp`, out), Buffer.from(url.split(',')[1], 'base64'));
  }
  console.log(`site-icons: ${pictures.length} pictures`);
} finally {
  await browser?.close();
  try { process.kill(-web.pid); } catch {}
}
