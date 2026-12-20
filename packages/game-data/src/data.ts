import type { z } from 'zod';
import type { Item, Npc, ResourceNode, Recipe, Shop, Skill } from './schema.js';

type In<T extends z.ZodTypeAny> = z.input<T>;

export const skills: In<typeof Skill>[] = [
  { id: 'attack', name: 'Attack', colour: '#d0574e', combat: true },
  { id: 'strength', name: 'Strength', colour: '#5fa35a', combat: true },
  { id: 'defence', name: 'Defence', colour: '#5a7fd0', combat: true },
  { id: 'hitpoints', name: 'Hitpoints', colour: '#e07a9a', combat: true },
  { id: 'woodcutting', name: 'Woodcutting', colour: '#8fb45a', combat: false },
  { id: 'mining', name: 'Mining', colour: '#b8b0a6', combat: false },
  { id: 'fishing', name: 'Fishing', colour: '#5ab4d0', combat: false },
  { id: 'cooking', name: 'Cooking', colour: '#c07ad0', combat: false },
  { id: 'firemaking', name: 'Firemaking', colour: '#e89a3a', combat: false },
  { id: 'smithing', name: 'Smithing', colour: '#c9a25a', combat: false },
];

const base: In<typeof Item>[] = [
  { key: 'coins', name: 'Coins', value: 1, stackable: true },
  { key: 'pine_logs', name: 'Pine logs', value: 4 },
  { key: 'ash_logs', name: 'Ashwood logs', value: 14 },
  { key: 'rust_ore', name: 'Rustite ore', value: 5 },
  { key: 'grey_ore', name: 'Greystone ore', value: 16 },
  { key: 'dusk_ore', name: 'Duskiron ore', value: 40 },
  { key: 'rust_bar', name: 'Rustite bar', value: 14 },
  { key: 'grey_bar', name: 'Greystone bar', value: 40 },
  { key: 'dusk_bar', name: 'Duskiron bar', value: 110 },
  { key: 'raw_minnow', name: 'Raw minnow', value: 2 },
  { key: 'minnow', name: 'Minnow', value: 5, heal: 3 },
  { key: 'raw_pike', name: 'Raw pike', value: 9 },
  { key: 'pike', name: 'Pike', value: 22, heal: 8 },
  { key: 'burnt_fish', name: 'Burnt fish', value: 0 },
  { key: 'rough_gem', name: 'Rough gem', value: 75 },
  { key: 'thornwolf_pelt', name: 'Thornwolf pelt', value: 12 },
  { key: 'worn_hatchet', name: 'Worn hatchet', value: 10, tool: { kind: 'hatchet', tier: 0 } },
  { key: 'worn_pickaxe', name: 'Worn pickaxe', value: 10, tool: { kind: 'pickaxe', tier: 0 } },
  { key: 'small_net', name: 'Small net', value: 5, tool: { kind: 'net', tier: 0 } },
  { key: 'fishing_rod', name: 'Fishing rod', value: 25, tool: { kind: 'rod', tier: 0 } },
  { key: 'tinderbox', name: 'Tinderbox', value: 3, tool: { kind: 'tinderbox', tier: 0 } },
  { key: 'hammer', name: 'Hammer', value: 8, tool: { kind: 'hammer', tier: 0 } },
  { key: 'wardenfire_blade', name: 'Wardenfire blade', value: 1500, tradeable: false, equip: { slot: 'weapon', requires: { skill: 'attack', level: 35 }, accuracy: 32, strength: 28, speedTicks: 4, weaponType: 'sword' } },
  { key: 'wardenfire_shield', name: 'Wardenfire shield', value: 1400, equip: { slot: 'shield', requires: { skill: 'defence', level: 35 }, defence: 42 } },
];

const tiers = [
  { k: 'rust', name: 'Rustite', level: 1, power: 1 },
  { k: 'grey', name: 'Greystone', level: 15, power: 2.8 },
  { k: 'dusk', name: 'Duskiron', level: 30, power: 5 },
] as const;
const weapons = {
  sword: { speed: 4, acc: 1, str: 1, bars: 2, off: 0, two: false },
  dagger: { speed: 3, acc: 1.1, str: 0.6, bars: 1, off: -1, two: false },
  battleaxe: { speed: 5, acc: 0.8, str: 1.5, bars: 3, off: 3, two: true },
  mace: { speed: 5, acc: 0.95, str: 1.25, bars: 2, off: 2, two: false },
  spear: { speed: 4, acc: 1.4, str: 0.9, bars: 2, off: 1, two: true },
} as const;
const armour = { helm: { slot: 'head', def: 0.45, bars: 1, off: 1 }, platebody: { slot: 'body', def: 1, bars: 3, off: 4 }, shield: { slot: 'shield', def: 0.6, bars: 2, off: 2 } } as const;

const gearItems: In<typeof Item>[] = [];
const forgeRecipes: In<typeof Recipe>[] = [];
for (const t of tiers) {
  for (const [w, s] of Object.entries(weapons)) {
    const key = `${t.k}_${w}`;
    gearItems.push({ key, name: `${t.name} ${w}`, value: Math.round(14 * t.power * s.bars), equip: { slot: 'weapon', requires: { skill: 'attack', level: Math.max(1, t.level + s.off) }, accuracy: Math.round(4 * t.power * s.acc), strength: Math.round(3 * t.power * s.str), speedTicks: s.speed, weaponType: w as 'sword', twoHanded: s.two } });
    forgeRecipes.push({ key: `forge_${key}`, skill: 'smithing', station: 'anvil', level: Math.max(1, t.level + s.off + 1), xp: Math.round(12 * t.power * s.bars), inputs: [{ item: `${t.k}_bar`, qty: s.bars }], output: { item: key, qty: 1 }, tool: 'hammer' });
  }
  for (const [a, s] of Object.entries(armour)) {
    const key = `${t.k}_${a}`;
    gearItems.push({ key, name: `${t.name} ${a}`, value: Math.round(16 * t.power * s.bars), equip: { slot: s.slot, requires: { skill: 'defence', level: t.level }, defence: Math.round(8 * t.power * s.def) } });
    forgeRecipes.push({ key: `forge_${key}`, skill: 'smithing', station: 'anvil', level: Math.max(1, t.level + s.off), xp: Math.round(12 * t.power * s.bars), inputs: [{ item: `${t.k}_bar`, qty: s.bars }], output: { item: key, qty: 1 }, tool: 'hammer' });
  }
  for (const [tool, kind, extra] of [['hatchet', 'hatchet', 2], ['pickaxe', 'pickaxe', 3]] as const) {
    const key = `${t.k}_${tool}`;
    gearItems.push({ key, name: `${t.name} ${tool}`, value: Math.round(24 * t.power), tool: { kind, tier: tiers.indexOf(t) + 1 } });
    forgeRecipes.push({ key: `forge_${key}`, skill: 'smithing', station: 'anvil', level: t.level + extra, xp: Math.round(24 * t.power), inputs: [{ item: `${t.k}_bar`, qty: 2 }], output: { item: key, qty: 1 }, tool: 'hammer' });
  }
}

export const items: In<typeof Item>[] = [...base, ...gearItems];

export const npcs: In<typeof Npc>[] = [
  { key: 'mudling', name: 'Mudling', combatLevel: 3, hitpoints: 6, attack: 2, defence: 1, maxHit: 1, attackSpeedTicks: 5, aggressive: false, respawnTicks: 18, drops: [{ item: 'coins', chance: 1, min: 3, max: 9 }, { item: 'raw_minnow', chance: 0.15, min: 1, max: 1 }, { item: 'rough_gem', chance: 1 / 70, min: 1, max: 1 }] },
  { key: 'thornwolf', name: 'Thornwolf', combatLevel: 12, hitpoints: 16, attack: 12, defence: 9, maxHit: 3, attackSpeedTicks: 4, aggressive: true, respawnTicks: 28, drops: [{ item: 'coins', chance: 1, min: 8, max: 25 }, { item: 'thornwolf_pelt', chance: 0.4, min: 1, max: 1 }, { item: 'rust_ore', chance: 0.15, min: 1, max: 1 }, { item: 'grey_dagger', chance: 1 / 80, min: 1, max: 1 }] },
  { key: 'cave_grub', name: 'Cave grub', combatLevel: 21, hitpoints: 28, attack: 20, defence: 18, maxHit: 5, attackSpeedTicks: 5, aggressive: true, respawnTicks: 28, drops: [{ item: 'coins', chance: 1, min: 15, max: 40 }, { item: 'grey_ore', chance: 0.2, min: 1, max: 1 }, { item: 'grey_spear', chance: 1 / 50, min: 1, max: 1 }] },
  { key: 'duskbear', name: 'Duskbear', combatLevel: 32, hitpoints: 48, attack: 30, defence: 27, maxHit: 7, attackSpeedTicks: 5, aggressive: true, respawnTicks: 40, drops: [{ item: 'coins', chance: 1, min: 40, max: 95 }, { item: 'dusk_ore', chance: 0.3, min: 1, max: 2 }, { item: 'dusk_battleaxe', chance: 1 / 60, min: 1, max: 1 }] },
  { key: 'stone_warden', name: 'Stone Warden', combatLevel: 38, hitpoints: 90, attack: 34, defence: 32, maxHit: 9, attackSpeedTicks: 5, aggressive: true, respawnTicks: 120, drops: [{ item: 'coins', chance: 1, min: 150, max: 300 }, { item: 'wardenfire_shield', chance: 1 / 20, min: 1, max: 1 }] },
];

export const nodes: In<typeof ResourceNode>[] = [
  { key: 'pine_tree', name: 'Pine tree', skill: 'woodcutting', level: 1, xp: 15, product: 'pine_logs', tool: 'hatchet', depleteChance: 0.2, respawnTicks: 20 },
  { key: 'ash_tree', name: 'Ashwood tree', skill: 'woodcutting', level: 15, xp: 40, product: 'ash_logs', tool: 'hatchet', depleteChance: 0.12, respawnTicks: 35 },
  { key: 'rust_rock', name: 'Rustite rock', skill: 'mining', level: 1, xp: 17, product: 'rust_ore', tool: 'pickaxe', depleteChance: 0.5, respawnTicks: 8 },
  { key: 'grey_rock', name: 'Greystone rock', skill: 'mining', level: 15, xp: 38, product: 'grey_ore', tool: 'pickaxe', depleteChance: 0.6, respawnTicks: 25 },
  { key: 'dusk_rock', name: 'Duskiron rock', skill: 'mining', level: 30, xp: 65, product: 'dusk_ore', tool: 'pickaxe', depleteChance: 0.7, respawnTicks: 40 },
  { key: 'minnow_shoal', name: 'Minnow shoal', skill: 'fishing', level: 1, xp: 12, product: 'raw_minnow', tool: 'net', depleteChance: 0, respawnTicks: 0 },
  { key: 'pike_pool', name: 'Pike pool', skill: 'fishing', level: 12, xp: 30, product: 'raw_pike', tool: 'rod', depleteChance: 0, respawnTicks: 0 },
];

export const recipes: In<typeof Recipe>[] = [
  { key: 'smelt_rust_bar', skill: 'smithing', station: 'furnace', level: 1, xp: 6, inputs: [{ item: 'rust_ore', qty: 1 }], output: { item: 'rust_bar', qty: 1 } },
  { key: 'smelt_grey_bar', skill: 'smithing', station: 'furnace', level: 15, xp: 14, inputs: [{ item: 'grey_ore', qty: 1 }, { item: 'rust_ore', qty: 1 }], output: { item: 'grey_bar', qty: 1 } },
  { key: 'smelt_dusk_bar', skill: 'smithing', station: 'furnace', level: 30, xp: 30, inputs: [{ item: 'dusk_ore', qty: 2 }], output: { item: 'dusk_bar', qty: 1 } },
  { key: 'cook_minnow', skill: 'cooking', station: 'range_or_fire', level: 1, xp: 15, inputs: [{ item: 'raw_minnow', qty: 1 }], output: { item: 'minnow', qty: 1 }, failItem: 'burnt_fish', stopFailLevel: 13 },
  { key: 'cook_pike', skill: 'cooking', station: 'range_or_fire', level: 12, xp: 35, inputs: [{ item: 'raw_pike', qty: 1 }], output: { item: 'pike', qty: 1 }, failItem: 'burnt_fish', stopFailLevel: 24 },
  { key: 'light_pine', skill: 'firemaking', station: 'ground', level: 1, xp: 20, inputs: [{ item: 'pine_logs', qty: 1 }], output: null, tool: 'tinderbox' },
  { key: 'light_ash', skill: 'firemaking', station: 'ground', level: 15, xp: 45, inputs: [{ item: 'ash_logs', qty: 1 }], output: null, tool: 'tinderbox' },
  ...forgeRecipes,
];

export const shops: In<typeof Shop>[] = [
  { key: 'general_store', name: 'General store', buyRate: 0.6, stock: [
    { item: 'tinderbox', price: 5 }, { item: 'small_net', price: 10 }, { item: 'fishing_rod', price: 40 }, { item: 'hammer', price: 15 },
    { item: 'worn_hatchet', price: 20 }, { item: 'worn_pickaxe', price: 20 }, { item: 'minnow', price: 8 }, { item: 'pike', price: 28 },
    { item: 'rust_hatchet', price: 60 }, { item: 'rust_pickaxe', price: 60 }, { item: 'rust_sword', price: 70 }, { item: 'rust_dagger', price: 45 },
    { item: 'rust_helm', price: 50 }, { item: 'rust_shield', price: 80 }, { item: 'rust_platebody', price: 100 },
  ] },
];
