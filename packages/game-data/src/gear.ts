/**
 * Combat Gear & Material Progression (from the design spec).
 *
 * 8 tiers on the finalised level curve 1, 10, 20, 30, 40, 50, 60, 75.
 * Every combat stat scales from a Level 1 baseline: S(n) = S0 × 1.10^(n − 1).
 * - Melee: smelted metals. Weapons need Attack & Strength; armour needs Attack, Strength & Defence.
 * - Ranged: wood bows, hide armour. Bows need Ranged; armour needs Ranged & Defence.
 * - Magic: wood staves (+ elemental orbs), fabric armour. Staves need Magic; armour needs Magic & Defence.
 * - Tools: tiered axes, pickaxes and harpoons in the same 8 metals, gated by their own skill.
 * Each armour discipline has a Light (offensive) and a Heavy (defensive) 7-piece set per tier.
 */
import type { z } from 'zod';
import { BALANCE, round2 } from '@hollowmere/shared';
import type { Item, Recipe } from './schema.js';

type In<T extends z.ZodTypeAny> = z.input<T>;

export const TIER_LEVELS = [1, 10, 20, 30, 40, 50, 60, 75] as const;
/** The spec's compound +10% per tier. */
export const scale = (base: number, tier: number) => base * Math.pow(1.1, tier - 1);
/** Whole numbers, for coin values and tile ranges. */
const r = (base: number, tier: number) => Math.round(scale(base, tier));
/** Combat stats keep two decimals: rounding small ones to whole numbers left some tiers no better than the last. */
const st = (base: number, tier: number) => round2(scale(base, tier));

/**
 * Level 1 balance constants. The spec leaves these to be set before seeding: these are the chosen values.
 * Change them here and every tier, set and recipe follows.
 */
export const BASELINE = {
  /** Tin Shortsword: the anchor for all melee offence. */
  shortsword: { accuracy: 10, strength: 8, speedTicks: 4 },
  /** Ash Shortbow: the anchor for ranged offence. */
  shortbow: { rangedAccuracy: 10, rangedStrength: 7, speedTicks: 4, range: 7 },
  /** Basic Ash Staff: the anchor for magic offence. */
  staff: { magicAccuracy: 10, magicDamage: 6, speedTicks: 5, range: 8 },
  /** Defence of a Tier 1 heavy body piece; other pieces are fractions of it. */
  armourDefence: 10,
  /** An elemental orb adds this much magic damage on top of the base staff. */
  orbBonus: 0.2,
} as const;

export interface Material { k: string; name: string; colour: string; trim?: string; glow?: string }
export const METALS: Material[] = [
  { k: 'tin', name: 'Tin', colour: '#7e858c' },
  { k: 'bronze', name: 'Bronze', colour: '#8a5a30' },
  { k: 'iron', name: 'Iron', colour: '#5f6468' },
  { k: 'blacksteel', name: 'Black Steel', colour: '#2e3034' },
  { k: 'cobalt', name: 'Cobalt', colour: '#2c4d7d', trim: '#a8894a' },
  { k: 'goldplate', name: 'Gold-Plate', colour: '#9c7a24', trim: '#55524c' },
  { k: 'gloomstone', name: 'Gloomstone', colour: '#46355f', trim: '#77619e' },
  { k: 'voidalloy', name: 'Voidalloy', colour: '#23252e', trim: '#2fbdbd', glow: '#2fbdbd' },
];
export const WOODS: Material[] = [
  { k: 'ash', name: 'Ash', colour: '#b39d72' },
  { k: 'oak', name: 'Oak', colour: '#7a5228' },
  { k: 'yew', name: 'Yew', colour: '#7e3a22' },
  { k: 'ironwood', name: 'Ironwood', colour: '#463628' },
  { k: 'silverbark', name: 'Silverbark', colour: '#9aa4a8' },
  { k: 'ghostwood', name: 'Ghostwood', colour: '#93b8c2', glow: '#7cc4dc' },
  { k: 'starwood', name: 'Starwood', colour: '#1a244c', trim: '#cbb26a', glow: '#d8cc90' },
  { k: 'celestial', name: 'Celestial Bough', colour: '#3a231c', trim: '#5d8cc4', glow: '#5d8cc4' },
];
export const HIDES: Material[] = [
  { k: 'leather', name: 'Leather', colour: '#7d5228' },
  { k: 'studded', name: 'Studded', colour: '#684324', trim: '#7d838a' },
  { k: 'wolfpelt', name: 'Wolfpelt', colour: '#5f6163', trim: '#a9a9a0' },
  { k: 'basilisk', name: 'Basilisk', colour: '#22524c', trim: '#9d9478' },
  { k: 'wyvern', name: 'Wyvern', colour: '#6d2222', trim: '#ab8f66' },
  { k: 'shadowpelt', name: 'Shadowpelt', colour: '#2e2a40', trim: '#6d6d80' },
  { k: 'gloomscale', name: 'Gloomscale', colour: '#3c2d5c', trim: '#776a90' },
  { k: 'voidhide', name: 'Voidhide', colour: '#1d2230', trim: '#2fbdbd', glow: '#2fbdbd' },
];
/** Hide material items, as named in the spec. */
const HIDE_ITEM = ['Leather', 'Studded leather', 'Wolfpelt', 'Basilisk scale', 'Wyvern hide', 'Shadowpelt', 'Gloomscale', 'Voidhide'];
export const FABRICS: Material[] = [
  { k: 'linen', name: 'Linen', colour: '#a2937a', trim: '#8a7a56' },
  { k: 'woolweave', name: 'Woolweave', colour: '#6f5c40', trim: '#5c735c' },
  { k: 'arcanesilk', name: 'Arcane Silk', colour: '#2b4a7d', trim: '#98a2b0' },
  { k: 'runedvelvet', name: 'Runed Velvet', colour: '#175154', trim: '#ab975e' },
  { k: 'aethercloth', name: 'Aethercloth', colour: '#782020', trim: '#b08d3c' },
  { k: 'wraithsilk', name: 'Wraithsilk', colour: '#37334e', trim: '#929aab' },
  { k: 'gloomweave', name: 'Gloomweave', colour: '#2f2347', trim: '#7d68a3' },
  { k: 'voidweave', name: 'Voidweave', colour: '#232434', trim: '#2fbdbd', glow: '#2fbdbd' },
];
export const ELEMENTS = [
  { k: 'fire', name: 'Fire', colour: '#e05a18' },
  { k: 'water', name: 'Water', colour: '#2e7fb4' },
  { k: 'air', name: 'Air', colour: '#b9c9d4' },
  { k: 'earth', name: 'Earth', colour: '#486e2e' },
] as const;

/** How much of a full heavy-body's stats each slot carries. */
const SLOT_WEIGHT = { head: 0.5, body: 1, legs: 0.75, hands: 0.25, feet: 0.25, offhand: 0.6, back: 0.2 } as const;
type ArmourSlot = keyof typeof SLOT_WEIGHT;
/** Materials needed per piece: [light, heavy]. */
const PIECE_COST: Record<ArmourSlot, [number, number]> = { head: [1, 2], body: [3, 5], legs: [2, 3], hands: [1, 1], feet: [1, 1], offhand: [1, 3], back: [1, 2] };
/** Crafting/smithing level offset above the tier level, per piece: [light, heavy]. */
const PIECE_OFFSET: Record<ArmourSlot, [number, number]> = { head: [1, 2], body: [5, 8], legs: [4, 6], hands: [1, 2], feet: [1, 2], offhand: [2, 5], back: [1, 3] };

/** Piece names per discipline (spec section 8), keyed by slot: [light, heavy]. */
const MELEE_PIECES: Record<ArmourSlot, [string, string]> = { head: ['Open Helm', 'Full Helm'], body: ['Chainbody', 'Platebody'], legs: ['Greaves', 'Platelegs'], hands: ['Gauntlets', 'Heavy Gauntlets'], feet: ['Boots', 'Sabatons'], offhand: ['Buckler', 'Kite Shield'], back: ['Cape', 'Heavy Cloak'] };
const RANGED_PIECES: Record<ArmourSlot, [string, string]> = { head: ['Coif', 'Heavy Coif'], body: ['Ranger Body', 'Reinforced Body'], legs: ['Chaps', 'Heavy Chaps'], hands: ['Vambraces', 'Heavy Vambraces'], feet: ['Boots', 'Heavy Boots'], offhand: ['Buckler', 'Hide Shield'], back: ['Quiver', 'Heavy Cloak'] };
const MAGE_PIECES: Record<ArmourSlot, [string, string]> = { head: ['Wizard Hat', 'Battlemage Helm'], body: ['Robe Top', 'Battlemage Robe'], legs: ['Robe Bottoms', 'Heavy Robe Bottoms'], hands: ['Wizard Gloves', 'Runed Gauntlets'], feet: ['Wizard Boots', 'Heavy Wizard Boots'], offhand: ['Spellbook', 'Arcane Sigil'], back: ['Mage Cape', 'Heavy Cloak'] };

/**
 * Stats per armour discipline and weight, as fractions of BASELINE.armourDefence.
 * Light sets trade defence for offence; heavy sets maximise defence.
 */
const ARMOUR_PROFILE = {
  melee: { light: { defence: 0.6, accuracy: 0.15, strength: 0.1 }, heavy: { defence: 1 } },
  ranged: { light: { defence: 0.5, rangedAccuracy: 0.2, rangedStrength: 0.05 }, heavy: { defence: 0.85, rangedAccuracy: 0.05 } },
  magic: { light: { defence: 0.3, magicDefence: 0.4, magicAccuracy: 0.2, magicDamage: 0.1 }, heavy: { defence: 0.7, magicDefence: 0.6, magicAccuracy: 0.1 } },
} as const;

/** Melee weapons from the art sheets. acc/str are multipliers of the Tin Shortsword. */
const MELEE_WEAPONS = {
  dagger: { name: 'Dagger', acc: 1.05, str: 0.6, speed: 3, bars: 1, off: 0, two: false },
  shortsword: { name: 'Shortsword', acc: 1, str: 1, speed: 4, bars: 1, off: 1, two: false },
  longsword: { name: 'Longsword', acc: 1.1, str: 1.25, speed: 5, bars: 2, off: 3, two: false },
  mace: { name: 'Mace', acc: 0.95, str: 1.3, speed: 5, bars: 2, off: 2, two: false },
  battleaxe: { name: 'Battleaxe', acc: 0.85, str: 1.6, speed: 6, bars: 3, off: 5, two: true },
  twohander: { name: 'Two-Hander', acc: 1, str: 1.9, speed: 6, bars: 3, off: 6, two: true },
} as const;
/** Bows from the art sheets. Multipliers of the Ash Shortbow. */
const BOWS = {
  shortbow: { name: 'Shortbow', acc: 1, str: 1, speed: 4, range: 7, logs: 1, bars: 0, off: 0 },
  longbow: { name: 'Longbow', acc: 1.1, str: 1.2, speed: 5, range: 9, logs: 2, bars: 0, off: 3 },
  crossbow: { name: 'Crossbow', acc: 1.2, str: 1.45, speed: 5, range: 7, logs: 2, bars: 1, off: 5 },
} as const;

const items: In<typeof Item>[] = [];
const recipes: In<typeof Recipe>[] = [];
/** Making level for a piece: the tier level plus its offset, so Tier 1 basics start at level 1. */
export const makeLevel = (tierLevel: number, off: number) => Math.min(99, Math.max(1, tierLevel + off - 1));
export const xpFor = (qty: number, tierLevel: number) => Math.round(qty * (10 + tierLevel * 0.8));

/** Ores and how each metal is smelted. */
const ORES = [
  { k: 'tin_ore', name: 'Tin ore', level: 1, value: 4 },
  { k: 'copper_ore', name: 'Copper ore', level: 1, value: 4 },
  { k: 'iron_ore', name: 'Iron ore', level: 20, value: 18 },
  { k: 'coal', name: 'Coal', level: 30, value: 25 },
  { k: 'cobalt_ore', name: 'Cobalt ore', level: 40, value: 60 },
  { k: 'gold_ore', name: 'Gold ore', level: 50, value: 110 },
  { k: 'gloomstone_ore', name: 'Gloomstone ore', level: 60, value: 220 },
  { k: 'void_shard', name: 'Void shard', level: 75, value: 450 },
];
const SMELT: [string, number][][] = [
  [['tin_ore', 1]],
  [['tin_ore', 1], ['copper_ore', 1]],
  [['iron_ore', 1]],
  [['iron_ore', 1], ['coal', 2]],
  [['cobalt_ore', 1], ['coal', 2]],
  [['gold_ore', 1], ['iron_ore', 1], ['coal', 2]],
  [['gloomstone_ore', 1], ['coal', 3]],
  [['void_shard', 1], ['gloomstone_ore', 1], ['coal', 4]],
];
for (const o of ORES) items.push({ key: o.k, name: o.name, value: o.value, look: { family: 'misc', material: o.k, tier: 1, piece: 'ore' } });

METALS.forEach((m, i) => {
  const n = i + 1, lv = TIER_LEVELS[i]!;
  const bar = `${m.k}_bar`;
  // Smelting never loses money, and nor does forging what comes of it.
  const barValue = Math.max(r(12, n) * n, Math.ceil(BALANCE.barMarkup * SMELT[i]!.reduce((a, [ore, qty]) => a + ORES.find((o) => o.k === ore)!.value * qty, 0)));
  const forged = (value: number, bars: number) => Math.max(value, Math.ceil(BALANCE.forgeMarkup * barValue * bars));
  items.push({ key: bar, name: `${m.name} bar`, value: barValue, look: { family: 'metal', material: m.k, tier: n, piece: 'bar' } });
  // Ammunition: arrowheads and bolts are smithed; arrows are fletched from same-tier shafts + arrowheads.
  items.push({ key: `${m.k}_arrowheads`, name: `${m.name} arrowheads`, value: 2, stackable: true, look: { family: 'metal', material: m.k, tier: n, piece: 'arrowheads' } });
  recipes.push({ key: `forge_${m.k}_arrowheads`, skill: 'smithing', station: 'anvil', level: makeLevel(lv, 0), xp: xpFor(1, lv), inputs: [{ item: bar, qty: 1 }], output: { item: `${m.k}_arrowheads`, qty: 15 }, tool: 'hammer' });
  items.push({ key: `${m.k}_bolts`, name: `${m.name} bolts`, value: r(7, n), stackable: true, look: { family: 'metal', material: m.k, tier: n, piece: 'bolts' }, ammo: { kind: 'bolt', rangedStrength: st(7, n), level: lv } });
  recipes.push({ key: `forge_${m.k}_bolts`, skill: 'smithing', station: 'anvil', level: makeLevel(lv, 1), xp: xpFor(1, lv), inputs: [{ item: bar, qty: 1 }], output: { item: `${m.k}_bolts`, qty: 15 }, tool: 'hammer' });
  items.push({ key: `${m.k}_arrows`, name: `${m.name} arrows`, value: r(6, n), stackable: true, look: { family: 'metal', material: m.k, tier: n, piece: 'arrows' }, ammo: { kind: 'arrow', rangedStrength: st(5, n), level: lv } });
  recipes.push({ key: `fletch_${m.k}_arrows`, skill: 'fletching', station: 'pack', level: makeLevel(lv, 1), xp: xpFor(2, lv), inputs: [{ item: `${WOODS[i]!.k}_shafts`, qty: 15 }, { item: `${m.k}_arrowheads`, qty: 15 }], output: { item: `${m.k}_arrows`, qty: 15 }, tool: 'knife' });
  recipes.push({ key: `smelt_${bar}`, skill: 'smithing', station: 'furnace', level: lv, xp: xpFor(1, lv), inputs: SMELT[i]!.map(([item, qty]) => ({ item, qty })), output: { item: bar, qty: 1 }, tool: 'tongs' });

  for (const [wk, w] of Object.entries(MELEE_WEAPONS)) {
    const key = `${m.k}_${wk}`;
    items.push({
      key, name: `${m.name} ${w.name}`, value: forged(r(20, n) * w.bars * n, w.bars),
      look: { family: 'metal', material: m.k, tier: n, piece: wk },
      equip: { slot: 'weapon', style: 'melee', requires: [{ skill: 'attack', level: lv }, { skill: 'strength', level: lv }], accuracy: st(BASELINE.shortsword.accuracy * w.acc, n), strength: st(BASELINE.shortsword.strength * w.str, n), speedTicks: w.speed, weaponType: wk as never, twoHanded: w.two },
    });
    recipes.push({ key: `forge_${key}`, skill: 'smithing', station: 'anvil', level: makeLevel(lv, w.off), xp: xpFor(w.bars, lv), inputs: [{ item: bar, qty: w.bars }], output: { item: key, qty: 1 }, tool: 'hammer' });
  }
  for (const slot of Object.keys(SLOT_WEIGHT) as ArmourSlot[]) for (const heavy of [false, true]) {
    const name = MELEE_PIECES[slot][heavy ? 1 : 0];
    const key = `${m.k}_${name.toLowerCase().replace(/ /g, '_')}`;
    const prof = ARMOUR_PROFILE.melee[heavy ? 'heavy' : 'light'] as Record<string, number>;
    const w = SLOT_WEIGHT[slot] * BASELINE.armourDefence;
    items.push({
      key, name: `${m.name} ${name}`, value: forged(r(15, n) * PIECE_COST[slot][heavy ? 1 : 0] * n, PIECE_COST[slot][heavy ? 1 : 0]),
      look: { family: 'metal', material: m.k, tier: n, piece: slot, heavy },
      equip: { slot, style: 'melee', requires: [{ skill: 'attack', level: lv }, { skill: 'strength', level: lv }, { skill: 'defence', level: lv }], ...Object.fromEntries(Object.entries(prof).map(([s, f]) => [s, st(w * f, n)])) },
    });
    recipes.push({ key: `forge_${key}`, skill: 'smithing', station: 'anvil', level: makeLevel(lv, PIECE_OFFSET[slot][heavy ? 1 : 0]), xp: xpFor(PIECE_COST[slot][heavy ? 1 : 0], lv), inputs: [{ item: bar, qty: PIECE_COST[slot][heavy ? 1 : 0] }], output: { item: key, qty: 1 }, tool: 'hammer' });
  }
  for (const [tk, tname, skill, off] of [['axe', 'Axe', 'woodcutting', 2], ['pickaxe', 'Pickaxe', 'mining', 3], ['harpoon', 'Harpoon', 'fishing', 4]] as const) {
    const key = `${m.k}_${tk}`;
    // Axes and pickaxes can be wielded, by anyone skilled enough to work with them. They still work from the pack.
    // As weapons they are poor: half a shortsword, so that nobody trains Mining to get round a weapon's own levels.
    const wield = tk === 'harpoon' ? {} : { equip: { slot: 'weapon' as const, style: 'melee' as const, requires: [{ skill, level: lv }], accuracy: st(BASELINE.shortsword.accuracy * 0.5, n), strength: st(BASELINE.shortsword.strength * 0.5, n), speedTicks: 5, weaponType: tk } };
    items.push({ key, name: `${m.name} ${tname}`, value: forged(r(25, n) * n, 2), tool: { kind: tk, tier: n, level: lv }, look: { family: 'metal', material: m.k, tier: n, piece: tk }, ...wield });
    recipes.push({ key: `forge_${key}`, skill: 'smithing', station: 'anvil', level: makeLevel(lv, off), xp: xpFor(2, lv), inputs: [{ item: bar, qty: 2 }], output: { item: key, qty: 1 }, tool: 'hammer' });
  }
});

WOODS.forEach((wd, i) => {
  const n = i + 1, lv = TIER_LEVELS[i]!;
  const logs = `${wd.k}_logs`;
  items.push({ key: logs, name: `${wd.name} logs`, value: r(4, n) * n, look: { family: 'wood', material: wd.k, tier: n, piece: 'logs' } });
  items.push({ key: `${wd.k}_shafts`, name: `${wd.name} arrow shafts`, value: 2, stackable: true, look: { family: 'wood', material: wd.k, tier: n, piece: 'shafts' } });
  recipes.push({ key: `fletch_${wd.k}_shafts`, skill: 'fletching', station: 'pack', level: makeLevel(lv, 0), xp: xpFor(1, lv), inputs: [{ item: logs, qty: 1 }], output: { item: `${wd.k}_shafts`, qty: 15 }, tool: 'knife' });
  for (const [bk, b] of Object.entries(BOWS)) {
    const key = `${wd.k}_${bk}`;
    const wood = r(4, n) * n * b.logs;
    const bar = b.bars ? items.find((x) => x.key === `${METALS[i]!.k}_bar`)!.value * b.bars : 0;
    items.push({
      key, name: `${wd.name} ${b.name}`, value: b.bars ? Math.ceil(BALANCE.forgeMarkup * (wood + bar)) : BALANCE.bowMarkup * wood,
      look: { family: 'wood', material: wd.k, tier: n, piece: bk },
      equip: { slot: 'weapon', style: 'ranged', requires: [{ skill: 'ranged', level: lv }], rangedAccuracy: st(BASELINE.shortbow.rangedAccuracy * b.acc, n), rangedStrength: st(BASELINE.shortbow.rangedStrength * b.str, n), range: Math.min(10, r(b.range, n)), speedTicks: b.speed, weaponType: bk as never, twoHanded: true },
    });
    const inputs = [{ item: logs, qty: b.logs }, ...(b.bars ? [{ item: `${METALS[i]!.k}_bar`, qty: b.bars }] : [])];
    recipes.push({ key: `fletch_${key}`, skill: 'fletching', station: 'pack', level: makeLevel(lv, b.off), xp: xpFor(b.logs + b.bars, lv), inputs, output: { item: key, qty: 1 }, tool: 'knife' });
  }
  const staff = `${wd.k}_staff`;
  const staffStats = { magicAccuracy: st(BASELINE.staff.magicAccuracy, n), magicDamage: st(BASELINE.staff.magicDamage, n), range: Math.min(10, r(BASELINE.staff.range, n)), speedTicks: BASELINE.staff.speedTicks };
  items.push({ key: staff, name: `Basic ${wd.name} Staff`, value: r(20, n) * n, look: { family: 'wood', material: wd.k, tier: n, piece: 'staff' }, equip: { slot: 'weapon', style: 'magic', requires: [{ skill: 'magic', level: lv }], ...staffStats, weaponType: 'staff' } });
  recipes.push({ key: `fletch_${staff}`, skill: 'fletching', station: 'pack', level: makeLevel(lv, 1), xp: xpFor(2, lv), inputs: [{ item: logs, qty: 2 }], output: { item: staff, qty: 1 }, tool: 'knife' });
  // Elemental staves: a basic staff plus an orb, socketed at an arcane altar. Same Magic level as the base staff.
  for (const el of ELEMENTS) {
    const key = `${staff}_${el.k}`;
    items.push({
      key, name: `${wd.name} ${el.name} Staff`, value: r(20, n) * n + 150,
      look: { family: 'wood', material: wd.k, tier: n, piece: `staff_${el.k}` },
      equip: { slot: 'weapon', style: 'magic', requires: [{ skill: 'magic', level: lv }], ...staffStats, magicDamage: round2(staffStats.magicDamage * (1 + BASELINE.orbBonus)), weaponType: 'staff', element: el.k, baseStaff: staff },
    });
    recipes.push({ key: `socket_${key}`, skill: 'magic', station: 'altar', level: lv, xp: xpFor(3, lv), inputs: [{ item: staff, qty: 1 }, { item: `${el.k}_orb`, qty: 1 }], output: { item: key, qty: 1 } });
  }
});
for (const el of ELEMENTS) items.push({ key: `${el.k}_orb`, name: `${el.name} Orb`, value: 150, look: { family: 'orb', material: el.k, tier: 1, piece: 'orb' } });

const sets = [
  { list: HIDES, style: 'ranged' as const, pieces: RANGED_PIECES, stat: 'ranged' as const, material: (i: number) => `${HIDES[i]!.k}_hide`, matName: (i: number) => HIDE_ITEM[i]!, family: 'hide' as const },
  { list: FABRICS, style: 'magic' as const, pieces: MAGE_PIECES, stat: 'magic' as const, material: (i: number) => `${FABRICS[i]!.k}_cloth`, matName: (i: number) => `${FABRICS[i]!.name} cloth`, family: 'fabric' as const },
];
for (const set of sets) set.list.forEach((mat, i) => {
  const n = i + 1, lv = TIER_LEVELS[i]!;
  const material = set.material(i);
  items.push({ key: material, name: set.matName(i), value: r(10, n) * n, look: { family: set.family, material: mat.k, tier: n, piece: 'material' } });
  for (const slot of Object.keys(SLOT_WEIGHT) as ArmourSlot[]) for (const heavy of [false, true]) {
    const name = set.pieces[slot][heavy ? 1 : 0];
    const key = `${mat.k}_${name.toLowerCase().replace(/ /g, '_')}`;
    const prof = ARMOUR_PROFILE[set.style][heavy ? 'heavy' : 'light'] as Record<string, number>;
    const w = SLOT_WEIGHT[slot] * BASELINE.armourDefence;
    const cost = PIECE_COST[slot][heavy ? 1 : 0];
    items.push({
      key, name: `${mat.name} ${name}`, value: r(15, n) * cost * n,
      look: { family: set.family, material: mat.k, tier: n, piece: slot, heavy },
      equip: { slot, style: set.style, requires: [{ skill: set.stat, level: lv }, { skill: 'defence', level: lv }], ...Object.fromEntries(Object.entries(prof).map(([s, f]) => [s, st(w * f, n)])) },
    });
    recipes.push({ key: `craft_${key}`, skill: 'crafting', station: 'pack', level: makeLevel(lv, PIECE_OFFSET[slot][heavy ? 1 : 0]), xp: xpFor(cost, lv), inputs: [{ item: material, qty: cost }], output: { item: key, qty: 1 }, tool: 'needle' });
  }
});
// Fabric threads: woven two-to-one into cloth at a loom. Linen comes from flax, woolweave from sheep's wool,
// and the arcane threads from creatures further out (see npcs in data.ts).
const THREAD_NAME = ['Flax', 'Wool', 'Arcane silk thread', 'Runed velvet fibre', 'Aether thread', 'Wraithsilk thread', 'Gloomweave thread', 'Voidweave thread'];
FABRICS.forEach((f, i) => {
  const n = i + 1, lv = TIER_LEVELS[i]!;
  items.push({ key: `${f.k}_thread`, name: THREAD_NAME[i]!, value: r(4, n) * n, look: { family: 'fabric', material: f.k, tier: n, piece: 'thread' } });
  recipes.push({ key: `weave_${f.k}_cloth`, skill: 'crafting', station: 'loom', level: lv, xp: xpFor(2, lv), inputs: [{ item: `${f.k}_thread`, qty: 2 }], output: { item: `${f.k}_cloth`, qty: 1 } });
});
// Orbs: cut a blank orb from a rough gem with a chisel, then charge it at the matching elemental shrine.
items.push({ key: 'blank_orb', name: 'Blank orb', value: 60, look: { family: 'orb', material: 'blank', tier: 1, piece: 'orb' } });
recipes.push({ key: 'craft_blank_orb', skill: 'crafting', station: 'pack', level: 5, xp: 30, inputs: [{ item: 'rough_gem', qty: 1 }], output: { item: 'blank_orb', qty: 1 }, tool: 'chisel' });
ELEMENTS.forEach((el, i) => recipes.push({ key: `charge_${el.k}_orb`, skill: 'magic', station: 'shrine', shrine: el.k, level: 1 + i * 4, xp: 25 + i * 5, inputs: [{ item: 'blank_orb', qty: 1 }], output: { item: `${el.k}_orb`, qty: 1 } }));

// Studded leather is leather riveted with tin.
recipes.push({ key: 'craft_studded_hide', skill: 'crafting', station: 'pack', level: 10, xp: 18, inputs: [{ item: 'leather_hide', qty: 1 }, { item: 'tin_bar', qty: 1 }], output: { item: 'studded_hide', qty: 1 }, tool: 'needle' });

// Whips: the best one-handed weapons, quick and accurate, so a shield fits beside them, while a two-hander still hits
// harder overall. No creature drops a finished whip. Each drops one component (chances are with the creature in
// data.ts) and a player makes the whip from it and from gathered and crafted goods: see docs/DROPS.md.
// `step` carries the +10% curve past the eighth tier for the two that need levels 90 and 99.
// `value` of a component is about the whip's value less its materials, so that making one creates no coin.
export const WHIPS = [
  { k: 'bonespine', name: 'Bonespine Whip', level: 60, step: 7, value: 12000,
    part: { key: 'bonespine_coil', name: 'Bonespine Coil', value: 10500 },
    make: { skill: 'crafting', station: 'pack', tool: 'needle', level: 55, xp: 1500, inputs: [['goldplate_bar', 6], ['ghostwood_logs', 6], ['wraithsilk_cloth', 4]] } },
  { k: 'blightthorn', name: 'Blightthorn Whip', level: 75, step: 8, value: 30000,
    part: { key: 'blightthorn_vine', name: 'Blightthorn Vine', value: 27500 },
    make: { skill: 'crafting', station: 'pack', tool: 'needle', level: 65, xp: 3000, inputs: [['gloomstone_bar', 8], ['starwood_logs', 8], ['gloomweave_cloth', 5], ['earth_orb', 1]] } },
  { k: 'riftfang', name: 'Riftfang Whip', level: 90, step: 9, value: 75000,
    part: { key: 'riftfang_shard', name: 'Riftfang Shard', value: 71500 },
    make: { skill: 'smithing', station: 'anvil', tool: 'hammer', level: 75, xp: 6000, inputs: [['voidalloy_bar', 10], ['celestial_logs', 6], ['voidweave_cloth', 4], ['water_orb', 2]] } },
  { k: 'stormrune', name: 'Stormrune Whip', level: 99, step: 10, value: 250000,
    part: { key: 'stormrune_core', name: 'Stormrune Core', value: 246000 },
    make: { skill: 'smithing', station: 'anvil', tool: 'hammer', level: 85, xp: 10000, inputs: [['voidalloy_bar', 12], ['celestial_logs', 8], ['voidweave_cloth', 4], ['air_orb', 1], ['fire_orb', 1]] } },
] as const;
const WHIP = { acc: 1.2, str: 1.35, speed: 4 };
for (const w of WHIPS) {
  const tier = Math.min(8, w.step);
  // a whip is never worth less than what goes into it
  let materials: number = w.part.value;
  for (const [item, qty] of w.make.inputs) materials += (items.find((x) => x.key === item)?.value ?? 0) * qty;
  items.push({
    key: `${w.k}_whip`, name: w.name, value: Math.max(w.value, materials),
    look: { family: 'whip', material: w.k, tier, piece: 'whip' },
    equip: { slot: 'weapon', style: 'melee', requires: [{ skill: 'attack', level: w.level }, { skill: 'strength', level: w.level }], accuracy: st(BASELINE.shortsword.accuracy * WHIP.acc, w.step), strength: st(BASELINE.shortsword.strength * WHIP.str, w.step), speedTicks: WHIP.speed, weaponType: 'whip' },
  });
  items.push({ key: w.part.key, name: w.part.name, value: w.part.value, look: { family: 'whip', material: w.k, tier, piece: 'component' } });
  const { inputs, ...make } = w.make;
  recipes.push({ key: `make_${w.k}_whip`, ...make, inputs: [{ item: w.part.key, qty: 1 }, ...inputs.map(([item, qty]) => ({ item, qty }))], output: { item: `${w.k}_whip`, qty: 1 } });
}

// The basic tools of the belt can all be made again at an anvil, from starter materials, at level 1. Every
// character already has them on the belt; these are for selling and giving away. [tool, first, second]
const BELT_TOOLS = [
  ['hammer', 'tin_bar', 'ash_logs'], ['tongs', 'iron_bar', 'leather_hide'], ['fletching_knife', 'tin_bar', 'ash_logs'],
  ['needle', 'iron_bar', 'leather_hide'], ['chisel', 'iron_bar', 'oak_logs'], ['tinderbox', 'oak_logs', 'leather_hide'], ['sickle', 'iron_bar', 'ash_logs'],
] as const;
for (const [tool, a, b] of BELT_TOOLS) recipes.push({ key: `make_${tool}`, skill: 'smithing', station: 'anvil', level: 1, xp: 8, inputs: [{ item: a, qty: 1 }, { item: b, qty: 1 }], output: { item: tool, qty: 1 }, tool: 'hammer' });

export const gearItems = items;
export const gearRecipes = recipes;

/* ---------- thrown weapons and the three great bows (living world Phase 2) ---------- */

// Knives and darts are one-handed, so a shield or lantern stays on the other arm. A stack of them is its own
// ammunition: one is in the hand, the rest in the pack, and three in five come back after a throw.
export const THROWN = [
  { k: 'knife', plural: 'knives', name: 'throwing knives', speed: 3, range: 5, acc: 0.95, str: 1.05 },
  { k: 'dart', plural: 'darts', name: 'throwing darts', speed: 2, range: 4, acc: 0.9, str: 0.9 },
] as const;
const thrownStats = (t: (typeof THROWN)[number], step: number) => ({
  rangedAccuracy: st(BASELINE.shortbow.rangedAccuracy * t.acc, step),
  // a bow has its arrow's strength to add; a thrown blade has only its own
  rangedStrength: st((BASELINE.shortbow.rangedStrength + 5) * t.str, step),
  range: t.range, speedTicks: t.speed, weaponType: t.k,
});
METALS.forEach((m, i) => {
  const n = i + 1, lv = TIER_LEVELS[i]!, bar = `${m.k}_bar`;
  const each = Math.max(r(7, n), Math.ceil(BALANCE.forgeMarkup * items.find((x) => x.key === bar)!.value! / 15));
  for (const t of THROWN) {
    const key = `${m.k}_${t.plural}`;
    items.push({ key, name: `${m.name} ${t.name}`, value: each, stackable: true, look: { family: 'metal', material: m.k, tier: n, piece: t.k }, equip: { slot: 'weapon', style: 'ranged', requires: [{ skill: 'ranged', level: lv }], ...thrownStats(t, n) } });
    recipes.push({ key: `forge_${key}`, skill: 'smithing', station: 'anvil', level: makeLevel(lv, t.k === 'dart' ? 0 : 1), xp: xpFor(1, lv), inputs: [{ item: bar, qty: 1 }], output: { item: key, qty: 15 }, tool: 'hammer' });
  }
});
// The three finer kinds, each a plain stack worked up with an element's shard.
for (const v of [
  { key: 'gale_feather_darts', name: 'Gale-feather darts', t: THROWN[1], from: 'goldplate_darts', metal: 6, level: 60, step: 7, shard: 'gale_shard', make: 55 },
  { key: 'cinder_edge_knives', name: 'Cinder-edge knives', t: THROWN[0], from: 'voidalloy_knives', metal: 8, level: 75, step: 8, shard: 'ember_shard', make: 77 },
  { key: 'aether_needle_darts', name: 'Aether-needle darts', t: THROWN[1], from: 'voidalloy_darts', metal: 8, level: 90, step: 9, shard: 'astral_shard', make: 88 },
] as const) {
  const value = items.find((x) => x.key === v.from)!.value! + 60;
  items.push({ key: v.key, name: v.name, value, stackable: true, look: { family: 'metal', material: METALS[v.metal - 1]!.k, tier: v.metal, piece: `${v.t.k}_fine` }, equip: { slot: 'weapon', style: 'ranged', requires: [{ skill: 'ranged', level: v.level }], ...thrownStats(v.t, v.step) } });
  recipes.push({ key: `fletch_${v.key}`, skill: 'fletching', station: 'pack', level: v.make, xp: xpFor(4, v.level), inputs: [{ item: v.from, qty: 30 }, { item: v.shard, qty: 1 }], output: { item: v.key, qty: 30 }, tool: 'knife' });
}

// The three great bows. Each needs one part that only the hardest creatures carry, as the whips do.
export const GREAT_BOWS = [
  { key: 'gale_string_longbow', name: 'Gale-String Longbow', piece: 'longbow', great: 'gale', level: 60, step: 7, acc: 1.15, str: 1.25, speed: 4, range: 9, two: true, value: 14000,
    part: null, make: { deed: 'T24', skill: 'fletching', station: 'pack', tool: 'knife', level: 55, xp: 1800, inputs: [['ghostwood_logs', 8], ['goldplate_bar', 2], ['gale_shard', 6], ['sigil_blank', 2]] } },
  { key: 'cinder_coil_crossbow', name: 'Cinder-Coil Crossbow', piece: 'crossbow', great: 'cinder', level: 75, step: 8, acc: 1.2, str: 1.35, speed: 5, range: 7, two: false, value: 45000,
    part: { key: 'molten_crank', name: 'Molten crank', value: 30000 }, make: { deed: 'S10', skill: 'smithing', station: 'anvil', tool: 'hammer', level: 70, xp: 4000, inputs: [['gloomstone_bar', 8], ['starwood_logs', 4], ['ember_shard', 8]] } },
  { key: 'aether_vane_arbalest', name: 'Aether-Vane Arbalest', piece: 'crossbow', great: 'aether', level: 90, step: 9, acc: 1.3, str: 1.6, speed: 5, range: 9, two: true, value: 150000,
    part: { key: 'sanctum_tension_core', name: 'Sanctum tension core', value: 90000 }, make: { deed: 'S08', also: 'S18', skill: 'fletching', station: 'pack', tool: 'knife', level: 82, xp: 8000, inputs: [['celestial_logs', 8], ['voidalloy_bar', 6], ['astral_shard', 6]] } },
] as const;
for (const b of GREAT_BOWS) {
  const tier = Math.min(8, b.step);
  items.push({
    key: b.key, name: b.name, value: b.value,
    look: { family: 'wood', material: WOODS[tier - 1]!.k, tier, piece: b.piece, great: b.great },
    equip: { slot: 'weapon', style: 'ranged', requires: [{ skill: 'ranged', level: b.level }], rangedAccuracy: st(BASELINE.shortbow.rangedAccuracy * b.acc, b.step), rangedStrength: st(BASELINE.shortbow.rangedStrength * b.str, b.step), range: b.range, speedTicks: b.speed, weaponType: b.piece, twoHanded: b.two },
  });
  const { inputs, ...make } = b.make;
  const parts: [string, number][] = [...inputs.map(([item, qty]) => [item, qty] as [string, number]), ...(b.part ? [[b.part.key, 1] as [string, number]] : [])];
  if (b.part) items.push({ key: b.part.key, name: b.part.name, value: b.part.value, look: { family: 'metal', material: METALS[tier - 1]!.k, tier, piece: 'bar' } });
  recipes.push({ key: `${b.make.skill === 'fletching' ? 'fletch' : 'forge'}_${b.key}`, ...make, inputs: parts.map(([item, qty]) => ({ item, qty })), output: { item: b.key, qty: 1 } });
}
