import { describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { RENOWN_AT, xpForLevel } from '@hollowmere/shared';
import * as L from '../src/items/logic.js';

const data = loadGameData();
const xp = Object.fromEntries(data.skills.map((s) => [s.id, xpForLevel(99)]));
const rings = data.items.filter((i) => i.equip?.slot === 'ring' && !i.equip.renown);
const fighting = rings.filter((i) => !L.utilityRing(i.equip!)), quiet = rings.filter((i) => L.utilityRing(i.equip!));
const [NECK, RING, SECOND] = [8, 9, L.UTILITY_RING];
const holding = (...keys: string[]) => { const c = L.emptyContainers(); keys.forEach((k, i) => (c.inventory[i] = { item: k, qty: 1 })); return c; };
const worn = (c: L.Containers, at: number) => c.equipment[at]?.item;

describe('necklaces and rings', () => {
  it('has a necklace slot and a ring slot', () => {
    const c = holding('tin_cord_pendulum', 'copper_coin_band');
    L.equip(data, c, 0, xp);
    L.equip(data, c, 1, xp);
    expect([worn(c, NECK), worn(c, RING), worn(c, SECOND)]).toEqual(['tin_cord_pendulum', 'copper_coin_band', undefined]);
  });
  it('opens the second ring slot at 150 Renown, and only for a ring that does not help in an attack', () => {
    const [a, b] = [fighting[0]!.key, quiet[0]!.key];
    const low = holding(a, b);
    L.equip(data, low, 0, xp, RENOWN_AT.seasoned - 1);
    L.equip(data, low, 1, xp, RENOWN_AT.seasoned - 1);
    expect([worn(low, RING), worn(low, SECOND), low.inventory[1]?.item]).toEqual([b, undefined, a]);
    const high = holding(a, b);
    L.equip(data, high, 0, xp, RENOWN_AT.seasoned);
    L.equip(data, high, 1, xp, RENOWN_AT.seasoned);
    expect([worn(high, RING), worn(high, SECOND)]).toEqual([a, b]);
    const two = holding(a, fighting[1]!.key);
    L.equip(data, two, 0, xp, 999);
    L.equip(data, two, 1, xp, 999);
    expect([worn(two, RING), worn(two, SECOND)]).toEqual([fighting[1]!.key, undefined]);
  });
  it('never wears two of the same ring', () => {
    const k = quiet[0]!.key, c = holding(k, k);
    L.equip(data, c, 0, xp, 999);
    L.equip(data, c, 1, xp, 999);
    expect([c.equipment[RING], c.equipment[SECOND]].filter(Boolean)).toHaveLength(1);
  });
  it('holds back what asks for Renown', () => {
    const c = holding('ring_of_reckless_fury');
    expect(() => L.equip(data, c, 0, xp, 119)).toThrow(/120 Renown/);
    L.equip(data, c, 0, xp, 120);
    expect(worn(c, RING)).toBe('ring_of_reckless_fury');
  });
  it('gives every piece a way to be had', () => {
    const made = new Set(data.recipes.map((r) => r.output?.item)), dropped = new Set(data.npcs.flatMap((n) => n.drops.map((d) => d.item))), sold = new Set(data.shops.flatMap((s) => s.stock.map((e) => e.item)));
    for (const i of data.items.filter((i) => ['neck', 'ring'].includes(i.equip?.slot ?? ''))) expect(made.has(i.key) || dropped.has(i.key) || sold.has(i.key), i.key).toBe(true);
  });
});
