import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { loadGameData } from '@hollowmere/game-data';
import { xpForLevel } from '@hollowmere/shared';
import { createDb } from '../src/db/client.js';
import { accounts, characters, characterSkills, itemSlots } from '../src/db/schema.js';
import { createItemService } from '../src/items/service.js';
import * as L from '../src/items/logic.js';

const data = loadGameData();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
let n = 0;
async function newCharacter(coins = 1000) {
  const tag = `i${Date.now().toString(36)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag.slice(-12) }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag.slice(-12), x: 1, y: 1 }).returning();
  await db.insert(characterSkills).values(['attack', 'strength', 'defence', 'hitpoints'].map((skill) => ({ characterId: c!.id, skill, xp: skill === 'hitpoints' ? xpForLevel(10) : 0 })));
  if (coins) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: 0, itemKey: 'coins', qty: coins });
  return c!.id;
}
const total = (c: L.Containers, key: string) => [...c.inventory, ...c.bank, ...c.equipment].reduce((a, s) => a + (s?.item === key ? s.qty : 0), 0);
beforeAll(() => {});
afterAll(() => close());

describe('shops', () => {
  const shop = data.shops.find((s) => s.key === 'general_store')!;
  it('buys stock with coins and refuses what it does not stock or you cannot afford', () => {
    const c = L.emptyContainers();
    L.addToInventory(data, c, 'coins', 100);
    expect(L.buyFromShop(data, c, shop, 'hammer', 2)).toBe(30);
    expect(total(c, 'hammer')).toBe(2);
    expect(total(c, 'coins')).toBe(70);
    expect(() => L.buyFromShop(data, c, shop, 'voidalloy_longsword', 1)).toThrow(/doesn't sell/);
    expect(() => L.buyFromShop(data, c, shop, 'tin_chainbody', 1)).toThrow(/afford/);
    expect(total(c, 'coins')).toBe(70);
    expect(total(c, 'tin_chainbody')).toBe(0);
  });
  it('sells pack items at the buy rate and refuses coins and keepsakes', () => {
    const c = L.emptyContainers();
    L.addToInventory(data, c, 'coins', 10);
    L.addToInventory(data, c, 'ash_logs', 3);
    const slot = c.inventory.findIndex((s) => s?.item === 'ash_logs');
    const price = L.sellPrice(data, shop, 'ash_logs');
    // Logs are not stackable, so the slot holds one: asking for 2 sells the 1 that is there.
    expect(L.sellToShop(data, c, shop, slot, 2)).toBe(price);
    expect(total(c, 'ash_logs')).toBe(2);
    expect(total(c, 'coins')).toBe(10 + price);
    expect(() => L.sellToShop(data, c, shop, 0, 1)).toThrow(/coins/);
    L.addToInventory(data, c, 'wardenfire_blade', 1);
    const w = c.inventory.findIndex((s) => s?.item === 'wardenfire_blade');
    expect(() => L.sellToShop(data, c, shop, w, 1)).toThrow(/won't buy/);
  });
});

describe('item rules', () => {
  it('stacks coins but gives tools a slot each, and refuses to overfill', () => {
    const c = L.emptyContainers();
    L.addToInventory(data, c, 'coins', 5);
    L.addToInventory(data, c, 'coins', 7);
    expect(c.inventory.filter(Boolean)).toEqual([{ item: 'coins', qty: 12 }]);
    L.addToInventory(data, c, 'ash_logs', 27);
    expect(L.freeSlots(c)).toBe(0);
    expect(() => L.addToInventory(data, c, 'ash_logs', 1)).toThrow(L.ItemError);
  });
  it('enforces level requirements and the two-handed rule', () => {
    const c = L.emptyContainers();
    L.addToInventory(data, c, 'iron_shortsword', 1);
    expect(() => L.equip(data, c, 0, { attack: 0 })).toThrow(/Attack 20 and Strength 20/);
    L.addToInventory(data, c, 'tin_kite_shield', 1);
    L.addToInventory(data, c, 'tin_battleaxe', 1);
    L.equip(data, c, 1, { defence: 0 });
    expect(c.equipment[6]?.item).toBe('tin_kite_shield');
    L.equip(data, c, 2, { attack: xpForLevel(10) });
    expect(c.equipment[0]?.item).toBe('tin_battleaxe');
    expect(c.equipment[6]).toBeNull();
    expect(c.inventory.some((s) => s?.item === 'tin_kite_shield')).toBe(true);
  });
  it('puts the two-hander away for a shield, and with a full pack changes nothing', () => {
    const c = L.emptyContainers();
    const skills = { attack: xpForLevel(10), defence: 0 };
    L.addToInventory(data, c, 'tin_battleaxe', 1);
    L.equip(data, c, 0, skills);
    L.addToInventory(data, c, 'tin_kite_shield', 1);
    L.equip(data, c, 0, skills);
    expect(c.equipment[6]?.item).toBe('tin_kite_shield');
    expect(c.equipment[0]).toBeNull();
    expect(c.inventory[0]?.item).toBe('tin_battleaxe');
    // a one-hander and a shield worn, no room for both: the two-hander stays where it is
    c.inventory[0] = null;
    L.addToInventory(data, c, 'tin_shortsword', 1);
    L.equip(data, c, 0, skills);
    L.addToInventory(data, c, 'tin_battleaxe', 1);
    L.addToInventory(data, c, 'ash_logs', 27);
    const before = JSON.stringify(c);
    expect(() => L.equip(data, c, 0, skills)).toThrow(/Make room/);
    expect(JSON.stringify(c)).toBe(before);
  });
  it('rejects zero, negative and fractional quantities', () => {
    const c = L.emptyContainers();
    for (const q of [0, -1, 1.5]) expect(() => L.addToInventory(data, c, 'coins', q)).toThrow(L.ItemError);
  });
});

describe('item service (database)', () => {
  it('deposits and withdraws without creating or losing coins', async () => {
    const id = await newCharacter(1000);
    await items.mutate(id, (c) => L.deposit(data, c, 0, 400));
    const { state } = await items.mutate(id, (c) => L.withdraw(data, c, 0, 150));
    expect(total(state, 'coins')).toBe(1000);
    expect(total(await items.load(id), 'coins')).toBe(1000);
  });

  it('leaves nothing changed when a change fails halfway', async () => {
    const id = await newCharacter(50);
    await expect(items.mutate(id, (c) => {
      L.removeFromInventory(c, 'coins', 50);
      L.addToInventory(data, c, 'unknown_thing', 1);
    })).rejects.toThrow();
    expect(total(await items.load(id), 'coins')).toBe(50);
  });

  it('cannot duplicate coins under 40 concurrent deposits and withdrawals', async () => {
    const id = await newCharacter(10_000);
    const ops = Array.from({ length: 40 }, (_, i) => items.mutate(id, (c) => (i % 2 ? L.withdraw(data, c, 0, 300) : L.deposit(data, c, c.inventory.findIndex((s) => s?.item === 'coins'), 300))).catch(() => null));
    await Promise.all(ops);
    expect(total(await items.load(id), 'coins')).toBe(10_000);
  });

  it('lets only one of two racing spends of the same coins succeed', async () => {
    const id = await newCharacter(100);
    const spend = () => items.mutate(id, (c) => L.removeFromInventory(c, 'coins', 100)).then(() => 'ok', () => 'refused');
    const results = await Promise.all([spend(), spend(), spend()]);
    expect(results.filter((r) => r === 'ok')).toHaveLength(1);
    expect(total(await items.load(id), 'coins')).toBe(0);
  });

  it('stores equipment and keeps the database slot rules', async () => {
    const id = await newCharacter(0);
    await items.mutate(id, (c) => L.addToInventory(data, c, 'tin_shortsword', 1));
    await items.mutate(id, (c, xp) => L.equip(data, c, 0, xp));
    const rows = await db.select().from(itemSlots).where(eq(itemSlots.characterId, id));
    expect(rows).toEqual([expect.objectContaining({ container: 'equipment', slot: 0, itemKey: 'tin_shortsword', qty: 1 })]);
    await expect(db.insert(itemSlots).values({ characterId: id, container: 'inventory', slot: 3, itemKey: 'coins', qty: -5 })).rejects.toThrow();
  });
});
