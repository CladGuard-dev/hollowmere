// Screenshot rig: loads the real client offline in Chrome (software GL is fine), freezes the
// render loop, and renders only the frames asked for.
//   node e2e/shots.mjs <outDir> [sceneName ...]      PORT=5199  QUALITY=low|medium|high  SIZE=phone|desktop  UI=1 (keep the interface on screen)
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const [out = '/tmp/shots', ...only] = process.argv.slice(2);
const PORT = Number(process.env.PORT ?? 5199), QUALITY = process.env.QUALITY ?? 'medium';
const viewport = process.env.SIZE === 'desktop' ? { width: 1280, height: 720 } : process.env.SIZE === 'phone' ? { width: 412, height: 780 } : { width: 640, height: 640 };
mkdirSync(out, { recursive: true });
// `at` runs in the page with HM_SHOT as its argument and returns {x, y}.
const S = (name) => `(h)=>{const s=h.settlements.find(q=>q.name===${JSON.stringify(name)});return{x:s.x,y:s.y+4}}`;
const nearObj = (t, k) => `(h)=>{const s=h.start;let b=null,d=1e9;for(let i=0;i<h.obj.length;i++){const o=h.obj[i];if(!o||o.t!==${JSON.stringify(t)}||(${JSON.stringify(k ?? null)}&&o.k!==${JSON.stringify(k ?? null)}))continue;const x=i%h.W,y=(i/h.W)|0,q=Math.hypot(x-s.x,y-s.y);if(q<d){d=q;b={x,y:y+3}}}return b||s}`;
// an open patch of grass, away from houses and trees, for judging models
const OPEN = `(h)=>{const s=h.start;for(let r=14;r<200;r++)for(let a=0;a<40;a++){const x=Math.round(s.x+Math.cos(a/40*6.283)*r),y=Math.round(s.y+Math.sin(a/40*6.283)*r);let ok=1;for(let j=-5;j<=4&&ok;j++)for(let i=-5;i<=5;i++){const k=(y+j)*h.W+x+i,t=h.tiles[k];if(h.obj[k]||(t!==0&&t!==8&&t!==2)){ok=0;break}}if(ok)return{x,y}}return s}`;
import { studioScenes } from './studio.mjs';
const MONS1 = ['mudling', 'sheep', 'boar', 'thornwolf', 'duskbear', 'weavespider'], MONS2 = ['basilisk', 'rune_moth', 'wyvern', 'wraith', 'gloomdrake', 'void_beast'];
// The studio: models alone on a bare floor, for judging shape, gear and draw calls.
const st = (studio) => ({ at: OPEN, hour: 12, yaw: 0, pitch: 0.35, dist: 8, studio });
const STUDIO = Object.fromEntries(Object.entries(studioScenes()).map(([k, v]) => [k, st(v)]));
export const SCENES = {
  village: { at: S('Hollowmere'), hour: 11, yaw: 0.55, pitch: 0.6, dist: 14 },
  close: { at: S('Hollowmere'), hour: 15, yaw: 0.2, pitch: 0.35, dist: 5 },
  dusk: { at: S('Hollowmere'), hour: 18.5, yaw: 2.4, pitch: 0.4, dist: 12 },
  night: { at: S('Hollowmere'), hour: 23, yaw: 0.55, pitch: 0.5, dist: 12 },
  capital: { at: S('Varnholt'), hour: 12, yaw: 0.7, pitch: 0.6, dist: 20 },
  town: { at: S('Duskwater'), hour: 10, yaw: 1.2, pitch: 0.55, dist: 16 },
  oaks: { at: nearObj('tree', 'oak'), hour: 13, yaw: 0.4, pitch: 0.45, dist: 11 },
  water: { at: nearObj('spot'), hour: 16, yaw: 1.8, pitch: 0.45, dist: 13 },
  shore: { at: nearObj('spot'), hour: 11, yaw: 0.2, pitch: 0.75, dist: 10 },
  rocks: { at: nearObj('rock', 'iron'), hour: 14, yaw: 0.4, pitch: 0.5, dist: 9 },
  monsters1: { at: OPEN, hour: 12, yaw: 0, pitch: 0.35, dist: 8, lineup: MONS1 },
  monsters2: { at: OPEN, hour: 12, yaw: 0, pitch: 0.35, dist: 8, lineup: MONS2 },
  ...STUDIO,
};
// stand just north of a house and swing the camera right round it: the character must show at every yaw
const HOUSE = (where, two) => `(h)=>{const s=h.start,d=q=>Math.hypot((q[0]+q[2])/2-s.x,(q[1]+q[3])/2-s.y);const all=h.houses.filter(q=>q[5]!=='smithy'&&q[5]!=='bank').sort((a,b)=>d(a)-d(b));
  const town=h.settlements.find(q=>q.name==='Duskwater');const t=h.houses.filter(q=>q[5]!=='smithy'&&q[5]!=='bank').sort((a,b)=>Math.hypot(a[0]-town.x,a[1]-town.y)-Math.hypot(b[0]-town.x,b[1]-town.y));
  const q=(${two ? 't' : 'all'})[0],x=Math.round((q[0]+q[2])/2),y=Math.round((q[1]+q[3])/2);return ${where === 'in' ? '{x,y}' : '{x,y:q[1]-2}'}}`;
for (let i = 0; i < 8; i++) SCENES[`behind${i}`] = { at: HOUSE('behind'), hour: 12, yaw: i * Math.PI / 4, pitch: 0.55, dist: 12 };
for (let i = 0; i < 8; i++) SCENES[`tall${i}`] = { at: HOUSE('behind', true), hour: 12, yaw: i * Math.PI / 4, pitch: 0.35, dist: 9 };
SCENES.inside = { at: HOUSE('in'), hour: 14, yaw: 0.5, pitch: 0.7, dist: 9 };
SCENES.insidenight = { at: HOUSE('in', true), hour: 23, yaw: 0.5, pitch: 0.6, dist: 9 };
const web = spawn('pnpm', ['exec', 'vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-web.pid); } catch {} };
let failed = false;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/play.html`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 200)); }
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport, ignoreHTTPSErrors: true });
  page.setDefaultTimeout(240_000);
  page.on('pageerror', (e) => { failed = true; console.error('PAGE ERROR', e.message, (e.stack ?? '').split('\n')[1]); });
  await page.addInitScript((q) => {
    localStorage.setItem('hm_quality', q);
    window.requestAnimationFrame = () => 0; // the rig draws frames itself
    const real = Date.now.bind(Date); window.__off = 0; Date.now = () => real() + window.__off;
  }, QUALITY);
  const t0 = Date.now();
  await page.goto(`http://localhost:${PORT}/play.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => globalThis.HM_SHOT && document.getElementById('login'));
  console.log(`client ready in ${Date.now() - t0} ms`);
  await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#login,#intro,#load,#dlg{display:none!important}' + (process.env.UI ? '' : '#cv{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:99999!important}') });
  for (const [name, sc] of Object.entries(SCENES)) {
    if (only.length && !only.includes(name)) continue;
    const t = Date.now();
    const info = await page.evaluate(async ([sc]) => {
      const h = globalThis.HM_SHOT, p = (0, eval)(sc.at)(h), DAY = globalThis.__DAYMS ?? h.dayMs;
      if (DAY) { window.__off = 0; const now = Date.now() % DAY; window.__off = (sc.hour / 24) * DAY - now; }
      h.pose({ ...p, yaw: sc.yaw, pitch: sc.pitch, dist: sc.dist });
      if (sc.lineup) h.lineup(sc.lineup);
      const n = performance.now(); for (let i = 0; i < (sc.studio ? 2 : 14); i++) h.frame(n + i * 50); // a few frames so chunks, sky and camera settle
      if (sc.studio) return { ...h.info(), studioCalls: h.studio(sc.studio) };
      return h.info();
    }, [sc]);
    await page.screenshot({ path: `${out}/${name}.png` });
    console.log(name, `${Date.now() - t} ms`, JSON.stringify(info));
  }
  await browser.close();
} catch (e) { failed = true; console.error('FAILED', e.message); } finally { stop(); }
process.exit(failed ? 1 : 0);
