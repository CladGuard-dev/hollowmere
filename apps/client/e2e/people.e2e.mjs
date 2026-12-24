// Every quest and story step that needs a person is done the way a player does it: stand a few paces off,
// tap the person in the world, and answer them. Server tests send the packets directly, so they cannot see
// a tap that opens a shop or a bank instead of the quest. E2E_PEOPLE=quick does one case for each kind of
// person (CI); the default does them all. E2E_ONLY=E05,story limits the run.
// Needs PostgreSQL and Redis running (DATABASE_URL, REDIS_URL), a build of the server and client, and Chrome
// (CHROME_PATH). The server runs inside this process, so a character can be moved and set up between taps.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { chromium } from 'playwright-core';
import { buildApp } from '../../server/dist/app.js';
import { loadConfig } from '../../server/dist/config.js';
import * as items from '../../server/dist/items/logic.js';

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8097), WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4197), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2532);
const OUT = process.env.E2E_SHOTS ?? '/tmp/peopleshots';
const QUICK = process.env.E2E_PEOPLE === 'quick';
const ONLY = process.env.E2E_ONLY?.split(',');
mkdirSync(OUT, { recursive: true });
const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const env = { ...process.env, NODE_ENV: 'test', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`, LOGIN_RATE_LIMIT: '1000', JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}` };
execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
const { app, engine, gameplay, items: store, gameData, world } = await buildApp(loadConfig(env));
await app.listen({ port: SERVER_PORT, host: '127.0.0.1' });
engine.start();
const web = spawn('pnpm', ['exec', 'vite', 'preview', '--port', String(WEB_PORT), '--strictPort'], { env: { ...process.env, HOLLOWMERE_SERVER: `http://127.0.0.1:${SERVER_PORT}` }, stdio: 'ignore', detached: true });
const stopWeb = () => { try { process.kill(-web.pid); } catch {} };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { stopWeb(); process.exit(1); });
const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
const token = async (to) => { const mail = () => inbox.filter((m) => m.to === to).at(-1); for (let i = 0; i < 100 && !mail(); i++) await sleep(200); if (!mail()) throw new Error(`no verification email reached ${to}`); const b = mail().body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))); return b.match(/token=([A-Za-z0-9_-]{20,})/)[1]; };
const until = async (fn, ms) => { for (const end = Date.now() + ms; ; await sleep(100)) { const v = await fn(); if (v) return v; if (Date.now() > end) return v; } };

const failures = [], tapMisses = [];
let browser, page, done = 0;
try {
  const id = Date.now().toString(36).slice(-5);
  const u = { name: `Pip${id}`, email: `pip${id}@example.com`, password: 'correct horse battery' };
  const r = await api('/auth/register', { email: u.email, password: u.password, displayName: u.name, over13: true, mode: 'wayfarer' });
  if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
  await api('/auth/verify-email', { token: await token(u.email) });

  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const context = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  let pid;
  const shut = () => page.evaluate(() => { for (const n of ['dlg', 'intro', 'sheet']) document.getElementById(n)?.classList.remove('open'); document.querySelector('#finale button')?.click(); });
  /** A fresh page, signed in. The world it has walked through is let go, which a long run needs. */
  const signIn = async () => {
    await page?.context().close();
    if (pid) await until(() => !engine.players.has(pid), 30_000);
    const context = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
    // Nothing here looks at the picture, so nothing is painted: software drawing would make each walk take many
    // times longer. The scene, the camera and what a tap hits are all worked out as usual. E2E_DRAW=1 paints.
    if (!process.env.E2E_DRAW) await context.addInitScript(() => {
      for (const gl of [globalThis.WebGLRenderingContext, globalThis.WebGL2RenderingContext]) for (const f of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) if (gl?.prototype[f]) gl.prototype[f] = () => {};
    });
    page = await context.newPage();
    page.setDefaultTimeout(300_000);
    page.on('pageerror', (e) => failures.push(`page error: ${e.message}`));
    await page.goto(`http://localhost:${WEB_PORT}/play.html`, { waitUntil: 'domcontentloaded', timeout: 600_000 });
    await page.fill('#le', u.email);
    await page.fill('#lp', u.password);
    await page.click('#do-login');
    await page.waitForFunction(() => globalThis.HOLLOWMERE_DEBUG?.online(), null, { timeout: 300_000 });
    pid = await until(() => [...gameplay.data.keys()][0], 30_000);
    await sleep(2000);
    await shut();
  };
  await until(async () => { try { return (await fetch(`http://localhost:${WEB_PORT}/play.html`)).ok; } catch { return false; } }, 60_000);
  await signIn();

  const d = () => gameplay.data.get(pid), p = () => engine.players.get(pid);
  const allDone = (except) => new Map(gameData.deeds.filter((q) => q.id !== except).map((q) => [q.id, { deed: q.id, step: q.steps.length, base: 0, done: true }]));
  const storyDef = gameData.quests[0];
  /** A character who meets every requirement, carrying exactly `goods`. */
  const setUp = async ({ deeds, story, goods = [] }) => {
    const me = d();
    for (const s of gameData.skills) me.xp[s.key ?? s.id ?? s] = 14_000_000;
    me.counters.set('court_visit', 1);
    me.deeds = deeds;
    me.story = { ...me.story, quest: storyDef.key, step: story ?? storyDef.steps.length, done: story === undefined, base: 0 };
    await gameplay.mutate(p(), me, (c) => {
      c.inventory.fill(null);
      c.bank.fill(null);
      // a hand-over too big for one pack is met out of the bank
      if (goods.reduce((n, [key, qty]) => n + (gameData.itemMap.get(key).stackable ? 1 : qty), 0) > 24) goods.forEach(([key, qty], i) => (c.bank[i] = { item: key, qty }));
      else for (const [key, qty] of goods) items.addToInventory(gameData, c, key, qty);
    });
    // the journal judges "Not ready yet" from the client's own copy of the levels
    p().send({ t: 'skills', xp: { ...me.xp }, hp: me.hp });
    gameplay.sendDeeds(p(), me);
    gameplay.sendQuests(p(), me);
  };

  /** Where someone is, and the free tiles a few paces from them that they can be walked to from. */
  const approach = async (npc, home) => {
    let at = await page.evaluate(([k, h]) => globalThis.HOLLOWMERE_DEBUG.npcAt(k, h), [npc, home]);
    // the Chronicler stands inside the Sovereign Hall, outside the bounds of the village he belongs to
    for (let i = 0; !at && i < world.data.obj.length; i++) if (world.data.obj[i]?.k === npc && world.data.obj[i].home === home) at = [i % world.W, Math.floor(i / world.W)];
    if (!at) throw new Error('the game cannot find them on the map');
    const [x, y] = at, stands = [];
    for (const far of [3, 2, 4, 1]) for (const [a, b] of [[0, 1], [1, 1], [-1, 1], [1, 0], [-1, 0], [0, -1], [1, -1], [-1, -1]]) {
      const sx = x + a * far, sy = y + b * far;
      if (!world.passable(sx, sy)) continue;
      const path = world.pathTo(sx, sy, x, y, 400, true);
      if (path && path.length <= far + 4) stands.push([sx, sy]);
    }
    if (!stands.length) throw new Error('no free tile near them');
    return { x, y, stands };
  };
  /** Stands there and finds them on the screen: null while something else covers them. */
  const lookFrom = async ([sx, sy], x, y) => {
    await shut();
    engine.teleport(pid, sx, sy);
    await page.waitForFunction(([x, y]) => { const [a, b] = globalThis.HOLLOWMERE_DEBUG.pos(); return a === x && b === y; }, [sx, sy], { timeout: 30_000 });
    let last = '';
    await until(async () => { const now = await page.evaluate(([x, y]) => String(globalThis.HOLLOWMERE_DEBUG.screen(x, y, 1)?.map(Math.round)), [x, y]); const still = now === last; last = now; if (!still) await sleep(150); return still; }, 8000);
    return page.evaluate(([x, y]) => {
      const s = globalThis.HOLLOWMERE_DEBUG.screen(x, y, 1), c = document.querySelector('#view canvas'), r = c.getBoundingClientRect();
      if (!s) return null;
      const sx = s[0] + r.left, sy = s[1] + r.top;
      return document.elementFromPoint(sx, sy) === c ? [sx, sy] : null;
    }, [x, y]);
  };
  /**
   * Taps the person on screen, as a finger does, from a few places if need be; the debug hook does the same job
   * if no tap lands, and that is listed at the end.
   */
  const tapPerson = async (npc, home, opened, label) => {
    const at = await approach(npc, home);
    let tries = 0, why = 'they were never on open screen';
    for (const stand of at.stands) {
      const spot = await lookFrom(stand, at.x, at.y);
      if (!spot) continue;
      await page.touchscreen.tap(spot[0], spot[1]);
      if (await until(opened, 9_000)) return true;
      why = 'a tap on them did not open it';
      if (++tries === 3) break;
    }
    tapMisses.push(`${label}: ${why}`);
    await shut();
    await page.evaluate(([k, h]) => globalThis.HOLLOWMERE_DEBUG.speak(k, h), [npc, home]);
    return !!(await until(opened, 12_000));
  };
  const box = () => page.evaluate(() => (document.getElementById('dlg').classList.contains('open') ? document.getElementById('box').textContent : ''));
  const run = async (label, fn) => {
    if (done + failures.length && (done + failures.length) % 12 === 0) await signIn();
    const began = Date.now();
    try { await fn(); done++; console.log(`✓ ${label} (${Math.round((Date.now() - began) / 1000)}s)`); }
    catch (e) {
      failures.push(`${label}: ${e.message.split('\n')[0]}`);
      console.log(`✗ ${failures.at(-1)}`);
      if (failures.length <= 12) await page.screenshot({ path: `${OUT}/fail_${failures.length}.png` }).catch(() => {});
    }
  };

  /** Opens the quest talk with them and presses its button. */
  const speakFor = async (npc, home, q, label) => {
    const opened = async () => (await box()).includes(q.name) && (await page.locator('#box [data-deed]').count()) > 0;
    if (!(await tapPerson(npc, home, opened, label))) throw new Error(`no quest talk; the screen shows "${(await box()).slice(0, 90)}"`);
    if (await page.locator('#box [data-deed][disabled]').count()) throw new Error(`the button is greyed out: "${(await box()).slice(0, 160)}"`);
    // the finale's closing scene comes up over everything a moment after its last step
    await page.evaluate(() => document.getElementById('finale')?.remove());
    await page.click('#box [data-deed]', { timeout: 30_000 }).catch(async (e) => {
      const over = await page.evaluate(() => { const b = document.querySelector('#box [data-deed]'); if (!b) return 'the button has gone'; const r = b.getBoundingClientRect(), at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return `${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)} under ${at?.closest('[id]')?.id ?? at?.tagName}`; });
      throw new Error(`could not press the button (${over}): ${e.message.split('\n')[0]}`);
    });
  };

  // One case for giving each quest, and one for every step spoken or carried to a person.
  const cases = [];
  for (const q of gameData.deeds) {
    cases.push({ q, step: -1, npc: q.giver.npc, home: q.giver.home });
    q.steps.forEach((s, n) => { if (s.check.kind === 'talk' || s.check.kind === 'deliver') cases.push({ q, step: n, npc: s.check.npc, home: s.check.home }); });
  }
  const seen = new Set(), byCounter = ['banker', 'trader', 'broker'];
  const wanted = cases.filter((c) => {
    if (ONLY) return ONLY.includes(c.q.id);
    if (!QUICK) return true;
    const key = byCounter.includes(c.npc) ? `${c.npc}:${c.step < 0 ? 'give' : c.q.steps[c.step].check.kind}` : c.npc;
    return !seen.has(key) && !!seen.add(key);
  });
  const [part, parts] = (process.env.E2E_SHARD ?? '1/1').split('/').map(Number);
  // one village at a time, so that the client has less of the world to build
  wanted.sort((a, b) => a.home.localeCompare(b.home));
  for (const { q, step, npc, home } of wanted.filter((_, i) => Math.floor((i * parts) / wanted.length) === part - 1)) {
    const what = step < 0 ? 'offers' : q.steps[step].check.kind === 'deliver' ? 'takes' : 'hears';
    await run(`${q.id} step ${step}: ${npc} in ${home} ${what} "${q.name}"`, async () => {
      const deeds = allDone(q.id);
      if (step >= 0) deeds.set(q.id, { deed: q.id, step, base: 0, done: false });
      const c = q.steps[step]?.check;
      await setUp({ deeds, goods: c?.kind === 'deliver' ? c.items.map((i) => [i.item, i.qty]) : [] });
      await speakFor(npc, home, q, `${q.id} step ${step} ${npc}`);
      const moved = await until(() => { const row = d().deeds.get(q.id); return row && (step < 0 ? row.step === 0 : row.step === step + 1); }, 10_000);
      if (!moved) throw new Error('the server did not move the quest on');
    });
  }

  // The story: every step spoken or carried to a person.
  if (part === 1 && (!ONLY || ONLY.includes('story'))) {
    const homeOf = { wren: 'Hollowmere', smith: 'Hollowmere', elder: 'Hollowmere' };
    const towns = world.data.settlements;
    const townWith = (npc) => towns.find((s) => (npc === 'reeve' ? s.type === 'town' : s.type === 'city'))?.name;
    for (const [n, s] of storyDef.steps.entries()) {
      const c = s.check;
      if (c.kind !== 'talk' && c.kind !== 'deliver') continue;
      const home = homeOf[c.npc] ?? townWith(c.npc);
      await run(`story step ${n}: ${c.npc} in ${home}, "${s.text}"`, async () => {
        await setUp({ deeds: allDone(), story: n, goods: c.kind === 'deliver' ? c.items.map((i) => [i.item, i.qty]) : [] });
        const moved = () => d().story.step > n || d().story.done;
        if (!(await tapPerson(c.npc, home, moved, `story ${n} ${c.npc}`))) throw new Error('the story did not move on');
      });
    }
    // Someone the story is waiting on for goods still has their quests to give.
    const n = storyDef.steps.findIndex((s) => s.check.kind === 'deliver' && s.check.npc === 'reeve');
    const q = gameData.deeds.find((x) => x.giver.npc === 'reeve');
    await run(`${q.giver.home}'s reeve still offers "${q.name}" while the story waits for pelts`, async () => {
      const deeds = allDone(q.id);
      await setUp({ deeds, story: n });
      await speakFor('reeve', q.giver.home, q, 'reeve while the story waits');
    });
  }
} catch (e) {
  failures.push(e.stack ?? String(e));
  console.error(e);
  await page?.screenshot({ path: `${OUT}/failure.png` }).catch(() => {});
} finally {
  console.log(`\n${done} passed, ${failures.length} failed`);
  for (const f of failures) console.log(`  ✗ ${f}`);
  if (tapMisses.length) console.log(`taps that needed help (${tapMisses.length}):\n  ${tapMisses.join('\n  ')}`);
  await browser?.close();
  stopWeb();
  smtp.close();
  await app.close();
}
process.exit(failures.length ? 1 : 0);
