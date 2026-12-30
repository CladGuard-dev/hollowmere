// The Forge War against the real server on a phone-sized screen: a whole race against the computer's yard. Needs what wardenry.e2e.mjs needs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { World, planForgeWar } from '@hollowmere/world';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8101), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4201), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2536);
const OUT = process.env.E2E_SHOTS ?? '/tmp/forgeshots';
mkdirSync(OUT, { recursive: true });
const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const env = { ...process.env, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
const serve = () => spawn('node', ['../server/dist/main.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
let server = serve();
const web = spawn('pnpm', ['exec', 'vite', 'preview', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
const cleanup = () => { server.kill(); try { process.kill(-web.pid); } catch {} smtp.close(); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cleanup(); process.exit(1); });
const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
const token = async (to) => {
  const mail = () => inbox.filter((m) => m.to === to).at(-1);
  for (let i = 0; i < 100 && !mail(); i++) await sleep(200);
  const text = mail().body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  return text.match(/token=([A-Za-z0-9_-]{20,})/)[1];
};
const up = async () => { for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok) return; } catch {} await sleep(200); } throw new Error('the server did not start'); };
// The server holds a character in memory, so a change made straight in the database needs it stopped.
const stopped = async (change) => { const gone = new Promise((r) => server.once('exit', r)); server.kill(); await gone; change(); server = serve(); await up(); };

const W = new World();
const npc = W.data.obj.findIndex((o) => o?.t === 'npc' && o.k === 'ulla');
const CAMP = [npc % W.W, Math.floor(npc / W.W)];
const things = planForgeWar().things;
const tile = (k, s) => { const t = things.find((t) => t.k === k && t.s === s); return t.y * W.W + t.x; };
let failed = false, browser;
try {
  await up();
  const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' });
  const id = Array.from({ length: 6 }, () => 'bdfgkmnprtvz'[(Math.random() * 12) | 0]).join(''); // no vowels, so the name filter is never tripped
  const u = { name: `Ash${id}`, email: `ash${id}@example.com`, password: 'correct horse battery' };
  const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
  if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
  await api('/auth/verify-email', { token: await token(u.email) });
  u.cid = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}')`;
  browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const open = async () => {
    if (process.env.REDIS_URL) execFileSync('redis-cli', ['-u', process.env.REDIS_URL, 'flushdb']);
    const context = await browser.newContext({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const p = await context.newPage();
    p.setDefaultTimeout(300_000);
    p.setDefaultNavigationTimeout(600_000);
    p.on('pageerror', (e) => { console.error('page error:', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); failed = true; });
    await p.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' });
    await p.fill('#le', u.email);
    await p.fill('#lp', u.password);
    await p.click('#do-login');
    await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { timeout: 300_000 });
    for (let i = 0; i < 4; i++) { await sleep(700); await p.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); }); }
    return p;
  };
  const shot = async (p, name, wait = 1500) => { await sleep(wait); await p.screenshot({ path: `${OUT}/${name}.png` }); console.log(`  picture: ${name}`); };
  await (await open()).context().close();
  await stopped(() => {
    sql(`UPDATE characters SET x = ${CAMP[0]}, y = ${CAMP[1] + 3} WHERE id = ${u.cid}`);
    sql(`DELETE FROM character_deeds WHERE deed = 'E00' AND character_id = ${u.cid}`);
  });
  const owns = () => sql(`SELECT container, slot, item_key, qty FROM item_slots WHERE character_id = ${u.cid} ORDER BY 1, 2`);
  const a = await open();
  await a.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); globalThis.HOLLOWMERE_DEBUG.view(12, 0.7); });
  await shot(a, '1_muster', 4000);
  for (let go = 0; go < 4 && !(await a.$('#fw-camp.open [data-press]')); go++) {
    const at = await a.evaluate(() => { const hit = []; for (let y = 60; y < 600; y += 5) for (let x = 20; x < 392; x += 5) if (globalThis.HOLLOWMERE_DEBUG.pickAt(x, y) === 'o:npc' && document.elementFromPoint(x, y)?.id === 'cv') hit.push([x, y]); if (!hit.length) return null; const mx = hit.reduce((s, h) => s + h[0], 0) / hit.length, my = hit.reduce((s, h) => s + h[1], 0) / hit.length; return hit.sort((a, b) => Math.hypot(a[0] - mx, a[1] - my) - Math.hypot(b[0] - mx, b[1] - my))[0]; });
    if (at) await a.touchscreen.tap(at[0], at[1]);
    await sleep(10_000);
  }
  await a.waitForSelector('#fw-camp.open [data-press]');
  await shot(a, '2_muster_panel');
  const before = owns();
  await a.click('#fw-camp button:has-text("Race computer")');
  await a.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.forge(), null, { polling: 500 });
  console.log('✓ over the water');
  await a.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(14, 0.8));
  await shot(a, '3_arrived', 3000);
  const state = () => a.evaluate(() => globalThis.HOLLOWMERE_DEBUG.forge());
  const use = (t) => a.evaluate((t) => globalThis.HOLLOWMERE_DEBUG.forgeUse(t), t);
  const taken = new Set();
  const once = async (name, wait) => { if (taken.has(name)) return; taken.add(name); await shot(a, name, wait); };
  // pictures of the work are taken close up, to show the tool in hand
  const near = async (name) => {
    if (taken.has(name)) return;
    await a.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(6.5, 0.55));
    await once(name, 2500);
    await a.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(14, 0.8));
  };
  let asked = 0, last = '', stuck = 0;
  for (let i = 0; i < 900 && !(await a.$('#fw-end.open')); i++) {
    const s = await state();
    if (!s) break;
    const y = s.yards[s.side], c = s.carry;
    const needT = y.needT - y.timber - c.timber, needF = y.needF - y.fittings - c.fitting, want = needF > 0 ? Math.min(needF, 8) : y.shotBars;
    let t;
    if (y.loaded || c.shot || (c.fitting && (needF <= 0 || c.fitting >= 4)) || (c.timber && y.timber < y.needT && (needT <= 0 || c.timber >= 6))) t = tile('engine', 0);
    else if (needT > 0) t = tile('timber', 0);
    else if (c.bar >= want) t = tile('anvil', 0);
    else if (c.ore >= 2 && (c.ore >= Math.min(8, (want - c.bar) * 2) || s.job?.[0] === 'furnace')) t = tile('furnace', 0);
    else t = tile('ore', 0);
    const now = JSON.stringify([s.job, c, y]);
    stuck = now === last ? stuck + 1 : 0;
    last = now;
    if (t !== asked || (!s.job && stuck > 3)) { await use(t); asked = t; stuck = 0; }
    if (s.job?.[0] === 'ore') await near('3a_mining');
    if (s.job?.[0] === 'timber') await near('4_cutting_timber');
    if (s.job?.[0] === 'furnace') await near('5_smelting');
    if (s.job?.[0] === 'anvil') await near('6_smithing');
    if (y.timber > y.needT / 2 && y.fittings > y.needF / 2 && !y.loaded && asked === tile('engine', 0)) await once('7_engine_rising', 2500);
    if (y.wind) await once('8_winding', 100);
    if (y.loaded) await once('8a_loaded', 800);
    if (await a.evaluate(() => document.querySelector('#fw-shout.on')?.textContent.includes('LOOSES'))) await once('9_shot_in_the_air', 900);
    if (s.yards[1].struck >= 2) await once('10_their_gate_hit', 100);
    if (s.yards[1].struck >= 5) { await once('11_gate_falling', 1500); await once('12_gate_down', 2500); }
    if (i % 30 === 0) console.log('  ', JSON.stringify([c, y.timber, y.fittings, y.loaded, s.yards.map((y) => y.struck), s.secs]));
    await sleep(700);
  }
  await a.waitForSelector('#fw-end.open');
  await shot(a, '13_race_card');
  console.log('  card:', (await a.textContent('#fw-end')).replace(/\s+/g, ' ').trim());
  await a.click('#fw-end button');
  await a.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(12, 0.7));
  await shot(a, '14_back_at_the_muster', 6000);
  const same = owns() === before;
  console.log(`${same ? '✓ exactly the same things as before' : '✗ DIFFERENT things'}`);
  if (!same) failed = true;
  console.log('✓ finished');
} catch (e) {
  console.error(e);
  failed = true;
} finally {
  await browser?.close();
  cleanup();
  process.exit(failed ? 1 : 0);
}
