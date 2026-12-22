// Model budgets, checked in the real client: draw calls per figure and creature, and no geometry growth when
// creatures and figures come and go.   node e2e/models.mjs        PORT=5205
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
import { KINDS, NPCS, GEARED } from './studio.mjs';

const PORT = Number(process.env.PORT ?? 5199);
const web = spawn('pnpm', ['exec', 'vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-web.pid); } catch {} };
let failed = false;
const check = (ok, text) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) failed = true; };
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/play.html`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 200)); }
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 320, height: 320 }, ignoreHTTPSErrors: true });
  page.setDefaultTimeout(240_000);
  page.on('pageerror', (e) => { failed = true; console.error('PAGE ERROR', e.message); });
  await page.addInitScript(() => { localStorage.setItem('hm_quality', 'low'); window.requestAnimationFrame = () => 0; });
  await page.goto(`http://localhost:${PORT}/play.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => globalThis.HM_SHOT && document.getElementById('login'));
  const r = await page.evaluate(([kinds, npcs, geared]) => {
    const h = globalThis.HM_SHOT;
    h.frame(performance.now());
    const meshes = (it) => h.meshes(it);
    const out = { mons: kinds.map((mon) => [mon, meshes({ mon })]), bare: npcs.map((npc) => [npc, meshes({ npc })]), geared: geared.map((eq, i) => [`set ${i}`, meshes({ eq })]) };
    out.churn = h.churn(kinds, geared);
    return out;
  }, [KINDS, NPCS, GEARED]);
  for (const [name, n] of r.mons) check(n <= 10, `creature ${name}: ${n} draw calls (budget 10)`);
  for (const [name, n] of r.bare) check(n <= 12, `townsfolk ${name}: ${n} draw calls (budget 12)`);
  for (const [name, n] of r.geared) check(n <= 12, `player in ${name}: ${n} draw calls with weapon and cape (budget 12)`);
  check(r.churn.after <= r.churn.before, `100 creatures and 100 outfits made and removed: geometries ${r.churn.before} -> ${r.churn.after}`);
  await browser.close();
} catch (e) { failed = true; console.error('FAILED', e.message); } finally { stop(); }
process.exit(failed ? 1 : 0);
