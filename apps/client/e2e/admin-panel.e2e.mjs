// The staff panel in the game, which is the admin page framed: owner on a computer and a phone, a moderator, a player.
// Needs PostgreSQL and Redis running (DATABASE_URL, REDIS_URL) and Chrome (CHROME_PATH).
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import '../../../packages/world/dist/node.js';
import { World } from '../../../packages/world/dist/index.js';

// Each port can be moved, so that two copies of the repository can run this side by side.
const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8097), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4197), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2532);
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
const shots = process.env.SHOTS ?? '/tmp/t';
mkdirSync(shots, { recursive: true });
const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-qtAc', q]).toString().trim();
const check = (ok, what) => { console.log(`${ok ? '✓' : '✗'} ${what}`); if (!ok) failed = true; };
try {
  for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok) break; } catch {} await sleep(200); }
  const id = Date.now().toString(36).slice(-5);
  const users = ['Owner', 'Mod', 'Bree'].map((n) => ({ name: `${n}${id}`, email: `${n.toLowerCase()}${id}@example.com`, password: 'correct horse battery' }));
  for (const u of users) { const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true }); if (r.error) throw new Error(JSON.stringify(r)); await api('/auth/verify-email', { token: await token(u.email) }); }
  const [owner, mod, bree] = users;
  sql(`UPDATE accounts SET role = 'admin' WHERE email = '${owner.email}'; UPDATE accounts SET role = 'moderator' WHERE email = '${mod.email}'`);
  const [breeAccount, breeChar] = sql(`SELECT a.id, c.id FROM accounts a JOIN characters c ON c.account_id = a.id WHERE a.email = '${bree.email}'`).split('|');
  sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) VALUES (${breeChar}, 'bank', 0, 'coins', 5000), (${breeChar}, 'bank', 1, 'tin_ore', 1)`);
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  async function enter(u, opts) {
    const page = await (await browser.newContext(opts)).newPage();
    page.setDefaultTimeout(300_000);
    page.setDefaultNavigationTimeout(600_000);
    await page.addInitScript(() => localStorage.setItem('hm_quality', 'low'));
    page.on('pageerror', (e) => { console.error('page error:', e.message); failed = true; });
    await page.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' });
    await page.fill('#le', u.email);
    await page.fill('#lp', u.password);
    await page.click('#do-login');
    await page.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { timeout: 300_000 });
    await page.evaluate(() => document.getElementById('intro')?.classList.remove('open'));
    return page;
  }
  const settings = async (page) => { await page.evaluate(() => document.querySelector('#tabs [data-t=menu]').click()); };
  const desk = { viewport: { width: 1100, height: 750 } }, phone = { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };

  for (const [device, opts] of [['computer', desk], ['phone', phone]]) {
    const page = await enter(owner, opts);
    await settings(page);
    await page.click('#staffbtn');
    const f = page.frameLocator('#adm iframe');
    await f.locator('#tabs:not([hidden])').waitFor();
    check(true, `${device}: the owner's panel opens on the admin page, signed in`);
    check(await f.locator('#worldtab').isVisible(), `${device}: the owner has the World tab`);
    await page.screenshot({ path: `${shots}/${device}-today.png` });
    await f.locator('#tabs a[href="#players"]').click();
    await f.locator('input[type="search"]').fill(bree.name);
    await f.locator(`a[href="#player-${breeAccount}"]`).first().click();
    await f.locator(`a[href="#things-${breeAccount}"]`).waitFor();
    await page.screenshot({ path: `${shots}/${device}-player.png` });
    await f.locator(`a[href="#things-${breeAccount}"]`).click();
    const stack = f.locator('.stack[data-place="bank"]').filter({ hasText: /coins/i });
    await stack.click();
    await page.screenshot({ path: `${shots}/${device}-bank.png` });
    const had = Number(sql(`SELECT qty FROM item_slots WHERE character_id = ${breeChar} AND container = 'bank' AND item_key = 'coins'`));
    await f.locator('input[type="number"]').fill('100');
    const takeBtn = f.locator('#seize');
    await takeBtn.click();
    check(Number(sql(`SELECT qty FROM item_slots WHERE character_id = ${breeChar} AND container = 'bank' AND item_key = 'coins'`)) === had, `${device}: one tap takes nothing`);
    await takeBtn.evaluate((b) => { if (!b.classList.contains('arm')) b.click(); b.click(); }); // the arming lapses after 4s, less than a click takes under software rendering
    for (let i = 0; i < 100 && Number(sql(`SELECT qty FROM item_slots WHERE character_id = ${breeChar} AND item_key = 'coins' AND container = 'bank'`)) !== had - 100; i++) await sleep(200);
    await page.screenshot({ path: `${shots}/${device}-took.png` });
    console.log('  had', had, 'now', sql(`SELECT qty FROM item_slots WHERE character_id = ${breeChar} AND item_key = 'coins' AND container = 'bank'`));
    check(Number(sql(`SELECT qty FROM item_slots WHERE character_id = ${breeChar} AND item_key = 'coins' AND container = 'bank'`)) === had - 100, `${device}: the second tap takes 100 coins`);
    await f.locator(`a[href="#player-${breeAccount}"]`).first().click();
    await f.locator(`a[href="#quests-${breeAccount}"]`).click();
    await f.getByText(/Renown/).first().waitFor();
    await sleep(500);
    await page.screenshot({ path: `${shots}/${device}-quests.png` });
    await f.locator(`a[href="#player-${breeAccount}"]`).first().click();
    await f.locator(`a[href="#history-${breeAccount}"]`).click();
    await f.locator('#lines .thread').first().waitFor();
    check(await f.locator('#lines').getByText('Taken by staff').count() > 0, `${device}: the history shows what staff took`);
    await page.screenshot({ path: `${shots}/${device}-history.png` });
    // as the daily copy would have it: 500 more coins than now, and an item since gone
    sql(`DELETE FROM character_snapshots WHERE character_id = ${breeChar}; INSERT INTO character_snapshots (character_id, day, items, at) SELECT ${breeChar}, to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD'), jsonb_agg(jsonb_build_object('item', item_key, 'qty', CASE WHEN item_key = 'coins' AND container = 'bank' THEN qty + 500 ELSE qty END)), now() - interval '2 hours' FROM item_slots WHERE character_id = ${breeChar}`);
    await f.locator(`a[href="#player-${breeAccount}"]`).first().click();
    await f.locator(`a[href="#restore-${breeAccount}"]`).click();
    const give = f.locator('#lost [data-back]').first();
    await give.waitFor();
    await page.screenshot({ path: `${shots}/${device}-restore.png` });
    await give.evaluate((b) => { b.click(); b.click(); });
    await f.getByText('They have everything they had then.').waitFor();
    check(true, `${device}: what was missing is given back, once`);
    await f.locator(`a[href="#player-${breeAccount}"]`).first().click();
    const freeze = f.locator('#freeze');
    await freeze.waitFor();
    await freeze.evaluate((b) => { b.click(); b.click(); });
    await f.getByText('they cannot trade, list, buy or drop').waitFor();
    check(sql(`SELECT frozen FROM characters WHERE id = ${breeChar}`) === 't', `${device}: the account is frozen`);
    await freeze.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${shots}/${device}-freeze.png` });
    await f.locator('#freeze').evaluate((b) => { b.click(); b.click(); });
    await f.getByRole('button', { name: 'Freeze trading' }).waitFor();
    // a windfall, as the history would record it
    sql(`INSERT INTO item_history (character_id, item_key, delta, gain, reason, hour) VALUES (${breeChar}, 'coins', 250000, true, 'work', date_trunc('hour', now())) ON CONFLICT DO NOTHING`);
    await f.locator('#tabs a[href="#today"]').click();
    await f.locator('#watch .said').first().waitFor();
    check(await f.locator('#watch').getByText(bree.name).count() > 0, `${device}: the windfall is flagged on Today`);
    await f.locator('#restart').click();
    await f.locator('#count').waitFor();
    await f.locator('#count').evaluate((b) => { b.click(); b.click(); });
    await f.getByText('Countdown started.').waitFor();
    check(true, `${device}: the restart warning starts`);
    await f.locator('#restart').click();
    await f.locator('#calloff').waitFor();
    await page.screenshot({ path: `${shots}/${device}-today-safety.png` });
    await f.locator('#calloff').evaluate((b) => { b.click(); b.click(); });
    await f.getByText('Called off.').waitFor();
    await page.click('#adm .adm-top button');
    check(await page.locator('#adm').count() === 0, `${device}: Close puts the game back`);
    if (device === 'computer') {
      await page.fill('#chatin', '/give');
      await page.press('#chatin', 'Enter');
      console.log('  after /give', await page.evaluate(() => JSON.stringify({ v: document.getElementById('chatin').value, adm: !!document.getElementById('adm'), log: document.getElementById('chatlog').textContent.slice(-200) })));
      await page.frameLocator('#adm iframe').locator('#give').waitFor({ timeout: 60_000 }).catch(async (e) => { await page.screenshot({ path: `${shots}/give-failed.png` }); console.log('frame:', await page.locator('#adm iframe').getAttribute('src').catch(() => 'no panel')); throw e; });
      check(true, '/give opens your own player screen');
      await page.click('#adm .adm-top button');
    }
    await page.context().close();
  }
  const m = await enter(mod, desk);
  await settings(m);
  await m.click('#staffbtn');
  const mf = m.frameLocator('#adm iframe');
  await mf.locator('#tabs:not([hidden])').waitFor();
  check(!(await mf.locator('#worldtab').isVisible()), 'a moderator has no World tab');
  await m.evaluate((n) => { document.querySelector('#adm iframe').contentWindow.location.hash = `player-${n}`; }, breeAccount);
  await mf.locator('h2').filter({ hasText: bree.name }).waitFor();
  check(await mf.locator(`a[href="#things-${breeAccount}"], a[href="#quests-${breeAccount}"]`).count() === 0, 'a moderator sees no bag, bank or quest tools');
  await m.context().close();
  const p = await enter(bree, desk);
  await settings(p);
  check(await p.locator('#staffbtn').count() === 0, 'a player has no staff button');
} catch (e) {
  console.error(e); failed = true;
} finally {
  cleanup();
  process.exit(failed ? 1 : 0);
}
