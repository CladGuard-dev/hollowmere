// The Charter screen and Royal Writs as a player sees them, on a phone-sized screen and a PC one, against the real server
// with CHARTER=on.
// Needs PostgreSQL and Redis running (DATABASE_URL, REDIS_URL), a build of the server and client, psql and
// Chrome (CHROME_PATH). The price record in the pictures is sample data written by this script.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { RENOWN_BY_TIER, loadGameData } from '@hollowmere/game-data';
import { World } from '@hollowmere/world';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8097), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4197), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2532);
const OUT = process.env.E2E_SHOTS ?? '/tmp/chartershots';
const ONLY = process.env.E2E_ONLY?.split(',');
mkdirSync(OUT, { recursive: true });
const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const env = { ...process.env, NODE_ENV: 'development', CHARTER: process.env.E2E_CHARTER ?? 'on', STRIPE_SECRET_KEY: 'sk_test_not_a_real_key', STRIPE_WEBHOOK_SECRET: 'whsec_test_only', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
const server = spawn('node', ['../server/dist/main.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
const web = spawn('pnpm', ['exec', 'vite', 'preview', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
const cleanup = () => { server.kill(); try { process.kill(-web.pid); } catch {} smtp.close(); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cleanup(); process.exit(1); });
const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
const token = async (to) => { const mail = () => inbox.filter((m) => m.to === to).at(-1); for (let i = 0; i < 100 && !mail(); i++) await sleep(200); if (!mail()) throw new Error(`no verification email reached ${to}`); const b = mail().body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))); return b.match(/token=([A-Za-z0-9_-]{20,})/)[1]; };
const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' });

const world = new World(), data = loadGameData(), W = world.W;
function beside(x, y) {
  for (let r = 1; r < 6; r++) for (let dy = r; dy >= -r; dy--) for (let dx = -r; dx <= r; dx++) if (world.passable(x + dx, y + dy)) return [x + dx, y + dy];
  throw new Error(`nowhere to stand by ${x},${y}`);
}
function nearest(match, from = world.spawn) {
  let best = -1, far = Infinity;
  for (let i = 0; i < world.data.obj.length; i++) {
    const o = world.data.obj[i];
    if (!o || !match(o)) continue;
    const d = Math.hypot((i % W) - from.x, Math.floor(i / W) - from.y);
    if (d < far) (far = d), (best = i);
  }
  return { i: best, stand: beside(best % W, Math.floor(best / W)) };
}

const PHONE = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const PC = { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 };
const SKILLS = { fishing: 4470, mining: 2411, woodcutting: 2411, ranged: 388, hitpoints: 37224, defence: 37224 }; // levels 20, 15, 15, 5, 40, 40
let failed = false, browser;
const check = (ok, what) => { console.log(`${ok ? '  ok  ' : '  FAIL'} ${what}`); if (!ok) failed = true; };
try {
  for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok) break; } catch {} await sleep(200); }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  let n = 0;
  /** A fresh character standing at `at` with these things, logged in on `screen` with these markers on. */
  async function scene(screen, at, pack, { marks = {}, renown = 0 } = {}) {
    const id = `${Date.now().toString(36).slice(-5)}${n++}`;
    const u = { name: `Ec${id}`, email: `ec${id}@example.com`, password: 'correct horse battery' };
    const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
    if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
    await api('/auth/verify-email', { token: await token(u.email) });
    const cid = `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${u.name}')`;
    let have = 0;
    for (const d of data.deeds) {
      if (have >= renown || d.id === 'E00') continue;
      sql(`INSERT INTO character_deeds (character_id, deed, step, base, done) VALUES (${cid}, '${d.id}', 1, 0, true)`);
      have += RENOWN_BY_TIER[d.tier];
    }
    sql(`INSERT INTO character_deeds (character_id, deed, step, base, done) VALUES (${cid}, 'E00', 13, 0, true) ON CONFLICT (character_id, deed) DO UPDATE SET done = true, step = 13`); // through the starter courtyard
    sql(`UPDATE characters SET x = ${at[0]}, y = ${at[1]}, hitpoints = 40 WHERE id = ${cid}`);
    for (const [skill, xp] of Object.entries(SKILLS)) sql(`INSERT INTO character_skills (character_id, skill, xp) VALUES (${cid}, '${skill}', ${xp}) ON CONFLICT (character_id, skill) DO UPDATE SET xp = ${xp}`);
    sql(`DELETE FROM item_slots WHERE character_id = ${cid}`);
    for (const [slot, [container, item, qty]] of pack.entries()) sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) VALUES (${cid}, '${container}', ${container === 'equipment' ? 0 : slot}, '${item}', ${qty})`);

    const context = await browser.newContext(screen);
    const p = await context.newPage();
    const local = process.env.E2E_THREE_DIR; // where the CDN cannot be reached, an unpacked copy of three@0.128.0
    if (local) await p.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net/, (route) => {
      const url = route.request().url(), file = url.endsWith('three.min.js') ? 'build/three.min.js' : url.split('three@0.128.0/')[1];
      return route.fulfill({ path: `${local}/${file}`, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
    });
    await p.addInitScript((m) => {
      const real = Date.now.bind(Date), DAY = 24 * 60_000, off = (((13 / 24) * DAY - (real() % DAY)) + DAY) % DAY;
      Date.now = () => real() + off; // early afternoon, so the pictures are lit
      localStorage.setItem('hm_marks', JSON.stringify(m));
      localStorage.setItem('hm_quality', 'medium');
    }, marks);
    p.setDefaultTimeout(300_000);
    p.setDefaultNavigationTimeout(600_000);
    p.on('pageerror', (e) => { console.error('page error:', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); failed = true; });
    await p.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' });
    await p.fill('#le', u.email);
    await p.fill('#lp', u.password);
    await p.click('#do-login');
    await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { timeout: 300_000 });
    for (let i = 0; i < 4; i++) { await sleep(700); await p.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); }); }
    p.who = u.name;
    return p;
  }
  const shot = async (p, name) => { await sleep(3000); await p.screenshot({ path: `${OUT}/${name}.png` }); console.log(`  picture: ${name}`); };
  const said = (p, re) => p.waitForFunction((s) => new RegExp(s).test(document.getElementById('chatlog').textContent), re.source, { timeout: 60_000 }).then(() => true, () => false);
  const interact = (p, i) => p.evaluate((x) => globalThis.HOLLOWMERE_NET.interact(x), i);
  const here = beside(world.spawn.x, world.spawn.y);
  for (const [screen, tag] of [[PHONE, 'phone'], [PC, 'pc']]) {
    if (ONLY && !ONLY.includes(tag)) continue;
    let name;
    if (process.env.E2E_SITE) { // only the website's account page, which needs no game screen
      name = `Ew${Date.now().toString(36).slice(-6)}${n++}`;
      const email = `${name.toLowerCase()}@example.com`;
      await api('/auth/register', { email, password: 'correct horse battery', displayName: name, over13: true });
      await api('/auth/verify-email', { token: await token(email) });
      if (env.CHARTER === 'staff') { // first as a player, who must see the free Charter and nothing to buy; then as staff
        const q = await (await browser.newContext(screen)).newPage();
        q.setDefaultTimeout(120_000);
        q.on('pageerror', (e) => { console.error('page error:', e.message); failed = true; });
        await q.goto(`http://localhost:${WEB_PORT}/account`);
        await q.fill('#s-email', email);
        await q.fill('#s-pass', 'correct horse battery');
        await q.click('#f-signin [type=submit]');
        await q.waitForSelector('#charter:not([hidden])');
        const text = await q.textContent('#charter');
        check(!/£/.test(text) && (await q.locator('#charter button').count()) === 0, `${tag}: a player on the website sees the free Charter and nothing to buy`);
        await q.locator('#charter').screenshot({ path: `${OUT}/${tag}-site-player-card.png` });
        await q.context().close();
        sql(`UPDATE accounts SET role = 'admin' WHERE display_name = '${name}'`);
      }
    } else {
    const friend = await scene(screen, here, [], { renown: 12 });
    name = friend.who;
    await friend.context().close();
    const p = await scene(screen, here, [['inventory', 'royal_writ_30d', 2], ['inventory', 'royal_writ_14d', 1], ['inventory', 'writ_shard', 10]], { renown: 12 });
    const open = async () => {
      await p.evaluate(() => { document.getElementById('dlg').classList.remove('open'); });
      await p.click('#tabs [data-t="menu"]');
      await p.click('#ocharter');
      await p.waitForSelector('#box .ch');
    };
    await open();
    check(/You are a Wayfarer/.test(await p.textContent('#box')), `${tag}: a new account is a Wayfarer`);
    check(/Take up the Charter/.test(await p.textContent('#box')) && /Test payments only/.test(await p.textContent('#box')), `${tag}: the Charter is for sale, and says it is a test`);
    await shot(p, `${tag}-charter`);
    const size = screen.viewport;
    await p.setViewportSize({ width: size.width, height: tag === 'phone' ? 2100 : 1100 });
    await open();
    await shot(p, `${tag}-charter-whole`);
    check(await p.evaluate(() => { const b = document.querySelector('#box .ch'); return b.scrollWidth <= b.clientWidth + 1; }), `${tag}: nothing spills off the side`);
    await p.setViewportSize(size);

    // buying from inside the game: the request must be signed, or the server answers "Sign in first."
    let sent = null;
    await p.route('**/charter/checkout', (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      sent = route.request().headers().authorization ?? '';
      return route.fulfill(sent.startsWith('Bearer ') ? { json: { url: `http://localhost:${WEB_PORT}/play.html#paid` } } : { status: 401, json: { message: 'Sign in first.' } });
    });
    await open();
    await p.click('#box [data-pay="charter"]');
    for (let i = 0; i < 100 && sent === null; i++) await sleep(100);
    check(sent?.startsWith('Bearer '), `${tag}: buying inside the game sends the player's sign-in`);
    if (!sent?.startsWith('Bearer ')) await p.unroute('**/charter/checkout');
    else { // off to the stand-in payment page and back, which loads the game again
      await p.waitForURL(/#paid/);
      await p.unroute('**/charter/checkout');
      await p.reload({ waitUntil: 'domcontentloaded' });
      if (await p.isVisible('#do-login')) { await p.fill('#le', `${p.who.toLowerCase()}@example.com`); await p.fill('#lp', 'correct horse battery'); await p.click('#do-login'); }
      await p.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { timeout: 300_000 });
      for (let i = 0; i < 4; i++) { await sleep(700); await p.evaluate(() => { for (const n of ['dlg', 'intro']) document.getElementById(n).classList.remove('open'); }); }
    }

    await p.click('#tabs [data-t="pack"]').catch(() => {});
    await p.evaluate(() => { document.getElementById('dlg').classList.remove('open'); });
    await p.click('#tabs [data-t="pack"]');
    await p.click('#panel [data-p="0"]');
    await p.waitForSelector('#sheet.open');
    check(/Redeem/.test(await p.textContent('#sheet')) && !/Drop/.test(await p.textContent('#sheet')), `${tag}: a Writ offers Redeem and Gift, and no Drop`);
    await shot(p, `${tag}-writ-menu`);
    await p.click('#sheet button:has-text("Gift")');
    await p.fill('#ch-to', name);
    await p.locator('#box [data-nogift]').scrollIntoViewIfNeeded();
    await shot(p, `${tag}-gift`);
    await p.click('#box [data-giftdays="royal_writ_30d"]');
    check(await said(p, /is sent to/), `${tag}: the Writ is sent`);
    check(sql(`SELECT sum(qty) FROM item_slots s JOIN characters c ON c.id = s.character_id WHERE c.name = '${name}' AND item_key = 'royal_writ_30d'`).trim() === '1', `${tag}: and arrives`);
    await open();
    await p.click('#box [data-craft]');
    check(await said(p, /Ten shards under one seal/), `${tag}: ten shards make a Writ`);
    await open();
    await p.click('#box [data-redeem="royal_writ_14d"]');
    await p.click('#box [data-redeem="royal_writ_14d"]');
    await p.waitForFunction(() => /Charter Patron/.test(document.querySelector('#box .ch')?.textContent ?? ''), null, { timeout: 60_000 });
    check(true, `${tag}: redeeming turns a Wayfarer into a Patron on screen`);
    await shot(p, `${tag}-patron`);
    await p.context().close();
    }

    // the same account on the website's account page
    const w = await (await browser.newContext(screen)).newPage();
    w.setDefaultTimeout(120_000);
    w.on('pageerror', (e) => { console.error('page error:', e.message); failed = true; });
    await w.goto(`http://localhost:${WEB_PORT}/account`);
    await w.fill('#s-email', `${name.toLowerCase()}@example.com`);
    await w.fill('#s-pass', 'correct horse battery');
    await w.click('#f-signin [type=submit]');
    await w.waitForSelector('#charter:not([hidden])');
    const card = () => w.textContent('#charter');
    check(/not active/.test(await card()) && /Join · £3\.99/.test(await card()) && /Test payments only/.test(await card()), `${tag}: the website sells the Charter, and says it is a test`);
    check(/30-day Writ · £4\.99/.test(await card()) && /14-day Writ · £2\.79/.test(await card()) && (await card()).includes(`goes to the bank of ${name}`), `${tag}: both Writs are for sale there, naming who receives them`);
    check(!(await w.isVisible('#ch-manage')), `${tag}: nothing to manage before paying`);
    // Stripe's own page is stood in for: what is checked is that the button asks for the right thing and goes there
    let asked = null;
    await w.route('**/charter/checkout', (route) => { asked = route.request().postDataJSON(); return route.fulfill({ json: { url: `http://localhost:${WEB_PORT}/account?paid=1` } }); });
    await shot(w, `${tag}-site-charter`);
    await w.locator('#charter').screenshot({ path: `${OUT}/${tag}-site-charter-card.png` });
    await w.click('#ch-join');
    await w.waitForSelector('#paidnote:not([hidden])');
    check(asked?.product === 'charter' && asked?.from === 'site', `${tag}: the button asks for the Charter from the website, and Stripe sends the buyer back`);
    // a month paid, as the signed message would record it
    const account = `(SELECT id FROM accounts WHERE display_name = '${name}')`;
    sql(`INSERT INTO account_charter (account_id, until) VALUES (${account}, now() + interval '31 days') ON CONFLICT (account_id) DO UPDATE SET until = excluded.until`);
    sql(`INSERT INTO charter_subscriptions (subscription, account_id, customer) VALUES ('sub_e2e_${name}', ${account}, 'cus_e2e')`);
    await w.reload();
    await w.waitForSelector('#ch-manage:not([hidden])');
    check(/active until/.test(await card()) && /renews/.test(await card()) && !(await w.isVisible('#ch-join')), `${tag}: a paying account sees it is active, renews, and can cancel`);
    check(await w.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${tag}: the account page does not spill off the side`);
    await w.locator('#charter').screenshot({ path: `${OUT}/${tag}-site-patron-card.png` });
    await w.screenshot({ path: `${OUT}/${tag}-site-account-whole.png`, fullPage: true });
    await w.context().close();
  }
} catch (e) {
  failed = true;
  console.error(e);
} finally {
  await browser?.close();
  cleanup();
}
console.log(failed ? 'FAILED' : 'PASSED');
process.exit(failed ? 1 : 0);
