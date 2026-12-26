// One sheet of every necklace and ring icon, for looking at.   node e2e/jewel-sheet.mjs <out.png>
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
import { JEWELS } from '@hollowmere/game-data';

const out = process.argv[2] ?? '/tmp/jewel-sheet.png', only = process.argv[3];
const PORT = Number(process.env.PORT ?? 5293);
const web = spawn('pnpm', ['exec', 'vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
let browser;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/play.html`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 200)); }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 640, height: 900 }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => console.error('PAGE ERROR', e.message));
  page.on('console', (m) => { if (m.text().startsWith('icon ')) console.log(m.text()); });
  await page.addInitScript(() => { localStorage.setItem('hm_quality', 'medium'); window.requestAnimationFrame = () => 0; });
  await page.goto(`http://localhost:${PORT}/play.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => globalThis.HM_SHOT && document.getElementById('login') && !document.getElementById('load'), null, { polling: 100, timeout: 240000 });
  const groups = [['Necklaces', 'neck'], ['Rings', 'ring']].filter(([, s]) => !only || s === only).map(([t, s]) => { const all = JEWELS.filter((j) => j.slot === s); return [`${t} (${all.length})`, all.map((j) => [j.key, j.name, !!j.john])]; });
  const keys = groups.flatMap(([, l]) => l.map((j) => j[0]));
  await page.evaluate((k) => k.forEach((x) => globalThis.HM_SHOT.icon(x)), keys);
  await page.waitForFunction(() => !globalThis.HM_SHOT.iconsBusy(), null, { polling: 100, timeout: 240000 });
  await page.evaluate((groups) => {
    const d = document.createElement('div');
    d.id = 'sheet_t';
    d.style.cssText = 'position:absolute;left:0;top:0;width:640px;z-index:999999;background:#1d140e;padding:10px;font:600 10px Manrope,sans-serif;color:#f1e6cc;box-sizing:border-box';
    d.innerHTML = '<style>#login,#intro,#load{display:none!important}</style>' + groups.map(([title, list]) => `<div style="font-size:16px;color:#e8c56a;margin:8px 0">${title} <span style="font-size:10px;color:#b8a98c">gold names are from your picture</span></div><div style="display:grid;grid-template-columns:repeat(6,1fr);gap:8px;text-align:center">${list.map(([k, n, john]) => `<div><div class="slot" style="width:80px;height:80px;margin:0 auto 3px"><img style="width:100%;height:100%" src="${globalThis.HM_SHOT.icon(k)}"></div><span style="color:${john ? '#e8c56a' : '#f1e6cc'}">${n}</span></div>`).join('')}</div>`).join('');
    document.body.appendChild(d);
    document.body.style.overflow = 'visible';
  }, groups);
  await page.waitForTimeout(400);
  await page.locator('#sheet_t').screenshot({ path: out });
} finally { await browser?.close(); try { process.kill(-web.pid); } catch {} }
