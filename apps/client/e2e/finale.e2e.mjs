// The last quest seen on a phone and a PC against the real server. Most of the quests it waits on are not
// written yet, so stand-ins are added to the BUILT game data for this run only, and taken out afterwards.
// Needs the packages and server built, PostgreSQL and Redis (DATABASE_URL, REDIS_URL), psql and Chrome.
// E2E_THREE_DIR serves three.js where the CDN cannot be reached.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8095), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4195), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2530);
const OUT = process.env.E2E_SHOTS ?? '/tmp/finaleshots';
mkdirSync(OUT, { recursive: true });

const built = fileURLToPath(new URL('../../../packages/game-data/dist/deeds.js', import.meta.url));
const original = readFileSync(built, 'utf8');
const vite = () => execFileSync('pnpm', ['exec', 'vite', 'build'], { stdio: 'ignore' });
let server, web, browser, page, smtp, failed = false;
const cleanup = () => { server?.kill(); try { process.kill(-web.pid); } catch {} smtp?.close(); writeFileSync(built, original); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cleanup(); process.exit(1); });

try {
  writeFileSync(built, `${original}
import { BEFORE_FINALE } from './finale.js';
for (const id of BEFORE_FINALE) if (!deeds.some((q) => q.id === id)) deeds.push({ id, name: 'Stand-in ' + id, tier: { E: 'errand', T: 'tale', S: 'saga' }[id[0]], giver: { npc: 'inn', home: 'Duskwater' }, offer: ['.'], steps: [{ text: '.', check: { kind: 'talk', npc: 'inn', home: 'Duskwater' } }], reward: {} });
`);
  vite();
  const { loadGameData, BEFORE_FINALE, FINALE_ID } = await import('@hollowmere/game-data');
  const { World, raiseSovereign } = await import('@hollowmere/world');
  const data = loadGameData(), steps = data.deedMap.get(FINALE_ID).steps;
  const world = new World(), hall = raiseSovereign(world);

  const inbox = [];
  smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
  await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
  const env = { ...process.env, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
  execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
  const serve = () => spawn('node', ['../server/dist/main.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
  const up = async () => { for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok) return; } catch {} await sleep(200); } throw new Error('the server did not start'); };
  server = serve();
  web = spawn('pnpm', ['exec', 'vite', 'preview', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
  const stopped = async (change) => { const gone = new Promise((r) => server.once('exit', r)); server.kill(); await gone; change(); server = serve(); await up(); };
  const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
  const token = async (to) => { const mail = () => inbox.filter((m) => m.to === to).at(-1); for (let i = 0; i < 100 && !mail(); i++) await sleep(200); const b = mail().body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))); return b.match(/token=([A-Za-z0-9_-]{20,})/)[1]; };
  await up();

  const id = Date.now().toString(36).slice(-5);
  const u = { name: `Maud${id}`, email: `maud${id}@example.com`, password: 'correct horse battery' };
  const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
  if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
  await api('/auth/verify-email', { token: await token(u.email) });
  const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' });
  const cid = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}')`;

  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const open = async (opts) => {
    const context = await browser.newContext(opts);
    const p = await context.newPage();
    const local = process.env.E2E_THREE_DIR;
    if (local) await p.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net/, (route) => {
      const url = route.request().url(), file = url.endsWith('three.min.js') ? 'build/three.min.js' : url.split('three@0.128.0/')[1];
      return route.fulfill({ path: `${local}/${file}`, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
    });
    p.setDefaultTimeout(300_000);
    p.setDefaultNavigationTimeout(600_000);
    p.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
    p.on('pageerror', (e) => { console.error('page error:', e.message); failed = true; });
    await p.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' });
    await p.fill('#le', u.email);
    await p.fill('#lp', u.password);
    await p.click('#do-login');
    await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { timeout: 300_000 });
    for (let i = 0; i < 4; i++) { await sleep(700); await p.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); }); }
    return p;
  };
  const phone = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
  const pc = { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 };
  const shot = async (name, wait = 2500) => { await sleep(wait); await page.screenshot({ path: `${OUT}/${name}.png` }); console.log(`  picture: ${name}`); };
  const check = (ok, what) => { if (!ok) throw new Error(`failed: ${what}`); console.log(`✓ ${what}`); };
  const look = (yaw, pitch, dist) => page.evaluate((a) => globalThis.HOLLOWMERE_DEBUG.look(...a), [yaw, pitch, dist]);
  const use = (t) => page.evaluate((i) => globalThis.HOLLOWMERE_DEBUG.use(i), t.y * world.W + t.x);
  const at = (x, y) => page.waitForFunction(([x, y]) => { const p = globalThis.HOLLOWMERE_DEBUG.pos(); return p[0] === x && p[1] === y; }, [x, y], { polling: 200 });
  const place = (p) => sql(`UPDATE characters SET x = ${p.x}, y = ${p.y} WHERE id = ${cid}`);
  const journal = async () => { await page.click('#tabs [data-t=quests]'); if (!(await page.locator('#panel [data-j=quests].sel').count())) await page.click('#panel [data-j=quests]'); await page.waitForSelector('.dd-renown'); };

  page = await open(phone);
  await page.context().close();
  // Every other quest done, standing before the hall with the last step left.
  await stopped(() => {
    for (const q of BEFORE_FINALE) sql(`INSERT INTO character_deeds (character_id, deed, step, base, done, completed_at) VALUES (${cid}, '${q}', 1, 0, true, now()) ON CONFLICT (character_id, deed) DO UPDATE SET done = true`);
    sql(`INSERT INTO character_deeds (character_id, deed, step, base, done) VALUES (${cid}, '${FINALE_ID}', ${steps.length - 1}, 0, false)`);
    place(hall.outside);
  });

  for (const [kind, opts] of [['phone', phone], ['pc', pc]]) {
    await stopped(() => {
      sql(`UPDATE character_deeds SET step = ${steps.length - 1}, done = false, completed_at = NULL WHERE deed = '${FINALE_ID}' AND character_id = ${cid}`);
      sql(`DELETE FROM item_slots WHERE character_id = ${cid} AND item_key LIKE 'chronicle_cape%'`);
      place(hall.outside);
    });
    page = await open(opts);
    await journal();
    const card = page.locator(`#panel [data-open=${FINALE_ID}]`);
    await card.click();
    await card.evaluate((e) => e.scrollIntoView({ block: 'start' }));
    check((await page.textContent('.dd-renown b')).trim() === '274', 'ninety-nine quests are 274 Renown');
    await shot(`${kind}_1_journal`);
    await page.click('#tabs [data-t=pack]');
    await look(0, 0.55, kind === 'phone' ? 17 : 15);
    await shot(`${kind}_2_hall_outside`, 8000);
    await use(hall.door);
    await at(hall.inside.x, hall.inside.y);
    check(true, 'the door lets the last step in');
    await look(0, 0.62, kind === 'phone' ? 19 : 17);
    await shot(`${kind}_3_hall_inside`, 8000);
    await use(hall.chronicler);
    await page.waitForSelector('#box [data-deed]');
    await shot(`${kind}_4_hand_over`);
    await page.click('#box [data-deed]');
    await page.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.inv().some((s) => s && (s.id ?? s).toString().startsWith('chronicle_cape')), null, { polling: 300 }).catch(() => {});
    await page.click('#box [data-close]');
    await page.waitForSelector('#finale');
    const showing = () => page.evaluate(() => ['side', 'track', 'orbs', 'mini', 'chat', 'ov'].filter((n) => document.getElementById(n).getClientRects().length));
    check((await showing()).length === 0, 'the closing scene has the screen to itself');
    await shot(`${kind}_5_finale`, 7000);
    await page.click('#finale button');
    check((await showing()).length === 6, 'and the game comes back afterwards');
    // put it on and turn the camera to the wearer's back
    await page.click('#tabs [data-t=pack]');
    const slot = await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.slot('chronicle_cape_trimmed'));
    check(slot >= 0, 'the gilded cape is in the pack');
    await page.locator('#panel .slot').nth(slot).click();
    await page.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG.figure().worn.includes('back'), null, { polling: 300 });
    check(true, 'the cape is worn');
    for (const [view, yaw] of [['back', Math.PI], ['side', Math.PI * 0.72], ['front', 0]]) {
      await look(yaw, 0.2, 3.4);
      await shot(`${kind}_6_cape_${view}`, 6000);
    }
    await page.click('#tabs [data-t=spells]');
    check(await page.locator('#panel [data-hall]').count() === 1, 'the cape offers the Sovereign Hall');
    await shot(`${kind}_7_teleports`);
    await page.context().close();
  }
} catch (e) {
  failed = true;
  console.error(e);
  await page?.screenshot({ path: `${OUT}/failure.png` }).catch(() => {});
} finally {
  await browser?.close();
  cleanup();
  vite();
}
process.exit(failed ? 1 : 0);
