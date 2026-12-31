// Liar's Bones against the real server on two phone-sized screens. Needs what wardenry.e2e.mjs needs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { World } from '@hollowmere/world';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8099), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4199), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2534);
// Marks are not paid between two players at one address, so the second one plays from another of this machine's.
const OTHER_WEB_PORT = Number(process.env.E2E_OTHER_WEB_PORT ?? 4198);
const OTHER_ADDRESS = Object.values(networkInterfaces()).flat().find((n) => n.family === 'IPv4' && !n.internal)?.address ?? '127.0.0.1';
const OUT = process.env.E2E_SHOTS ?? '/tmp/boneshots';
mkdirSync(OUT, { recursive: true });
const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const env = { ...process.env, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '0.0.0.0', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
const serve = () => spawn('node', ['../server/dist/main.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
let server = serve();
const web = spawn('pnpm', ['exec', 'vite', 'preview', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
const other = spawn('pnpm', ['exec', 'vite', 'preview', '--port', String(OTHER_WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://${OTHER_ADDRESS}:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
const cleanup = () => { server.kill(); for (const w of [web, other]) try { process.kill(-w.pid); } catch {} smtp.close(); };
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

// Two phones at the dice table: a real tap to sit, the panel, a whole game with two regulars, and the card.
let failed = false, browser;
try {
  await up();
  const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' });
  const users = [];
  for (const who of ['Ash', 'Bram']) {
    const id = Date.now().toString(36).slice(-5);
    const u = { name: `${who}${id}`, email: `${who.toLowerCase()}${id}@example.com`, password: 'correct horse battery' };
    const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
    if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
    await api('/auth/verify-email', { token: await token(u.email) });
    u.cid = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}')`;
    users.push(u);
  }
  sql(`UPDATE accounts SET role = 'admin' WHERE display_name = '${users[0].name}'`);
  browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const open = async (u, port = u === users[0] ? WEB_PORT : OTHER_WEB_PORT, viewport = { width: 412, height: 860 }) => {
    if (process.env.REDIS_URL) execFileSync('redis-cli', ['-u', process.env.REDIS_URL, 'flushdb']);
    const context = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const p = await context.newPage();
    p.setDefaultTimeout(300_000);
    p.setDefaultNavigationTimeout(600_000);
    p.on('pageerror', (e) => { console.error('page error:', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); failed = true; });
    await p.goto(`http://localhost:${port}/play.html`, { waitUntil: 'domcontentloaded' });
    await p.fill('#le', u.email);
    await p.fill('#lp', u.password);
    await p.click('#do-login');
    await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { timeout: 300_000 });
    for (let i = 0; i < 4; i++) { await sleep(700); await p.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); }); }
    return p;
  };
  const shot = async (p, name) => { await sleep(2500); await p.screenshot({ path: `${OUT}/${name}.png` }); console.log(`  picture: ${name}`); };
  const tidy = (p) => p.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); });
  const world = new World();
  const i = world.data.obj.findIndex((o) => o?.t === 'bones');
  const tx = i % world.W, ty = Math.floor(i / world.W);
  for (const u of users) await (await open(u)).context().close();
  await stopped(() => {
    users.forEach((u, n) => {
      sql(`UPDATE characters SET x = ${tx - 1 + n * 2}, y = ${ty + 1} WHERE id = ${u.cid}`);
      sql(`DELETE FROM character_deeds WHERE deed = 'E00' AND character_id = ${u.cid}`);
    });
  });
  const owns = (u) => sql(`SELECT container, slot, item_key, qty FROM item_slots WHERE character_id = ${u.cid} ORDER BY 1, 2`);
  const a = await open(users[0]);
  // the second phone is a small one
  const b = await open(users[1], OTHER_WEB_PORT, { width: 360, height: 640 });
  const before = users.map(owns);
  for (const p of [a, b]) { await tidy(p); await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(9, 0.95)); }
  await sleep(8000);
  await shot(a, '01_inn_table');
  // the buttons over the right of the screen would hide the table
  const clear = await a.addStyleTag({ content: '#emoteslots,#emotebtn,#track,#orbs{display:none!important}' });
  await a.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(7, 1.25));
  await shot(a, '01b_inn_table_close');
  await clear.evaluate((el) => el.remove());
  await a.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(9, 0.95));
  await sleep(3000);
  // the second phone takes the button that is offered beside the table
  await b.waitForSelector('#lb-chip.on');
  await shot(b, '01c_play_button_small');
  const covered = await b.evaluate(() => { const c = document.querySelector('#lb-chip').getBoundingClientRect(); return [...document.querySelectorAll('#emoteslots button, #emotebtn')].some((e) => { const r = e.getBoundingClientRect(); return r.width && r.left < c.right && r.right > c.left && r.top < c.bottom && r.bottom > c.top; }); });
  if (covered) throw new Error('the Play button is under the emote buttons');
  await b.tap('#lb-chip', { force: true });
  await b.waitForSelector('#lb-veil.open [data-go="sit"]');
  for (const p of [a]) {
    // a real press on the table
    for (let go = 0; go < 5 && !(await p.$('#lb-veil.open')); go++) {
      const at = await p.evaluate(() => { const hit = []; for (let y = 60; y < innerHeight - 180; y += 5) for (let x = 20; x < innerWidth - 20; x += 5) if (globalThis.HOLLOWMERE_DEBUG.pickAt(x, y) === 'o:bones' && document.elementFromPoint(x, y)?.id === 'cv') hit.push([x, y]); if (!hit.length) return null; const mx = hit.reduce((s, h) => s + h[0], 0) / hit.length, my = hit.reduce((s, h) => s + h[1], 0) / hit.length; return hit.sort((c, d) => Math.hypot(c[0] - mx, c[1] - my) - Math.hypot(d[0] - mx, d[1] - my))[0]; });
      if (at) await p.touchscreen.tap(at[0], at[1]);
      else { console.log('  no table on screen'); await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(12, 1.3)); }
      await sleep(8000);
    }
    await p.waitForSelector('#lb-veil.open [data-go="sit"]');
  }
  await shot(a, '02_table_lobby');
  await shot(b, '02b_table_lobby_small');
  await a.click('[data-page="prizes"]');
  await shot(a, '03_prizes');
  await a.click('[data-page="table"]');
  // presses on the panel's own buttons; with two 3D worlds drawn in software, waiting for still frames is slow
  const press = (p, sel) => p.evaluate((q) => document.querySelector(q)?.click(), sel);
  await press(a, '[data-go="sit"]');
  await b.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.bones()?.waiting === 1);
  await press(b, '[data-go="sit"]');
  await a.waitForSelector('[data-go="deal"]');
  for (let k = 0; k < 3; k++) await press(a, '[data-reg="-1"]');
  await press(a, '[data-reg="1"]');
  await a.screenshot({ path: `${OUT}/04_gathering.png` });
  await press(a, '[data-go="deal"]');
  const st = (p) => p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.bones());
  await a.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.bones()?.phase === 'turn');
  // neither phone has been sent anything but its own cup
  const [va, vb] = [await st(a), await st(b)];
  if (va.reveal || vb.reveal || va.mine.length !== 5 || vb.mine.length !== 5) { console.log('✗ cups', va, vb); failed = true; }
  else console.log('✓ each phone holds its own five dice and no others');
  await shot(a, '05_dealt');
  await shot(b, '05b_dealt_small');
  const done = { turn: false, small: false, reveal: false, smallReveal: false, rules: false };
  for (let k = 0; k < 1500; k++) {
    const views = [await st(a), await st(b)];
    if (views.every((v) => v.phase === 'over' || v.result)) break;
    if (views[0].phase === 'reveal' && !done.reveal) { done.reveal = true; await a.screenshot({ path: `${OUT}/07_reveal.png` }); console.log('  picture: 07_reveal'); }
    if (views[1].phase === 'reveal' && done.reveal && !done.smallReveal) { done.smallReveal = true; await b.screenshot({ path: `${OUT}/07b_reveal_small.png` }); console.log('  picture: 07b_reveal_small'); }
    for (const [n, p] of [a, b].entries()) {
      const v = await st(p);
      if (v.phase !== 'turn' || v.turn !== v.me || v.result) continue;
      const which = n ? 'small' : 'turn';
      if (v.bid && !done[which]) {
        done[which] = true;
        await p.screenshot({ path: `${OUT}/${n ? '06b_my_turn_small' : '06_my_turn'}.png` });
        console.log(`  picture: my turn (${which})`);
      }
      // claim while it is believable, call once it is not
      const dice = v.seats.reduce((s, x) => s + x.count, 0);
      const call = v.bid && v.bid.q > v.mine.filter((d) => d === v.bid.f || d === 1).length + (dice - v.mine.length) / 3;
      await press(p, call ? '[data-go="call"]' : '[data-go="bid"]');
    }
    await sleep(700);
  }
  await a.waitForSelector('#lb-end.open .cru-page');
  await shot(a, '08_match_card');
  await shot(b, '08b_match_card_small');
  console.log('  card:', (await a.textContent('#lb-end .cru-page')).replace(/\s+/g, ' ').trim());
  console.log('  card:', (await b.textContent('#lb-end .cru-page')).replace(/\s+/g, ' ').trim());
  await press(a, '#lb-end button');
  await shot(a, '08c_after_card');
  await press(a, '[data-go="leave-now"]');
  await sleep(3000);
  await shot(a, '09_back_in_the_inn');
  users.forEach((u, n) => {
    const same = owns(u) === before[n];
    console.log(`${same ? '✓' : '✗'} ${u.name} has ${same ? 'exactly the same things as before' : 'DIFFERENT things'}`);
    if (!same) failed = true;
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
