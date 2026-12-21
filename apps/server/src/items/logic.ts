import { INVENTORY_SLOTS, BANK_SLOTS, levelForXp } from '@hollowmere/shared';
import type { GameData, Item } from '@hollowmere/game-data';

/** Pure item rules. Every function works on a copy and throws ItemError instead of half-applying. */
export interface Stack { item: string; qty: number }
export type EquipSlot = 'weapon' | 'head' | 'body' | 'legs' | 'hands' | 'feet' | 'offhand' | 'back';
/** Equipment container order. Index 0 is the weapon, 6 the offhand. */
export const EQUIP_SLOTS: readonly EquipSlot[] = ['weapon', 'head', 'body', 'legs', 'hands', 'feet', 'offhand', 'back'];
const WEAPON = 0;
const OFFHAND = 6;
export const MAX_STACK = 2_147_483_647;
export interface Containers { inventory: (Stack | null)[]; bank: (Stack | null)[]; equipment: (Stack | null)[] }
export class ItemError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

export const emptyContainers = (): Containers => ({ inventory: Array(INVENTORY_SLOTS).fill(null), bank: [], equipment: Array(EQUIP_SLOTS.length).fill(null) });
export const clone = (c: Containers): Containers => ({ inventory: c.inventory.map((s) => (s ? { ...s } : null)), bank: c.bank.map((s) => (s ? { ...s } : null)), equipment: c.equipment.map((s) => (s ? { ...s } : null)) });

function def(data: GameData, key: string): Item {
  const d = data.itemMap.get(key);
  if (!d) throw new ItemError('unknown_item', `Unknown item ${key}`);
  return d;
}
const checkQty = (n: number) => {
  if (!Number.isInteger(n) || n <= 0) throw new ItemError('bad_quantity', 'Quantity must be a positive whole number.');
};

export function countOf(c: Containers, key: string) {
  return c.inventory.reduce((a, s) => a + (s?.item === key ? s.qty : 0), 0);
}
export function freeSlots(c: Containers) {
  return c.inventory.filter((s) => !s).length;
}

/** Adds to the inventory. Stackable items join an existing stack; others take one slot each. */
export function addToInventory(data: GameData, c: Containers, key: string, qty: number) {
  checkQty(qty);
  const d = def(data, key);
  if (d.stackable) {
    const s = c.inventory.find((x) => x?.item === key);
    if (s) {
      if (s.qty + qty > MAX_STACK) throw new ItemError('stack_full', 'That stack is full.');
      s.qty += qty;
      return;
    }
    const i = c.inventory.indexOf(null);
    if (i < 0) throw new ItemError('inventory_full', 'Your pack is full.');
    c.inventory[i] = { item: key, qty };
    return;
  }
  if (freeSlots(c) < qty) throw new ItemError('inventory_full', 'Your pack is full.');
  for (let n = 0; n < qty; n++) c.inventory[c.inventory.indexOf(null)] = { item: key, qty: 1 };
}

export function removeFromInventory(c: Containers, key: string, qty: number) {
  checkQty(qty);
  if (countOf(c, key) < qty) throw new ItemError('not_enough', "You don't have enough of that.");
  let left = qty;
  for (let i = 0; i < c.inventory.length && left > 0; i++) {
    const s = c.inventory[i];
    if (s?.item !== key) continue;
    const take = Math.min(left, s.qty);
    s.qty -= take;
    left -= take;
    if (s.qty === 0) c.inventory[i] = null;
  }
}

export function takeSlot(c: Containers, slot: number): Stack {
  const s = c.inventory[slot];
  if (!s) throw new ItemError('empty_slot', 'There is nothing there.');
  c.inventory[slot] = null;
  return s;
}

export function moveSlot(c: Containers, from: number, to: number) {
  for (const n of [from, to]) if (!Number.isInteger(n) || n < 0 || n >= INVENTORY_SLOTS) throw new ItemError('bad_slot', 'Invalid slot.');
  [c.inventory[from], c.inventory[to]] = [c.inventory[to] ?? null, c.inventory[from] ?? null];
}

export function equip(data: GameData, c: Containers, slot: number, xp: Record<string, number>) {
  const s = c.inventory[slot];
  if (!s) throw new ItemError('empty_slot', 'There is nothing there.');
  const d = def(data, s.item);
  if (!d.equip) throw new ItemError('not_equipable', "You can't wear that.");
  const short = d.equip.requires.filter((r) => levelForXp(xp[r.skill] ?? 0) < r.level);
  if (short.length) throw new ItemError('level_too_low', `You need ${short.map((r) => `${r.skill[0]!.toUpperCase()}${r.skill.slice(1)} ${r.level}`).join(' and ')} to use that.`);
  const at = EQUIP_SLOTS.indexOf(d.equip.slot);
  const out: Stack[] = [];
  if (c.equipment[at]) out.push(c.equipment[at]!);
  const weapon = c.equipment[WEAPON] ? def(data, c.equipment[WEAPON].item) : null;
  if (d.equip.slot === 'weapon' && d.equip.twoHanded && c.equipment[OFFHAND]) out.push(c.equipment[OFFHAND]!);
  if (d.equip.slot === 'offhand' && weapon?.equip?.twoHanded) out.push(c.equipment[WEAPON]!);
  c.inventory[slot] = null;
  if (out.length > freeSlots(c) + 0) {
    c.inventory[slot] = s;
    throw new ItemError('inventory_full', 'Make room in your pack first.');
  }
  c.equipment[at] = { item: s.item, qty: 1 };
  if (d.equip.slot === 'weapon' && d.equip.twoHanded) c.equipment[OFFHAND] = null;
  if (d.equip.slot === 'offhand' && weapon?.equip?.twoHanded) c.equipment[WEAPON] = null;
  const [first, ...rest] = out;
  if (first) c.inventory[slot] = first;
  for (const o of rest) c.inventory[c.inventory.indexOf(null)] = o;
}

export function unequip(c: Containers, at: number) {
  const s = c.equipment[at];
  if (!s) throw new ItemError('empty_slot', 'Nothing is worn there.');
  const i = c.inventory.indexOf(null);
  if (i < 0) throw new ItemError('inventory_full', 'Your pack is full.');
  c.equipment[at] = null;
  c.inventory[i] = s;
}

/** Moves `qty` of the item in an inventory slot into the bank (all of it when qty is 'all'). */
export function deposit(data: GameData, c: Containers, slot: number, qty: number | 'all') {
  const s = c.inventory[slot];
  if (!s) throw new ItemError('empty_slot', 'There is nothing there.');
  const have = countOf(c, s.item);
  const n = qty === 'all' ? have : Math.min(qty, have);
  checkQty(n);
  def(data, s.item);
  const key = s.item;
  removeFromInventory(c, key, n);
  const b = c.bank.find((x) => x?.item === key);
  if (b) {
    if (b.qty + n > MAX_STACK) throw new ItemError('stack_full', 'Your bank cannot hold any more of that.');
    b.qty += n;
  } else {
    if (c.bank.filter(Boolean).length >= BANK_SLOTS) throw new ItemError('bank_full', 'Your bank is full.');
    const gap = c.bank.indexOf(null);
    if (gap >= 0) c.bank[gap] = { item: key, qty: n };
    else c.bank.push({ item: key, qty: n });
  }
}

export function withdraw(data: GameData, c: Containers, bankSlot: number, qty: number | 'all') {
  const b = c.bank[bankSlot];
  if (!b) throw new ItemError('empty_slot', 'That bank slot is empty.');
  const d = def(data, b.item);
  let n = qty === 'all' ? b.qty : Math.min(qty, b.qty);
  if (!d.stackable) n = Math.min(n, freeSlots(c));
  if (n <= 0) throw new ItemError('inventory_full', 'Your pack is full.');
  addToInventory(data, c, b.item, n);
  b.qty -= n;
  if (b.qty === 0) c.bank[bankSlot] = null;
}

export function eat(data: GameData, c: Containers, slot: number) {
  const s = c.inventory[slot];
  if (!s) throw new ItemError('empty_slot', 'There is nothing there.');
  const d = def(data, s.item);
  if (!d.heal) throw new ItemError('not_food', "You can't eat that.");
  removeFromInventory(c, s.item, 1);
  return d.heal;
}
