import { writOf, INVENTORY_SLOTS, BANK_SLOTS, MOUNT_SLOTS, levelForXp, RENOWN_AT } from '@hollowmere/shared';
import { baseKey, partUsed, type GameData, type Item } from '@hollowmere/game-data';

/** Pure item rules. Every function works on a copy and throws ItemError instead of half-applying. */
export interface Stack { item: string; qty: number }
export type EquipSlot = 'weapon' | 'head' | 'body' | 'legs' | 'hands' | 'feet' | 'offhand' | 'back' | 'neck' | 'ring';
/** Equipment container order. Index 0 is the weapon, 6 the offhand, 8 the necklace, 9 and 10 the two rings. */
export const EQUIP_SLOTS: readonly EquipSlot[] = ['weapon', 'head', 'body', 'legs', 'hands', 'feet', 'offhand', 'back', 'neck', 'ring', 'ring'];
const WEAPON = 0;
const OFFHAND = 6;
const RING = 9;
/** The second ring slot. It opens at RENOWN_AT.seasoned. */
export const UTILITY_RING = 10;
export const MAX_STACK = 2_147_483_647;
export interface Containers { inventory: (Stack | null)[]; bank: (Stack | null)[]; equipment: (Stack | null)[]; /** The saddle (slot 0) and the saddlebags after it. */ mount: (Stack | null)[]; /** Bank places, where the account has more than the usual. */ bankCap?: number }
export class ItemError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

export const emptyContainers = (): Containers => ({ inventory: Array(INVENTORY_SLOTS).fill(null), bank: [], equipment: Array(EQUIP_SLOTS.length).fill(null), mount: Array(MOUNT_SLOTS).fill(null) });
export const clone = (c: Containers): Containers => ({ inventory: c.inventory.map((s) => (s ? { ...s } : null)), bank: c.bank.map((s) => (s ? { ...s } : null)), equipment: c.equipment.map((s) => (s ? { ...s } : null)), mount: c.mount.map((s) => (s ? { ...s } : null)), ...(c.bankCap ? { bankCap: c.bankCap } : {}) });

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

/** Staff taking something back: from the pack first, then the bank, then what is worn. All or nothing. */
export function takeAnywhere(c: Containers, key: string, qty: number) {
  checkQty(qty);
  const have = [...c.inventory, ...c.bank, ...c.equipment, ...c.mount].reduce((n, s) => n + (s?.item === key ? s.qty : 0), 0);
  if (have < qty) throw new ItemError('not_enough', `They only have ${have}.`);
  let left = qty;
  for (const list of [c.inventory, c.bank, c.equipment, c.mount]) {
    list.forEach((s, i) => {
      if (!left || s?.item !== key) return;
      const n = Math.min(left, s.qty);
      left -= n;
      list[i] = n === s.qty ? null : { item: key, qty: s.qty - n };
    });
  }
}

/** Staff taking back from one slot. Refused if the slot no longer holds what they were looking at. */
export function takeFromSlot(c: Containers, container: keyof Containers & ('inventory' | 'bank' | 'equipment' | 'mount'), slot: number, key: string, qty: number) {
  checkQty(qty);
  const s = c[container][slot];
  if (s?.item !== key) throw new ItemError('moved', 'That has moved since you looked. Look again.');
  if (qty > s.qty) throw new ItemError('not_enough', `There are only ${s.qty} there now.`);
  c[container][slot] = qty === s.qty ? null : { item: key, qty: s.qty - qty };
  return { before: s.qty, after: s.qty - qty };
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

/** How many of an item the pack and the bank hold between them. */
export const countStored = (c: Containers, key: string) => countOf(c, key) + c.bank.reduce((a, s) => a + (s?.item === key ? s.qty : 0), 0);

/** Takes from the pack first and the rest from the bank. */
export function removeFromStores(c: Containers, key: string, qty: number) {
  checkQty(qty);
  if (countStored(c, key) < qty) throw new ItemError('not_enough', "You don't have enough of that.");
  const carried = Math.min(qty, countOf(c, key));
  if (carried) removeFromInventory(c, key, carried);
  let left = qty - carried;
  for (let i = 0; i < c.bank.length && left > 0; i++) {
    const s = c.bank[i];
    if (s?.item !== key) continue;
    const take = Math.min(left, s.qty);
    s.qty -= take;
    left -= take;
    if (s.qty === 0) c.bank[i] = null;
  }
}

/** Takes up to `qty` from a pack slot (the whole stack if it holds less). Returns what was taken. */
export function takeQty(c: Containers, slot: number, qty: number): Stack {
  const s = c.inventory[slot];
  if (!s) throw new ItemError('empty_slot', 'There is nothing there.');
  const n = Math.min(qty, s.qty);
  checkQty(n);
  s.qty -= n;
  if (s.qty === 0) c.inventory[slot] = null;
  return { item: s.item, qty: n };
}

/** Refuses if a slot no longer holds what the request was checked against. Call it inside the change itself. */
export function holds(c: Containers, slot: number, item: string) {
  if (c.inventory[slot]?.item !== item) throw new ItemError('moved', 'That is no longer there.');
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

/** The utility hand takes no ring that helps in an attack, so two sets of figures are never worn together. */
export const utilityRing = (e: NonNullable<Item['equip']>) => ![e.accuracy, e.strength, e.rangedAccuracy, e.rangedStrength, e.magicAccuracy, e.magicDamage].some((n) => n > 0);

export function equip(data: GameData, c: Containers, slot: number, xp: Record<string, number>, renown = 0) {
  const s = c.inventory[slot];
  if (!s) throw new ItemError('empty_slot', 'There is nothing there.');
  const d = def(data, s.item);
  if (!d.equip) throw new ItemError('not_equipable', "You can't wear that.");
  const short = d.equip.requires.filter((r) => levelForXp(xp[r.skill] ?? 0) < r.level);
  if (short.length) throw new ItemError('level_too_low', `You need ${short.map((r) => `${r.skill[0]!.toUpperCase()}${r.skill.slice(1)} ${r.level}`).join(' and ')} to use that.`);
  if (d.equip.renown && renown < d.equip.renown) throw new ItemError('renown_too_low', `You need ${d.equip.renown} Renown to wear that.`);
  let at = EQUIP_SLOTS.indexOf(d.equip.slot);
  // A second ring goes on the other hand. Two of the same are never worn: the new one takes the old one's place.
  if (d.equip.slot === 'ring' && renown >= RENOWN_AT.seasoned) {
    const worn = c.equipment[RING];
    if (c.equipment[UTILITY_RING] && baseKey(c.equipment[UTILITY_RING].item) === baseKey(s.item)) at = UTILITY_RING;
    else if (worn && baseKey(worn.item) !== baseKey(s.item) && utilityRing(d.equip)) at = c.equipment[UTILITY_RING] && !utilityRing(def(data, worn.item).equip!) ? UTILITY_RING : c.equipment[UTILITY_RING] ? RING : UTILITY_RING;
  }
  const out: Stack[] = [];
  if (c.equipment[at]) out.push(c.equipment[at]!);
  const weapon = c.equipment[WEAPON] ? def(data, c.equipment[WEAPON].item) : null;
  if (d.equip.slot === 'weapon' && d.equip.twoHanded && c.equipment[OFFHAND]) out.push(c.equipment[OFFHAND]!);
  if (d.equip.slot === 'offhand' && weapon?.equip?.twoHanded) out.push(c.equipment[WEAPON]!);
  // One of a stack goes into the hand (thrown weapons): the rest stay in the pack.
  const rest = s.qty > 1 ? { item: s.item, qty: s.qty - 1 } : null;
  if (rest && c.equipment[at]?.item === s.item) return;
  c.inventory[slot] = rest;
  // what comes off joins a pile of its own kind if there is one, and otherwise needs a square
  const piled = (o: Stack) => (def(data, o.item).stackable ? c.inventory.find((x) => x?.item === o.item) : undefined);
  if (out.filter((o) => !piled(o)).length > freeSlots(c)) {
    c.inventory[slot] = s;
    throw new ItemError('inventory_full', 'Make room in your pack first.');
  }
  c.equipment[at] = { item: s.item, qty: 1 };
  if (d.equip.slot === 'weapon' && d.equip.twoHanded) c.equipment[OFFHAND] = null;
  if (d.equip.slot === 'offhand' && weapon?.equip?.twoHanded) c.equipment[WEAPON] = null;
  for (const o of out) {
    const pile = piled(o);
    if (pile) pile.qty += o.qty;
    else c.inventory[c.inventory[slot] ? c.inventory.indexOf(null) : slot] = o;
  }
}

export function unequip(data: GameData, c: Containers, at: number) {
  const s = c.equipment[at];
  if (!s) throw new ItemError('empty_slot', 'Nothing is worn there.');
  const pile = def(data, s.item).stackable ? c.inventory.find((x) => x?.item === s.item) : undefined;
  const i = c.inventory.indexOf(null);
  if (!pile && i < 0) throw new ItemError('inventory_full', 'Your pack is full.');
  c.equipment[at] = null;
  if (pile) pile.qty += s.qty;
  else c.inventory[i] = s;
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
    if (c.bank.filter(Boolean).length >= (c.bankCap ?? BANK_SLOTS)) throw new ItemError('bank_full', 'Your bank is full.');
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

/** A shop definition from game-data: fixed stock at fixed prices, and a rate it buys at. */
export type ShopDef = GameData['shops'][number];

/** What a shop pays for one of an item: its value times the shop's buy rate, at least a coin. */
export function sellPrice(data: GameData, shop: ShopDef, key: string) {
  return Math.max(1, Math.floor(def(data, key).value * shop.buyRate));
}

/** Buys `qty` of a stocked item with coins from the pack. Returns the coins spent. */
export function buyFromShop(data: GameData, c: Containers, shop: ShopDef, key: string, qty: number) {
  checkQty(qty);
  const entry = shop.stock.find((e) => e.item === key);
  if (!entry) throw new ItemError('not_stocked', "This shop doesn't sell that.");
  return buyFor(data, c, key, qty, entry.price * qty);
}

/** Pays `cost` coins for `qty` of an item. The caller has already worked out the price. */
export function buyFor(data: GameData, c: Containers, key: string, qty: number, cost: number) {
  checkQty(qty);
  if (cost > MAX_STACK) throw new ItemError('bad_quantity', 'That is too many at once.');
  if (countOf(c, 'coins') < cost) throw new ItemError('not_enough_coins', "You can't afford that.");
  addToInventory(data, c, key, qty); // throws before anything moves if the pack can't hold it
  removeFromInventory(c, 'coins', cost);
  return cost;
}

/** Sells up to `qty` of the item in a pack slot to the shop. Returns the coins gained. */
export function sellToShop(data: GameData, c: Containers, shop: ShopDef, slot: number, qty: number, pays: (gross: number) => number = (gross) => gross) {
  const s = c.inventory[slot];
  if (!s) throw new ItemError('empty_slot', 'There is nothing there.');
  const d = def(data, s.item);
  if (s.item === 'coins') throw new ItemError('not_sellable', "You can't sell coins.");
  if (d.tradeable === false || writOf(s.item)) throw new ItemError('not_sellable', "The shop won't buy that.");
  if (partUsed(s.item)) throw new ItemError('not_sellable', 'Only a full piece can be sold. That one is part used.');
  const n = Math.min(qty, s.qty);
  checkQty(n);
  const gain = pays(sellPrice(data, shop, s.item) * n);
  if (gain < 1) throw new ItemError('not_sellable', 'Your purse for today is spent: sell a larger stack at once to get a coin for it.');
  return sellFor(data, c, slot, n, gain);
}

/** Hands over `n` of the stack in a slot for `gain` coins. The caller has already checked they may be sold. */
export function sellFor(data: GameData, c: Containers, slot: number, n: number, gain: number) {
  const s = c.inventory[slot];
  if (!s) throw new ItemError('empty_slot', 'There is nothing there.');
  checkQty(n);
  const coinStack = c.inventory.find((x) => x?.item === 'coins');
  if (coinStack && coinStack.qty + gain > MAX_STACK) throw new ItemError('stack_full', 'Your coin stack is full.');
  if (!coinStack && freeSlots(c) === 0 && n < s.qty) throw new ItemError('inventory_full', 'Make room in your pack for the coins first.');
  removeFromInventory(c, s.item, n);
  addToInventory(data, c, 'coins', gain);
  return gain;
}

export function eat(data: GameData, c: Containers, slot: number) {
  const s = c.inventory[slot];
  if (!s) throw new ItemError('empty_slot', 'There is nothing there.');
  const d = def(data, s.item);
  if (!d.heal) throw new ItemError('not_food', "You can't eat that.");
  removeFromInventory(c, s.item, 1);
  return d.heal;
}
