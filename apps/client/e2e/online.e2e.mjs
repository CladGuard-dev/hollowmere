// End-to-end check: real server + built client + two Chrome windows.
// Needs PostgreSQL and Redis running (DATABASE_URL, REDIS_URL) and Chrome (CHROME_PATH).
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import '../../../packages/world/dist/node.js';
import { World } from '../../../packages/world/dist/index.js';

// Each port can be moved, so that two copies of the repository can run this side by side.
const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8091), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4191), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2526);
mkdirSync('/tmp/t', { recursive: true });
const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const env = { ...process.env, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' }); // a fresh database has no tables yet
const server = spawn('node', ['../server/dist/main.js'], { env, stdio: ['ignore', 'pipe', 'inherit'] });
const web = spawn('pnpm', ['exec', 'vite', 'preview', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
// pnpm starts vite as a grandchild, which outlives web.kill() and would keep serving an old build: end the whole group.
const cleanup = () => { server.kill(); try { process.kill(-web.pid); } catch {} smtp.close(); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cleanup(); process.exit(1); });
const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
// The server answers a sign-up before the email has gone out, so wait for it.
const token = async (to) => { const mail = () => inbox.filter((m) => m.to === to).at(-1); for (let i = 0; i < 100 && !mail(); i++) await sleep(200); if (!mail()) throw new Error(`no verification email reached ${to}`); const b = mail().body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))); return b.match(/token=([A-Za-z0-9_-]{20,})/)[1]; };

let failed = false;
const allPages = [];
try {
  for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok) break; } catch {} await sleep(200); }
  const id = Date.now().toString(36).slice(-5);
  const users = ['Ash', 'Bree'].map((n) => ({ name: `${n}${id}`, email: `${n.toLowerCase()}${id}@example.com`, password: 'correct horse battery', mode: n === 'Bree' ? 'lone_hearth' : 'wayfarer' }));
  for (const u of users) { const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: u.mode }); if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`); await api('/auth/verify-email', { token: await token(u.email) }); }
  // these play as characters from before the starter courtyard, in the village
  // (their rows say the courtyard, which is walled, so move them out to the village as well)
  const { spawn: village } = new World();
  execFileSync('psql', [process.env.DATABASE_URL, '-qtAc', `DELETE FROM character_deeds WHERE deed = 'E00'; UPDATE characters SET x = ${village.x}, y = ${village.y}`]);
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const pages = [], t0 = Date.now(), took = () => `${Math.round((Date.now() - t0) / 1000)}s`;
  for (const u of users) {
    const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
    page.setDefaultTimeout(600_000); // software rendering: the first player's drawing starves the second, who took 226s to get in on a passing run
    page.setDefaultNavigationTimeout(600_000);
    allPages.push(page);
    // Kept for the failure report: the longest the page went without drawing, and whether it eased its graphics.
    await page.addInitScript(() => { const seen = (window.__draw = { longest: 0, at: 0, eased: null }); let last; const f = (t) => { if (last !== undefined && t - last > seen.longest) Object.assign(seen, { longest: Math.round(t - last), at: Math.round(t) }); if (seen.eased === null && document.getElementById('chatlog')?.textContent.includes('Graphics eased')) seen.eased = Math.round(t); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f); });
    page.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
    page.on('pageerror', (e) => { console.error('page error:', e.message, (e.stack||'').split('\n').slice(0,4).join(' | ')); failed = true; });
    await page.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' }); // 'load' can stall for minutes under software rendering once the first page is rendering; DCL is enough — the steps below wait for the game itself
    await page.fill('#le', u.email, { timeout: 300_000 }); // email and password are on the first view
    await page.fill('#lp', u.password);
    await page.click('#do-login');
    await page.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { timeout: 300_000 });
    pages.push(page);
    console.log(`  in the world after ${took()}`);
  }
  const [a, b] = pages;
  const asked = Date.now();
  await b.waitForFunction(() => document.getElementById('chatlog').textContent.includes('You play as a Lone Hearth'), null, { timeout: 120_000 });
  console.log('✓ the account mode chosen at sign-up reaches the game');
  console.log(`  read in ${Date.now() - asked} ms; drawing`, JSON.stringify(await Promise.all(pages.map((pg) => pg.evaluate(() => window.__draw)))));
  await a.waitForFunction((n) => globalThis.HOLLOWMERE_DEBUG.remotes().some((r) => r.name === n), users[1].name, { timeout: 15_000 });
  console.log('✓ player A sees player B');
  const [bx, by] = await b.evaluate(() => globalThis.HOLLOWMERE_DEBUG.pos());
  await b.evaluate(([x, y]) => globalThis.HOLLOWMERE_NET.move(x, y, false), [bx + 2, by]);
  await a.waitForFunction(([n, x]) => globalThis.HOLLOWMERE_DEBUG.remotes().some((r) => r.name === n && r.x !== x), [users[1].name, bx], { timeout: 15_000 });
  console.log('✓ player A sees player B move');
  await b.fill('#chatin', 'Evening, Hollowmere');
  await b.press('#chatin', 'Enter');
  await a.waitForFunction(() => document.getElementById('chatlog').textContent.includes('Evening, Hollowmere'), null, { timeout: 10_000 });
  console.log('✓ local chat reaches player A');
  const bree = users[1].name;
  const worn = (want) => a.waitForFunction(([n, k]) => globalThis.HOLLOWMERE_DEBUG.remotes().some((r) => r.name === n && (r.eq?.[0] ?? null) === k && r.holding === !!k), [bree, want], { timeout: 60_000 });
  const packed = () => b.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.inv().some((s) => s.startsWith('tin_shortsword')), null, { timeout: 20_000 }); // the pack arrives in its own packet
  await packed();
  const slot = await b.evaluate(() => globalThis.HOLLOWMERE_DEBUG.inv().findIndex((s) => s.startsWith('tin_shortsword')));
  await b.evaluate((s) => globalThis.HOLLOWMERE_NET.item(s, 'equip'), slot);
  await worn('tin_shortsword');
  console.log('✓ player A sees the sword player B takes up');
  await b.evaluate(() => globalThis.HOLLOWMERE_NET.unequip(0));
  await worn(null);
  await packed();
  await b.evaluate(() => globalThis.HOLLOWMERE_NET.item(globalThis.HOLLOWMERE_DEBUG.inv().findIndex((s) => s.startsWith('tin_shortsword')), 'equip'));
  await worn('tin_shortsword');
  console.log('✓ and sees it put away and drawn again');
  await a.evaluate((n) => globalThis.HOLLOWMERE_DEBUG.inspect(n), bree);
  await a.waitForFunction(() => document.getElementById('box').textContent.includes('Tin Shortsword'), null, { timeout: 10_000 });
  await a.evaluate(() => document.querySelector('#box [data-close]').click());
  console.log('✓ inspecting a player lists what they wear');
  // the badge and notices, driven as a zone packet would drive them (the line is a long walk north)
  await a.evaluate(() => globalThis.HOLLOWMERE_DEBUG.setZone(12));
  await a.waitForFunction(() => { const el = document.getElementById('dwbadge'); return el.classList.contains('on') && el.textContent.includes('Scrubland') && /Lv 3-1\d/.test(el.textContent) && document.getElementById('dwnote').textContent.includes('THE DEEPWILD'); }, null, { timeout: 30_000 });
  await a.evaluate(() => globalThis.HOLLOWMERE_DEBUG.setZone(0));
  await a.waitForFunction(() => !document.getElementById('dwbadge').classList.contains('on') && document.getElementById('dwnote').textContent === 'You are safe again', null, { timeout: 30_000 });
  console.log('✓ the Deepwild badge and notices follow the zone');
  await a.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.inv().includes('tin_axex1'), null, { timeout: 10_000 });
  console.log('✓ the pack shows the starter kit from the server');
  // An icon starts as a flat drawing and is swapped for a picture of the real model (a blob address) once that is made.
  await a.waitForFunction(() => { const all = [...document.querySelectorAll('#panel .slot img')]; return all.length > 0 && all.every((img) => img.src.startsWith('blob:') && img.complete && img.naturalWidth > 0); }, null, { timeout: 60_000 });
  await a.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.icon('voidalloy_longsword').startsWith('blob:'), null, { timeout: 60_000, polling: 250 });
  console.log('✓ pack icons render for tier gear');
  const tree = await a.evaluate(() => globalThis.HOLLOWMERE_DEBUG.nearest('tree'));
  await a.evaluate((i) => globalThis.HOLLOWMERE_DEBUG.use(i), tree);
  await a.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.inv().some((s) => s.startsWith('ash_logs') || s.startsWith('oak_logs')), null, { timeout: 90_000 });
  await a.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.xp('woodcutting') > 0, null, { timeout: 60_000 });
  console.log('✓ chopping a tree on the server puts logs in the pack and gives xp');
  // tools: B wields an axe, fells and then mines; A sees the tool in hand, the work and its end
  const wield = async (key) => { await b.waitForFunction((k) => globalThis.HOLLOWMERE_DEBUG.inv().includes(`${k}x1`), key, { timeout: 30_000 }); await b.evaluate((k) => globalThis.HOLLOWMERE_NET.item(globalThis.HOLLOWMERE_DEBUG.inv().findIndex((s) => s === `${k}x1`), 'equip'), key); await worn(key); };
  const inHand = (key) => a.waitForFunction(([n, k]) => { const f = globalThis.HOLLOWMERE_DEBUG.figure(n); return f?.held === k && f.weapon; }, [bree, key], { timeout: 60_000 });
  for (const [key, thing, skill, shot] of [['tin_axe', 'tree', 'woodcutting', 'e2e-chop.png'], ['tin_pickaxe', 'rock', 'mining', 'e2e-mine.png']]) {
    await wield(key);
    await inHand(key);
    console.log(`✓ player A sees the ${key} in player B's hand`);
    // a single blow may use the thing up, and on a slow machine that can be over before A draws it,
    // so B tries again with whatever is nearest then
    for (let attempt = 1; ; attempt++) {
      const spot = await b.evaluate((t) => globalThis.HOLLOWMERE_DEBUG.nearest(t), thing);
      // A comes to watch, far enough off not to be in the way
      const at = [spot % 2560, Math.floor(spot / 2560)];
      await a.evaluate(([x, y]) => globalThis.HOLLOWMERE_DEBUG.walkTo(x, y + 4), at);
      await a.waitForFunction(([x, y]) => { const p = globalThis.HOLLOWMERE_DEBUG.pos(); return Math.hypot(p[0] - x, p[1] - y) < 9; }, at, { timeout: 120_000 });
      // both windows are watching before it starts
      const seeA = a.waitForFunction(([n, s, k]) => { const w = globalThis.HOLLOWMERE_DEBUG.work(n); return w.skill === s && w.tool === k && w.posed; }, [bree, skill, key], { timeout: 60_000, polling: 50 });
      const seeB = b.waitForFunction((s) => { const w = globalThis.HOLLOWMERE_DEBUG.work(); return w.skill === s && w.posed; }, skill, { timeout: 60_000, polling: 50 });
      const shown = seeA.then(() => a.screenshot({ path: `/tmp/t/${shot}` }));
      await b.evaluate((i) => globalThis.HOLLOWMERE_DEBUG.use(i), spot);
      const caught = (await Promise.allSettled([shown, seeB])).find((r) => r.status === 'rejected');
      if (!caught) break;
      if (attempt === 5) throw caught.reason;
      console.log(`  (the ${skill} was missed, trying again)`);
    }
    console.log(`✓ both see player B at work: ${skill}`);
    // walking away ends it for both
    const [x, y] = await b.evaluate(() => globalThis.HOLLOWMERE_DEBUG.pos());
    await b.evaluate(([x, y]) => globalThis.HOLLOWMERE_DEBUG.walkTo(x, y), [x, y + 3]);
    await a.waitForFunction((n) => { const w = globalThis.HOLLOWMERE_DEBUG.work(n); return !w.posed && w.skill === null; }, bree, { timeout: 60_000 });
    await b.waitForFunction(() => !globalThis.HOLLOWMERE_DEBUG.work().posed, null, { timeout: 30_000 });
    await inHand(key);
    console.log(`✓ and both see ${skill} stop when B walks off, the tool still wielded`);
  }
  await wield('tin_shortsword');
  await b.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.mons().some((m) => m.srv && m.k === 'mudling'), null, { timeout: 15_000 });
  console.log('✓ monsters come from the server');
  // One order can come to nothing (the creature wanders off or is gone by the time B gets there), so ask again.
  let fought = false;
  for (let i = 0; i < 12 && !fought; i++) {
    await b.evaluate(() => globalThis.HOLLOWMERE_DEBUG.attackNearest('mudling'));
    fought = await b.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.xp('attack') > 0 || globalThis.HOLLOWMERE_DEBUG.xp('hitpoints') > 2522, null, { timeout: 20_000 }).then(() => true, () => false);
  }
  if (!fought) throw new Error('player B could not get a blow in on any mudling');
  console.log('✓ fighting a mudling on the server damages it and gives xp');
  // The nearest monster can lead B out of A's sight, so A walks after B, who keeps fighting until a blow is seen.
  let seen = false;
  for (let i = 0; i < 24 && !seen; i++) {
    const at = await b.evaluate(() => globalThis.HOLLOWMERE_DEBUG.pos());
    const from = await a.evaluate(([x, y]) => { const p = globalThis.HOLLOWMERE_DEBUG.pos(); if (Math.hypot(p[0] - x, p[1] - y) > 4) globalThis.HOLLOWMERE_NET.move(x, y, true); return p; }, at);
    if (i % 4 === 0) { console.log(`  A at ${from}, B at ${at}`); await b.evaluate(() => globalThis.HOLLOWMERE_DEBUG.attackNearest('mudling')); }
    seen = await a.waitForFunction((n) => globalThis.HOLLOWMERE_DEBUG.remotes().some((r) => r.name === n && r.struck), bree, { timeout: 5_000 }).then(() => true, () => false);
  }
  if (!seen) throw new Error("player A never saw player B strike");
  console.log('✓ player A sees player B strike');
  await sleep(600);
  await b.screenshot({ path: '/tmp/t/fight.png' });
  await sleep(1500);
  await a.screenshot({ path: process.env.E2E_SHOT ?? 'e2e-online.png' });
  await b.close();
  await a.waitForFunction((n) => !globalThis.HOLLOWMERE_DEBUG.remotes().some((r) => r.name === n), bree, { timeout: 30_000 });
  console.log('✓ a player who leaves is gone from the others\' screens');
  await browser.close();
} catch (e) {
  failed = true;
  console.error('✗', e.message.split('\n')[0]);
  for (const [i, pg] of allPages.entries()) { try { await pg.screenshot({ path: `/tmp/t/fail${i}.png` }); console.error('state', i, await pg.evaluate(() => ({ online: globalThis.HOLLOWMERE_DEBUG?.online?.(), note: document.querySelector('#login .note')?.textContent, net: document.getElementById('netst')?.textContent, log: document.getElementById('chatlog')?.textContent.slice(-200), canvas: document.getElementById('cv')?.width })));
    // how long this window takes to draw: a slow runner fails here by time alone
    console.error('frames', i, JSON.stringify(await pg.evaluate(() => new Promise((r) => { const at = []; const f = (t) => { at.push(t); if (at.length < 6) requestAnimationFrame(f); else r(at.slice(1).map((v, k) => Math.round(v - at[k]))); }; requestAnimationFrame(f); })))); } catch (err) { console.error('shot failed', err.message); } }
} finally {
  cleanup();
}
if (!failed) console.log('e2e passed');
process.exit(failed ? 1 : 0);
