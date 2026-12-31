// The Black Convoy against the real server on a phone-sized screen. Needs what wardenry.e2e.mjs needs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { World } from '@hollowmere/world';
import { PROTOCOL_VERSION } from '@hollowmere/shared';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8100), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4200), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2535);
const OUT = process.env.E2E_SHOTS ?? '/tmp/convoyshots';
mkdirSync(OUT, { recursive: true });
const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const env = { ...process.env, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '0.0.0.0', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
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

// The yard panel, the wagon on the road, a fight, a broken wheel being mended, the Toll Captain and the end card.
const world = new World();
const at = world.data.obj.findIndex((o) => o?.t === 'npc' && o.k === 'hesk');
const HESK = { x: at % world.W, y: Math.floor(at / world.W) };
const ROLE = process.env.E2E_ROLE ?? 'warden';
let failed = false, browser;
try {
  await up();
  const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' });
  const id = Date.now().toString(36).slice(-5);
  const u = { name: `Wren${id}`, email: `wren${id}@example.com`, password: 'correct horse battery' };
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
    sql(`UPDATE characters SET x = ${HESK.x}, y = ${HESK.y + 2} WHERE id = ${u.cid}`);
    sql(`DELETE FROM character_deeds WHERE deed = 'E00' AND character_id = ${u.cid}`);
  });
  const owns = () => sql(`SELECT container, slot, item_key, qty FROM item_slots WHERE character_id = ${u.cid} ORDER BY 1, 2`);
  // the rest of the crew: players with no screen, who speak to the server as the game does
  const CREW = Number(process.env.E2E_CREW ?? 1);
  const mates = [];
  const names = ['Brand', 'Isolde', 'Corvin', 'Maud', 'Tam', 'Sefa', 'Odo'];
  for (let i = 0; i < CREW - 1; i++) {
    const m = { name: `${names[i]}${id}`, email: `${names[i].toLowerCase()}${id}@example.com`, job: ['bowman', 'wright', 'warden'][i % 3] };
    await api('/auth/register', { email: m.email, password: u.password, displayName: m.name, over13: true, mode: 'wayfarer' });
    await api('/auth/verify-email', { token: await token(m.email) });
    mates.push(m);
  }
  const socket = async (m) => {
    const { accessToken } = await api('/auth/login', { email: m.email, password: u.password });
    const ws = new WebSocket(`ws://127.0.0.1:${SERVER_PORT}/ws`, { headers: { origin: `http://localhost:${WEB_PORT}` } });
    let seq = 0, me = null, state = null, target = null;
    const foes = new Map();
    const send = (pk) => ws.readyState === 1 && ws.send(JSON.stringify({ seq: ++seq, ...pk }));
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token: accessToken }));
    ws.onmessage = (e) => {
      const pk = JSON.parse(e.data);
      if (pk.t === 'welcome') me = pk.id ?? pk.you?.id;
      if (pk.t === 'npcs') { for (const a of pk.add) foes.set(a[0], a); for (const n of pk.gone) foes.delete(n); for (const [n, x, y] of pk.move) if (foes.has(n)) (foes.get(n)[2] = x), (foes.get(n)[3] = y); }
      if (pk.t === 'cvyrun') state = pk;
      if (pk.t === 'cvy') state = null;
    };
    const beat = setInterval(() => {
      send({ t: 'ping' });
      if (!state || state.downS) return;
      if (state.hp < state.maxHp * 0.5) send({ t: 'cvy', a: 'bandage' });
      const worst = Math.min(...state.wheels), [wx, wy] = state.wagon;
      if (m.job === 'wright' && worst < 100) { if (!state.mending && state.nearWagon) send({ t: 'cvy', a: 'mend' }); else if (!state.nearWagon) send({ t: 'move', to: { x: Math.round(wx) + 2, y: Math.round(wy) }, run: true }); return; }
      const far = (f) => Math.hypot(f[2] - wx, f[3] - wy), first = [...foes.values()].sort((a, b) => far(a) - far(b))[0]?.[0];
      if (first !== undefined) { if (target !== first) send({ t: 'attack', npcId: (target = first) }); send({ t: 'cvy', a: 'special' }); }
      else if ((target = null) === null) send({ t: 'move', to: { x: Math.round(wx) - 2 + (seq % 2), y: Math.round(wy) + (m.job === 'bowman' ? 1 : -1) }, run: true });
    }, 1200);
    return { send, close: () => { clearInterval(beat); ws.close(); }, state: () => state };
  };
  if (mates.length) await stopped(() => mates.forEach((m, i) => sql(`UPDATE characters SET x = ${HESK.x - 1 - i}, y = ${HESK.y + 2} WHERE id = (SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${m.name}'); DELETE FROM character_deeds WHERE deed = 'E00' AND character_id = (SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${m.name}')`)));
  const p = await open();
  if (process.env.REDIS_URL) execFileSync('redis-cli', ['-u', process.env.REDIS_URL, 'flushdb']);
  const bots = [];
  for (const m of mates) {
    const b = await socket(m);
    bots.push(b);
    await sleep(1500);
    b.send({ t: 'cvy', a: 'role', arg: m.job });
    b.send({ t: 'cvy', a: 'join' });
  }
  await p.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); globalThis.HOLLOWMERE_DEBUG.view(12, 0.7); });
  const before = owns();
  await shot(p, '1_yard', 4000);
  await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.speak('hesk', 'Hollowmere'));
  await p.waitForSelector('#cvy-camp.open button:has-text("Join the crew")');
  await shot(p, '2_camp_panel');
  if (ROLE !== 'warden') await p.click(`#cvy-camp .cru-row:has-text("${ROLE[0].toUpperCase()}${ROLE.slice(1)}") button`);
  await p.click('#cvy-camp button:has-text("Join the crew")');
  await p.click('#cvy-camp button:has-text("Set out now")');
  await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.convoy(), null, { timeout: 60_000 });
  await shot(p, '3_setting_out', 5000);
  // a plain player in the page: fights what comes, mends when the road is quiet, and walks with the wagon
  await p.evaluate(() => {
    const D = globalThis.HOLLOWMERE_DEBUG;
    let target = null, n = 0;
    globalThis.BOT = setInterval(() => {
      const s = D.convoy();
      if (!s || s.downS || globalThis.HOLD) return;
      const near = ['convoy_cutthroat', 'convoy_wrecker', 'convoy_bowman', 'convoy_hound', 'convoy_captain'].map((k) => D.wild(k)).filter(Boolean).sort((a, b) => a.d - b.d)[0];
      const click = (a) => { const b = document.querySelector(`#cvy-bar [data-act="${a}"]`); if (b && !b.disabled) b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); };
      if (s.hp < s.maxHp * 0.5) click('bandage');
      if (near && near.d <= (s.role === 'bowman' ? 7 : 1)) click('special');
      const hurt = Math.min(...s.wheels) < 100 && s.nearWagon && (!near || near.d > 3);
      if (near && !hurt) {
        if (target !== near.sid) { target = near.sid; D.attackWild(near.sid); }
        return;
      }
      target = null;
      const worst = Math.min(...s.wheels), [wx, wy] = s.wagon, [px, py] = D.pos();
      if (worst < 100 && s.nearWagon) { if (!s.mending && Date.now() - (globalThis.MENDED ?? 0) > 3000) (globalThis.MENDED = Date.now()), click('mend'); return; }
      if (n++ % 3 === 0 && Math.max(Math.abs(px - wx - 2), Math.abs(py - wy)) > 1) D.walkTo(Math.round(wx) + 2, Math.round(wy));
    }, 600);
  });
  const state = () => p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.convoy());
  const taken = new Set();
  const once = async (name, when, wait) => { if (!taken.has(name) && when) { taken.add(name); await shot(p, name, wait); } };
  for (let i = 0; i < 2400; i++) {
    const s = await state();
    if (!s) break;
    const foes = await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.foes());
    const near = foes.filter((d) => d <= 4).length;
    await once('4_first_ambush', s.wave >= 1 && near >= 2, 300);
    await once('5_rolling', s.wave >= 1 && !foes.length && s.moving, 2500);
    await once('6_wheel_hit', Math.min(...s.wheels) < 80 && near >= 1, 200);
    await once('7_broken_wheel', Math.min(...s.wheels) <= 0, 700);
    await once('8_mending', s.halt === 'mending' && !near && Math.min(...s.wheels) < 80, 900);
    if (taken.has('8_mending') && process.env.E2E_UNTIL === 'mend') { for (const [n, yaw] of [['8b_mending', 0.55], ['8c_mending', -0.55]]) { await p.evaluate((y) => globalThis.HOLLOWMERE_DEBUG.view(9, y), yaw); await once(n, true, 700); } break; }
    await once('9_hounds', s.wave === 3 && near >= 3, 200);
    await once('10_crowd', s.wave >= 4 && near >= 4, 200);
    await once('10b_captain', s.wave === 6 && near >= 2, 300);
    // once, leave the wreckers to it for a while, so that a wheel is badly hurt for the pictures
    const wreckers = await p.evaluate(() => !!globalThis.HOLLOWMERE_DEBUG.wild('convoy_wrecker'));
    await p.evaluate((hold) => (globalThis.HOLD = hold), wreckers && !taken.has('8_mending') && Math.min(...s.wheels) > 45 && s.cargo > 60);
    await sleep(400);
  }
  if (process.env.E2E_UNTIL === 'mend') { if (!taken.has('8_mending')) throw new Error('never mended'); process.exitCode = 0; throw 'done'; }
  await p.waitForSelector('#cvy-end.open', { timeout: 60_000 });
  await shot(p, '11_end_card');
  console.log('  card:', (await p.textContent('#cvy-end .cru-page')).replace(/\s+/g, ' '));
  await p.click('#cvy-end button');
  await shot(p, '12_home', 4000);
  if (owns() !== before) throw new Error('what they own changed');
  console.log('ok: own things unchanged');
  bots.forEach((b) => b.close());
} catch (e) {
  if (e !== 'done') { console.error(e); failed = true; }
} finally {
  await browser?.close();
  cleanup();
  process.exit(failed ? 1 : 0);
}
