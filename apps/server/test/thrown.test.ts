/** Knives, darts and the great bows (docs/COMBAT.md). */
import { describe, expect, it } from 'vitest';
import { loadGameData, type Item } from '@hollowmere/game-data';
import { emptyContainers, equip, unequip } from '../src/items/logic.js';

const data = loadGameData();
const item = (k: string) => data.itemMap.get(k) as Item;
const xp = { ranged: 20_000_000 };
const EQ_WEAPON = 0;

describe('throwing knives in the hand', () => {
  it('takes one into the hand and leaves the rest in the pack, losing none', () => {
    const c = emptyContainers();
    c.inventory[3] = { item: 'iron_knives', qty: 40 };
    equip(data, c, 3, xp);
    expect(c.equipment[EQ_WEAPON]).toEqual({ item: 'iron_knives', qty: 1 });
    expect(c.inventory[3]).toEqual({ item: 'iron_knives', qty: 39 });
    equip(data, c, 3, xp); // already in hand: nothing moves
    expect(c.inventory[3]!.qty).toBe(39);
    unequip(data, c, EQ_WEAPON);
    expect(c.equipment[EQ_WEAPON]).toBeNull();
    expect(c.inventory[3]).toEqual({ item: 'iron_knives', qty: 40 });
  });

  it('puts the old weapon away, and refuses when there is no room for it', () => {
    const c = emptyContainers();
    c.equipment[EQ_WEAPON] = { item: 'tin_shortsword', qty: 1 };
    c.inventory[0] = { item: 'tin_darts', qty: 5 };
    for (let i = 1; i < c.inventory.length; i++) c.inventory[i] = { item: 'tin_dagger', qty: 1 };
    expect(() => equip(data, c, 0, xp)).toThrow(/room/);
    expect(c.inventory[0]).toEqual({ item: 'tin_darts', qty: 5 });
    expect(c.equipment[EQ_WEAPON]!.item).toBe('tin_shortsword');
    c.inventory[1] = null;
    equip(data, c, 0, xp);
    expect(c.inventory[0]).toEqual({ item: 'tin_darts', qty: 4 });
    expect(c.inventory[1]).toEqual({ item: 'tin_shortsword', qty: 1 });
  });

  it('swaps one kind for another, folding the old one back into its pile', () => {
    const c = emptyContainers();
    c.equipment[EQ_WEAPON] = { item: 'tin_darts', qty: 1 };
    c.inventory[0] = { item: 'tin_darts', qty: 9 };
    c.inventory[1] = { item: 'tin_knives', qty: 1 };
    equip(data, c, 1, xp);
    expect(c.inventory[0]).toEqual({ item: 'tin_darts', qty: 10 });
    expect(c.equipment[EQ_WEAPON]!.item).toBe('tin_knives');
  });

  it('are quick, one-handed, and leave the other arm free', () => {
    for (const m of ['tin', 'voidalloy']) {
      expect(item(`${m}_knives`).equip).toMatchObject({ speedTicks: 3, range: 5, twoHanded: false });
      expect(item(`${m}_darts`).equip).toMatchObject({ speedTicks: 2, range: 4, twoHanded: false });
    }
  });
});

describe('the great bows', () => {
  it('can be made, and the parts they need can be found', () => {
    for (const k of ['gale_string_longbow', 'cinder_coil_crossbow', 'aether_vane_arbalest']) {
      const r = data.recipes.find((x) => x.output?.item === k)!;
      for (const i of r.inputs) expect(data.itemMap.get(i.item), i.item).toBeTruthy();
    }
    for (const part of ['molten_crank', 'sanctum_tension_core']) expect(data.npcs.some((n) => n.drops.some((d) => d.item === part)), part).toBe(true);
    expect(item('cinder_coil_crossbow').equip!.twoHanded).toBe(false);
  });
});
