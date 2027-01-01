// Four players, each on their own connection, hold the Bastion together against the real server.
// One drops and comes back in time, one leaves for good, three see it out. Checks pay, lent gear and their own things.
// Needs DATABASE_URL and REDIS_URL, and a built server. No browser.
import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { setTimeout as sleep } from 'node:timers/promises';
import { SMTPServer } from 'smtp-server';
import { bastionReward, PROTOCOL_VERSION } from '@hollowmere/shared';
import { World } from '@hollowmere/world';
const WebSocket = createRequire(new URL('../../server/package.json', import.meta.url))('ws');

const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 8097), SMTP_PORT = Number(process.env.E2E_SMTP_PORT ?? 2536);
const inbox = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) { let b = ''; stream.on('data', (c) => (b += c)); stream.on('end', () => { inbox.push({ to: session.envelope.rcptTo[0].address, body: b }); cb(); }); } });
await new Promise((r) => smtp.listen(SMTP_PORT, '127.0.0.1', r));
const ORIGIN = 'http://localhost:4197';
const env = { ...process.env, NODE_ENV: 'development', PORT: String(SERVER_PORT), HOST: '127.0.0.1', PUBLIC_ORIGIN: ORIGIN, JWT_SECRET: 'e2e-secret-that-is-definitely-long-enough-0123', SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}`, WS_MAX_PER_IP: '50' };
execFileSync('node', ['../server/dist/db/migrate.js'], { env, stdio: 'inherit' });
if (process.env.REDIS_URL) execFileSync('redis-cli', ['-u', process.env.REDIS_URL, 'flushdb']);
const server = spawn('node', ['../server/dist/main.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
const api = async (path, body) => (await fetch(`http://127.0.0.1:${SERVER_PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
const sql = (q) => execFileSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' }).trim();

let failed = false;
const check = (ok, what) => { console.log(`${ok ? '✓' : '✗'} ${what}`); if (!ok) failed = true; };
const until = async (test, what, ms = 60_000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) if (test()) return true;
  check(false, `timed out: ${what}`);
  return false;
};

const world = new World();
let camp = null;
for (let y = 0; y < world.H && !camp; y++) for (let x = 0; x < world.W; x++) {
  const o = world.object(x, y);
  if (o?.t === 'npc' && o.k === 'brannoc') { camp = { x, y: y + 1 }; break; }
}

class Player {
  constructor(name) { this.name = name; this.seq = 0; this.mobs = new Map(); this.ends = []; this.said = []; }
  get id() { return `(SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.display_name = '${this.name}')`; }
  async register(i) {
    const email = `${this.name.toLowerCase()}@example.com`, password = 'correct horse battery';
    const r = await api('/auth/register', { email, password, displayName: this.name, over13: true, mode: 'wayfarer' });
    if (r.error) throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
    await until(() => inbox.some((m) => m.to === email), 'verify mail');
    const text = inbox.find((m) => m.to === email).body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
    await api('/auth/verify-email', { token: text.match(/token=([A-Za-z0-9_-]{20,})/)[1] });
    this.token = (await api('/auth/login', { email, password })).accessToken;
    /* before they first come in: beside the Castellan, with things of their own to lose */
    sql(`DELETE FROM character_deeds WHERE deed = 'E00' AND character_id = ${this.id}`);
    sql(`UPDATE characters SET x = ${camp.x}, y = ${camp.y} WHERE id = ${this.id}`);
    sql(`DELETE FROM item_slots WHERE character_id = ${this.id}`);
    sql(`INSERT INTO item_slots (character_id, container, slot, item_key, qty) VALUES (${this.id}, 'inventory', 0, 'coins', 500), (${this.id}, 'inventory', 1, 'logs', 1), (${this.id}, 'equipment', 0, 'bronze_sword', 1)`);
    /* so that a first level-up bounty is not paid into the pack half way through and muddle the count */
    sql(`INSERT INTO character_achievements (character_id, key) SELECT ${this.id}, k FROM unnest(ARRAY['lv10','lv20','lv30']) k ON CONFLICT DO NOTHING`);
    this.before = this.things();
  }
  things() { return sql(`SELECT container, slot, item_key, qty FROM item_slots WHERE character_id = ${this.id} ORDER BY 1, 2`); }
  counter() { return Number(sql(`SELECT coalesce(sum(value), 0) FROM character_counters WHERE character_id = ${this.id} AND key LIKE 'bst_paid_%'`)); }
  vaulted() { return Number(sql(`SELECT count(*) FROM phantom_vault WHERE character_id = ${this.id}`)); }
  join() {
    this.mobs.clear();
    this.bst = null;
    this.gear = null;
    return new Promise((done, fail) => {
      const ws = (this.ws = new WebSocket(`ws://127.0.0.1:${SERVER_PORT}/ws`, { headers: { origin: ORIGIN } }));
      ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token: this.token })));
      ws.on('error', fail);
      ws.on('message', (raw) => {
        const p = JSON.parse(raw);
        if (p.t === 'welcome') (this.welcome = p), done();
        else if (p.t === 'gear' && p.id === this.welcome?.playerId) this.gear = p.eq.filter(Boolean);
        else if (p.t === 'bst') this.bst = p.on ? p : null;
        else if (p.t === 'bstend') this.ends.push(p);
        else if (p.t === 'bstcamp') this.campState = p;
        else if (p.t === 'msg') this.said.push(p.text);
        else if (p.t === 'npcs') {
          for (const [id, , x, y] of p.add) this.mobs.set(id, { x, y });
          for (const [id, x, y] of p.move) if (this.mobs.has(id)) this.mobs.set(id, { x, y });
          for (const id of p.gone) this.mobs.delete(id);
        }
      });
    });
  }
  send(pk) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify({ seq: ++this.seq, ...pk })); }
  /** Goes for whatever is nearest the Core, and blows the war horn if asked. */
  fight() {
    if (!this.bst) return;
    const [cx, cy] = this.bst.origin;
    const near = [...this.mobs].sort((a, b) => Math.hypot(a[1].x - cx, a[1].y - cy) - Math.hypot(b[1].x - cx, b[1].y - cy))[0];
    if (near && Math.hypot(near[1].x - cx, near[1].y - cy) < 9) this.send({ t: 'attack', npcId: near[0] });
  }
}

try {
  for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://127.0.0.1:${SERVER_PORT}/healthz`)).ok) break; } catch {} await sleep(200); }
  const tag = Date.now().toString(36).slice(-5);
  const all = ['Ada', 'Bran', 'Cole', 'Dara'].map((n) => new Player(`${n}${tag}`));
  for (const p of all) await p.register();
  const [ada, bran, cole, dara] = all;
  for (const p of all) await p.join();
  await sleep(3000);
  for (const p of all) { p.send({ t: 'bst', a: 'join' }); await sleep(500); }
  await until(() => ada.campState?.company.length === 4, 'four in the company');
  ada.send({ t: 'bst', a: 'begin' });
  await until(() => all.every((p) => p.bst), 'all four are in the yard', 40_000);
  check(all.every((p) => p.bst?.mates.length === 3), 'each sees the other three');
  check(all.every((p) => p.gear?.includes('iron_longsword')), 'each is wearing the lent arms');
  check(all.every((p) => p.vaulted() === 1), 'each one’s own things are held');

  const fighting = setInterval(() => { for (const p of all) p.fight(); }, 900);
  const horn = setInterval(() => { if (ada.bst?.wait) ada.send({ t: 'bst', a: 'horn' }); }, 3000);

  /* one drops out in the middle of the second wave, and comes back */
  await until(() => ada.bst?.wave >= 2, 'wave 2', 200_000);
  dara.ws.close();
  await until(() => ada.bst?.mates.length === 2, 'the others see them go');
  await sleep(5000);
  check(dara.things() === dara.before && dara.vaulted() === 0, 'while away, their own things are saved as they were, and nothing lent');
  await dara.join();
  await until(() => dara.bst, 'the one who dropped is put back in their place', 15_000);
  check(dara.bst?.mates.length === 3 && dara.gear?.includes('iron_longsword'), 'back with the company, in the lent arms');
  check(dara.vaulted() === 1 && dara.counter() === 0, 'their own things are held again, and no paid defence used up yet');
  await until(() => ada.bst?.mates.length === 3, 'the others see them back');

  /* one leaves for good in the third */
  await until(() => ada.bst?.wave >= 3, 'wave 3', 200_000);
  cole.send({ t: 'bst', a: 'leave' });
  await until(() => cole.ends.length && !cole.bst, 'the leaver is sent home');
  await sleep(3000);
  check(cole.ends[0]?.how === 'quit' && cole.ends[0].coins === 0 && cole.ends[0].xp === 0, 'leaving pays nothing');
  check(cole.things() === cole.before, 'the leaver has exactly their own things back');
  check(cole.vaulted() === 0 && cole.counter() === 0, 'nothing left held for the leaver, and no paid defence used up');
  check(cole.gear && !cole.gear.includes('iron_longsword'), 'and is out of the lent arms');
  await until(() => ada.bst?.mates.length === 2, 'three are left');

  await until(() => [ada, bran, dara].every((p) => p.ends.length && !p.bst), 'the defence ends', 400_000);
  clearInterval(fighting);
  clearInterval(horn);
  await sleep(3000);
  for (const p of [ada, bran, dara]) {
    const e = p.ends[0];
    console.log(`   ${p.name}: ${JSON.stringify(e)}`);
    if (!e) continue;
    const due = e.waves ? bastionReward(e.waves, false, e.early) : { coins: 0, xp: 0 };
    check(e.how !== 'quit' && e.coins === due.coins && e.xp === due.xp && e.coins > 0, `paid ${e.coins} coins and ${e.xp} XP for ${e.waves} waves`);
    const want = p.before.replace('inventory|0|coins|500', `inventory|0|coins|${500 + e.coins}`);
    check(p.things() === want, 'their own things back, with the pay added once');
    check(p.vaulted() === 0 && p.counter() === 1, 'nothing left held, and one paid defence counted');
    check(p.gear && !p.gear.includes('iron_longsword'), 'out of the lent arms');
  }
} catch (err) {
  console.error(err);
  failed = true;
} finally {
  server.kill();
  smtp.close();
  process.exit(failed ? 1 : 0);
}
