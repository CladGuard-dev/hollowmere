// The Drowned Vault against the real server: two players on phone-sized screens go down together, one of them
// photographs every hall dry and flooding, and both must come up with their own things. Needs what wardenry.e2e.mjs needs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { World, hallAt, stairAt } from '@hollowmere/world';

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
  const make = async (first) => {
    const id = String(Date.now()).slice(-5);
    const u = { name: `${first}${id}`, email: `${first.toLowerCase()}${id}@example.com`, password: 'correct horse battery' };
    const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
    if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
    await api('/auth/verify-email', { token: await token(u.email) });
    u.cid = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}')`;
    return u;
  };
  const users = [await make('Ash'), await make('Brin')];
  browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const tidy = (p) => p.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); });
  const open = async (u) => {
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
    for (let i = 0; i < 3; i++) { await sleep(700); await tidy(p); }
    return p;
  };
  const shot = async (p, name) => { await sleep(900); await p.screenshot({ path: `${OUT}/${name}.png` }); console.log(`  picture: ${name}`); };
  for (const u of users) await (await open(u)).context().close();
  await stopped(() => {
    users.forEach((u, i) => {
      sql(`UPDATE characters SET x = ${vx + i}, y = ${vy + 2} WHERE id = ${u.cid}`);
      sql(`DELETE FROM character_deeds WHERE deed = 'E00' AND character_id = ${u.cid}`);
    });
  });
  const owns = (u) => sql(`SELECT container, slot, item_key, qty FROM item_slots WHERE character_id = ${u.cid} ORDER BY 1, 2`);
  const pages = [];
  for (const u of users) pages.push(await open(u));
  const [a, b] = pages;
  // a real press on the Tide-Reeve
  const talk = async (p) => {
    await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(11, 0.75));
    await sleep(5000);
    for (let go = 0; go < 5 && !(await p.$('#vlt-camp.open [data-press]')); go++) {
      await tidy(p);
      const at = await p.evaluate(() => { const hit = []; for (let y = 140; y < 280; y += 4) for (let x = 190; x < 320; x += 4) if (globalThis.HOLLOWMERE_DEBUG.pickAt(x, y) === 'o:npc' && document.elementFromPoint(x, y)?.id === 'cv') hit.push([x, y]); if (!hit.length) return null; const last = hit.sort((m, n) => n[0] - m[0])[0]; const near = hit.filter((h) => Math.abs(h[0] - last[0]) < 30); return near[Math.floor(near.length / 2)]; });
      if (at) await p.touchscreen.tap(at[0], at[1]);
      else console.log('  the Tide-Reeve is not on screen');
      await sleep(7000);
    }
    await p.waitForSelector('#vlt-camp.open [data-press]', { timeout: 30_000 });
  };
  await shot(a, '1_door');
  const before = users.map(owns);
  for (const p of pages) await talk(p);
  await shot(a, '2_camp_panel');
  const press = (p, sel) => p.evaluate((sel) => document.querySelector(sel)?.click(), sel);
  await press(a, '#vlt-camp .cru-btn.on'); // Go down
  await sleep(1500);
  await press(b, '#vlt-camp .cru-btn.on'); // and the friend
  await sleep(1500);
  await press(a, '#vlt-camp .cru-btn.on'); // Go down now
  for (const p of pages) await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.vault()?.map, null, { polling: 300 });
  const t0 = Date.now(), at = () => Math.round((Date.now() - t0) / 1000);
  console.log('✓ both below');
  const state = (p) => p.evaluate(() => { const s = globalThis.HOLLOWMERE_DEBUG.vault(); return s && { secs: s.secs, level: s.level, haul: s.haul, finds: s.map.finds, tomb: s.map.tomb }; });
  const walk = (p, x, y) => p.evaluate(([x, y]) => globalThis.HOLLOWMERE_DEBUG.walkTo(x, y), [x, y]);
  const look = (p, level) => p.evaluate((l) => globalThis.HOLLOWMERE_DEBUG.vaultPicture(l), level);
  const bar = (p, act) => p.evaluate((a) => document.querySelector(`#vlt-bar [data-act="${a}"]`)?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })), act);
  await a.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(13, 0.9));
  await shot(a, '3_both');
  // the friend takes the nearest treasure and goes home with it
  const tomb = (await state(a)).tomb;
  const nearest = (await state(b)).finds.sort((m, n) => Math.floor(n[1] / W) - Math.floor(m[1] / W))[0];
  await b.evaluate((t) => globalThis.HOLLOWMERE_DEBUG.vaultTap(t), nearest[1]);
  // every hall on the way in, dry and then flooding
  for (let row = 0; row < 5; row++) {
    const h = hallAt(tomb, 1, row);
    await walk(a, h.x + 3, h.y + 4);
    await sleep(row ? 3500 : 1000);
    await look(a, -3);
    await shot(a, `hall${row}_dry`);
    await look(a, 0.8 - row * 0.45);
    await shot(a, `hall${row}_wet`);
    await look(a, null);
    console.log(`  hall ${row} at ${at()}s`);
    if (row === 1) {
      await bar(b, 'up');
      await sleep(4000);
      await bar(b, 'up');
    }
  }
  // over your head, as it is drawn
  await look(a, 0.3);
  await shot(a, '5_overhead');
  await look(a, null);
  // the richest thing within reach
  const rich = (await state(a))?.finds.filter((f) => ['crown', 'reliquary', 'idol', 'chalice'].includes(f[2])).sort((m, n) => Math.floor(m[1] / W) - Math.floor(n[1] / W))[0];
  if (rich) {
    await a.evaluate((t) => globalThis.HOLLOWMERE_DEBUG.vaultTap(t), rich[1]);
    await sleep(5000);
    await look(a, -3);
    await shot(a, '4_treasure');
    await look(a, null);
  }
  for (const [p, name] of [[b, 'friend'], [a, 'first']]) {
    const s = stairAt(tomb);
    for (let i = 0; i < 30 && (await state(p)); i++) {
      await bar(p, 'up');
      await sleep(2500);
    }
    await p.waitForSelector('#vlt-end.open');
    await shot(p, `9_card_${name}`);
    console.log(`  ${name}:`, (await p.textContent('#vlt-end')).replace(/\s+/g, ' ').trim());
    await press(p, '#vlt-end button');
  }
  await sleep(4000);
  users.forEach((u, i) => {
    const same = owns(u) === before[i];
    console.log(`${same ? '✓' : '✗'} ${u.name}: ${same ? 'exactly the same things as before' : 'DIFFERENT things'}`);
    if (!same) failed = true;
    console.log('  salt marks:', sql(`SELECT value FROM character_counters WHERE key = 'vault_marks' AND character_id = ${u.cid}`).trim() || 0);
  });
  console.log('✓ finished');
} catch (e) {
  console.error(e);
  failed = true;
} finally {
  await browser?.close();
  cleanup();
  process.exit(failed ? 1 : 0);
}
