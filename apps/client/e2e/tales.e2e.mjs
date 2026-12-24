// The medium and long quests in the journal, and a quest boss fought where it stands, on a phone-sized
// screen and a PC one against the real server. Needs PostgreSQL and Redis running (DATABASE_URL, REDIS_URL), a build of the server
// and client, psql and Chrome (CHROME_PATH). E2E_THREE_DIR serves three.js where the CDN cannot be reached.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { World, spawnMonsters, LAIRS } from '@hollowmere/world';
// E2E_ONLY=lairs runs only the last part: every boss seen and tapped where it waits, on the phone.
const ONLY = process.env.E2E_ONLY ?? '';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8094), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4194), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2529);
const OUT = process.env.E2E_SHOTS ?? '/tmp/taleshots';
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
const token = async (to) => { const mail = () => inbox.filter((m) => m.to === to).at(-1); for (let i = 0; i < 100 && !mail(); i++) await sleep(200); if (!mail()) throw new Error(`no verification email reached ${to}`); const b = mail().body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))); return b.match(/token=([A-Za-z0-9_-]{20,})/)[1]; };

const up = async () => { for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok) return; } catch {} await sleep(200); } throw new Error('the server did not start'); };
// Signing in again and again would otherwise meet the sign-in limit.
const flush = () => execFileSync('redis-cli', ['-u', process.env.REDIS_URL, 'flushall'], { stdio: 'ignore' });
// The server holds a character in memory, so a change made straight in the database needs it stopped.
const stopped = async (change) => { const gone = new Promise((r) => server.once('exit', r)); server.kill(); await gone; change(); flush(); server = serve(); await up(); };
let failed = false, page, browser;
try {
  await up();
  const id = Date.now().toString(36).slice(-5);
  const u = { name: `Wen${id}`, email: `wen${id}@example.com`, password: 'correct horse battery' };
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
      const u = route.request().url(), file = u.endsWith('three.min.js') ? 'build/three.min.js' : u.split('three@0.128.0/')[1];
      return route.fulfill({ path: `${local}/${file}`, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
    });
    p.setDefaultTimeout(300_000);
    p.setDefaultNavigationTimeout(600_000);
    p.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
    p.on('pageerror', (e) => { console.error('page error:', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); failed = true; });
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
  const wait = (fn, arg, timeout = 90_000) => page.waitForFunction(fn, arg, { timeout, polling: 200 });
  const shot = async (name) => { await sleep(1500); await page.screenshot({ path: `${OUT}/${name}.png` }); console.log(`  picture: ${name}`); };
  // The ground streams in over several seconds without a graphics card: a still-black view packs down to almost nothing.
  const drawn = async () => {
    const { width } = page.viewportSize(), clip = { x: 0, y: 170, width: Math.min(width, 900), height: 150 };
    for (let i = 0; i < 100 && (await page.screenshot({ clip })).length < 60_000; i++) await sleep(2000);
    await sleep(4000);
  };
  const journal = async () => { await page.click('#tabs [data-t=quests]'); if (!(await page.locator('#panel [data-j=quests].sel').count())) await page.click('#panel [data-j=quests]'); await page.waitForSelector('.dd-renown'); };
  const card = async (qid) => { const b = page.locator(`#panel [data-open=${qid}]`); if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click(); await b.evaluate((e) => e.scrollIntoView({ block: 'start' })); };
  const check = (ok, what) => { if (!ok) throw new Error(`failed: ${what}`); console.log(`✓ ${what}`); };

  // Stand a seasoned character a few steps from the Widow's lair with her quest taken on, up to the fight.
  const world = new World();
  const lair = spawnMonsters(world).find((m) => m.kind === 'bell_widow');
  const stand = [[-2, 1], [-3, 1], [-2, 2], [-2, 0], [0, 3], [3, 0]].map(([a, b]) => [lair.x + a, lair.y + b]).find(([a, b]) => world.passable(a, b));
  page = await open(phone);
  await page.context().close();
  await stopped(() => {
    // New characters start locked in the courtyard; this one is let out.
    sql(`DELETE FROM character_deeds WHERE deed = 'E00' AND character_id = ${cid}`);
    sql(`UPDATE characters SET x = ${stand[0]}, y = ${stand[1]}, hitpoints = 99 WHERE id = ${cid}`);
    sql(`UPDATE character_skills SET xp = 14000000 WHERE character_id = ${cid}`);
  });

  const beside = (x, y, offs = [[3, 2], [-3, 2], [2, 3], [-2, 3], [0, 4], [4, 0], [1, 1], [-1, 1], [1, 0]]) => offs.map(([a, b]) => [x + a, y + b]).find(([a, b]) => world.passable(a, b));
  if (ONLY !== 'lairs') {
  for (const [who, opts] of [['phone', phone], ['pc', pc]]) {
    // Each screen starts with her quest not yet taken, out of the fight the last one ended in.
    await stopped(() => {
      sql(`UPDATE characters SET x = ${stand[0]}, y = ${stand[1]}, hitpoints = 99 WHERE id = ${cid}`);
      sql(`DELETE FROM character_deeds WHERE deed IN ('S01', 'E00') AND character_id = ${cid}`);
    });
    page = await open(opts);
    await journal();
    await card('T01');
    await shot(`${who}_1_journal_tale`);
    await card('S01');
    await shot(`${who}_2_journal_saga`);
    await page.click('#tabs [data-t=pack]');
    const attack = () => page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.attackNearest('bell_widow'));
    await wait(() => globalThis.HOLLOWMERE_DEBUG.mons().some((m) => m.k === 'bell_widow'));
    await attack();
    await wait(() => document.getElementById('chatlog').textContent.includes('takes no notice of you'));
    check(true, 'the boss cannot be attacked before her quest');
    await page.context().close();
    await stopped(() => sql(`INSERT INTO character_deeds (character_id, deed, step, base, done) VALUES (${cid}, 'S01', 4, 0, false)`));
    page = await open(opts);
    await wait(() => globalThis.HOLLOWMERE_DEBUG.mons().some((m) => m.k === 'bell_widow'));
    await shot(`${who}_3_boss`);
    await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.attackNearest('bell_widow'));
    await wait(() => document.getElementById('chatlog').textContent.includes('draws itself up'), undefined, 240_000);
    check(true, 'she warns before her heavy blow');
    await shot(`${who}_4_boss_fight`);
    await page.context().close();
  }
  // The places some quests open.
  const visit = async (name, [x, y], deeds, opts, ready) => {
    await stopped(() => {
      sql(`UPDATE characters SET x = ${x}, y = ${y}, hitpoints = 99 WHERE id = ${cid}`);
      for (const [deed, done] of deeds) sql(`DELETE FROM character_deeds WHERE deed = '${deed}' AND character_id = ${cid}; INSERT INTO character_deeds (character_id, deed, step, base, done) VALUES (${cid}, '${deed}', ${done ? 99 : 0}, 0, ${done})`);
    });
    page = await open(opts);
    if (ready) await ready();
    await drawn();
    await shot(name);
    await page.context().close();
  };
  const works = (key) => { for (let y = 0; y < world.H; y++) for (let x = 0; x < world.W; x++) if (world.object(x, y)?.t === 'works' && world.object(x, y).k === key) return [x, y]; throw new Error(`no ${key}`); };
  for (const [who, opts] of [['phone', phone], ['pc', pc]]) {
    for (const [key, deed] of [['coal_truck', 'T03'], ['freight_depot', 'T04'], ['spirit_pier', 'T17'], ['herb_patch', 'T40']]) {
      const [x, y] = works(key);
      await visit(`${who}_6_${key}`, beside(x, y, [[1, 1], [-1, 1], [0, 1]]), [[deed, true]], opts);
    }
  }
  }
  // Every boss in its lair, at phone size: standing a couple of tiles off, it is on the screen clear of the
  // boxes, and a tap on it is a tap on it (the server turns away someone without its quest, by name).
  const spawns = spawnMonsters(world), hidden = [];
  for (const { kind } of LAIRS.filter((l) => !process.env.E2E_KINDS || process.env.E2E_KINDS.split(',').includes(l.kind))) {
    const m = spawns.find((s) => s.kind === kind);
    // the two widest are stood differently, so that more of them is in the narrow view
    const wide = { gloom_matriarch: [[-2, 0]], ancient_wyrm: [[-1, 3], [-1, 2]] }[kind] ?? [];
    const [x, y] = beside(m.x, m.y, [...wide, [-2, 1], [-2, 2], [-3, 1], [-2, 0], [-1, 2], [-3, 2], [0, 2], [2, 2]]);
    await stopped(() => {
      sql(`DELETE FROM character_deeds WHERE deed LIKE 'S%' AND character_id = ${cid}`);
      sql(`UPDATE characters SET x = ${x}, y = ${y}, hitpoints = 99 WHERE id = ${cid}`);
    });
    page = await open(phone);
    await page.click('#tabs [data-t=pack]');
    await wait((k) => globalThis.HOLLOWMERE_DEBUG.mons().some((s) => s.k === k), kind);
    await drawn();
        // bosses pace about their lair, so aim at where this one is now
    const at = await page.evaluate((k) => {
      const b = globalThis.HOLLOWMERE_DEBUG.mons().find((s) => s.k === k);
      const cv = [...document.querySelectorAll('canvas')].sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0], r = cv.getBoundingClientRect();
      // the first of its middle, chest and legs that no box covers
      for (const h of [1.6, 2.2, 1, 2.8]) {
        const p = globalThis.HOLLOWMERE_DEBUG.screen(b.x, b.y, h);
        if (p && document.elementFromPoint(p[0] + r.left, p[1] + r.top) === cv) return [p[0] + r.left, p[1] + r.top];
      }
      return null;
    }, kind);
    if (at) {
      await page.touchscreen.tap(at[0], at[1]);
      await page.waitForFunction(() => document.getElementById('chatlog').textContent.includes('takes no notice of you'), undefined, { timeout: 60_000, polling: 200 }).then(() => console.log(`✓ ${kind} is seen and tapped`), async () => hidden.push(`${kind}: the tap did not reach it (${await page.evaluate((at) => `${document.getElementById('hint')?.textContent} | ${document.getElementById('chatlog').textContent.slice(-200)} | ${document.elementFromPoint(at[0], at[1])?.id} ${at} | ${JSON.stringify(globalThis.HOLLOWMERE_DEBUG.pos())}`, at)})`));
    } else hidden.push(`${kind}: off the screen or under a box`);
    await page.screenshot({ path: `${OUT}/lair_${kind}.png` });
    await page.context().close();
  }
  check(!hidden.length, `every boss can be tapped in its lair ${hidden.join('; ')}`);
} catch (e) {
  failed = true;
  console.error(e);
  await page?.screenshot({ path: `${OUT}/failure.png` }).catch(() => {});
} finally {
  await browser?.close();
  cleanup();
}
process.exit(failed ? 1 : 0);
