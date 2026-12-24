import { afterAll, describe, expect, it } from 'vitest';
import { INN, RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { SkillId, loadGameData } from '@hollowmere/game-data';
import { World } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characterCounters, characterSkills, characters, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createProgressService } from '../src/engine/progress.js';
import { createItemService } from '../src/items/service.js';
import { createQuestService } from '../src/engine/quests.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const engine = new GameEngine(world, { save: async () => {} } as never, { warn: () => {}, error: () => {} });
const gp = new Gameplay(engine, createItemService(db, data), data, () => 0.5, undefined, createProgressService(db), undefined, createQuestService(db));
afterAll(async () => { await gp.idle(); await close(); });

/** A walkable tile beside the first thing that matches. */
function beside(match: (o: NonNullable<ReturnType<World['object']>>) => boolean) {
  for (let y = 0; y < world.H; y++) for (let x = 0; x < world.W; x++) {
    const o = world.object(x, y);
    if (!o || !match(o)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (world.passable(x + dx!, y + dy!)) return { x: x + dx!, y: y + dy!, tile: y * world.W + x };
  }
  throw new Error('not on the map');
}
const inn = beside((o) => o.t === 'npc' && o.k === 'inn' && o.home === 'Cinderlea');
const well = beside((o) => o.t === 'well');

let n = 0;
async function guest({ coins = 0, favour = 0, hp = 10, at = inn as { x: number; y: number } } = {}) {
  const tag = `i${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: hp }).returning();
  await db.insert(characterSkills).values(SkillId.options.map((skill) => ({ characterId: c!.id, skill, xp: xpForLevel(skill === 'hitpoints' ? 10 : skill === 'fishing' ? 1 : 5) })));
  if (coins) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: 0, itemKey: 'coins', qty: coins });
  if (favour) await db.insert(characterCounters).values({ characterId: c!.id, key: 'renown', value: favour });
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, hp, 'wayfarer');
  await gp.idle();
  const me = () => (gp as unknown as { data: Map<number, { hp: number; xp: Record<string, number>; inv: { inventory: ({ item: string; qty: number } | null)[] }; counters: Map<string, number> }> }).data.get(a!.id)!;
  const has = (item: string) => me().inv.inventory.reduce((sum, s) => sum + (s?.item === item ? s.qty : 0), 0);
  const ask = async (action: 'rest' | 'minnow' | 'pike' | 'hearthstone' | 'tome') => { gp.handle(p, { t: 'inn', seq: 1, action }); await gp.idle(); };
  return { p, got, me, has, ask, favour: () => me().counters.get('renown') ?? 0, said: () => got.flatMap((x) => (x.t === 'msg' ? [x.text] : [])).at(-1) };
}

describe('the inn', () => {
  it('rests for coins, only when there is something to mend, and only if they can pay', async () => {
    const g = await guest({ coins: 20, hp: 3 });
    await g.ask('rest');
    expect([g.me().hp, g.has('coins')]).toEqual([10, 20 - INN.restCoins]);
    await g.ask('rest');
    expect(g.has('coins')).toBe(5);
    const poor = await guest({ coins: 3, hp: 3 });
    await poor.ask('rest');
    expect([poor.me().hp, poor.has('coins'), poor.said()]).toEqual([3, 3, "You can't afford that."]);
  });
  it('sells food at the general store price, so nothing can be bought here to sell at a profit', async () => {
    const store = data.shops.find((s) => s.key === 'general_store')!;
    const g = await guest({ coins: 100 });
    await g.ask('minnow');
    await g.ask('pike');
    const price = (item: string) => store.stock.find((s) => s.item === item)!.price;
    expect([g.has('minnow'), g.has('pike'), g.has('coins')]).toEqual([1, 1, 100 - price('minnow') - price('pike')]);
    for (const item of ['minnow', 'pike']) expect(price(item)).toBeGreaterThan(data.itemMap.get(item)!.value);
  });
  it('gives a hearthstone for Favour, which carries its holder home once', async () => {
    const g = await guest({ favour: INN.hearthstoneFavour * 2 });
    await g.ask('hearthstone');
    expect([g.has('hearthstone'), g.favour()]).toEqual([1, INN.hearthstoneFavour]);
    await g.ask('hearthstone'); // one is enough
    expect(g.favour()).toBe(INN.hearthstoneFavour);
    const slot = g.me().inv.inventory.findIndex((s) => s?.item === 'hearthstone');
    gp.handle(g.p, { t: 'item', seq: 2, slot, action: 'eat' });
    await gp.idle();
    expect([g.p.x, g.p.y, g.has('hearthstone')]).toEqual([world.spawn.x, world.spawn.y, 0]);
  });
  it('teaches the weakest skill from a tome, for Favour', async () => {
    const g = await guest({ favour: INN.tomeFavour });
    const before = g.me().xp.fishing!;
    await g.ask('tome');
    expect(g.me().xp.fishing!).toBeGreaterThan(before);
    expect(g.favour()).toBeLessThan(INN.tomeFavour); // (an achievement for the new level may pay a little back)
    const after = g.me().xp.fishing!;
    await g.ask('tome');
    expect([g.me().xp.fishing, g.said()]).toEqual([after, `You need ${INN.tomeFavour} Favour.`]);
  });
  it('serves nobody who is not there', async () => {
    const g = await guest({ coins: 100, hp: 3, at: world.spawn });
    await g.ask('rest');
    expect([g.me().hp, g.has('coins')]).toEqual([3, 100]);
  });
});

describe('swapping a task', () => {
  it('takes its 1 Favour', async () => {
    const g = await guest({ favour: 3 });
    gp.handle(g.p, { t: 'taskswap', seq: 1, slot: 0 });
    await gp.idle();
    expect([g.favour(), g.said()]).not.toContain('Something went wrong. Try that again in a moment.');
    expect(g.favour()).toBe(2);
  });
});

describe('the village well', () => {
  it('mends a little, and not again at once', async () => {
    const g = await guest({ hp: 3, at: well });
    const drink = async () => { gp.handle(g.p, { t: 'interact', seq: 1, objectId: well.tile, option: 0 }); await gp.idle(); };
    await drink();
    expect(g.me().hp).toBe(5);
    await drink();
    expect(g.me().hp).toBe(5);
  });
});
