/**
 * Hollowmere load test: seeds throwaway accounts straight into the database,
 * logs them in over HTTP, connects them over websockets and has them wander,
 * ping and chat for a while, then reports what the server coped with.
 *
 * Run the server first with a raised login limit (all bots share one IP):
 *   LOGIN_RATE_LIMIT=100000 PORT=8091 HOST=127.0.0.1 node dist/main.js
 * Then:
 *   DATABASE_URL=postgres://... BASE=http://127.0.0.1:8091 BOTS=50 DURATION_S=30 node loadtest/loadtest.mjs
 *
 * Note: the server's global HTTP rate limit (120/min per IP) caps how fast
 * bots can log in from one machine — with the default ramp that is roughly
 * 100 bots. Seeded accounts are deleted again at the end.
 */
import postgres from 'postgres';
import { WebSocket } from 'ws';
import { World } from '@hollowmere/world';
import { xpForLevel, PROTOCOL_VERSION } from '@hollowmere/shared';
import { hashPassword } from '../dist/lib/crypto.js';

const BASE = process.env.BASE ?? 'http://127.0.0.1:8091';
const BOTS = Number(process.env.BOTS ?? 50);
const DURATION_S = Number(process.env.DURATION_S ?? 30);
const RAMP_MS = Number(process.env.RAMP_MS ?? 120);
const RUN = Math.random().toString(36).slice(2, 8);
const PASSWORD = 'loadtest-password-123';
const SKILLS = ['attack', 'strength', 'defence', 'hitpoints', 'ranged', 'magic', 'woodcutting', 'mining', 'fishing', 'cooking', 'firemaking', 'smithing', 'fletching', 'crafting'];

const sql = postgres(process.env.DATABASE_URL, { max: 4 });
const spawn = new World().spawn;

async function seed() {
  const hash = await hashPassword(PASSWORD);
  const ids = [];
  for (let i = 0; i < BOTS; i++) {
    const email = `loadtest+${RUN}-${i}@example.com`;
    const name = `Bot${RUN}${i}`;
    const [acc] = await sql`insert into accounts (email, password_hash, display_name, email_verified_at) values (${email}, ${hash}, ${name}, now()) returning id`;
    const [ch] = await sql`insert into characters (account_id, name, x, y, mode) values (${acc.id}, ${name}, ${spawn.x}, ${spawn.y}, 'wayfarer') returning id`;
    await sql`insert into character_skills ${sql(SKILLS.map((s) => ({ character_id: ch.id, skill: s, xp: s === 'hitpoints' ? xpForLevel(10) : 0 })))}`;
    await sql`insert into item_slots (character_id, container, slot, item_key, qty) values (${ch.id}, 'inventory', 0, 'coins', 25)`;
    ids.push({ email, name });
  }
  return ids;
}

const health = async () => {
  try {
    const r = await fetch(`${BASE}/healthz`);
    return await r.json();
  } catch {
    return null;
  }
};

const pct = (arr, f) => (arr.length ? arr.slice().sort((a, b) => a - b)[Math.min(arr.length - 1, Math.floor(arr.length * f))] : 0);

async function runBot({ email }, idx, deadline, out) {
  let token;
  try {
    const r = await fetch(`${BASE}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PASSWORD }) });
    if (!r.ok) { out.loginFail++; return; }
    token = (await r.json()).accessToken;
  } catch { out.loginFail++; return; }
  const ws = new WebSocket(BASE.replace(/^http/, 'ws') + '/ws');
  let seq = 0;
  const t0 = Date.now();
  await new Promise((resolve) => {
    const to = setTimeout(resolve, 15_000);
    ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token })));
    ws.on('message', (data) => {
      out.received++;
      let m;
      try { m = JSON.parse(data.toString()); } catch { return; }
      if (m.t === 'welcome') {
        out.welcomed++;
        out.welcomeMs.push(Date.now() - t0);
        clearTimeout(to);
        resolve();
      } else if (m.t === 'kick') out.kicks++;
      else if (m.t === 'error') out.errors[m.code] = (out.errors[m.code] ?? 0) + 1;
    });
    ws.on('error', () => { clearTimeout(to); resolve(); });
    ws.on('close', () => { out.closed++; });
  });
  if (ws.readyState !== WebSocket.OPEN) return;
  let x = spawn.x;
  let y = spawn.y;
  const timers = [];
  const every = (ms, fn) => { const t = setInterval(fn, ms); timers.push(t); };
  every(1200 + (idx % 5) * 110, () => {
    x = Math.max(0, x + Math.floor(Math.random() * 7) - 3);
    y = Math.max(0, y + Math.floor(Math.random() * 7) - 3);
    if (ws.readyState === WebSocket.OPEN) { ws.send(JSON.stringify({ t: 'move', seq: ++seq, to: { x, y }, run: false })); out.sent++; }
  });
  every(5000, () => { if (ws.readyState === WebSocket.OPEN) { ws.send(JSON.stringify({ t: 'ping', seq: ++seq })); out.sent++; } });
  every(9000 + (idx % 4) * 1000, () => { if (ws.readyState === WebSocket.OPEN) { ws.send(JSON.stringify({ t: 'chat', seq: ++seq, channel: 'local', text: `loadtest bot ${idx} wandering` })); out.sent++; } });
  await new Promise((r) => setTimeout(r, Math.max(0, deadline - Date.now())));
  timers.forEach(clearInterval);
  try { ws.close(); } catch { /* already gone */ }
}

const main = async () => {
  console.log(`Seeding ${BOTS} load-test accounts (run ${RUN})…`);
  const bots = await seed();
  const before = await health();
  console.log('Server before:', before ? `online=${before.online} tick p95=${before.tick?.p95}ms` : 'unreachable');
  const out = { welcomed: 0, loginFail: 0, kicks: 0, closed: 0, sent: 0, received: 0, welcomeMs: [], errors: {} };
  const deadline = Date.now() + bots.length * RAMP_MS + DURATION_S * 1000; // the activity window starts once every bot has had time to join
  const runs = [];
  for (let i = 0; i < bots.length; i++) {
    runs.push(runBot(bots[i], i, deadline, out));
    await new Promise((r) => setTimeout(r, RAMP_MS));
  }
  await Promise.allSettled(runs);
  const after = await health();
  console.log('\n=== Hollowmere load test ===');
  console.log(`Bots:            ${BOTS} (duration ${DURATION_S}s)`);
  console.log(`Welcomed:        ${out.welcomed}  (login failures: ${out.loginFail}, kicks: ${out.kicks}, sockets closed: ${out.closed})`);
  console.log(`Welcome latency: p50 ${pct(out.welcomeMs, 0.5)}ms, p95 ${pct(out.welcomeMs, 0.95)}ms, max ${Math.max(0, ...out.welcomeMs)}ms`);
  console.log(`Packets:         ${out.sent} sent by bots, ${out.received} received`);
  console.log(`Error packets:   ${JSON.stringify(out.errors)}`);
  if (after?.tick) console.log(`Server tick:     p50 ${after.tick.p50}ms, p95 ${after.tick.p95}ms, p99 ${after.tick.p99}ms, max ${after.tick.max}ms, slow ticks ${after.tick.slow} of ${after.tick.ticks}`);
  await sql`delete from accounts where email like ${'loadtest+' + RUN + '-%@example.com'}`;
  console.log('Seeded accounts cleaned up.');
  await sql.end();
  process.exit(out.welcomed === BOTS && out.kicks === 0 ? 0 : 1);
};

main().catch(async (e) => { console.error(e); await sql.end().catch(() => {}); process.exit(2); });
