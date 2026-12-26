/**
 * The skill expansion: more for the existing skills to make, and more ways for them to need each other.
 * Kept apart from data.ts, which spreads these in. No new skill, map node or database table.
 *
 *  - creatures leave raw meat (their coins are lowered to match), for Cooking and Firemaking
 *  - Farming grows herbs for Draughtcraft, and four late crops for the hearth and the still
 *  - Firemaking makes potash, rendered tallow and ember pitch, which other skills use
 *  - 'hearth' recipes are made from the pack while standing by a range or a fire
 *  - gear for Hitpoints and Wardenry, and a few hard-won pieces for levels 85 and up, built from several skills
 */
import type { z } from 'zod';
import { round2 } from '@hollowmere/shared';
import type { Crop, Item, Npc, Recipe, ResourceNode } from './schema.js';
import { BASELINE, gearItems, scale, TIER_LEVELS, WOODS, xpFor } from './gear.js';
import { HERBS } from './draughtcraft.js';

type In<T extends z.ZodTypeAny> = z.input<T>;

const items: In<typeof Item>[] = [];
const recipes: In<typeof Recipe>[] = [];
const crops: In<typeof Crop>[] = [];
const sowing: In<typeof Recipe>[] = [];
const stock: { item: string; price: number }[] = [];

const look = (material: string, piece: string) => ({ family: 'misc' as const, material, tier: 1, piece });
const thing = (key: string, name: string, value: number, material: string, piece: string, more: Partial<In<typeof Item>> = {}) => items.push({ key, name, value, look: look(material, piece), ...more });
type Inputs = [string, number][];
const make = (key: string, skill: In<typeof Recipe>['skill'], station: In<typeof Recipe>['station'], level: number, xp: number, inputs: Inputs, out: string, qty = 1, more: Partial<In<typeof Recipe>> = {}) =>
  recipes.push({ key, skill, station, level, xp, inputs: inputs.map(([item, n]) => ({ item, qty: n })), output: { item: out, qty }, ...more });

/* ----- Meat ----- */
/** Raw meat, and which creature leaves it how often. `value` x `chance` comes off that creature's coins. */
export const MEATS = [
  { raw: 'raw_boar', name: 'Raw boar haunch', value: 5, npc: 'boar', chance: 1, cooked: 'boar_roast', cookedName: 'Boar roast', cookedValue: 9, heal: 6, level: 5, xp: 26, stop: 18, fat: 1, fatLevel: 12 },
  { raw: 'raw_bear', name: 'Raw bear flank', value: 14, npc: 'duskbear', chance: 1, cooked: 'bear_steak', cookedName: 'Bear steak', cookedValue: 30, heal: 13, level: 35, xp: 78, stop: 50, fat: 3, fatLevel: 33 },
  { raw: 'raw_drake', name: 'Raw drake tail', value: 40, npc: 'gloomdrake', chance: 0.75, cooked: 'drake_steak', cookedName: 'Drake steak', cookedValue: 90, heal: 22, level: 70, xp: 160, stop: 88, fat: 6, fatLevel: 68 },
] as const;
thing('burnt_meat', 'Burnt meat', 0, 'burnt', 'meat');
for (const m of MEATS) {
  thing(m.raw, m.name, m.value, m.raw, 'meat');
  thing(m.cooked, m.cookedName, m.cookedValue, m.cooked, 'meat', { heal: m.heal });
  make(`cook_${m.cooked}`, 'cooking', 'range_or_fire', m.level, m.xp, [[m.raw, 1]], m.cooked, 1, { failItem: 'burnt_meat', stopFailLevel: m.stop });
  make(`render_${m.raw}`, 'firemaking', 'hearth', m.fatLevel, m.fat * 14, [[m.raw, 1]], 'tallow', m.fat, { tool: 'tinderbox' });
}

/* ----- Farming: herbs grown from seed, and four late crops ----- */
const HERB_FARM = { marshwort: [5, 20, 22], yarrow: [14, 25, 34], nettle: [24, 35, 50], bloodroot: [34, 45, 70], nightcap: [49, 55, 100], wightsbane: [64, 70, 140] } as const;
for (const [k, name, , , value] of HERBS) {
  const [level, mins, xp] = HERB_FARM[k];
  const seed = `seed_${k}`;
  thing(seed, `${name} seed`, value * 2, k, 'seed', { stackable: true });
  crops.push({ key: `herb_${k}`, name, seed, produce: `herb_${k}`, level, growMs: mins * 60_000, xp, minYield: 3, maxYield: 5 });
  stock.push({ item: seed, price: Math.ceil(value * 2.4) });
  sowing.push({ key: `sow_${seed}`, skill: 'farming', station: 'compost', level, xp: 1, inputs: [{ item: `herb_${k}`, qty: 6 }], output: { item: seed, qty: 1 } });
}
/** [key, name, level, minutes, xp, value, seed value, min, max, heals when eaten raw] */
const LATE_CROPS = [
  ['gravewheat', 'Gravewheat', 60, 100, 190, 90, 200, 3, 6, 0],
  ['blood_beet', 'Blood beet', 72, 120, 240, 130, 230, 2, 5, 10],
  ['ember_pepper', 'Ember pepper', 85, 140, 320, 170, 260, 2, 4, 0],
  ['corpse_lily', 'Corpse lily', 92, 180, 400, 300, 310, 1, 3, 0],
] as const;
for (const [k, name, level, mins, xp, value, seedValue, min, max, heal] of LATE_CROPS) {
  thing(k, name, value, k, 'produce', heal ? { heal } : {});
  thing(`${k}_seed`, `${name} seed`, seedValue, k, 'seed', { stackable: true });
  crops.push({ key: k, name, seed: `${k}_seed`, produce: k, level, growMs: mins * 60_000, xp, minYield: min, maxYield: max });
  stock.push({ item: `${k}_seed`, price: Math.ceil(seedValue * 1.2) });
  sowing.push({ key: `sow_${k}_seed`, skill: 'farming', station: 'compost', level, xp: 1, inputs: [{ item: k, qty: max + 1 }], output: { item: `${k}_seed`, qty: 1 } });
}

/* ----- Firemaking: what a fire leaves behind ----- */
thing('potash', 'Potash', 3, 'potash', 'powder', { stackable: true });
WOODS.forEach((w, i) => {
  const lv = TIER_LEVELS[i]!;
  make(`potash_${w.k}`, 'firemaking', 'hearth', lv + 5, Math.round(18 + lv * 2.2), [[`${w.k}_logs`, 2]], 'potash', 2 + i * 2, { tool: 'tinderbox' });
});
make('blow_glass_vials', 'firemaking', 'hearth', 18, 40, [['potash', 4]], 'glass_vial', 4, { tool: 'tinderbox' });
thing('ember_pitch', 'Ember pitch', 220, 'pitch', 'tallow');
make('boil_ember_pitch', 'firemaking', 'hearth', 85, 420, [['gallows_logs', 3], ['tallow', 4], ['potash', 6]], 'ember_pitch', 1, { tool: 'tinderbox' });

/* ----- The high gathering grounds, far up the Deepwild (world/src/highground.ts) ----- */
thing('gallows_logs', 'Gallows oak logs', 95, 'gallows_logs', 'logs');
thing('marrowstone', 'Marrowstone', 240, 'marrowstone', 'ore');
thing('raw_lanternjaw', 'Raw lanternjaw', 120, 'raw_lanternjaw', 'fish');
thing('lanternjaw', 'Lanternjaw', 200, 'lanternjaw', 'fish', { heal: 24 });
export const expansionNodes: In<typeof ResourceNode>[] = [
  { key: 'gallows_tree', name: 'Gallows oak', skill: 'woodcutting', level: 85, xp: 320, product: 'gallows_logs', tool: 'axe', depleteChance: 0.07, respawnTicks: 110 },
  { key: 'marrow_rock', name: 'Marrowstone seam', skill: 'mining', level: 88, xp: 300, product: 'marrowstone', tool: 'pickaxe', depleteChance: 0.9, respawnTicks: 180 },
  { key: 'lantern_deep', name: 'Lantern deep', skill: 'fishing', level: 82, xp: 190, product: 'raw_lanternjaw', tool: 'harpoon', depleteChance: 0, respawnTicks: 0 },
];
make('cook_lanternjaw', 'cooking', 'range_or_fire', 84, 210, [['raw_lanternjaw', 1]], 'lanternjaw', 1, { failItem: 'burnt_fish', stopFailLevel: 96 });
make('light_gallows', 'firemaking', 'ground', 86, 380, [['gallows_logs', 1]], '', 1, { output: null, tool: 'tinderbox' });
make('potash_gallows', 'firemaking', 'hearth', 87, 215, [['gallows_logs', 2]], 'potash', 18, { tool: 'tinderbox' });

/* ----- Hot dishes: each takes the work of two or three skills, and heals more than its parts ----- */
const DISHES: { key: string; name: string; level: number; xp: number; heal: number; value: number; from: Inputs }[] = [
  { key: 'poachers_stew', name: "Poacher's stew", level: 15, xp: 60, heal: 11, value: 19, from: [['raw_boar', 1], ['potato', 1]] },
  { key: 'hunters_broth', name: "Hunter's broth", level: 25, xp: 90, heal: 14, value: 30, from: [['raw_boar', 1], ['cabbage', 1], ['herb_yarrow', 1]] },
  { key: 'drowned_pottage', name: "Drowned man's pottage", level: 45, xp: 150, heal: 19, value: 110, from: [['raw_sturgeon', 1], ['sweetcorn', 1]] },
  { key: 'gravediggers_pie', name: "Gravedigger's pie", level: 62, xp: 220, heal: 23, value: 190, from: [['raw_bear', 1], ['pumpkin', 1], ['gravewheat', 1]] },
  { key: 'wake_feast', name: 'Wake feast', level: 80, xp: 320, heal: 27, value: 330, from: [['raw_lanternjaw', 1], ['gravewheat', 1], ['moonberry', 1]] },
  { key: 'executioners_supper', name: "Executioner's supper", level: 93, xp: 450, heal: 32, value: 420, from: [['raw_drake', 1], ['blood_beet', 1], ['ember_pepper', 1]] },
];
for (const d of DISHES) {
  thing(d.key, d.name, d.value, d.key, 'dish', { heal: d.heal });
  make(`cook_${d.key}`, 'cooking', 'hearth', d.level, d.xp, d.from, d.key);
}

/* ----- Draughtcraft past 66: draughts that need the late crops ----- */
const ELIXIRS: { key: string; name: string; level: number; xp: number; value: number; from: Inputs; heal?: number; effect?: 'strength' | 'defence' | 'accuracy'; amount?: number }[] = [
  { key: 'corpse_balm', name: 'Corpse balm', level: 74, xp: 240, value: 240, heal: 30, from: [['herb_wightsbane', 1], ['blood_beet', 1]] },
  { key: 'gravewrought_tonic', name: 'Gravewrought tonic', level: 80, xp: 280, value: 200, effect: 'defence', amount: 11, from: [['herb_wightsbane', 1], ['gravewheat', 1], ['potash', 2]] },
  { key: 'ember_philtre', name: 'Ember philtre', level: 88, xp: 340, value: 280, effect: 'accuracy', amount: 9, from: [['herb_nightcap', 1], ['ember_pepper', 1], ['potash', 2]] },
  { key: 'lily_of_the_grave', name: 'Lily of the grave', level: 96, xp: 450, value: 520, effect: 'strength', amount: 12, from: [['herb_wightsbane', 1], ['corpse_lily', 1], ['ember_pepper', 1]] },
];
for (const e of ELIXIRS) {
  thing(e.key, e.name, e.value, e.key, 'potion', { ...(e.heal ? { heal: e.heal } : {}), ...(e.effect ? { potion: { effect: e.effect, amount: e.amount! } } : {}) });
  make(`brew_${e.key}`, 'draughtcraft', 'pack', e.level, e.xp, [...e.from, ['glass_vial', 1]], e.key);
}

/* ----- Gear: Hitpoints, Wardenry and the high levels ----- */
const worth = (from: Inputs) => from.reduce((a, [k, n]) => a + ([...items, ...gearItems].find((i) => i.key === k)?.value ?? HERB_VALUE[k] ?? 0) * n, 0);
const HERB_VALUE: Record<string, number> = Object.fromEntries(HERBS.map(([k, , , , v]) => [`herb_${k}`, v]));
type Wear = In<typeof Item>['equip'];
function gear(key: string, name: string, family: 'hide' | 'metal' | 'fabric' | 'wood', material: string, tier: number, piece: string, equip: NonNullable<Wear>, from: Inputs, skill: 'crafting' | 'smithing' | 'fletching', level: number, value?: number) {
  items.push({ key, name, value: value ?? Math.ceil(worth(from) * 1.05), look: { family, material, tier, piece, heavy: true }, equip });
  make(`${{ crafting: 'craft', smithing: 'forge', fletching: 'fletch' }[skill]}_${key}`, skill, skill === 'smithing' ? 'anvil' : 'pack', level, xpFor(from.reduce((a, [, n]) => a + n, 0), level), from, key, 1, { tool: { crafting: 'needle', smithing: 'hammer', fletching: 'knife' }[skill] as 'needle' });
}

// Mantles ask for Hitpoints: a hardy body carries them. Defence sits level with the heavy cloak of the same tier.
const MANTLES = [
  ['bloodstained_mantle', 'Bloodstained mantle', 25, 3, 'wolfpelt', [['wolfpelt_hide', 3], ['herb_bloodroot', 2]], 22],
  ['gallows_mantle', 'Gallows mantle', 45, 5, 'wyvern', [['wyvern_hide', 4], ['herb_nightcap', 3]], 44],
  ['flayed_mantle', 'Flayed mantle', 65, 7, 'gloomscale', [['gloomscale_hide', 4], ['blood_beet', 3], ['tallow', 4]], 66],
  ['undying_mantle', 'Undying mantle', 85, 8, 'voidhide', [['voidhide_hide', 6], ['corpse_lily', 2], ['ember_pitch', 1]], 86],
] as const;
for (const [key, name, hp, tier, material, from, level] of MANTLES)
  gear(key, name, 'hide', material, tier, 'back', { slot: 'back', requires: [{ skill: 'hitpoints', level: hp }], defence: round2(scale(2.2, tier)), magicDefence: round2(scale(1, tier)) }, from.map(([k, n]) => [k, n] as [string, number]), 'crafting', level);

// Warden's grips: any fighting style can wear them.
const GRIPS = [
  ['tracker_grips', "Tracker's grips", 20, 3, 'wolfpelt', [['wolfpelt_hide', 2], ['monster_trophy', 1]], 20],
  ['huntsman_grips', "Huntsman's grips", 50, 5, 'wyvern', [['wyvern_hide', 2], ['monster_trophy', 2], ['tallow', 2]], 50],
  ['headsman_grips', "Headsman's grips", 80, 8, 'voidhide', [['voidhide_hide', 2], ['monster_trophy', 3], ['ember_pitch', 1]], 80],
] as const;
for (const [key, name, warden, tier, material, from, level] of GRIPS) {
  const s = round2(scale(0.9, tier));
  gear(key, name, 'hide', material, tier, 'hands', { slot: 'hands', requires: [{ skill: 'wardenry', level: warden }], accuracy: s, rangedAccuracy: s, magicAccuracy: s, defence: round2(scale(2, tier)) }, from.map(([k, n]) => [k, n] as [string, number]), 'crafting', level);
}

/** Parts only a Wardenry contract turns up (wardenry.ts adds them to its drops). */
export const RARE_PARTS = [
  { key: 'wyrm_marrow', name: 'Wyrm marrow', value: 9000, from: { bog_wyrm: 1 / 90, void_ravager: 1 / 4 } },
  { key: 'drake_sinew', name: 'Drake sinew', value: 9000, from: { gloomdrake: 1 / 90, deepwild_gloomdrake: 1 / 4 } },
  { key: 'void_plate', name: 'Void carapace', value: 12000, from: { void_beast: 1 / 110, pebblecross_wraith: 1 / 4 } },
] as const;
for (const p of RARE_PARTS) items.push({ key: p.key, name: p.name, value: p.value, look: { family: 'misc', material: p.key, tier: 8, piece: 'trophy' } });

const bow = BASELINE.shortbow;
gear('riftbone_longbow', 'Riftbone longbow', 'wood', 'celestial', 8, 'longbow',
  { slot: 'weapon', style: 'ranged', requires: [{ skill: 'ranged', level: 90 }], rangedAccuracy: round2(scale(bow.rangedAccuracy * 1.1, 9)), rangedStrength: round2(scale(bow.rangedStrength * 1.2, 9)), range: 10, speedTicks: 5, weaponType: 'longbow', twoHanded: true },
  [['drake_sinew', 1], ['celestial_logs', 8], ['voidalloy_bar', 4], ['ember_pitch', 2]], 'fletching', 88);
gear('ossuary_bulwark', 'Ossuary bulwark', 'metal', 'voidalloy', 8, 'offhand',
  { slot: 'offhand', requires: [{ skill: 'defence', level: 85 }], defence: round2(scale(BASELINE.armourDefence * 0.6, 9)), magicDefence: round2(scale(2, 9)) },
  [['void_plate', 1], ['voidalloy_bar', 8], ['marrowstone', 8], ['ember_pitch', 2]], 'smithing', 90);
gear('marrowbound_grimoire', 'Marrowbound grimoire', 'fabric', 'voidweave', 8, 'offhand',
  { slot: 'offhand', style: 'magic', requires: [{ skill: 'magic', level: 90 }], defence: round2(scale(BASELINE.armourDefence * 0.18, 9)), magicDefence: round2(scale(BASELINE.armourDefence * 0.24, 9)), magicAccuracy: round2(scale(BASELINE.armourDefence * 0.14, 9)), magicDamage: round2(scale(BASELINE.armourDefence * 0.07, 9)) },
  [['wyrm_marrow', 1], ['voidweave_cloth', 6], ['wraith_wick', 3], ['ember_pitch', 1]], 'crafting', 90);

// Riftsteel tools: one step past voidalloy, so each gathering skill has something to reach at 90.
for (const [kind, name, skill] of [['axe', 'Axe', 'woodcutting'], ['pickaxe', 'Pickaxe', 'mining'], ['harpoon', 'Harpoon', 'fishing']] as const) {
  const key = `riftsteel_${kind}`, from: Inputs = [['voidalloy_bar', 10], ['void_shard', 4], ['marrowstone', 6], ['ember_pitch', 2]];
  items.push({ key, name: `Riftsteel ${name}`, value: Math.ceil(worth(from) * 1.05), tool: { kind, tier: 9, level: 90 }, look: { family: 'metal', material: 'voidalloy', tier: 8, piece: kind },
    ...(kind === 'harpoon' ? {} : { equip: { slot: 'weapon' as const, style: 'melee' as const, requires: [{ skill, level: 90 }], accuracy: round2(scale(BASELINE.shortsword.accuracy * 0.5, 9)), strength: round2(scale(BASELINE.shortsword.strength * 0.5, 9)), speedTicks: 5, weaponType: kind } }) });
  make(`forge_${key}`, 'smithing', 'anvil', 92, 1400, from, key, 1, { tool: 'hammer' });
}

export const expansionItems = items;
export const expansionRecipes = recipes;
export const expansionCrops = crops;
export const expansionSowing = sowing;
export const expansionStock = stock;

/** Adds each creature's meat, and takes its worth off the coins so that a kill pays what it did. */
export function withMeat(npcs: In<typeof Npc>[]): In<typeof Npc>[] {
  return npcs.map((n) => {
    const m = MEATS.find((x) => x.npc === n.key);
    if (!m) return n;
    const off = Math.round(m.value * m.chance);
    return { ...n, drops: [...n.drops.map((d) => (d.item === 'coins' ? { ...d, min: d.min - off, max: d.max - off } : d)), { item: m.raw, chance: m.chance, min: 1, max: 1 }] };
  });
}
