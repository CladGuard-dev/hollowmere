// A war between two yards of real players: four phone-sized browsers against the real server. They muster, one yard
// builds, the other crosses the moor to wreck its engine and fight, and the race ends with people quitting and
// dropping off the line. Everyone must get exactly their own things back. Needs what wardenry.e2e.mjs needs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { World, planForgeWar } from '@hollowmere/world';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8101), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4201), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2536);
const OUT = process.env.E2E_SHOTS ?? '/tmp/forgewar-war';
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
const check = (ok, what) => { console.log(`${ok ? '✓' : '✗'} ${what}`); if (!ok) failed = true; };
try {
  await up();
  const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' });
  const open = async (u, dsf) => {
    if (process.env.REDIS_URL) execFileSync('redis-cli', ['-u', process.env.REDIS_URL, 'flushdb']);
    const context = await browser.newContext({ viewport: { width: 412, height: 860 }, deviceScaleFactor: dsf, hasTouch: true, isMobile: true });
    await context.addInitScript(() => localStorage.setItem('hm_quality', 'low'));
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
  const shot = async (p, name, wait = 1000) => { await sleep(wait); await p.screenshot({ path: `${OUT}/${name}.png` }); console.log(`  picture: ${name}`); };
  const vowelless = () => Array.from({ length: 6 }, () => 'bdfgkmnprtvz'[(Math.random() * 12) | 0]).join(''); // so the name filter is never tripped
  const users = [];
  for (let i = 0; i < 4; i++) {
    const id = vowelless();
    const u = { name: `Ash${id}`, email: `ash${id}@example.com`, password: 'correct horse battery' };
    if (process.env.REDIS_URL) execFileSync('redis-cli', ['-u', process.env.REDIS_URL, 'flushdb']);
    const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
    if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
    await api('/auth/verify-email', { token: await token(u.email) });
    u.cid = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}')`;
    users.push(u);
  }
  browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  // a first login makes each character
  for (const u of users) await (await open(u, 1)).context().close();
  await stopped(() => users.forEach((u, i) => {
    sql(`UPDATE characters SET x = ${CAMP[0] - 1 + (i % 3)}, y = ${CAMP[1] + 2 + Math.floor(i / 3)} WHERE id = ${u.cid}`);
    sql(`DELETE FROM character_deeds WHERE deed = 'E00' AND character_id = ${u.cid}`);
    sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) VALUES (${u.cid}, 'bank', ${i}, 'coins', ${1000 + i}) ON CONFLICT DO NOTHING`);
  }));
  const owns = (u) => sql(`SELECT container, slot, item_key, qty FROM item_slots WHERE character_id = ${u.cid} ORDER BY 1, 2`);
  const before = users.map(owns);

  const pages = [];
  for (const [i, u] of users.entries()) pages.push(await open(u, i === 0 ? 2 : 1));
  for (const p of pages) {
    await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.forgeTalk());
    await p.click('#fw-camp button:has-text("Join war")');
  }
  console.log('✓ four names down');
  for (const p of pages) await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.forge(), null, { polling: 500, timeout: 300_000 });
  const who = await Promise.all(pages.map(async (p, i) => ({ p, u: users[i], side: await p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.forge().side) })));
  const [a, b] = who.filter((w) => w.side === who[0].side), [c, d] = who.filter((w) => w.side !== who[0].side);
  check(a && b && c && d, 'two against two');
  const state = (w) => w.p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.forge());
  const use = (w, t) => w.p.evaluate((t) => globalThis.HOLLOWMERE_DEBUG.forgeUse(t), t);
  const attack = (w, name) => w.p.evaluate((n) => globalThis.HOLLOWMERE_DEBUG.attackPlayer(n), name);
  const until = async (what, test, again, secs = 180) => {
    for (const t0 = Date.now(); Date.now() - t0 < secs * 1000; ) {
      if (await test()) return;
      if (again) await again();
      await sleep(1500);
    }
    throw new Error(`timed out: ${what}`);
  };
  await a.p.evaluate(() => globalThis.HOLLOWMERE_DEBUG.view(12, 0.75));
  await until('the horn', async () => !(await state(a)).horn);

  // the far yard builds: timber to their engine, while one of ours cuts and carries too
  await use(c, tile('timber', c.side));
  await use(b, tile('timber', b.side));
  await until('timber cut', async () => (await state(c)).carry.timber >= 4);
  await shot(a.p, 'w1_over', 500);
  await use(c, tile('engine', c.side));
  await until('timber delivered', async () => (await state(c)).yards[c.side].timber >= 4, () => use(c, tile('engine', c.side)));
  console.log('✓ their engine is rising');

  // one of ours crosses the moor and wrecks it
  const had = (await state(c)).yards[c.side].timber;
  await use(a, tile('engine', c.side));
  let pictured = false;
  await until('the wreck', async () => {
    const s = await state(a);
    if (!pictured && s.jobs?.some(([, k]) => k === 'wreck')) { pictured = true; await shot(a.p, 'w2_wrecking', 0); }
    return s.yards[c.side].timber < had;
  }, async () => { const s = await state(a); if (!s.jobs?.length) await use(a, tile('engine', c.side)); });
  console.log(`✓ engine wrecked: their timber ${had} to ${(await state(a)).yards[c.side].timber}`);
  await shot(a.p, 'w3_wrecked', 500);

  // and fights them: blade against crossbow
  await d.p.click('#fw-bar [data-swap]');
  await until('crossbow in hand', async () => (await state(d)).weapon === 'crossbow');
  // the crossbow first, on its own, so that its hits are known to land; then the blade answers
  await until('a bolt landing', async () => (await state(a)).hp < 60, () => attack(d, a.u.name));
  console.log(`✓ the crossbow hits (ours ${(await state(a)).hp})`);
  await use(c, tile('engine', c.side));
  await attack(a, c.u.name);
  await shot(a.p, 'w4_fighting', 900);
  await until('a fall', async () => (await state(c)).down > 0 || (await state(a)).down > 0, async () => { await attack(a, c.u.name); });
  console.log(`✓ fighting: ${(await state(c)).down ? 'theirs' : 'ours'} fell`);
  await shot(a.p, 'w5_felled', 500);

  // one of theirs drops off the line, the other leaves: the war is ours by default, and everyone comes home
  await d.p.context().close();
  await sleep(3000);
  await c.p.click('#fw-leave');
  await c.p.click('#fw-sure [data-yes]');
  await a.p.waitForSelector('#fw-end.open');
  await shot(a.p, 'w6_card');
  console.log('  card:', (await a.p.textContent('#fw-end')).replace(/\s+/g, ' ').trim());
  await b.p.waitForSelector('#fw-end.open');
  for (const w of [a, b, c]) await w.p.waitForFunction(() => !globalThis.HOLLOWMERE_DEBUG.forge(), null, { polling: 500 });
  await sleep(4000);
  users.forEach((u, i) => check(owns(u) === before[i], `${u.name} has exactly the same things as before (${before[i].split('\n').length - 1} stacks)`));
  check(sql('SELECT count(*) FROM phantom_vault').trim() === '0', 'nothing left in safe-keeping');
  console.log(failed ? '✗ failed' : '✓ finished');
} catch (err) {
  failed = true;
  console.error(err);
} finally {
  await browser?.close();
  cleanup();
  process.exit(failed ? 1 : 0);
}
