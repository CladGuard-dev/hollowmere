import type { z } from 'zod';
import type { Item, Npc, ResourceNode, Recipe, Shop, Skill } from './schema.js';
import { gearItems, gearRecipes, TIER_LEVELS, WOODS } from './gear.js';

type In<T extends z.ZodTypeAny> = z.input<T>;

export const skills: In<typeof Skill>[] = [
  { id: 'attack', name: 'Attack', colour: '#d0574e', combat: true },
  { id: 'strength', name: 'Strength', colour: '#5fa35a', combat: true },
  { id: 'defence', name: 'Defence', colour: '#5a7fd0', combat: true },
  { id: 'hitpoints', name: 'Hitpoints', colour: '#e07a9a', combat: true },
  { id: 'ranged', name: 'Ranged', colour: '#7ab05a', combat: true },
  { id: 'magic', name: 'Magic', colour: '#7a8ae0', combat: true },
  { id: 'woodcutting', name: 'Woodcutting', colour: '#8fb45a', combat: false },
  { id: 'mining', name: 'Mining', colour: '#b8b0a6', combat: false },
  { id: 'fishing', name: 'Fishing', colour: '#5ab4d0', combat: false },
  { id: 'cooking', name: 'Cooking', colour: '#c07ad0', combat: false },
  { id: 'firemaking', name: 'Firemaking', colour: '#e89a3a', combat: false },
  { id: 'smithing', name: 'Smithing', colour: '#c9a25a', combat: false },
  { id: 'fletching', name: 'Fletching', colour: '#3a9a8a', combat: false },
  { id: 'crafting', name: 'Crafting', colour: '#b07a5a', combat: false },
];

const base: In<typeof Item>[] = [
  { key: 'coins', name: 'Coins', value: 1, stackable: true },
  { key: 'raw_minnow', name: 'Raw minnow', value: 2 },
  { key: 'minnow', name: 'Minnow', value: 5, heal: 3 },
  { key: 'raw_pike', name: 'Raw pike', value: 9 },
  { key: 'pike', name: 'Pike', value: 22, heal: 8 },
  { key: 'raw_tunny', name: 'Raw tunny', value: 30 },
  { key: 'tunny', name: 'Tunny', value: 60, heal: 12 },
  { key: 'raw_void_eel', name: 'Raw void eel', value: 90 },
  { key: 'void_eel', name: 'Void eel', value: 160, heal: 20 },
  { key: 'burnt_fish', name: 'Burnt fish', value: 0 },
  { key: 'rough_gem', name: 'Rough gem', value: 75 },
  { key: 'small_net', name: 'Small net', value: 5, tool: { kind: 'net', tier: 0 } },
  { key: 'fishing_rod', name: 'Fishing rod', value: 25, tool: { kind: 'rod', tier: 0 } },
  { key: 'tinderbox', name: 'Tinderbox', value: 3, tool: { kind: 'tinderbox', tier: 0 } },
  { key: 'hammer', name: 'Hammer', value: 8, tool: { kind: 'hammer', tier: 0 } },
  { key: 'fletching_knife', name: 'Fletching knife', value: 8, tool: { kind: 'knife', tier: 0 } },
  { key: 'needle', name: 'Needle and thread', value: 6, tool: { kind: 'needle', tier: 0 } },
  { key: 'chisel', name: 'Chisel', value: 8, tool: { kind: 'chisel', tier: 0 } },
  { key: 'wardenfire_blade', name: 'Wardenfire blade', value: 1500, tradeable: false, look: { family: 'metal', material: 'cobalt', tier: 5, piece: 'longsword' }, equip: { slot: 'weapon', requires: [{ skill: 'attack', level: 35 }, { skill: 'strength', level: 35 }], accuracy: 18, strength: 16, speedTicks: 4, weaponType: 'shortsword' } },
  { key: 'wardenfire_shield', name: 'Wardenfire shield', value: 1400, look: { family: 'metal', material: 'cobalt', tier: 5, piece: 'offhand', heavy: true }, equip: { slot: 'offhand', requires: [{ skill: 'defence', level: 35 }], defence: 12, magicDefence: 6 } },
];

export const items: In<typeof Item>[] = [...base, ...gearItems];

/** A creature from its level: hitpoints, attack and defence grow with level. */
const beast = (key: string, name: string, lvl: number, aggressive: boolean, drops: In<typeof Npc>['drops'], speed = 5, extra: Partial<In<typeof Npc>> = {}): In<typeof Npc> => ({
  key, name, combatLevel: lvl, hitpoints: Math.round(6 + lvl * 1.6), attack: Math.round(lvl * 0.95), defence: Math.round(lvl * 0.85),
  maxHit: 1 + Math.floor(lvl / 8), attackSpeedTicks: speed, aggressive, respawnTicks: 20 + Math.round(lvl / 2), drops, ...extra,
});
const coins = (lvl: number) => ({ item: 'coins', chance: 1, min: Math.ceil(lvl * 1.5), max: Math.ceil(lvl * 3.5) });
const gem = (chance: number) => ({ item: 'rough_gem', chance, min: 1, max: 1 });

export const npcs: In<typeof Npc>[] = [
  { key: 'mudling', name: 'Mudling', combatLevel: 3, hitpoints: 6, attack: 2, defence: 1, maxHit: 1, attackSpeedTicks: 5, aggressive: false, respawnTicks: 18, drops: [{ item: 'coins', chance: 1, min: 3, max: 9 }, { item: 'raw_minnow', chance: 0.15, min: 1, max: 1 }, { item: 'rough_gem', chance: 1 / 70, min: 1, max: 1 }], weakness: 'fire' },
  { key: 'thornwolf', name: 'Thornwolf', combatLevel: 12, hitpoints: 16, attack: 12, defence: 9, maxHit: 3, attackSpeedTicks: 4, aggressive: true, respawnTicks: 28, drops: [{ item: 'coins', chance: 1, min: 8, max: 25 }, { item: 'wolfpelt_hide', chance: 0.4, min: 1, max: 1 }, { item: 'leather_hide', chance: 0.3, min: 1, max: 1 }, { item: 'copper_ore', chance: 0.15, min: 1, max: 1 }, { item: 'bronze_dagger', chance: 1 / 80, min: 1, max: 1 }], weakness: 'fire' },
  { key: 'cave_grub', name: 'Cave grub', combatLevel: 21, hitpoints: 28, attack: 20, defence: 18, maxHit: 5, attackSpeedTicks: 5, aggressive: true, respawnTicks: 28, drops: [{ item: 'coins', chance: 1, min: 15, max: 40 }, { item: 'iron_ore', chance: 0.2, min: 1, max: 1 }, { item: 'coal', chance: 0.15, min: 1, max: 1 }, { item: 'iron_longsword', chance: 1 / 50, min: 1, max: 1 }], weakness: 'fire', resist: 'earth' },
  { key: 'duskbear', name: 'Duskbear', combatLevel: 32, hitpoints: 48, attack: 30, defence: 27, maxHit: 7, attackSpeedTicks: 5, aggressive: true, respawnTicks: 40, drops: [{ item: 'coins', chance: 1, min: 40, max: 95 }, { item: 'coal', chance: 0.3, min: 1, max: 2 }, { item: 'leather_hide', chance: 0.5, min: 1, max: 2 }, { item: 'wolfpelt_hide', chance: 0.3, min: 1, max: 1 }, { item: 'blacksteel_battleaxe', chance: 1 / 60, min: 1, max: 1 }], weakness: 'water' },
  { key: 'stone_warden', name: 'Stone Warden', combatLevel: 38, hitpoints: 90, attack: 34, defence: 32, maxHit: 9, attackSpeedTicks: 5, aggressive: true, respawnTicks: 120, drops: [{ item: 'coins', chance: 1, min: 150, max: 300 }, { item: 'wardenfire_shield', chance: 1 / 20, min: 1, max: 1 }, { item: 'fire_orb', chance: 0.25, min: 1, max: 1 }, { item: 'earth_orb', chance: 0.25, min: 1, max: 1 }, { item: 'blank_orb', chance: 0.5, min: 1, max: 2 }], weakness: 'water', resist: 'fire', attackStyle: 'magic', range: 5 },
  beast('sheep', 'Sheep', 2, false, [{ item: 'woolweave_thread', chance: 1, min: 1, max: 2 }]),
  beast('boar', 'Woodland boar', 6, false, [coins(6), { item: 'leather_hide', chance: 0.8, min: 1, max: 1 }, gem(1 / 60)], 5, { weakness: 'fire' }),
  beast('weavespider', 'Weavespider', 26, true, [coins(26), { item: 'arcanesilk_thread', chance: 0.7, min: 1, max: 2 }, gem(1 / 40)], 4, { weakness: 'fire', resist: 'earth' }),
  beast('basilisk', 'Basilisk', 33, true, [coins(33), { item: 'basilisk_hide', chance: 0.6, min: 1, max: 1 }, { item: 'iron_ore', chance: 0.2, min: 1, max: 2 }, gem(1 / 40)], 5, { weakness: 'air', resist: 'earth' }),
  beast('rune_moth', 'Rune moth', 38, true, [coins(38), { item: 'runedvelvet_thread', chance: 0.7, min: 1, max: 2 }, gem(1 / 30)], 4, { weakness: 'air', attackStyle: 'magic', range: 5 }),
  beast('wyvern', 'Wyvern', 45, true, [coins(45), { item: 'wyvern_hide', chance: 0.6, min: 1, max: 1 }, { item: 'coal', chance: 0.3, min: 1, max: 3 }], 5, { weakness: 'water', resist: 'fire', attackStyle: 'ranged', range: 5 }),
  beast('aether_wisp', 'Aether wisp', 48, true, [coins(48), { item: 'aethercloth_thread', chance: 0.7, min: 1, max: 2 }, gem(1 / 20)], 4, { weakness: 'earth', resist: 'air', attackStyle: 'magic', range: 6 }),
  beast('shadow_stalker', 'Shadow stalker', 53, true, [coins(53), { item: 'shadowpelt_hide', chance: 0.6, min: 1, max: 1 }, { item: 'gold_ore', chance: 0.15, min: 1, max: 1 }], 4, { weakness: 'fire' }),
  beast('wraith', 'Wraith', 57, true, [coins(57), { item: 'wraithsilk_thread', chance: 0.7, min: 1, max: 2 }, gem(1 / 20)], 5, { weakness: 'fire', resist: 'water', attackStyle: 'magic', range: 5 }),
  beast('gloomdrake', 'Gloomdrake', 65, true, [coins(65), { item: 'gloomscale_hide', chance: 0.6, min: 1, max: 1 }, { item: 'gloomweave_thread', chance: 0.5, min: 1, max: 2 }, { item: 'gloomstone_ore', chance: 0.2, min: 1, max: 1 }], 5, { weakness: 'air', resist: 'fire', attackStyle: 'ranged', range: 5 }),
  beast('void_beast', 'Void beast', 80, true, [coins(80), { item: 'voidhide_hide', chance: 0.6, min: 1, max: 1 }, { item: 'voidweave_thread', chance: 0.5, min: 1, max: 2 }, { item: 'void_shard', chance: 0.25, min: 1, max: 1 }], 5, { weakness: 'earth', resist: 'water', attackStyle: 'magic', range: 4 }),
];

const TREE_XP = [25, 38, 60, 85, 115, 150, 190, 250];
export const nodes: In<typeof ResourceNode>[] = [
  ...WOODS.map((w, i) => ({ key: `${w.k}_tree`, name: `${w.name} tree`, skill: 'woodcutting' as const, level: TIER_LEVELS[i]!, xp: TREE_XP[i]!, product: `${w.k}_logs`, tool: 'axe' as const, depleteChance: 0.2 - i * 0.015, respawnTicks: 20 + i * 10 })),
  { key: 'tin_rock', name: 'Tin rock', skill: 'mining', level: 1, xp: 17, product: 'tin_ore', tool: 'pickaxe', depleteChance: 0.5, respawnTicks: 8 },
  { key: 'copper_rock', name: 'Copper rock', skill: 'mining', level: 1, xp: 17, product: 'copper_ore', tool: 'pickaxe', depleteChance: 0.5, respawnTicks: 8 },
  { key: 'iron_rock', name: 'Iron rock', skill: 'mining', level: 20, xp: 35, product: 'iron_ore', tool: 'pickaxe', depleteChance: 0.6, respawnTicks: 15 },
  { key: 'coal_rock', name: 'Coal rock', skill: 'mining', level: 30, xp: 50, product: 'coal', tool: 'pickaxe', depleteChance: 0.6, respawnTicks: 25 },
  { key: 'cobalt_rock', name: 'Cobalt rock', skill: 'mining', level: 40, xp: 80, product: 'cobalt_ore', tool: 'pickaxe', depleteChance: 0.7, respawnTicks: 40 },
  { key: 'gold_rock', name: 'Gold rock', skill: 'mining', level: 50, xp: 110, product: 'gold_ore', tool: 'pickaxe', depleteChance: 0.7, respawnTicks: 60 },
  { key: 'gloomstone_rock', name: 'Gloomstone rock', skill: 'mining', level: 60, xp: 150, product: 'gloomstone_ore', tool: 'pickaxe', depleteChance: 0.8, respawnTicks: 90 },
  { key: 'void_rock', name: 'Void-touched rock', skill: 'mining', level: 75, xp: 220, product: 'void_shard', tool: 'pickaxe', depleteChance: 0.9, respawnTicks: 150 },
  { key: 'flax_patch', name: 'Flax', skill: 'crafting', level: 1, xp: 6, product: 'linen_thread', tool: 'hands', depleteChance: 0.35, respawnTicks: 30 },
  { key: 'minnow_shoal', name: 'Minnow shoal', skill: 'fishing', level: 1, xp: 12, product: 'raw_minnow', tool: 'net', depleteChance: 0, respawnTicks: 0 },
  { key: 'pike_pool', name: 'Pike pool', skill: 'fishing', level: 12, xp: 30, product: 'raw_pike', tool: 'rod', depleteChance: 0, respawnTicks: 0 },
  { key: 'tunny_run', name: 'Tunny run', skill: 'fishing', level: 30, xp: 65, product: 'raw_tunny', tool: 'harpoon', depleteChance: 0, respawnTicks: 0 },
  { key: 'void_eel_rift', name: 'Void eel rift', skill: 'fishing', level: 60, xp: 130, product: 'raw_void_eel', tool: 'harpoon', depleteChance: 0, respawnTicks: 0 },
];

export const recipes: In<typeof Recipe>[] = [
  { key: 'cook_minnow', skill: 'cooking', station: 'range_or_fire', level: 1, xp: 15, inputs: [{ item: 'raw_minnow', qty: 1 }], output: { item: 'minnow', qty: 1 }, failItem: 'burnt_fish', stopFailLevel: 13 },
  { key: 'cook_pike', skill: 'cooking', station: 'range_or_fire', level: 12, xp: 35, inputs: [{ item: 'raw_pike', qty: 1 }], output: { item: 'pike', qty: 1 }, failItem: 'burnt_fish', stopFailLevel: 24 },
  { key: 'cook_tunny', skill: 'cooking', station: 'range_or_fire', level: 30, xp: 70, inputs: [{ item: 'raw_tunny', qty: 1 }], output: { item: 'tunny', qty: 1 }, failItem: 'burnt_fish', stopFailLevel: 45 },
  { key: 'cook_void_eel', skill: 'cooking', station: 'range_or_fire', level: 60, xp: 140, inputs: [{ item: 'raw_void_eel', qty: 1 }], output: { item: 'void_eel', qty: 1 }, failItem: 'burnt_fish', stopFailLevel: 80 },
  ...WOODS.map((w, i) => ({ key: `light_${w.k}`, skill: 'firemaking' as const, station: 'ground' as const, level: TIER_LEVELS[i]!, xp: Math.round(TREE_XP[i]! * 1.2), inputs: [{ item: `${w.k}_logs`, qty: 1 }], output: null, tool: 'tinderbox' as const })),
  ...gearRecipes,
];

export const shops: In<typeof Shop>[] = [
  { key: 'general_store', name: 'General store', buyRate: 0.6, stock: [
    { item: 'tinderbox', price: 5 }, { item: 'small_net', price: 10 }, { item: 'fishing_rod', price: 40 }, { item: 'hammer', price: 15 },
    { item: 'fletching_knife', price: 15 }, { item: 'needle', price: 12 }, { item: 'tin_axe', price: 30 }, { item: 'tin_pickaxe', price: 30 }, { item: 'tin_harpoon', price: 40 },
    { item: 'chisel', price: 12 }, { item: 'minnow', price: 8 }, { item: 'pike', price: 28 },
    { item: 'tin_shortsword', price: 60 }, { item: 'tin_dagger', price: 40 }, { item: 'ash_shortbow', price: 60 }, { item: 'ash_staff', price: 60 },
    { item: 'tin_open_helm', price: 40 }, { item: 'tin_buckler', price: 50 }, { item: 'tin_chainbody', price: 90 },
  ] },
  { key: 'arcane_emporium', name: 'Arcane emporium', buyRate: 0.5, stock: [
    { item: 'blank_orb', price: 220 }, { item: 'fire_orb', price: 900 }, { item: 'water_orb', price: 900 }, { item: 'air_orb', price: 900 }, { item: 'earth_orb', price: 900 },
  ] },
];
