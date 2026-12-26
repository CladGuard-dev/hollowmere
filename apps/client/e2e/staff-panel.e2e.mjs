// The staff panel in the game, on a phone and a computer: an owner, a moderator and two players.
// Needs PostgreSQL and Redis running (DATABASE_URL, REDIS_URL) and Chrome (CHROME_PATH).
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import '../../../packages/world/dist/node.js';
import { World } from '../../../packages/world/dist/index.js';

// Each port can be moved, so that two copies of the repository can run this side by side.
const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8097), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4197), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2537);
const OUT = process.env.E2E_SHOTS ?? '/tmp/staffshots';
mkdirSync(OUT, { recursive: true });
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

let browser, failed = false;
try {
  for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok) break; } catch {} await sleep(200); }
  const id = Date.now().toString(36).slice(-4);
  const users = ['Warden', 'Modra', 'Ashgrin', 'Redfen'].map((n) => ({ name: `${n}${id}`, email: `${n.toLowerCase()}${id}@example.com`, password: 'correct horse battery' }));
  const [owner, mod, pest, plain] = users;
  for (const u of users) { const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' }); if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`); await api('/auth/verify-email', { token: await token(u.email) }); }
  const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-qtAc', q], { encoding: 'utf8' }).trim();
  const { spawn: village } = new World();
  sql(`DELETE FROM character_deeds WHERE deed = 'E00'; UPDATE characters SET x = ${village.x}, y = ${village.y}; UPDATE accounts SET role='admin' WHERE display_name='${owner.name}'; UPDATE accounts SET role='moderator' WHERE display_name='${mod.name}'`);
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const check = (ok, what) => { if (!ok) throw new Error(`failed: ${what}`); console.log(`✓ ${what}`); };
  const enter = async (u, opts) => {
    const page = await (await browser.newContext(opts)).newPage();
    page.setDefaultTimeout(300_000);
    await page.addInitScript(() => localStorage.setItem('hm_quality', 'low')); // several windows share one software renderer
    page.on('pageerror', (e) => { console.error('page error:', e.message); failed = true; });
    await page.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded' });
    await page.fill('#le', u.email); await page.fill('#lp', u.password); await page.click('#do-login');
    await page.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online());
    await sleep(3000);
    await page.evaluate(() => document.getElementById('intro').classList.remove('open'));
    return page;
  };
  const phone = { viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
  const small = { viewport: { width: 600, height: 500 } };
  const settings = (page) => page.click('#tabs [data-t=menu]');
  const shot = async (page, name) => { await sleep(700); await page.screenshot({ path: `${OUT}/${name}.png` }); };
  const open = async (page) => { await settings(page); await page.click('#staffbtn'); await page.waitForSelector('#sp-people [data-person]'); };
  const person = async (page, u) => { await page.click(`#sp-people [data-person]:has-text("${u.name}")`); await page.waitForSelector(`.sp-top h2:text-is("${u.name}")`); };
  const said = (page, text) => page.waitForFunction((t) => document.getElementById('sp-say')?.textContent.includes(t), text);
  const dbId = (u) => Number(sql(`SELECT id FROM accounts WHERE display_name='${u.name}'`));

  const player = await enter(plain, small);
  await settings(player);
  check(!(await player.$('#staffbtn')) && !(await player.$('#adminbtn')), 'a player sees no staff button');
  check(!(await player.$('#tabs [data-t=menu][data-n]')), 'and no report count');
  const refused = await player.evaluate(async (target) => { const out = []; for (const [m, p, b] of [['GET', '/admin/players'], ['POST', '/admin/kick', { accountId: target }], ['POST', '/admin/announce', { text: 'hello' }]]) { try { await globalThis.HOLLOWMERE_NET.authed(m, p, b); out.push('allowed'); } catch (e) { out.push(e.message); } } return out; }, dbId(owner));
  check(refused.every((r) => r === 'Your role cannot do that.'), 'the server refuses a player');
  await enter(pest, small);

  await player.evaluate((name) => globalThis.HOLLOWMERE_NET.authed('POST', '/reports', { name, category: 'harassment', note: 'kept asking where I live' }), pest.name);

  const m = await enter(mod, phone);
  await m.waitForSelector('#tabs [data-t=menu][data-n]');
  check(!(await m.$('#adminbtn')), 'the button above the chat is gone');
  await settings(m);
  check((await m.textContent('#staffbtn')).startsWith('Staff panel'), 'a mod finds it in Settings');
  await shot(m, 'phone-1-settings');
  await m.click('#staffbtn'); await m.waitForSelector('#sp-people [data-person]');
  await shot(m, 'phone-2-panel');
  await m.fill('#sp-find', owner.name); await m.click('#sp-findb'); await person(m, owner);
  check(!(await m.$('[data-act=ban]')) && !(await m.$('[data-act=warn]')) && !(await m.$('#sp-owner')), 'a mod cannot moderate the owner and has no owner tools');
  await m.click('#sp-back'); await m.waitForSelector('#sp-people [data-person]');
  await person(m, pest);
  check(!(await m.$('#sp-owner')), 'a mod gets no item or level tools');
  await shot(m, 'phone-3-player');
  await m.fill('#sp-warn', 'Stop asking people where they live.'); await m.click('[data-act=warn]'); await said(m, 'Warning sent.');
  check(sql(`SELECT count(*) FROM audit_log WHERE action='staff.warn' AND target='${dbId(pest)}'`) === '1', 'the warning is logged');
  await m.click('[data-act=ban]'); await m.click('[data-hours="168"]'); await m.waitForSelector('#sp-yes');
  check(sql(`SELECT banned_until IS NULL FROM accounts WHERE id=${dbId(pest)}`) === 't', 'nothing happens before the confirmation');
  await shot(m, 'phone-4-confirm');
  await m.click('#sp-yes'); await said(m, 'Banned for 7 days.');
  check(sql(`SELECT banned_until > now() FROM accounts WHERE id=${dbId(pest)}`) === 't', 'the ban lands once confirmed');
  await m.waitForSelector('[data-act=unban]');
  await m.click('[data-act=unban]'); await m.click('#sp-yes'); await said(m, 'Unbanned.');
  check(true, 'and can be lifted');
  await m.click('#sp-back'); await m.fill('#sp-find', pest.name.slice(0, 5)); await m.click('#sp-findb');
  await m.waitForSelector(`#sp-people [data-person]:has-text("${pest.name}")`);
  check(true, 'someone offline can be found by name');

  await m.close(); await player.close(); // fewer windows drawing
  const a = await enter(owner, phone);
  await open(a);
  await a.fill('#sp-ann', 'The fair opens at dusk.'); await a.click('#sp-annb'); await a.click('#sp-yes'); await said(a, 'Announced to');
  check(sql(`SELECT count(*) FROM audit_log WHERE action='staff.announce' AND actor_account_id=${dbId(owner)}`) === '1', 'the announcement is logged');
  await person(a, owner);
  await a.click('#sp-owner summary'); await a.fill('#sp-item', 'tin shortsword'); await a.click('#sp-items [data-add]');
  await a.click('#sp-give'); await a.click('#sp-yes'); await said(a, 'Given.');
  check(true, 'the owner can still give an item');
  await a.selectOption('#sp-skill', { index: 0 }); await a.fill('#sp-lvl', '5'); await a.click('#sp-setlvl'); await a.click('#sp-yes'); await said(a, 'is now 5.');
  check(true, 'and set a level');
  await shot(a, 'phone-5-owner');
  await a.fill('#chatin', '/give', { force: true }).catch(() => {});
  await a.evaluate(() => { const i = document.getElementById('chatin'); i.hidden = false; i.value = '/give'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); });
  await a.waitForSelector('#sp-owner[open]');
  check(true, 'typing /give opens the owner tools');

  await a.close();
  const desk = await enter(owner, { viewport: { width: 1280, height: 800 } });
  await settings(desk); await shot(desk, 'desk-1-settings');
  await desk.click('#staffbtn'); await desk.waitForSelector('#sp-people [data-person]'); await shot(desk, 'desk-2-panel');
  await person(desk, owner); await shot(desk, 'desk-3-player');
} catch (e) {
  failed = true;
  console.error(e);
} finally {
  await browser?.close();
  cleanup();
}
process.exit(failed ? 1 : 0);
