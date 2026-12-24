import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { SkillId, loadGameData } from '@hollowmere/game-data';
import { World } from '@hollowmere/world';
import type { Writer } from '../src/ai/writer.js';
import { createDb } from '../src/db/client.js';
import { accounts, characterSkills, characters, dailyErrands, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { HOMES, POOL } from '../src/engine/errandList.js';
import { createErrandStore } from '../src/engine/errandStore.js';
import { Errands, dayOf, pickDay } from '../src/engine/errands.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createProgressService } from '../src/engine/progress.js';
import { Tales } from '../src/engine/tales.js';
import { createMemoryTales } from '../src/engine/taleStore.js';
import { createItemService } from '../src/items/service.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const engine = new GameEngine(world, { save: async () => {} } as never, { warn: () => {}, error: () => {} });
const gp = new Gameplay(engine, createItemService(db, data), data, () => 0.5, undefined, createProgressService(db));
const store = createErrandStore(db);
const tales = new Tales(createMemoryTales(), data, null);
const keeps = (t: string, f: string) => tales.keepsTo(t, f);
afterAll(async () => { await gp.idle(); await close(); });

// days far in the past, a different one each run, so nobody else has written them
let next = Date.UTC(1500, 0, 1) + (Date.now() % 90_000) * 86_400_000;
const freshDay = () => (next += 86_400_000);

let n = 0;
async function traveller(goods: [string, number][] = []) {
  const tag = `e${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const at = world.spawn;
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 10 }).returning();
  await db.insert(characterSkills).values(SkillId.options.map((skill) => ({ characterId: c!.id, skill, xp: xpForLevel(skill === 'hitpoints' ? 10 : 1) })));
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, 10, 'wayfarer');
  await gp.idle();
  const d = (gp as unknown as { data: Map<number, Parameters<Errands['send']>[1]> }).data.get(a!.id)!;
  if (goods.length) await (gp as unknown as { items: ReturnType<typeof createItemService> }).items.mutate(c!.id, (cc) => { let i = cc.inventory.findIndex((s) => !s); for (const [item, qty] of goods) for (let k = 0; k < qty; k++) { cc.inventory[i] = { item, qty: 1 }; i = cc.inventory.findIndex((s) => !s); } }, 'test').then((r) => { d.inv = (r as { containers: typeof d.inv extends never ? never : { inventory: typeof d.inv.inventory } }).containers?.inventory ? (r as any).containers : d.inv; });
  const list = () => (got.filter((x) => x.t === 'errands').at(-1) as Extract<ServerPacket, { t: 'errands' }>);
  const said = () => got.flatMap((x) => (x.t === 'msg' ? [x.text] : []));
  return { p, d, c: c!.id, got, list, said };
}
const held = async (c: number, item: string) => (await db.select().from(itemSlots).where(eq(itemSlots.characterId, c))).filter((s) => s.itemKey === item && s.container === 'inventory').reduce((n, s) => n + s.qty, 0);

describe('daily errands', () => {
  it('can only ask for real goods that no shop sells for less than the errand pays', () => {
    for (const g of POOL.flat()) {
      const item = data.itemMap.get(g.item);
      expect(item, g.item).toBeDefined();
      const pay = Math.floor(item!.value * g.n * 0.8);
      expect(pay).toBeGreaterThan(0);
      for (const shop of data.shops) for (const s of shop.stock) if (s.item === g.item) expect(s.price * g.n, g.item).toBeGreaterThanOrEqual(pay);
    }
  });

  it('picks three for a day, each at a different door, the same every time', () => {
    for (let i = 0; i < 200; i++) {
      const day = dayOf(Date.UTC(2027, 0, 1) + i * 86_400_000), picked = pickDay(day);
      expect(picked).toEqual(pickDay(day));
      expect(new Set(picked.map((e) => e.home)).size).toBe(3);
      for (const e of picked) { expect(HOMES).toContain(e.home); expect(e.story).not.toContain('{'); }
    }
  });

  it('lets the AI write each reason once, and keeps the written one when it strays', async () => {
    let calls = 0;
    const good = 'The cold has got into the walls and the innkeeper sleeps in their boots, listening to the boards. Bring what is asked before the night does worse.';
    const writer: Writer = { write: async () => (++calls === 1 ? 'Old Mother Gristle of the Black Tower wants it for her cauldron before the moon is full, or so it is said.' : good) };
    const now = freshDay();
    const errands = new Errands(gp, data, store, writer, keeps, () => {}, () => now);
    await errands.today();
    await errands.idle();
    const rows = await errands.today();
    await errands.idle();
    expect(calls).toBe(3);
    expect(rows.map((r) => r.ai)).toEqual([false, true, true]);
    expect(rows[0]!.story).toBe(pickDay(dayOf(now))[0]!.story);
    expect((await db.select().from(dailyErrands).where(eq(dailyErrands.day, dayOf(now)))).filter((r) => r.story === good)).toHaveLength(2);
  });

  it('takes the goods and pays once, only at the right door', async () => {
    let now = freshDay();
    const errands = new Errands(gp, data, store, null, keeps, () => {}, () => now);
    const first = pickDay(dayOf(now))[0]!;
    const who = await traveller();
    const items = (gp as unknown as { items: ReturnType<typeof createItemService> }).items;
    await items.mutate(who.c, (cc) => { for (let i = 0, put = 0; put < first.goods.n * 2; i++) if (!cc.inventory[i]) { cc.inventory[i] = { item: first.goods.item, qty: 1 }; put++; } }, 'test');
    who.d.inv = (await items.load(who.c)).inventory as never;
    const inv = await items.load(who.c);
    Object.assign(who.d, { inv: (inv as never as { inventory: unknown }).inventory ? inv : who.d.inv });
    await errands.send(who.p, who.d);
    const day = who.list().day;
    expect(who.list().list).toHaveLength(3);
    expect(who.list().list[0]).toMatchObject({ done: false, have: first.goods.n });

    const beside = gp.npcBeside.bind(gp);
    gp.npcBeside = () => false;
    await errands.hand(who.p, who.d, day, 0);
    expect(who.said().at(-1)).toContain(`innkeeper in ${first.home}`);
    expect(await held(who.c, first.goods.item)).toBe(first.goods.n * 2);

    gp.npcBeside = (_p, npc, home) => npc === 'inn' && home === first.home;
    const coins = await held(who.c, 'coins');
    await errands.hand(who.p, who.d, day, 0);
    await errands.hand(who.p, who.d, day, 0);
    expect(await held(who.c, first.goods.item)).toBe(first.goods.n);
    expect(await held(who.c, 'coins')).toBe(coins + Math.floor(data.itemMap.get(first.goods.item)!.value * first.goods.n * 0.8));
    expect(who.list().list[0]!.done).toBe(true);

    // tomorrow is a new list, and yesterday's cannot be handed in
    now += 86_400_000;
    await errands.hand(who.p, who.d, day, 1);
    expect(who.said().at(-1)).toContain('another day');
    expect(who.list().list.every((e) => !e.done)).toBe(true);
    gp.npcBeside = beside;
  });
});
