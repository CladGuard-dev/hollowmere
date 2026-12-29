// The owner's tools on one player: what they hold, taking from it, ticking quests and Renown.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq, sql } from 'drizzle-orm';
import { WebSocket } from 'ws';
import type { GameData } from '@hollowmere/game-data';
import { PROTOCOL_VERSION } from '@hollowmere/shared';
import { accounts, auditLog, characterDeeds, characters, itemSlots, tradeHeld } from '../src/db/schema.js';
import { createItemService } from '../src/items/service.js';
import { takeSnapshots } from '../src/ops/snapshots.js';
import { makeApp, startSmtp, tokenFrom, uniq } from './helpers.js';

let smtp: Awaited<ReturnType<typeof startSmtp>>;
let ctx: Awaited<ReturnType<typeof makeApp>>;
let origin = '';

beforeAll(async () => {
  smtp = await startSmtp();
  ctx = await makeApp(smtp.url, { LOGIN_RATE_LIMIT: '100' });
  await ctx.app.listen({ port: 0, host: '127.0.0.1' });
  origin = `127.0.0.1:${(ctx.app.server.address() as { port: number }).port}`;
});
afterAll(async () => {
  await ctx.app.close();
  await smtp.close();
});

async function person(role: 'player' | 'moderator' | 'admin' = 'player') {
  const id = uniq();
  const email = `t${id}@example.com`, password = 'correct horse battery', name = `T${id}`;
  await ctx.app.inject({ method: 'POST', url: '/auth/register', payload: { email, password, displayName: name, over13: true } });
  const mail = smtp.inbox.filter((m) => m.to === email).at(-1);
  await ctx.app.inject({ method: 'POST', url: '/auth/verify-email', payload: { token: tokenFrom(mail) } });
  const [a] = await ctx.db.select().from(accounts).where(sql`lower(${accounts.email}) = ${email}`);
  if (role !== 'player') await ctx.db.update(accounts).set({ role }).where(eq(accounts.id, a!.id));
  const login = await ctx.app.inject({ method: 'POST', url: '/auth/login', payload: { email, password } });
  const [c] = await ctx.db.select().from(characters).where(eq(characters.accountId, a!.id));
  return { id: a!.id, characterId: c!.id, name, token: (login.json() as { accessToken: string }).accessToken };
}
type Person = Awaited<ReturnType<typeof person>>;
const get = (who: Person, url: string) => ctx.app.inject({ method: 'GET', url, headers: { authorization: `Bearer ${who.token}` } });
const post = (who: Person, url: string, payload: object) => ctx.app.inject({ method: 'POST', url, headers: { authorization: `Bearer ${who.token}` }, payload });

const game = () => (ctx.gameplay as unknown as { game: GameData }).game;

async function play(who: Person) {
  const ws = new WebSocket(`ws://${origin}/ws`, { headers: { origin: 'http://localhost:5173' } });
  const got: { t: string; [k: string]: unknown }[] = [];
  ws.on('message', (m) => got.push(JSON.parse(String(m))));
  await new Promise((r) => ws.once('open', r));
  ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token: who.token }));
  await until(() => got.some((p) => p.t === 'welcome') && got.some((p) => p.t === 'deeds') && ctx.gameplay.data.has(who.id));
  return { ws, got };
}
async function until(ok: () => boolean) {
  for (let i = 0; i < 300 && !ok(); i++) await new Promise((r) => setTimeout(r, 20));
  expect(ok()).toBe(true);
}
const slots = async (who: Person) => ctx.db.select().from(itemSlots).where(eq(itemSlots.characterId, who.characterId));
const banked = async (who: Person, item: string) => (await slots(who)).filter((s) => s.container === 'bank' && s.itemKey === item).reduce((n, s) => n + s.qty, 0);
const logged = async (who: Person, action: string) => (await ctx.db.select().from(auditLog).where(and(eq(auditLog.action, action), eq(auditLog.target, String(who.id))))).map((r) => r.data as Record<string, unknown>);
const quests = async (boss: Person, who: Person) => (await get(boss, `/admin/players/${who.id}/quests`)).json() as { renown: number; fromQuests: number; story: { done: boolean; step: number }; deeds: { id: string; done: boolean; started: boolean; step: number; byStaff: boolean }[] };
const quest = async (boss: Person, who: Person, id: string) => (await quests(boss, who)).deeds.find((d) => d.id === id)!;

describe('the owner and one player', () => {
  it('is for the owner alone: moderators and players are refused on every call', async () => {
    const mod = await person('moderator'), player = await person();
    for (const who of [mod, player]) {
      expect((await get(who, `/admin/players/${player.id}/stores`)).statusCode).toBe(403);
      expect((await get(who, `/admin/players/${player.id}/quests`)).statusCode).toBe(403);
      expect((await post(who, '/admin/stores/take', { accountId: player.id, container: 'inventory', slot: 0, item: 'coins', qty: 1 })).statusCode).toBe(403);
      expect((await post(who, '/admin/quests/set', { accountId: player.id, quest: 'E02', done: true })).statusCode).toBe(403);
      expect((await post(who, '/admin/renown', { accountId: player.id, change: 5 })).statusCode).toBe(403);
    }
  });

  it('shows the bank and takes from it, offline and online, and never the wrong thing', async () => {
    const boss = await person('admin'), them = await person();
    await ctx.db.insert(itemSlots).values({ characterId: them.characterId, container: 'bank', slot: 3, itemKey: 'coins', qty: 100 });
    const held = (await get(boss, `/admin/players/${them.id}/stores`)).json();
    expect(held.bank).toContainEqual(expect.objectContaining({ slot: 3, item: 'coins', qty: 100 }));
    const take = (item: string, qty: number) => post(boss, '/admin/stores/take', { accountId: them.id, container: 'bank', slot: 3, item, qty });
    expect((await take('tin_ore', 1)).statusCode).toBe(409);
    expect((await take('coins', 101)).statusCode).toBe(409);
    expect((await take('coins', 30)).json()).toMatchObject({ before: 100, after: 70 });
    expect(await banked(them, 'coins')).toBe(70);

    const { ws, got } = await play(them);
    got.length = 0;
    expect((await take('coins', 20)).statusCode).toBe(200);
    expect(await banked(them, 'coins')).toBe(50);
    await until(() => got.some((p) => p.t === 'items'));
    expect(ctx.gameplay.data.get(them.id)!.inv.bank[3]).toEqual({ item: 'coins', qty: 50 });
    // two at once cannot take the same coins twice
    const both = await Promise.all([take('coins', 50), take('coins', 50)]);
    expect(both.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    expect(await banked(them, 'coins')).toBe(0);
    expect(await logged(them, 'staff.take')).toContainEqual(expect.objectContaining({ item: 'coins', qty: 30, place: 'bank', before: 100, after: 70 }));
    expect(await logged(them, 'staff.take')).toHaveLength(3);
    ws.close();
  });

  it('ticks a quest without paying, and unticking it puts them back where they were', async () => {
    const boss = await person('admin'), them = await person();
    await ctx.db.insert(characterDeeds).values({ characterId: them.characterId, deed: 'E02', step: 1 });
    const before = await slots(them);
    expect((await post(boss, '/admin/quests/set', { accountId: them.id, quest: 'E02', done: true })).statusCode).toBe(200);
    expect(await quest(boss, them, 'E02')).toMatchObject({ done: true, byStaff: true });
    expect((await quests(boss, them)).renown).toBe(1);
    expect(await slots(them)).toEqual(before);
    expect((await post(boss, '/admin/quests/set', { accountId: them.id, quest: 'E02', done: true })).statusCode).toBe(409);
    expect((await post(boss, '/admin/quests/set', { accountId: them.id, quest: 'E02', done: false })).statusCode).toBe(200);
    expect(await quest(boss, them, 'E02')).toMatchObject({ done: false, started: true, step: 1 });
    // one they had never taken up goes back to never taken up
    await post(boss, '/admin/quests/set', { accountId: them.id, quest: 'E03', done: true });
    await post(boss, '/admin/quests/set', { accountId: them.id, quest: 'E03', done: false });
    expect(await quest(boss, them, 'E03')).toMatchObject({ done: false, started: false });
    expect(await logged(them, 'staff.quest')).toHaveLength(4);
  });

  it('never pays a quest twice: one they finished, unticked, starts over with its reward spent', async () => {
    const boss = await person('admin'), them = await person();
    await ctx.db.insert(characterDeeds).values({ characterId: them.characterId, deed: 'E02', step: 2, done: true });
    expect((await post(boss, '/admin/quests/set', { accountId: them.id, quest: 'E02', done: false })).statusCode).toBe(200);
    expect(await quest(boss, them, 'E02')).toMatchObject({ done: false, started: false });
    // they take it up and hand it in again
    await ctx.db.insert(characterDeeds).values({ characterId: them.characterId, deed: 'E02', step: 0 });
    const { ws } = await play(them);
    const d = ctx.gameplay.data.get(them.id)!, p = ctx.engine.players.get(them.id)!;
    const run = () => ctx.gameplay.queue(p, d, () => (ctx.gameplay as unknown as { advanceDeed: (...a: unknown[]) => Promise<void> }).advanceDeed(p, d, game().deedMap.get('E02'), d.deeds.get('E02')));
    const coins = async () => (await slots(them)).filter((s) => s.itemKey === 'coins').reduce((n, s) => n + s.qty, 0);
    const had = await coins(), xp = d.xp.mining ?? 0;
    await run();
    await ctx.db.insert(itemSlots).values({ characterId: them.characterId, container: 'inventory', slot: 20, itemKey: 'tin_ore', qty: 6 });
    await run();
    expect(d.deeds.get('E02')!.done).toBe(true);
    expect(await coins()).toBe(had);
    expect(d.xp.mining ?? 0).toBe(xp);
    ws.close();
  });

  it('adds and takes Renown, online and off, and it never goes below nothing', async () => {
    const boss = await person('admin'), them = await person();
    const change = (n: number) => post(boss, '/admin/renown', { accountId: them.id, change: n });
    expect((await change(-1)).statusCode).toBe(409);
    expect((await change(20)).json()).toMatchObject({ from: 0, to: 20 });
    const { ws, got } = await play(them);
    expect(ctx.gameplay.renownOf(ctx.gameplay.data.get(them.id)!)).toBe(20);
    got.length = 0;
    expect((await change(-50)).json()).toMatchObject({ from: 20, to: 0 });
    await until(() => got.some((p) => p.t === 'deeds' && p.renown === 0));
    expect((await change(7)).json()).toMatchObject({ from: 0, to: 7 });
    expect((await quests(boss, them)).renown).toBe(7);
    // Renown staff handed out earns no Writ Shard
    expect(ctx.gameplay.earnedRenown(ctx.gameplay.data.get(them.id)!)).toBe(0);
    expect(await logged(them, 'staff.renown')).toContainEqual(expect.objectContaining({ from: 20, to: 0 }));
    ws.close();
  });

  it('ticks and unticks the main story without paying for any of it', async () => {
    const boss = await person('admin'), them = await person();
    const before = await slots(them);
    await post(boss, '/admin/quests/set', { accountId: them.id, quest: 'story', done: true });
    expect((await quests(boss, them)).story.done).toBe(true);
    await post(boss, '/admin/quests/set', { accountId: them.id, quest: 'story', done: false });
    expect((await quests(boss, them)).story).toMatchObject({ done: false, step: 0 });
    expect(await slots(them)).toEqual(before);
    expect((await post(boss, '/admin/quests/set', { accountId: them.id, quest: 'E99', done: true })).statusCode).toBe(409);
  });

  it('keeps a history of what came and went, by whom, without counting moves between pack and bank', async () => {
    const boss = await person('admin'), a = await person(), b = await person();
    const L = await import('../src/items/logic.js');
    const items = createItemService(ctx.db, game());
    const history = async (who: Person, query = '') => (await get(boss, `/admin/players/${who.id}/history${query}`)).json() as { lines: { item: string; qty: number; gain: boolean; reason: string; theirs: boolean; other: { id: number } | null }[] };
    await items.mutate(a.characterId, (c) => L.addToInventory(game(), c, 'tin_ore', 1), 'work');
    await items.mutate(a.characterId, (c) => L.addToInventory(game(), c, 'tin_ore', 1), 'work');
    // one line for the hour, not one for each
    expect((await history(a)).lines).toEqual([expect.objectContaining({ item: 'tin_ore', qty: 2, gain: true, reason: 'work' })]);
    const slot = (await items.load(a.characterId)).inventory.findIndex((s) => s?.item === 'tin_ore');
    await items.mutate(a.characterId, (c) => L.deposit(game(), c, slot, 1));
    expect((await history(a)).lines).toHaveLength(1);
    await items.mutatePair(a.characterId, b.characterId, (mine, theirs) => { L.removeFromInventory(mine, 'coins', 5); L.addToInventory(game(), theirs, 'coins', 5); }, 'trade');
    const gave = (await history(a, '?item=coin')).lines;
    expect(gave).toContainEqual(expect.objectContaining({ gain: false, qty: 5, theirs: false, other: expect.objectContaining({ id: b.id }) }));
    expect(gave).toContainEqual(expect.objectContaining({ gain: true, qty: 5, theirs: true, other: expect.objectContaining({ id: b.id }) }));
    expect((await history(a, '?item=nothinglikeit')).lines).toEqual([]);
    expect((await get(b, `/admin/players/${a.id}/history`)).statusCode).toBe(403);
  });

  it('undoes a removal once, however often it is asked', async () => {
    const boss = await person('admin'), them = await person();
    await ctx.db.insert(itemSlots).values({ characterId: them.characterId, container: 'bank', slot: 0, itemKey: 'coins', qty: 100 });
    await post(boss, '/admin/stores/take', { accountId: them.id, container: 'bank', slot: 0, item: 'coins', qty: 40 });
    const entry = async () => ((await get(boss, `/admin/players/${them.id}`)).json() as { history: { undo?: { id: number } }[] }).history.find((h) => h.undo)?.undo?.id;
    const id = (await entry())!;
    const coins = async () => (await slots(them)).filter((s) => s.itemKey === 'coins').reduce((n, s) => n + s.qty, 0);
    const had = await coins();
    const both = await Promise.all([post(boss, '/admin/undo', { entry: id }), post(boss, '/admin/undo', { entry: id })]);
    expect(both.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    expect(await coins()).toBe(had + 40);
    expect(await entry()).toBeUndefined();
  });

  it('puts back from a daily copy only what is missing, never more, and counts listings and offers as theirs', async () => {
    const boss = await person('admin'), them = await person();
    await ctx.db.insert(itemSlots).values({ characterId: them.characterId, container: 'bank', slot: 0, itemKey: 'tin_ore', qty: 10 });
    await takeSnapshots(ctx.db);
    const day = new Date().toISOString().slice(0, 10);
    const lost = async () => ((await get(boss, `/admin/players/${them.id}/backups/${day}`)).json() as { lost: { item: string; missing: number }[] }).lost.find((l) => l.item === 'tin_ore')?.missing ?? 0;
    expect(await lost()).toBe(0);
    // held for a trade is still theirs
    await ctx.db.update(itemSlots).set({ qty: 6 }).where(and(eq(itemSlots.characterId, them.characterId), eq(itemSlots.itemKey, 'tin_ore')));
    await ctx.db.insert(tradeHeld).values({ characterId: them.characterId, itemKey: 'tin_ore', qty: 1 });
    expect(await lost()).toBe(3);
    const back = (qty: number) => post(boss, '/admin/restore', { accountId: them.id, day, item: 'tin_ore', qty });
    expect((await back(4)).statusCode).toBe(409);
    const both = await Promise.all([back(3), back(3)]);
    expect(both.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    expect(await lost()).toBe(0);
    // gone again afterwards: only what that day's copy has not already given back
    await ctx.db.delete(itemSlots).where(and(eq(itemSlots.characterId, them.characterId), eq(itemSlots.itemKey, 'tin_ore')));
    expect(await lost()).toBe(7);
    expect((await back(8)).statusCode).toBe(409);
  });

  it('freezes an account: nothing leaves it until it is unfrozen', async () => {
    const boss = await person('admin'), mod = await person('moderator'), them = await person(), friend = await person();
    const L = await import('../src/items/logic.js');
    const items = createItemService(ctx.db, game());
    expect((await post(mod, '/admin/freeze', { accountId: them.id, frozen: true })).statusCode).toBe(403);
    expect((await post(boss, '/admin/freeze', { accountId: boss.id, frozen: true })).statusCode).toBe(409);
    const { ws, got } = await play(them);
    expect((await post(boss, '/admin/freeze', { accountId: them.id, frozen: true })).statusCode).toBe(200);
    await until(() => got.some((p) => String(p.text ?? '').includes('frozen')));
    const take = (c: Parameters<typeof L.takeSlot>[0]) => { L.takeSlot(c, 0); };
    for (const reason of ['drop', 'fallen', 'exchange_list', 'exchange_buy', 'broker']) await expect(items.mutate(them.characterId, take, reason)).rejects.toThrow('frozen');
    await expect(items.hold(them.characterId, (c) => L.takeQty(c, 0, 1))).rejects.toThrow('frozen');
    await expect(items.mutatePair(friend.characterId, them.characterId, () => {})).rejects.toThrow('frozen');
    // they can still use their own things
    await items.mutate(them.characterId, (c) => L.addToInventory(game(), c, 'tin_ore', 1), 'work');
    // dropping in the game is refused, and said so
    got.length = 0;
    const before = await slots(them);
    ws.send(JSON.stringify({ t: 'item', seq: 1, slot: 0, action: 'drop' }));
    await until(() => got.some((p) => String(p.text ?? '').includes('frozen')));
    expect(await slots(them)).toEqual(before);
    expect((await get(boss, `/admin/players/${them.id}`)).json().frozen).toBe(true);
    await post(boss, '/admin/freeze', { accountId: them.id, frozen: false });
    await items.mutate(them.characterId, take, 'drop');
    expect(await logged(them, 'staff.freeze')).toHaveLength(1);
    ws.close();
  });

  it('flags a sudden windfall, and not the owner\'s own gifts or goods moved out and back', async () => {
    const boss = await person('admin'), rich = await person(), gifted = await person(), mover = await person();
    const L = await import('../src/items/logic.js');
    const items = createItemService(ctx.db, game());
    await items.mutate(rich.characterId, (c) => L.addToInventory(game(), c, 'coins', 80_000), 'work');
    await items.mutate(gifted.characterId, (c) => L.addToInventory(game(), c, 'coins', 80_000), 'admin_give');
    await items.mutate(mover.characterId, (c) => L.addToInventory(game(), c, 'coins', 80_000), 'admin_give');
    await items.mutate(mover.characterId, (c) => L.removeFromInventory(c, 'coins', 70_000), 'exchange_list');
    await items.mutate(mover.characterId, (c) => L.addToInventory(game(), c, 'coins', 70_000), 'exchange_cancel');
    const found = ((await get(boss, '/admin/alerts')).json() as { alerts: { accountId: number; gained: number }[] }).alerts.map((a) => a.accountId);
    expect(found).toContain(rich.id);
    expect(found).not.toContain(gifted.id);
    expect(found).not.toContain(mover.id);
    expect((await get(rich, '/admin/alerts')).statusCode).toBe(403);
  });

  it('counts down to a restart for everyone playing, and can be called off', async () => {
    const boss = await person('admin'), them = await person();
    const { ws, got } = await play(them);
    expect((await post(them, '/admin/countdown', { minutes: 5 })).statusCode).toBe(403);
    expect((await post(boss, '/admin/countdown/cancel', {})).statusCode).toBe(409);
    expect((await post(boss, '/admin/countdown', { minutes: 5 })).statusCode).toBe(200);
    await until(() => got.some((p) => String(p.text ?? '').includes('restarts for an update in 5 minutes')));
    expect(((await get(boss, '/admin/countdown')).json() as { ends: number }).ends).toBeGreaterThan(Date.now());
    expect((await post(boss, '/admin/countdown/cancel', {})).statusCode).toBe(200);
    await until(() => got.some((p) => String(p.text ?? '').includes('called off')));
    expect((await get(boss, '/admin/countdown')).json()).toEqual({ ends: null });
    ws.close();
  });
});
