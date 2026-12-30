// The Drowned Vault against the real server on a phone-sized screen. Needs what wardenry.e2e.mjs needs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { World, stairAt } from '@hollowmere/world';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8099), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4199), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2534);
const OUT = process.env.E2E_SHOTS ?? '/tmp/vaultshots';
mkdirSync(OUT, { recursive: true });
const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const env = { ...process.env, NODE_ENV: 'development', PORT: String(SERVER_PORT), PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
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
const stopped = async (change) => { const gone = new Promise((r) => server.once('exit', r)); server.kill(); await gone; change(); server = serve(); await up(); };

let failed = false, browser;
try {
  await up();
  const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' });
  const world = new World(), W = world.W;
  const vey = world.data.obj.findIndex((o) => o?.t === 'npc' && o.k === 'vey'), vx = vey % W, vy = Math.floor(vey / W);
  const id = Date.now().toString(36).slice(-5);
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
  const shot = async (p, name) => { await sleep(1500); await p.screenshot({ path: `${OUT}/${name}.png` }); console.log(`  picture: ${name}`); };
  await (await open()).context().close();
  await stopped(() => {
    sql(`UPDATE characters SET x = ${vx}, y = ${vy + 2} WHERE id = ${u.cid}`);
    sql(`DELETE FROM character_deeds WHERE deed = 'E00' AND character_id = ${u.cid}`);
  });
  const owns = () => sql(`SELECT container, slot, item_key, qty FROM item_slots WHERE character_id = ${u.cid} ORDER BY 1, 2`);
  const p = await open();
  await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(11, 0.75));
  await sleep(8000);
  await shot(p, '1_door');
  // a real press on the Sexton
  for (let go = 0; go < 4 && !(await p.$('#vlt-camp.open [data-press]')); go++) {
    await p.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); });
    const at = await p.evaluate(() => { const hit = []; for (let y = 160; y < 250; y += 4) for (let x = 250; x < 300; x += 4) if (globalThis.HOLLOWMERE_DEBUG.pickAt(x, y) === 'o:npc' && document.elementFromPoint(x, y)?.id === 'cv') hit.push([x, y]); if (!hit.length) return null; const mx = hit.reduce((s, h) => s + h[0], 0) / hit.length, my = hit.reduce((s, h) => s + h[1], 0) / hit.length; return hit.sort((a, b) => Math.hypot(a[0] - mx, a[1] - my) - Math.hypot(b[0] - mx, b[1] - my))[0]; });
    if (at) await p.touchscreen.tap(at[0], at[1]);
    else console.log('  the Sexton is not on screen');
    await sleep(10_000);
    await shot(p, `2a_tap_${go}`);
  }
  await p.waitForSelector('#vlt-camp.open [data-press]');
  await shot(p, '2_camp_panel');
  const before = owns();
  await p.click('#vlt-camp .cru-btn.on'); // Go down
  await sleep(2000);
  await p.click('#vlt-camp .cru-btn.on', { timeout: 20_000 }).catch(() => console.log('  the countdown ran out first')); // Go down now
  await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.vault()?.map, null, { polling: 300 });
  const t0 = Date.now(), at = () => Math.round((Date.now() - t0) / 1000);
  console.log('✓ below');
  await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(11, 0.85));
  await sleep(6000);
  await shot(p, '3_stair_hall');
  const state = () => p.evaluate(() => { const s = globalThis.HOLLOWMERE_DEBUG.vault(); return s && { secs: s.secs, level: s.level, haul: s.haul, finds: s.map.finds, tomb: s.map.tomb }; });
  const press = (a) => p.evaluate((a) => document.querySelector(`#vlt-bar [data-act="${a}"]`)?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })), a);
  // gather from the nearest halls, then go further in
  const first = await state();
  const nearFirst = [...first.finds].sort((a, b) => Math.floor(b[1] / W) - Math.floor(a[1] / W));
  let shots = 0;
  for (const [n, tile] of nearFirst.slice(0, 3)) {
    // walk until beside it (presses on the tile itself are tried by the unit tests)
    await p.evaluate(([x, y]) => globalThis.HOLLOWMERE_DEBUG.walkTo(x, y), [tile % W, Math.floor(tile / W)]);
    await sleep(7000);
    if (shots++ === 0) await shot(p, '4_a_find');
    await p.evaluate((t) => globalThis.HOLLOWMERE_DEBUG.vaultTap(t), tile);
    await sleep(9000);
  }
  console.log(`  at ${at()}s`, JSON.stringify({ ...(await state()), finds: undefined }));
  await shot(p, '5_carrying');
  // deep in, to see the water
  const deep = (await state()).finds.sort((a, b) => Math.floor(a[1] / W) - Math.floor(b[1] / W))[0];
  await p.evaluate(([x, y]) => globalThis.HOLLOWMERE_DEBUG.walkTo(x, y), [deep[1] % W, Math.floor(deep[1] / W)]);
  await sleep(20_000);
  await shot(p, '6_deep');
  await p.waitForFunction(() => (globalThis.HOLLOWMERE_DEBUG.vault()?.level ?? 0) > -0.5, null, { polling: 500 });
  await shot(p, '7_rising');
  // back to the stair and out
  const s = stairAt((await state()).tomb);
  for (let i = 0; i < 25 && (await p.evaluate(() => !!globalThis.HOLLOWMERE_DEBUG.vault())); i++) {
    await press('up');
    await sleep(3000);
    if (i === 2) await shot(p, '8_way_back');
  }
  await p.waitForSelector('#vlt-end.open');
  await shot(p, '9_card');
  console.log('  card:', (await p.textContent('#vlt-end')).replace(/\s+/g, ' ').trim());
  await p.click('#vlt-end button');
  await sleep(4000);
  await shot(p, '10_back_above');
  const after = owns();
  console.log(`${after === before ? '✓' : '✗'} ${after === before ? 'exactly the same things as before' : 'DIFFERENT things'}`);
  if (after !== before) failed = true;
  console.log('  salt marks:', sql(`SELECT value FROM character_counters WHERE key = 'vault_marks' AND character_id = ${u.cid}`).trim() || 0);
  console.log('✓ finished');
} catch (e) {
  console.error(e);
  failed = true;
} finally {
  await browser?.close();
  cleanup();
  process.exit(failed ? 1 : 0);
}
