import { WRITS, BALANCE } from '@hollowmere/shared';
import { magicItems, magicNodes, magicRecipes } from './magic.js';
import type { z } from 'zod';
import type { Achievement, Crop, Item, Npc, Quest, ResourceNode, Recipe, Shop, Skill, SkillActivity, TaskTemplate } from './schema.js';
import { gearItems, gearRecipes, TIER_LEVELS, WOODS } from './gear.js';
import { brewItems, brewRecipes, herbItems, herbNodes, pestleRecipes } from './draughtcraft.js';
import { WARDEN_CREATURES, wardenItems, wardenRecipes } from './wardenry.js';
import { taleRecipes } from './unlocks-tales.js';
import { expansionCrops, expansionItems, expansionNodes, expansionRecipes, expansionSowing, expansionStock, withMeat } from './expansion.js';
import { fishItems, fishingRecipes, fishNodes, rodItems } from './fishing.js';
import { sanctumItems, sanctumNpcs, sanctumRecipes } from './sanctum.js';
import { staffItems } from './staff.js';
import { beastItems, beastNpcs, beastRecipes } from './beasts.js';
import { palehytheItems, palehytheNodes, palehytheNpcs, palehytheRecipes } from './palehythe.js';
import { wareItems, wareRecipes } from './wares.js';
import { JEWEL_DROPS, jewelItems, jewelRecipes } from './jewels.js';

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
  { id: 'farming', name: 'Farming', colour: '#7ac74f', combat: false },
  { id: 'draughtcraft', name: 'Draughtcraft', colour: '#4f9a5e', combat: false },
  { id: 'wardenry', name: 'Wardenry', colour: '#a8823c', combat: false },
  { id: 'taming', name: 'Taming', colour: '#a86a2e', combat: false },
  { id: 'riding', name: 'Riding', colour: '#8a5a3c', combat: false },
  { id: 'companion', name: 'Companion', colour: '#6f8a4a', combat: false },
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
  { key: 'hearthstone', name: 'Hearthstone', value: 0, tradeable: false },
  { key: 'rough_gem', name: 'Rough gem', value: 75 },
  { key: 'potato_seed', name: 'Potato seed', value: 8, stackable: true, look: { family: 'misc', material: 'potato', tier: 1, piece: 'seed' } },
  { key: 'potato', name: 'Potato', value: 10, heal: 4, look: { family: 'misc', material: 'potato', tier: 1, piece: 'produce' } },
  { key: 'cabbage_seed', name: 'Cabbage seed', value: 14, stackable: true, look: { family: 'misc', material: 'cabbage', tier: 1, piece: 'seed' } },
  { key: 'cabbage', name: 'Cabbage', value: 18, heal: 6, look: { family: 'misc', material: 'cabbage', tier: 1, piece: 'produce' } },
  { key: 'sweetcorn_seed', name: 'Sweetcorn seed', value: 24, stackable: true, look: { family: 'misc', material: 'sweetcorn', tier: 1, piece: 'seed' } },
  { key: 'sweetcorn', name: 'Sweetcorn', value: 32, heal: 9, look: { family: 'misc', material: 'sweetcorn', tier: 1, piece: 'produce' } },
  { key: 'pumpkin_seed', name: 'Pumpkin seed', value: 45, stackable: true, look: { family: 'misc', material: 'pumpkin', tier: 1, piece: 'seed' } },
  { key: 'pumpkin', name: 'Pumpkin', value: 60, heal: 14, look: { family: 'misc', material: 'pumpkin', tier: 1, piece: 'produce' } },
  { key: 'moonberry_seed', name: 'Moonberry seed', value: 90, stackable: true, look: { family: 'misc', material: 'moonberry', tier: 1, piece: 'seed' } },
  { key: 'moonberry', name: 'Moonberries', value: 120, heal: 22, look: { family: 'misc', material: 'moonberry', tier: 1, piece: 'produce' } },
  { key: 'small_net', name: 'Small net', value: 5, tool: { kind: 'net', tier: 0 } },
  { key: 'fishing_rod', name: 'Fishing rod', value: 25, tool: { kind: 'rod', tier: 0 } },
  { key: 'tinderbox', name: 'Tinderbox', value: 3, tool: { kind: 'tinderbox', tier: 0 } },
  { key: 'hammer', name: 'Smithing hammer', value: 8, tool: { kind: 'hammer', tier: 0 } },
  { key: 'fletching_knife', name: 'Fletching knife', value: 8, tool: { kind: 'knife', tier: 0 } },
  { key: 'needle', name: 'Needle and thread', value: 6, tool: { kind: 'needle', tier: 0 } },
  { key: 'chisel', name: 'Carving chisel', value: 8, tool: { kind: 'chisel', tier: 0 } },
  { key: 'tongs', name: 'Forge tongs', value: 8, tool: { kind: 'tongs', tier: 0 } },
  { key: 'neck_mould', name: 'Necklace mould', value: 10, tool: { kind: 'neck_mould', tier: 0 } },
  { key: 'ring_mould', name: 'Ring mould', value: 10, tool: { kind: 'ring_mould', tier: 0 } },
  { key: 'sickle', name: 'Farming sickle', value: 8, tool: { kind: 'sickle', tier: 0 } },
  { key: 'wardenfire_blade', name: 'Wardenfire blade', value: 1500, tradeable: false, look: { family: 'metal', material: 'cobalt', tier: 5, piece: 'longsword' }, equip: { slot: 'weapon', requires: [{ skill: 'attack', level: 35 }, { skill: 'strength', level: 35 }], accuracy: 18, strength: 16, speedTicks: 4, weaponType: 'shortsword' } },
  { key: 'wardenfire_shield', name: 'Wardenfire shield', value: 1400, look: { family: 'metal', material: 'cobalt', tier: 5, piece: 'offhand', heavy: true }, equip: { slot: 'offhand', requires: [{ skill: 'defence', level: 35 }], defence: 12, magicDefence: 6 } },
];

/** What the short quests' workplaces make, and the baker's loaves. */
const errandGoods: In<typeof Item>[] = [
  // light enough for the Deepwild (docs/LIVING_WORLD.md): sold in any general store, or made at an anvil
  { key: 'tallow_lantern', name: 'Tallow lantern', value: 30, look: { family: 'fair', material: 'lantern', tier: 1, piece: 'offhand' }, equip: { slot: 'offhand', requires: [{ skill: 'defence', level: 1 }] } },
  { key: 'millers_loaf', name: "Miller's loaf", value: 14, heal: 10, look: { family: 'fair', material: 'pie', tier: 1, piece: 'pie' } },
  { key: 'sourdough', name: 'Sourdough', value: 0, heal: 6, tradeable: false, look: { family: 'fair', material: 'pie', tier: 1, piece: 'pie' } },
  { key: 'pickled_cabbage', name: 'Pickled cabbage', value: 16, heal: 9, look: { family: 'misc', material: 'cabbage', tier: 1, piece: 'produce' } },
  { key: 'pickled_potato', name: 'Pickled potato', value: 9, heal: 7, look: { family: 'misc', material: 'potato', tier: 1, piece: 'produce' } },
];

/** The Revel Hall's own goods: six crowns of gilt paper and foil, for looks only, and the cracker that holds one. */
export const CROWNS = ['holly', 'antler', 'star', 'ember', 'frost', 'raven'] as const;
const revel: In<typeof Item>[] = [
  ...CROWNS.map((k): In<typeof Item> => ({ key: `${k}_crown`, name: `${k[0]!.toUpperCase()}${k.slice(1)} Crown`, value: 400, look: { family: 'crown', material: k, tier: 1, piece: 'head' }, equip: { slot: 'head', requires: [{ skill: 'defence', level: 1 }] } })),
  { key: 'revel_cracker', name: 'Revel Cracker', value: 30, stackable: true },
];

/** The Solstice Fair's goods. Nearly all are keepsakes: they cannot be traded or sold, and none hits harder. */
const keepsake = (key: string, name: string, material: string, piece: string, slot?: 'weapon' | 'head' | 'body' | 'legs' | 'offhand' | 'back', stackable = false): In<typeof Item> => ({
  stackable,
  key, name, value: 0, tradeable: false, look: { family: 'fair', material, tier: 1, piece },
  ...(slot ? { equip: { slot, requires: [{ skill: 'defence', level: 1 }], ...(slot === 'weapon' ? { speedTicks: 4, weaponType: 'mace' as const } : {}) } } : {}),
});
const fair: In<typeof Item>[] = [
  keepsake('frostbeard_hood', 'Frostbeard Hood', 'beard', 'head', 'head'),
  keepsake('frostbeard_cap', 'Frostbeard Winter Cap', 'cap', 'head', 'head'),
  keepsake('wintumber_cape', 'Gilded Wintumber Cape', 'wintumber', 'back', 'back'),
  keepsake('pyjama_top', 'Hearthside Pyjama Top', 'tartan', 'body', 'body'),
  keepsake('pyjama_legs', 'Hearthside Pyjama Trousers', 'tartan', 'legs', 'legs'),
  keepsake('festival_lantern', 'Festival Lantern', 'lantern', 'offhand', 'offhand'),
  keepsake('holly_tube', 'Holly Wrapping Paper Tube', 'tube', 'tube', 'weapon'),
  keepsake('snowball_sack', 'Snowball Sack', 'snow', 'sack'),
  keepsake('candy_wrap', 'Candy-Cane Staff Wrap', 'candy', 'candy'),
  keepsake('soul_wick', 'Glacial Soul Wick', 'wick', 'wick'),
  keepsake('cider_vial', 'Spiced Cider Vial', 'cider', 'vial'),
  keepsake('yule_cracker', 'Yuletide Cracker', 'yule', 'cracker', undefined, true),
  { key: 'mince_pie', name: 'Hearth-Baked Mince Pie', value: 10, heal: 6, look: { family: 'fair', material: 'pie', tier: 1, piece: 'pie' } },
  { key: 'half_mince_pie', name: 'Half a Mince Pie', value: 5, heal: 6, look: { family: 'fair', material: 'halfpie', tier: 1, piece: 'halfpie' } },
  { key: 'mulled_ale', name: 'Mulled Ale', value: 8, heal: 6, look: { family: 'fair', material: 'ale', tier: 1, piece: 'ale' } },
  keepsake('festive_flour', 'Festive Flour', 'flour', 'flour', undefined, true),
  keepsake('dried_currants', 'Dried Currants', 'currants', 'currants', undefined, true),
  keepsake('winter_apple', 'Winter Apple', 'apple', 'apple', undefined, true),
  // Bought with Crucible Marks at the staging camp: for looks only.
  keepsake('ashen_cloak', 'Ashen Cloak', 'cloak_ashen', 'back', 'back'),
  keepsake('gloom_cloak', 'Gloomwalker Cloak', 'cloak_gloom', 'back', 'back'),
  keepsake('ember_cloak', 'Emberfall Cloak', 'cloak_ember', 'back', 'back'),
  /* the two yards' colours in the Forge War, worn over there and sold for Forge Marks */
  keepsake('cinder_mantle', 'Cinder Yard Mantle', 'cloak_cinder', 'back', 'back'),
  keepsake('crow_mantle', 'Crow Yard Mantle', 'cloak_crow', 'back', 'back'),
  keepsake('ashflame_lantern', 'Ashflame Lantern', 'lantern_ash', 'offhand', 'offhand'),
  keepsake('gloomfire_lantern', 'Gloomfire Lantern', 'lantern_gloom', 'offhand', 'offhand'),
  // Bought with Vigil Marks from Sexton Morrow (the Long Night): for looks only.
  keepsake('dawnwatch_lantern', 'Dawnwatch Lantern', 'lantern_dawn', 'offhand', 'offhand'),
  keepsake('vigil_cloak', 'Vigil Cloak', 'cloak_vigil', 'back', 'back'),
  keepsake('gravewarden_cloak', "Gravewarden's Shroud", 'cloak_grave', 'back', 'back'),
  // Bought with Salt Marks from the Reeve of the Drowned Vault: for looks only.
  keepsake('drowned_shroud', 'Drowned Shroud', 'cloak_drowned', 'back', 'back'),
  keepsake('sunken_mantle', 'Mantle of the Sunken King', 'cloak_sunken', 'back', 'back'),
  keepsake('drowners_lantern', 'Drowner’s Lantern', 'lantern_drowned', 'offhand', 'offhand'),
  // Bought with Road Seals at the wagon yard: for looks only.
  keepsake('roadwarden_cloak', "Roadwarden's Cloak", 'cloak_convoy', 'back', 'back'),
  keepsake('wagon_lantern', 'Wagon Lantern', 'lantern_convoy', 'offhand', 'offhand'),
];


/** Royal Writs and their shards (shared/charter.ts). Value 0: no broker or shop will pay a coin for one. */
const writs: In<typeof Item>[] = WRITS.map((w) => ({ key: w.itemId, name: w.name, value: 0, stackable: true, tradeable: w.isTradeable }));

export const items: In<typeof Item>[] = [...writs, ...palehytheItems, ...base, ...gearItems, ...rodItems, ...fishItems, ...errandGoods, ...revel, ...fair, ...magicItems, ...staffItems, ...herbItems, ...brewItems, ...sanctumItems, ...wardenItems, ...expansionItems, ...beastItems, ...wareItems, ...jewelItems,
  // The Deepwild's winnings: what it holds is kept by the server, and it is opened at a bank.
  { key: 'spoil_key', name: 'Spoil Key', value: 0, look: { family: 'relic', material: 'key', tier: 6, piece: 'spoilkey' } }];

/** A creature from its level: hitpoints, attack and defence grow with level. */
const beast = (key: string, name: string, lvl: number, aggressive: boolean, drops: In<typeof Npc>['drops'], speed = 5, extra: Partial<In<typeof Npc>> = {}): In<typeof Npc> => ({
  key, name, combatLevel: lvl, hitpoints: Math.round(6 + lvl * 1.6), attack: Math.round(lvl * 0.95), defence: Math.round(lvl * 0.85),
  maxHit: 1 + Math.floor(lvl / 8), attackSpeedTicks: speed, aggressive, respawnTicks: 20 + Math.round(lvl / 2), drops, ...extra,
});
/** Coins by level. `extra` is added to both ends, to make up value where raw materials were taken off a table. */
const coins = (lvl: number, extra = 0) => ({ item: 'coins', chance: 1, min: Math.ceil(lvl * 1.5) + extra, max: Math.ceil(lvl * 3.5) + extra });
/** An item at a chance, one of it unless a range is given. */
const drop = (item: string, chance: number, min = 1, max = min) => ({ item, chance, min, max });
/** A rough gem is a rare treat from a creature; mining is where gems come from. */
const gem = () => drop('rough_gem', 1 / 200);

/*
 * Drop rules (docs/DROPS.md has the reasoning, and tests hold the first two):
 * 1. No gathered raw material: no ore, coal, logs, raw fish or crops. Hides, pelts, wool and cloth threads are the
 *    exception, because only creatures have them: hunting is how they are gathered.
 * 2. Rough gems at 1/200 at most.
 * 3. Value comes as coins, a little cooked food, ammunition, orbs or a rare component a player makes something from.
 */
/** What each contract creature leaves to anyone who kills it. */
const WARDEN_DROPS: Record<(typeof WARDEN_CREATURES)[number]['key'], In<typeof Npc>['drops']> = {
  field_rat: [coins(2)],
  moss_sprite: [coins(4), gem()],
  crypt_shambler: [coins(14, 4), gem()],
  quarry_golem: [coins(24, 8), gem()],
  crag_falcon: [coins(30, 6), drop('iron_arrows', 0.25, 3, 8), gem()],
  deepwild_poacher: [coins(44, 20), drop('cobalt_arrows', 0.2, 4, 9), gem()],
  sporeling: [coins(31, 8), gem()],
  bog_leech: [coins(34, 9), gem()],
  bog_horror: [coins(46, 22), gem()],
  bog_wyrm: [coins(58, 40), gem()],
  gloomdrake_hatchling: [coins(62, 45), drop('gloomscale_hide', 0.3), drop('molten_crank', 1 / 500), gem()],
  pebblecross_wraith: [coins(78, 600), drop('wraithsilk_thread', 1, 3, 6), gem()],
  deepwild_gloomdrake: [coins(88, 900), drop('gloomscale_hide', 1, 3, 6), gem()],
  void_ravager: [coins(96, 1200), drop('voidhide_hide', 1, 3, 6), gem()],
};
/** How the High Warden's three differ from anything of their level: far tougher, and not back for two minutes. */
const BOSS: Partial<In<typeof Npc>> = { respawnTicks: 200, attackSpeedTicks: 5 };
const WARDEN_FIGHT: Partial<Record<(typeof WARDEN_CREATURES)[number]['key'], Partial<In<typeof Npc>>>> = {
  quarry_golem: { attackSpeedTicks: 6 },
  crag_falcon: { attackStyle: 'ranged', range: 5 },
  bog_wyrm: { attackStyle: 'magic', range: 4 },
  gloomdrake_hatchling: { attackStyle: 'ranged', range: 4, resist: 'fire' },
  pebblecross_wraith: { ...BOSS, hitpoints: 320, attackStyle: 'magic', range: 6, resist: 'water' },
  deepwild_gloomdrake: { ...BOSS, hitpoints: 420, attackStyle: 'ranged', range: 6, resist: 'fire' },
  void_ravager: { ...BOSS, hitpoints: 520, attackStyle: 'magic', range: 5, resist: 'water' },
};

export const npcs: In<typeof Npc>[] = withMeat([
  ...WARDEN_CREATURES.map((c) => beast(c.key, c.name, c.level, c.aggressive, WARDEN_DROPS[c.key], 4, { weakness: c.weakness, ...WARDEN_FIGHT[c.key] })),
  { key: 'courtyard_rat', name: 'Courtyard rat', combatLevel: 1, hitpoints: 4, attack: 1, defence: 1, maxHit: 1, attackSpeedTicks: 6, aggressive: false, respawnTicks: 8, drops: [drop('coins', 1, 2, 5)] },
  { key: 'cellar_rat', name: 'Cellar rat', combatLevel: 8, hitpoints: 14, attack: 7, defence: 6, maxHit: 2, attackSpeedTicks: 5, aggressive: false, respawnTicks: 16, drops: [drop('coins', 1, 8, 20)] },
  { key: 'mudling', name: 'Mudling', combatLevel: 3, hitpoints: 6, attack: 2, defence: 1, maxHit: 1, attackSpeedTicks: 5, aggressive: false, respawnTicks: 18, drops: [drop('coins', 1, 4, 9), drop('minnow', 0.1), gem()], weakness: 'fire' },
  { key: 'thornwolf', name: 'Thornwolf', combatLevel: 12, hitpoints: 16, attack: 12, defence: 9, maxHit: 3, attackSpeedTicks: 4, aggressive: true, respawnTicks: 28, drops: [drop('coins', 1, 9, 25), drop('wolfpelt_hide', 0.4), drop('leather_hide', 0.3), drop('bronze_dagger', 1 / 80)], weakness: 'fire' },
  { key: 'cave_grub', name: 'Cave grub', combatLevel: 21, hitpoints: 28, attack: 20, defence: 18, maxHit: 5, attackSpeedTicks: 5, aggressive: true, respawnTicks: 28, drops: [drop('coins', 1, 20, 45), drop('pike', 0.1), drop('iron_longsword', 1 / 50)], weakness: 'fire', resist: 'earth' },
  { key: 'duskbear', name: 'Duskbear', combatLevel: 32, hitpoints: 48, attack: 30, defence: 27, maxHit: 7, attackSpeedTicks: 5, aggressive: true, respawnTicks: 40, drops: [drop('coins', 1, 48, 103), drop('pike', 0.15), drop('leather_hide', 0.5, 1, 2), drop('wolfpelt_hide', 0.3), drop('blacksteel_battleaxe', 1 / 60)], weakness: 'water' },
  { key: 'stone_warden', name: 'Stone Warden', combatLevel: 38, hitpoints: 90, attack: 34, defence: 32, maxHit: 9, attackSpeedTicks: 5, aggressive: true, respawnTicks: 120, drops: [drop('coins', 1, 150, 300), drop('wardenfire_shield', 1 / 20), drop('fire_orb', 0.25), drop('earth_orb', 0.25), drop('blank_orb', 0.5, 1, 2), drop('sigil_pierce', 1 / 30), drop('sigil_splash', 1 / 40)], weakness: 'water', resist: 'fire', attackStyle: 'magic', range: 5 },
  beast('sheep', 'Sheep', 2, false, [drop('woolweave_thread', 1, 1, 2)]),
  beast('boar', 'Woodland boar', 6, false, [coins(6, 1), drop('leather_hide', 0.8), gem()], 5, { weakness: 'fire' }),
  beast('weavespider', 'Weavespider', 26, true, [coins(26, 2), drop('arcanesilk_thread', 0.7, 1, 2), gem()], 4, { weakness: 'fire', resist: 'earth' }),
  beast('basilisk', 'Basilisk', 33, true, [coins(33), drop('basilisk_hide', 0.6), drop('iron_arrows', 0.2, 3, 7), gem()], 5, { weakness: 'air', resist: 'earth' }),
  beast('rune_moth', 'Rune moth', 38, true, [coins(38, 2), drop('runedvelvet_thread', 0.7, 1, 2), gem()], 4, { weakness: 'air', attackStyle: 'magic', range: 5 }),
  beast('wyvern', 'Wyvern', 45, true, [coins(45), drop('wyvern_hide', 0.6), drop('cobalt_arrows', 0.2, 5, 11)], 5, { weakness: 'water', resist: 'fire', attackStyle: 'ranged', range: 5 }),
  beast('aether_wisp', 'Aether wisp', 48, true, [coins(48, 3), drop('aethercloth_thread', 0.7, 1, 2), gem()], 4, { weakness: 'earth', resist: 'air', attackStyle: 'magic', range: 6 }),
  beast('shadow_stalker', 'Shadow stalker', 53, true, [coins(53, 9), drop('shadowpelt_hide', 0.6), drop('tunny', 0.12)], 4, { weakness: 'fire' }),
  beast('wraith', 'Wraith', 57, true, [coins(57, 7), drop('wraithsilk_thread', 0.7, 1, 2), drop('bonespine_coil', 1 / 400), gem()], 5, { weakness: 'fire', resist: 'water', attackStyle: 'magic', range: 5 }),
  beast('gloomdrake', 'Gloomdrake', 65, true, [coins(65, 36), drop('gloomscale_hide', 0.6), drop('gloomweave_thread', 0.5, 1, 2), drop('tunny', 0.2), drop('blightthorn_vine', 1 / 600)], 5, { weakness: 'air', resist: 'fire', attackStyle: 'ranged', range: 5 }),
  beast('void_beast', 'Void beast', 80, true, [coins(80, 66), drop('voidhide_hide', 0.6), drop('voidweave_thread', 0.5, 1, 2), drop('void_eel', 0.1), drop('voidalloy_arrows', 0.25, 10, 20), drop('riftfang_shard', 1 / 900), drop('stormrune_core', 1 / 2500), drop('sigil_leech', 1 / 400), drop('sigil_swift', 1 / 400), drop('sigil_save', 1 / 400)], 5, { weakness: 'earth', resist: 'water', attackStyle: 'magic', range: 4 }),
  ...sanctumNpcs,
  ...beastNpcs,
  ...palehytheNpcs,
]);
/* the few pieces of jewellery that only a creature gives up (jewels.ts) */
for (const d of JEWEL_DROPS) npcs.find((n) => n.key === d.npc)!.drops!.push({ item: d.item, chance: d.chance, min: 1, max: 1 });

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
  { key: 'pike_pool', name: 'Pike pool', skill: 'fishing', level: 7, xp: 30, product: 'raw_pike', tool: 'rod', depleteChance: 0, respawnTicks: 0 },
  { key: 'tunny_run', name: 'Tunny run', skill: 'fishing', level: 30, xp: 65, product: 'raw_tunny', tool: 'harpoon', depleteChance: 0, respawnTicks: 0 },
  { key: 'void_eel_rift', name: 'Void eel rift', skill: 'fishing', level: 60, xp: 130, product: 'raw_void_eel', tool: 'harpoon', depleteChance: 0, respawnTicks: 0 },
  ...fishNodes,
  ...magicNodes,
  ...herbNodes,
  ...expansionNodes,
  ...palehytheNodes,
];

/** Hands-on gathering at the mid-level resources, levels 12 to 50. One set of figures to tune; see SkillActivity. */
export const HANDS_ON = { chanceMultiplier: 1.25, xpMultiplier: 1.2, extraYieldChance: 0.1 } as const;
export const activities: In<typeof SkillActivity>[] = ['yew_tree', 'ironwood_tree', 'silverbark_tree', 'iron_rock', 'coal_rock', 'cobalt_rock', 'gold_rock', 'pike_pool', 'tunny_run', 'gravecarp_pool', 'sturgeon_run'].map((node) => ({ node, ...HANDS_ON }));

export const recipes: In<typeof Recipe>[] = [
  { key: 'cook_minnow', skill: 'cooking', station: 'range_or_fire', level: 1, xp: 15, inputs: [{ item: 'raw_minnow', qty: 1 }], output: { item: 'minnow', qty: 1 }, failItem: 'burnt_fish', stopFailLevel: 13 },
  { key: 'cook_pike', skill: 'cooking', station: 'range_or_fire', level: 7, xp: 35, inputs: [{ item: 'raw_pike', qty: 1 }], output: { item: 'pike', qty: 1 }, failItem: 'burnt_fish', stopFailLevel: 19 },
  { key: 'cook_tunny', skill: 'cooking', station: 'range_or_fire', level: 30, xp: 70, inputs: [{ item: 'raw_tunny', qty: 1 }], output: { item: 'tunny', qty: 1 }, failItem: 'burnt_fish', stopFailLevel: 45 },
  { key: 'cook_void_eel', skill: 'cooking', station: 'range_or_fire', level: 60, xp: 140, inputs: [{ item: 'raw_void_eel', qty: 1 }], output: { item: 'void_eel', qty: 1 }, failItem: 'burnt_fish', stopFailLevel: 80 },
  ...WOODS.map((w, i) => ({ key: `light_${w.k}`, skill: 'firemaking' as const, station: 'ground' as const, level: TIER_LEVELS[i]!, xp: Math.round(TREE_XP[i]! * 1.2), inputs: [{ item: `${w.k}_logs`, qty: 1 }], output: null, tool: 'tinderbox' as const })),
  ...gearRecipes,
  /* Made only at a workplace a quest has opened (unlocks.ts). */
  { key: 'mill_loaf', skill: 'cooking', station: 'hopper', level: 1, xp: 20, inputs: [{ item: 'potato', qty: 2 }], output: { item: 'millers_loaf', qty: 1 } },
  { key: 'pickle_cabbage', skill: 'cooking', station: 'brine_vat', level: 10, xp: 18, inputs: [{ item: 'cabbage', qty: 1 }], output: { item: 'pickled_cabbage', qty: 1 } },
  { key: 'pickle_potato', skill: 'cooking', station: 'brine_vat', level: 1, xp: 8, inputs: [{ item: 'potato', qty: 1 }], output: { item: 'pickled_potato', qty: 1 } },
  { key: 'tan_studded', skill: 'crafting', station: 'tannery', level: 10, xp: 18, inputs: [{ item: 'leather_hide', qty: 2 }], output: { item: 'studded_hide', qty: 1 } },
  ...WOODS.slice(0, 3).map((w, i) => ({ key: `bench_${w.k}_shafts`, skill: 'fletching' as const, station: 'bench' as const, level: TIER_LEVELS[i]!, xp: Math.round(10 + TIER_LEVELS[i]! * 0.8), inputs: [{ item: `${w.k}_logs`, qty: 1 }], output: { item: `${w.k}_shafts`, qty: 18 }, tool: 'knife' as const })),
  { key: 'spin_linen', skill: 'crafting', station: 'wheel', level: 1, xp: 33, inputs: [{ item: 'linen_thread', qty: 3 }], output: { item: 'linen_cloth', qty: 2 } },
  { key: 'spin_woolweave', skill: 'crafting', station: 'wheel', level: 10, xp: 54, inputs: [{ item: 'woolweave_thread', qty: 3 }], output: { item: 'woolweave_cloth', qty: 2 } },
  { key: 'forge_tallow_lantern', skill: 'smithing', station: 'anvil', tool: 'hammer', level: 3, xp: 14, inputs: [{ item: 'tin_bar', qty: 1 }, { item: 'tallow', qty: 1 }], output: { item: 'tallow_lantern', qty: 1 } },
  { key: 'crush_tin_arrowheads', skill: 'smithing', station: 'basin', level: 1, xp: 6, inputs: [{ item: 'tin_ore', qty: 1 }], output: { item: 'tin_arrowheads', qty: 15 } },
  { key: 'sow_potato_seed', skill: 'farming', station: 'soil_bed', level: 1, xp: 1, inputs: [{ item: 'potato', qty: 6 }], output: { item: 'potato_seed', qty: 1 } },
  { key: 'sow_cabbage_seed', skill: 'farming', station: 'soil_bed', level: 10, xp: 1, inputs: [{ item: 'cabbage', qty: 6 }], output: { item: 'cabbage_seed', qty: 1 } },
  { key: 'planer_ironwood_shafts', skill: 'fletching', station: 'planer', level: 29, xp: 34, inputs: [{ item: 'ironwood_logs', qty: 1 }], output: { item: 'ironwood_shafts', qty: 18 }, tool: 'knife' },
  { key: 'planer_silverbark_shafts', skill: 'fletching', station: 'planer', level: 39, xp: 42, inputs: [{ item: 'silverbark_logs', qty: 1 }], output: { item: 'silverbark_shafts', qty: 18 }, tool: 'knife' },
  { key: 'planer_ghostwood_shafts', skill: 'fletching', station: 'planer', level: 49, xp: 50, inputs: [{ item: 'ghostwood_logs', qty: 1 }], output: { item: 'ghostwood_shafts', qty: 18 }, tool: 'knife' },
  { key: 'kiln_orbs', skill: 'firemaking', station: 'kiln', level: 20, xp: 40, inputs: [{ item: 'rough_gem', qty: 1 }, { item: 'coal', qty: 2 }], output: { item: 'blank_orb', qty: 2 } },
  { key: 'smoke_minnow', skill: 'cooking', station: 'smokehouse', level: 1, xp: 30, inputs: [{ item: 'raw_minnow', qty: 1 }], output: { item: 'minnow', qty: 1 } },
  { key: 'smoke_pike', skill: 'cooking', station: 'smokehouse', level: 20, xp: 70, inputs: [{ item: 'raw_pike', qty: 1 }], output: { item: 'pike', qty: 1 } },
  { key: 'melt_tin_dagger', skill: 'smithing', station: 'basin_recycle', level: 1, xp: 1, inputs: [{ item: 'tin_dagger', qty: 2 }], output: { item: 'tin_bar', qty: 1 } },
  { key: 'melt_tin_shortsword', skill: 'smithing', station: 'basin_recycle', level: 1, xp: 1, inputs: [{ item: 'tin_shortsword', qty: 2 }], output: { item: 'tin_bar', qty: 1 } },
  { key: 'melt_bronze_dagger', skill: 'smithing', station: 'basin_recycle', level: 10, xp: 1, inputs: [{ item: 'bronze_dagger', qty: 2 }], output: { item: 'bronze_bar', qty: 1 } },
  { key: 'melt_bronze_shortsword', skill: 'smithing', station: 'basin_recycle', level: 10, xp: 1, inputs: [{ item: 'bronze_shortsword', qty: 2 }], output: { item: 'bronze_bar', qty: 1 } },
  { key: 'melt_iron_dagger', skill: 'smithing', station: 'basin_recycle', level: 20, xp: 1, inputs: [{ item: 'iron_dagger', qty: 2 }], output: { item: 'iron_bar', qty: 1 } },
  { key: 'melt_iron_shortsword', skill: 'smithing', station: 'basin_recycle', level: 20, xp: 1, inputs: [{ item: 'iron_shortsword', qty: 2 }], output: { item: 'iron_bar', qty: 1 } },
  { key: 'burn_charcoal', skill: 'firemaking', station: 'charcoal_kiln', level: 22, xp: 45, inputs: [{ item: 'oak_logs', qty: 4 }], output: { item: 'coal', qty: 1 } },
  { key: 'grind_iron_arrowheads', skill: 'smithing', station: 'grinder', level: 20, xp: 26, inputs: [{ item: 'iron_ore', qty: 2 }], output: { item: 'iron_arrowheads', qty: 15 } },
  { key: 'sow_sweetcorn_seed', skill: 'farming', station: 'compost', level: 20, xp: 1, inputs: [{ item: 'sweetcorn', qty: 7 }], output: { item: 'sweetcorn_seed', qty: 1 } },
  { key: 'sow_pumpkin_seed', skill: 'farming', station: 'compost', level: 35, xp: 1, inputs: [{ item: 'pumpkin', qty: 4 }], output: { item: 'pumpkin_seed', qty: 1 } },
  { key: 'sow_moonberry_seed', skill: 'farming', station: 'compost', level: 50, xp: 1, inputs: [{ item: 'moonberry', qty: 5 }], output: { item: 'moonberry_seed', qty: 1 } },
  { key: 'smelt_bellows_blacksteel', skill: 'smithing', station: 'bellows', level: 30, xp: 68, inputs: [{ item: 'iron_ore', qty: 2 }, { item: 'coal', qty: 4 }], output: { item: 'blacksteel_bar', qty: 2 }, tool: 'tongs' },
  ...fishingRecipes,
  ...magicRecipes,
  ...brewRecipes, ...taleRecipes,
  ...sanctumRecipes,
  ...beastRecipes,
  ...wardenRecipes,
  ...pestleRecipes,
  ...expansionRecipes, ...expansionSowing, ...palehytheRecipes,
  ...wareRecipes,
  ...jewelRecipes,
];

/** Crops for the Farming skill: sow the seed in a patch, wait, harvest. Times are real minutes — farming is the slow skill. */
export const crops: In<typeof Crop>[] = [
  { key: 'potato', name: 'Potato', seed: 'potato_seed', produce: 'potato', level: 1, growMs: 10 * 60_000, xp: 18, minYield: 3, maxYield: 6 },
  { key: 'cabbage', name: 'Cabbage', seed: 'cabbage_seed', produce: 'cabbage', level: 10, growMs: 20 * 60_000, xp: 32, minYield: 3, maxYield: 6 },
  { key: 'sweetcorn', name: 'Sweetcorn', seed: 'sweetcorn_seed', produce: 'sweetcorn', level: 20, growMs: 35 * 60_000, xp: 55, minYield: 4, maxYield: 7 },
  { key: 'pumpkin', name: 'Pumpkin', seed: 'pumpkin_seed', produce: 'pumpkin', level: 35, growMs: 60 * 60_000, xp: 95, minYield: 2, maxYield: 4 },
  { key: 'moonberry', name: 'Moonberry', seed: 'moonberry_seed', produce: 'moonberry', level: 50, growMs: 90 * 60_000, xp: 150, minYield: 3, maxYield: 5 },
  ...expansionCrops,
];

/**
 * The story quest, judged by the server. Written against the real game: ash logs, tin,
 * minnows and pike, thornwolf pelts, and the Stone Warden who holds Hollowmere's ember.
 */
export const quests: In<typeof Quest>[] = [
  { key: 'hollowmere_story', name: 'The Cold Hearth', steps: [
    { chapter: 'Prologue: A Cold Welcome', text: 'Talk to Wren the Guide', check: { kind: 'talk', npc: 'wren' }, lines: ['Wren: There you are! The carter said a traveller was coming. Welcome to Hollowmere.', 'Wren: The Ember Hearths are failing across Wyrdmere. Ours went cold a month ago, and the wild things grow bolder every night.', 'Wren: If you mean to help, first learn to look after yourself. Take the tin axe and pickaxe from your pack and chop some ash logs from the trees round the village.'] },
    { text: 'Chop 3 ash logs', check: { kind: 'stat', stat: 'gather_ash_tree', gte: 3 } },
    { text: 'Light a fire', check: { kind: 'stat', stat: 'fires', gte: 1 } },
    { text: 'Catch 2 minnows', check: { kind: 'stat', stat: 'gather_minnow_shoal', gte: 2 } },
    { text: 'Cook a minnow', check: { kind: 'stat', stat: 'cook_minnow', gte: 1 } },
    { text: 'Ask Brannoc the Smith about mining', check: { kind: 'talk', npc: 'smith' }, lines: ['Brannoc: Wren sent you? Good. A smith needs a miner, and a miner needs ore.', 'Brannoc: Take this hammer for the anvil. Mine tin at the rocks, smelt it in my furnace, and forge yourself a dagger.'], reward: { items: [['hammer', 1]] } },
    { text: 'Mine 2 tin ore', check: { kind: 'stat', stat: 'gather_tin_rock', gte: 2 } },
    { text: 'Smelt a tin bar', check: { kind: 'stat', stat: 'smelt_tin_bar', gte: 1 } },
    { text: 'Forge a tin dagger', check: { kind: 'stat', stat: 'make_forge_tin_dagger', gte: 1 } },
    { text: 'Report back to Wren', check: { kind: 'talk', npc: 'wren' }, lines: ['Wren: Look at you! You can feed yourself, arm yourself and hold your own out there.', 'Wren: Check the task board in your Journal for work that pays. And Elder Mabry has asked to see you — his house is in the south-east of the village.'], reward: { coins: 100, favour: 1 } },
    { chapter: "Chapter 1: Mabry's Supper", text: 'Speak to Elder Mabry', check: { kind: 'talk', npc: 'elder' }, lines: ["Mabry: So you're the traveller Wren keeps talking about. Sit, sit.", "Mabry: Since the hearth went cold nobody has the heart to cook properly. Bring an old man 3 cooked pike, and we'll talk about the real trouble.", 'Mabry: Pike live in the deeper pools. You will need Fishing and Cooking 7 and a rod from the trader. Practise on minnows first.'] },
    { text: 'Bring Elder Mabry 3 cooked pike', check: { kind: 'deliver', npc: 'elder', items: [{ item: 'pike', qty: 3 }] }, lines: ['Mabry: Pike! And cooked properly, too. You have a friend for life, traveller.'], reward: { coins: 150, xp: 200, skill: 'cooking' } },
    { chapter: 'Chapter 2: The Cold Hearth', text: 'Ask Elder Mabry about the hearth', check: { kind: 'talk', npc: 'elder' }, lines: ['Mabry: Now, the real trouble.', "Mabry: Our hearth went dark the night the Stone Warden woke in Warden's Hollow. It tore the ember from our hearth and carries it in its chest.", "Mabry: The keeper's book by the hearth had every keeper's name in it. That same night the last one faded off the page, and I cannot call her to mind. I knew her forty years.", "Mabry: Mind this too. Warden's Hollow lies in the Deepwild, past the warning signs. Other folk can attack you out there, and if you fall, your whole pack is lost.", 'Mabry: The Reeve in the nearest town is mustering help, and the Captain in the city hunts the Warden. Earn the Reeve\'s trust first: thornwolves stalk the roads, and their pelts prove you can handle yourself.'] },
    { text: 'Collect 4 thornwolf pelts', check: { kind: 'have', item: 'wolfpelt_hide', qty: 4 } },
    { text: 'Bring the pelts to a Reeve', check: { kind: 'deliver', npc: 'reeve', items: [{ item: 'wolfpelt_hide', qty: 4 }] }, lines: ['The Reeve turns a pelt over in his hands. "Four thornwolves. You will do."', '"The Captain commands the guard in the city. She has been hunting the Warden for weeks. Tell her I sent you — and take this for the road."'], reward: { coins: 250, favour: 2 } },
    { chapter: 'Chapter 3: The Sunken Warden', text: 'Meet a Captain in the city', check: { kind: 'talk', npc: 'captain' }, lines: ['"The Reeve sent you? Good. I need fighters, not farmers."', '"The Stone Warden squats in Warden\'s Hollow with Hollowmere\'s ember burning in its chest."', '"It hits hard. Train up, carry cooked food, wear the best armour you can make. Then take that ember back."', '"And hear me. The Hollow is in the Deepwild. Anyone up there can put a blade in your back, and what you carry is theirs. Bank what you cannot spare."'] },
    { text: 'Defeat the Stone Warden', check: { kind: 'stat', stat: 'kill_stone_warden', gte: 1 } },
    { text: 'Return to Elder Mabry', check: { kind: 'talk', npc: 'elder' }, lines: ['Mabry: The ember! You brought it home.', 'Mabry: The hearth burns again tonight, and Hollowmere is warm because of you. Whatever Wyrdmere asks of you next, this village is behind you.', "Mabry: I went to write tonight in the keeper's book. There are more gaps in it than there were. If you hear of other fires going cold, ask whose names went out with them."], reward: { coins: 1000, favour: 5, items: [['wardenfire_blade', 1]] } },
  ] },
];

/** Task-board templates: the server rolls a count and watches the matching lifetime counter. */
export const taskTemplates: In<typeof TaskTemplate>[] = [
  { key: 't_mudlings', stat: 'kill_mudling', text: 'Defeat {n} mudlings', min: 5, max: 12, skill: 'attack', coinsPer: 6, xpPer: 4, favour: 1 },
  { key: 't_thornwolves', stat: 'kill_thornwolf', text: 'Defeat {n} thornwolves', min: 4, max: 10, skill: 'attack', coinsPer: 12, xpPer: 6, favour: 1 },
  { key: 't_grubs', stat: 'kill_cave_grub', text: 'Defeat {n} cave grubs', min: 4, max: 8, skill: 'attack', coinsPer: 16, xpPer: 8, favour: 1 },
  { key: 't_ash', stat: 'gather_ash_tree', text: 'Chop {n} ash logs', min: 8, max: 20, skill: 'woodcutting', coinsPer: 3, xpPer: 3, favour: 1 },
  { key: 't_oak', stat: 'gather_oak_tree', text: 'Chop {n} oak logs', min: 8, max: 18, skill: 'woodcutting', coinsPer: 4, xpPer: 4, favour: 1 },
  { key: 't_tin', stat: 'gather_tin_rock', text: 'Mine {n} tin ore', min: 8, max: 18, skill: 'mining', coinsPer: 3, xpPer: 3, favour: 1 },
  { key: 't_iron', stat: 'gather_iron_rock', text: 'Mine {n} iron ore', min: 6, max: 14, skill: 'mining', coinsPer: 6, xpPer: 5, favour: 1 },
  { key: 't_minnows', stat: 'gather_minnow_shoal', text: 'Catch {n} minnows', min: 8, max: 18, skill: 'fishing', coinsPer: 3, xpPer: 3, favour: 1 },
  { key: 't_pike', stat: 'gather_pike_pool', text: 'Catch {n} pike', min: 6, max: 12, skill: 'fishing', coinsPer: 6, xpPer: 5, favour: 1 },
  { key: 't_cookpike', stat: 'cook_pike', text: 'Cook {n} pike', min: 4, max: 10, skill: 'cooking', coinsPer: 8, xpPer: 6, favour: 1 },
  { key: 't_smelt_tin', stat: 'smelt_tin_bar', text: 'Smelt {n} tin bars', min: 5, max: 12, skill: 'smithing', coinsPer: 5, xpPer: 5, favour: 1 },
  { key: 't_smelt_bronze', stat: 'smelt_bronze_bar', text: 'Smelt {n} bronze bars', min: 5, max: 12, skill: 'smithing', coinsPer: 6, xpPer: 6, favour: 1 },
  { key: 't_fires', stat: 'fires', text: 'Light {n} fires', min: 3, max: 8, skill: 'firemaking', coinsPer: 5, xpPer: 5, favour: 1 },
];

export const shops: In<typeof Shop>[] = [
  { key: 'general_store', name: 'General store', buyRate: BALANCE.storeBuyRate, stock: [
    { item: 'tinderbox', price: 5 }, { item: 'tallow_lantern', price: 60 }, { item: 'small_net', price: 10 }, { item: 'fishing_rod', price: 40 }, { item: 'hammer', price: 15 },
    { item: 'fletching_knife', price: 15 }, { item: 'needle', price: 12 }, { item: 'tallow', price: 8 }, { item: 'tin_axe', price: 30 }, { item: 'tin_pickaxe', price: 30 }, { item: 'tin_harpoon', price: 40 },
    { item: 'chisel', price: 12 }, { item: 'neck_mould', price: 15 }, { item: 'ring_mould', price: 15 }, { item: 'worn_wayfarer_cloak', price: 40 }, { item: 'tongs', price: 15 }, { item: 'sickle', price: 15 }, { item: 'minnow', price: 8 }, { item: 'pike', price: 28 },
    { item: 'tin_shortsword', price: 60 }, { item: 'tin_dagger', price: 40 }, { item: 'ash_shortbow', price: 60 }, { item: 'ash_staff', price: 60 },
    { item: 'tin_arrows', price: 3 }, { item: 'tin_bolts', price: 4 },
    { item: 'potato_seed', price: 10 }, { item: 'cabbage_seed', price: 18 }, { item: 'sweetcorn_seed', price: 30 }, { item: 'pumpkin_seed', price: 55 }, { item: 'moonberry_seed', price: 110 },
    { item: 'glass_vial', price: 4 },
    { item: 'tin_open_helm', price: 40 }, { item: 'tin_buckler', price: 50 }, { item: 'tin_chainbody', price: 90 },
    ...expansionStock,
  ] },
  { key: 'arcane_emporium', name: 'Arcane emporium', buyRate: 0.5, stock: [
    { item: 'blank_orb', price: 220 }, { item: 'fire_orb', price: 900 }, { item: 'water_orb', price: 900 }, { item: 'air_orb', price: 900 }, { item: 'earth_orb', price: 900 },
  ] },
];

/**
 * Achievements the server judges and rewards. Stats are lifetime counters the server keeps
 * (kills, logs, fires, gems, visits, cities, cook_pike, kill_stone_warden); every unlock also pays 2 Favour.
 * Client-only feats (pets, the collection log, the task board, the story) stay local for now.
 */
export const achievements: In<typeof Achievement>[] = [
  { key: 'first_log', name: "A woodsman's start", desc: 'Chop your first log', coins: 20, check: { kind: 'stat', stat: 'logs', gte: 1 } },
  { key: 'first_kill', name: 'First blood', desc: 'Defeat a monster', coins: 25, check: { kind: 'stat', stat: 'kills', gte: 1 } },
  { key: 'fire10', name: 'Kindling', desc: 'Light 10 fires', coins: 60, check: { kind: 'stat', stat: 'fires', gte: 10 } },
  { key: 'fire100', name: 'Bonfire keeper', desc: 'Light 100 fires', coins: 400, check: { kind: 'stat', stat: 'fires', gte: 100 } },
  { key: 'lv10', name: 'Apprentice', desc: 'Reach level 10 in any skill', coins: 100, check: { kind: 'skill', gte: 10 } },
  { key: 'lv20', name: 'Journeyman', desc: 'Reach level 20 in any skill', coins: 300, check: { kind: 'skill', gte: 20 } },
  { key: 'lv30', name: 'Expert', desc: 'Reach level 30 in any skill', coins: 800, check: { kind: 'skill', gte: 30 } },
  { key: 'lv50', name: 'Grandmaster', desc: 'Reach level 50 in any skill', coins: 3000, check: { kind: 'skill', gte: 50 } },
  { key: 'tot100', name: 'Well rounded', desc: 'Reach total level 100', coins: 400, check: { kind: 'totalLevel', gte: 100 } },
  { key: 'tot250', name: 'Pillar of the realm', desc: 'Reach total level 250', coins: 1500, check: { kind: 'totalLevel', gte: 250 } },
  { key: 'tot500', name: 'Master of Wyrdmere', desc: 'Reach total level 500', coins: 10000, check: { kind: 'totalLevel', gte: 500 } },
  { key: 'cmb20', name: 'Brawler', desc: 'Reach combat level 20', coins: 200, check: { kind: 'combatLevel', gte: 20 } },
  { key: 'cmb35', name: 'Champion', desc: 'Reach combat level 35', coins: 800, check: { kind: 'combatLevel', gte: 35 } },
  { key: 'kill100', name: 'Monster hunter', desc: 'Defeat 100 monsters', coins: 500, check: { kind: 'stat', stat: 'kills', gte: 100 } },
  { key: 'kill1000', name: 'Scourge of the wilds', desc: 'Defeat 1,000 monsters', coins: 4000, check: { kind: 'stat', stat: 'kills', gte: 1000 } },
  { key: 'visit5', name: 'Wayfarer', desc: 'Discover 5 settlements', coins: 200, check: { kind: 'stat', stat: 'visits', gte: 5 } },
  { key: 'visit18', name: 'Cartographer', desc: 'Discover all 18 settlements', coins: 2000, check: { kind: 'stat', stat: 'visits', gte: 18 } },
  { key: 'cities', name: 'City lights', desc: 'Visit all 3 cities', coins: 600, check: { kind: 'stat', stat: 'cities', gte: 3 } },
  { key: 'rich', name: 'Well off', desc: 'Own 10,000 coins', coins: 0, check: { kind: 'coins', gte: 10000 } },
  { key: 'gem10', name: 'Glimmer', desc: 'Find 10 rough gems', coins: 300, check: { kind: 'stat', stat: 'gems', gte: 10 } },
  { key: 'pike50', name: 'Pike master', desc: 'Cook 50 pike', coins: 500, check: { kind: 'stat', stat: 'cook_pike', gte: 50 } },
  { key: 'warden', name: 'Ember bearer', desc: 'Defeat the Stone Warden', coins: 1000, check: { kind: 'stat', stat: 'kill_stone_warden', gte: 1 } },
];
