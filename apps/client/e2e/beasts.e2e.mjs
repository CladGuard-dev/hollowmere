// Taming, Riding and Companion against the real server, on a phone-sized screen and a PC one: a Pack Mule worn
// down and caught, ridden with its saddle, companions at heel and the Beasts page. Needs what wardenry.e2e.mjs needs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { World, spawnMonsters, spawnBeasts, TILE } from '@hollowmere/world';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8097), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4197), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2532);
const OUT = process.env.E2E_SHOTS ?? '/tmp/beastshots', ONLY = (process.env.E2E_ONLY ?? 'tame,ride,pets,journal').split(','), SCREENS = (process.env.E2E_SCREEN ?? 'phone,pc').split(',');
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
let failed = false, page, browser;
try {
  await up();
  const id = Date.now().toString(36).slice(-5);
  const u = { name: `Bea${id}`, email: `bea${id}@example.com`, password: 'correct horse battery' };
  const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
  if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
  await api('/auth/verify-email', { token: await token(u.email) });
  const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' });
  const cid = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}')`;

  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const open = async (screen) => {
    // many sign-ins in a row would trip the sign-in limit: this database's Redis is the check's own
    if (process.env.REDIS_URL) execFileSync('redis-cli', ['-u', process.env.REDIS_URL, 'flushdb']);
    const context = await browser.newContext(screen === 'phone' ? { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 });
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
  const wait = (fn, arg, timeout = 180_000) => page.waitForFunction(fn, arg, { timeout, polling: 200 });
  const shot = async (name) => { await sleep(2500); await page.screenshot({ path: `${OUT}/${name}.png` }); console.log(`  picture: ${name}`); };
  const near = () => page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.look(0.7, 0.78, 9));
  const check = (ok, what) => { if (!ok) throw new Error(`failed: ${what}`); console.log(`✓ ${what}`); };

  const world = new World();
  const wild = spawnMonsters(world), herds = spawnBeasts(world, new Set(wild.map((s) => s.y * world.W + s.x)));
  const mule = herds.find((m) => m.kind === 'moor_mule');
  const place = (x, y) => sql(`UPDATE characters SET x = ${x}, y = ${y} WHERE id = ${cid}`);
  const xp = (skills, v) => sql(`UPDATE character_skills SET xp = ${v} WHERE skill IN (${skills.map((s) => `'${s}'`)}) AND character_id = ${cid}`);
  const give = (rows) => {
    sql(`DELETE FROM item_slots WHERE character_id = ${cid}`);
    for (const [container, slot, item, qty] of rows) sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) SELECT ${cid}, '${container}', ${slot}, '${item}', ${qty}`);
  };
  const roster = (row) => sql(`INSERT INTO character_beasts (character_id, data) SELECT ${cid}, '${JSON.stringify(row)}'::jsonb ON CONFLICT (character_id) DO UPDATE SET data = excluded.data`);

  page = await open('phone'); // makes the character and its skill rows
  await page.context().close();

  for (const screen of SCREENS) {
    if (ONLY.includes('tame')) {
      await stopped(() => {
        place(mule.x + 1, mule.y);
        sql(`DELETE FROM character_deeds WHERE deed = 'E00' AND character_id = ${cid}`);
        sql(`DELETE FROM character_beasts WHERE character_id = ${cid}`);
        xp(['attack', 'strength', 'defence'], 0);
        xp(['hitpoints'], 2_000_000); // a new character can be kicked to death before the mule tires
        sql(`UPDATE characters SET hitpoints = 99 WHERE id = ${cid}`); // an earlier fight's wounds are kept in the database
        give([['inventory', 0, 'snare_net', 3], ['inventory', 3, 'grain_mash', 3]]);
      });
      page = await open(screen);
      await near();
      const sid = (await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.wild('moor_mule'))).sid;
      await page.evaluate((s) => globalThis.HOLLOWMERE_DEBUG.attackWild(s), sid);
      await page.waitForSelector('#bthrow:not([hidden])', { timeout: 400_000 });
      await shot(`${screen}_1_tame_window`);
      check(true, 'the Tame Window opens and offers a throw');
      // the chance is under one in two: keep at it while the window holds and there are nets
      for (let i = 0; i < 3; i++) {
        const open = await page.locator('#bthrow:not([hidden])').count();
        if (!open) break;
        await page.locator('#bthrow').click({ force: true }).catch(() => {});
        await sleep(3500);
        if (await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.beast()?.list.length)) break;
      }
      console.log('  tamed:', await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.beast()?.list.length));
      await page.context().close();
    }

    if (ONLY.includes('ride')) {
      for (const [kind, saddle] of [['pack_mule', 'saddle_tin'], ['fernwick_stag', 'saddle_iron'], ['bog_strider', 'saddle_cobalt'], ['cinder_hound', 'saddle_gold'], ['gloomdrake_whelp', 'saddle_gloomstone']]) {
        if (screen === 'pc' && kind !== 'pack_mule' && kind !== 'cinder_hound') continue;
        await stopped(() => {
          place(mule.x, mule.y + 3);
          sql(`DELETE FROM character_deeds WHERE deed = 'E00' AND character_id = ${cid}`);
          xp(['riding', 'taming', 'companion', 'hitpoints'], 2_000_000);
          give([['mount', 0, saddle.replace('saddle_gold', 'saddle_goldplate'), 1]]);
          roster({ nextId: 2, list: [{ id: 1, s: kind }], mount: 1, companion: null, stamina: 100, fetch: true });
        });
        page = await open(screen);
        await near();
        await page.waitForSelector('#bride:not([hidden])');
        await page.click('#bride');
        await wait(() => globalThis.HOLLOWMERE_DEBUG.beast()?.mounted);
        await shot(`${screen}_2_ride_${kind}`);
        check(true, `${kind} is ridden`);
        if (kind === 'pack_mule') {
          const [x, y] = await page.evaluate(() => globalThis.HOLLOWMERE_DEBUG.drawn());
          await page.evaluate(([x, y]) => globalThis.HOLLOWMERE_DEBUG.walkTo(x, y), [Math.round(x) + 6, Math.round(y)]);
          await wait((from) => Math.abs(globalThis.HOLLOWMERE_DEBUG.drawn()[0] - from) >= 4, x);
          check(true, 'the mule carries its rider');
        }
        await page.context().close();
      }
    }

    if (ONLY.includes('pets')) {
      for (const kind of ['ashen_fox', 'glow_moth', 'thornwolf_pup', 'relic_solari', 'relic_umbral', 'relic_tempest']) {
        if (screen === 'pc' && kind !== 'thornwolf_pup') continue;
        await stopped(() => {
          place(mule.x, mule.y + 3);
          sql(`DELETE FROM character_deeds WHERE deed = 'E00' AND character_id = ${cid}`);
          give([]);
          roster({ nextId: 2, list: [{ id: 1, s: kind }], mount: null, companion: 1, stamina: 100, fetch: true });
        });
        page = await open(screen);
        await page.evaluate((d) => globalThis.HOLLOWMERE_DEBUG.look(2.6, 0.62, d), kind.startsWith('relic') ? 6.2 : 7);
        await shot(`${screen}_3_pet_${kind}`);
        await page.context().close();
      }
    }

    // Where the Ride and Throw buttons sit at several sizes: nothing on top of anything, and the player uncovered.
    if (ONLY.includes('layout') && screen === SCREENS[0]) {
      await stopped(() => {
        place(mule.x, mule.y + 3);
        sql(`DELETE FROM character_deeds WHERE deed = 'E00' AND character_id = ${cid}`);
        give([['mount', 0, 'saddle_tin', 1]]);
        roster({ nextId: 2, list: [{ id: 1, s: 'pack_mule' }], mount: 1, companion: null, stamina: 100, fetch: true });
      });
      for (const [w, h] of [[360, 640], [360, 740], [390, 844], [430, 932], [844, 390], [1366, 768]]) {
        const touch = w < 900;
        page = await open(touch ? 'phone' : 'pc');
        await page.setViewportSize({ width: w, height: h });
        await near();
        await page.waitForSelector('#bride:not([hidden])');
        await sleep(2500);
        const seen = await page.evaluate(() => {
          // the throw button only shows in a fight: hold it open to measure it
          const t = document.getElementById('bthrow');
          t.hidden = false; t.querySelector('small').textContent = 'Pack Mule · 70%';
          const box = (id) => { const e = document.querySelector(id), r = e?.getBoundingClientRect(); return r && r.width && !e.hidden ? [r.left, r.top, r.right, r.bottom] : null; };
          const out = {};
          for (const id of ['#bthrow', '#bride', '#emotebtn', '#emoteslots', '#orbs', '#track', '#chat', '#mini']) out[id] = box(id);
          const D = globalThis.HOLLOWMERE_DEBUG, [x, y] = D.drawn(), v = document.getElementById('view').getBoundingClientRect();
          const feet = D.screen(x, y, 0), head = D.screen(x, y, 1.9);
          out.player = [v.left + feet[0] - 24, v.top + head[1], v.left + feet[0] + 24, v.top + feet[1]];
          return out;
        });
        const hit = (a, b) => a && b && a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
        const clashes = [];
        for (const mine of ['#bthrow', '#bride']) for (const [other, r] of Object.entries(seen)) if (other !== mine && !(mine === '#bride' && other === '#bthrow') && hit(seen[mine], r)) clashes.push(`${mine} on ${other}`);
        await page.screenshot({ path: `${OUT}/layout_${w}x${h}.png` });
        console.log(`  ${w}x${h}: ${clashes.join(', ') || 'clear'}`, JSON.stringify(Object.fromEntries(Object.entries(seen).map(([k, r]) => [k, r?.map(Math.round) ?? null]))));
        await page.context().close();
      }
    }

    if (ONLY.includes('journal')) {
      await stopped(() => {
        give([['mount', 0, 'saddle_tin', 1], ['mount', 1, 'ash_logs', 1], ['inventory', 0, 'crate_cinder_hound', 1], ['inventory', 1, 'snare_net', 4], ['inventory', 2, 'leather_tether', 2], ['inventory', 3, 'gloom_bridle', 1], ['inventory', 4, 'grain_mash', 8], ['inventory', 5, 'hearth_pie', 3], ['inventory', 6, 'tide_lure', 2], ['inventory', 7, 'calming_draught', 2], ['inventory', 8, 'saddle_voidalloy', 1], ['inventory', 9, 'crate_relic_umbral', 1]]);
        roster({ nextId: 4, list: [{ id: 1, s: 'pack_mule' }, { id: 2, s: 'ashen_fox' }, { id: 3, s: 'bog_strider' }], mount: 1, companion: 2, stamina: 64, fetch: true });
      });
      page = await open(screen);
      await shot(`${screen}_4_pack`);
      await page.click('#tabs [data-t=quests]');
      await page.click('#panel [data-j=beasts]');
      await page.waitForSelector('#panel .bs-card');
      await shot(`${screen}_5_beasts`);
      await page.locator('#panel .bs-lore').first().evaluate((e) => e.scrollIntoView({ block: 'start' }));
      await shot(`${screen}_6_bestiary`);
      await page.context().close();
    }
  }
} catch (e) {
  failed = true;
  console.error(e);
  if (page && !page.isClosed()) await page.screenshot({ path: `${OUT}/failed.png` }).catch(() => {});
} finally {
  await browser?.close();
  cleanup();
}
process.exit(failed ? 1 : 0);
