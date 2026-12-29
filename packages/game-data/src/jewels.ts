/**
 * Jewellery: necklaces (one worn) and rings (two worn, never two of the same). Kept apart from data.ts, which spreads
 * these in. No new skill, map node or database table.
 *
 * The rules that keep it from breaking the game:
 *  - the three best pieces together add about a tenth to the best figures already in the game
 *  - special effects work against beasts or out of player fights only, and never add up with themselves
 *  - skill rings and necklaces use the work clothes' perks, so the same caps hold (PERK_CAPS)
 */
import type { z } from 'zod';
import type { Item, Recipe, SkillId } from './schema.js';
import { JEWEL_USES, usesText } from './uses.js';
import { gearItems } from './gear.js';
import { magicItems } from './magic.js';
import { wardenItems } from './wardenry.js';
import { expansionItems } from './expansion.js';
import { wareItems, type PerkKind } from './wares.js';

type In<T extends z.ZodTypeAny> = z.input<T>;
type Inputs = [string, number][];
type Slot = 'neck' | 'ring' | 'back';
type Stats = Partial<Record<'accuracy' | 'strength' | 'rangedAccuracy' | 'rangedStrength' | 'magicAccuracy' | 'magicDamage' | 'defence' | 'magicDefence', number>>;
/** [skill, level] pairs needed to wear it. */
type Wear = [SkillId, number][];
/** How it is come by: made (skill, level, what goes in, a saga first) or left by a creature (which, how often). */
export type JewelSource =
  | { kind: 'make'; skill: 'smithing' | 'crafting' | 'fletching'; level: number; from: Inputs; saga?: string; mould?: 'neck_mould' | 'ring_mould' }
  | { kind: 'drop'; npc: string; chance: number }
  | { kind: 'start'; price: number };
export type JewelShape = 'band' | 'signet' | 'stone' | 'twist' | 'claw' | 'cord' | 'chain' | 'torc' | 'locket' | 'beads' | 'coin' | 'bell' | 'cloak' | 'quiver' | 'drop' | 'wheel' | 'gorget' | 'blacktorc' | 'crystal' | 'seal' | 'lantern' | 'collar' | 'hearth' | 'thorn' | 'square' | 'wild' | 'fury' | 'fang' | 'teeth' | 'noose' | 'nails' | 'headstone' | 'bone' | 'foot' | 'eye' | 'drake' | 'candle' | 'moth' | 'choir' | 'spade' | 'choker' | 'knots' | 'pouch' | 'lodestone' | 'spine' | 'splinter' | 'herbbag' | 'tag' | 'quill' | 'anvil' | 'thimble' | 'eyering' | 'thumb' | 'cabochon';
export interface Jewel {
  key: string; name: string; slot: Slot; /** From John's picture; the rest were added after it. */ john?: boolean; group: 'melee' | 'ranged' | 'magic' | 'guard' | 'skill';
  wear: Wear; renown?: number; stats: Stats; effect?: string; perk?: { kind: PerkKind; skill: SkillId; amount: number };
  source: JewelSource; note: string; art: [JewelShape, number, number];
}

const items: In<typeof Item>[] = [];
const recipes: In<typeof Recipe>[] = [];
const list: Jewel[] = [];
let johns = false;
const drops: { npc: string; item: string; chance: number }[] = [];

const VALUE: Record<string, number> = {
  rough_gem: 75,
  ...Object.fromEntries([...gearItems, ...magicItems, ...wardenItems, ...expansionItems, ...wareItems].map((i) => [i.key, i.value])),
};

/* metal colours, then stones */
const BONE = 0xc4b794, TIN = 0x7e858c, BRONZE = 0x8a5a30, IRON = 0x5f6468, BLACK = 0x2e3034, COBALT = 0x2c4d7d, GOLD = 0x9c7a24, GLOOM = 0x46355f, VOID = 0x23252e, GRAVE = 0x55605c, HIDE = 0x4a3020;
const BLOOD = 0x8a1c14, PEARL = 0x9aa8a8, EMBER = 0xe0702a, ASTRAL = 0x7a8ae0, MOSS = 0x4a6a3a, PALE = 0x8fd0c0;

const make = (skill: 'smithing' | 'crafting', level: number, from: Inputs, saga?: string): JewelSource => ({ kind: 'make', skill, level, from, ...(saga ? { saga } : {}) });
const smith = (level: number, from: Inputs, saga?: string) => make('smithing', level, from, saga);
const craft = (level: number, from: Inputs, saga?: string) => make('crafting', level, from, saga);
const left = (npc: string, chance: number): JewelSource => ({ kind: 'drop', npc, chance });

function add(slot: Slot, group: Jewel['group'], key: string, name: string, wear: Wear, stats: Stats, source: JewelSource, art: Jewel['art'], note: string, more: { renown?: number; effect?: string; perk?: Jewel['perk']; value?: number } = {}) {
  let value = more.value ?? 0;
  if (source.kind === 'make') {
    const { skill, level, from, saga, mould } = source;
    value = Math.max(2, Math.floor(from.reduce((a, [k, n]) => a + (VALUE[k] ?? 0) * n, 0) * 1.05));
    const count = from.reduce((a, [, n]) => a + n, 0);
    const verb = mould ? 'cast' : skill === 'smithing' ? 'forge' : skill === 'fletching' ? 'fletch' : 'craft';
    recipes.push({ key: `${verb}_${key}`, skill, station: mould ? 'furnace' : skill === 'smithing' ? 'anvil' : 'pack', level, xp: Math.round(Math.min(count, 12) * (10 + level * 0.8)), inputs: from.map(([item, qty]) => ({ item, qty })), output: { item: key, qty: 1 }, tool: mould ?? (skill === 'smithing' ? 'hammer' : skill === 'fletching' ? 'knife' : slot === 'back' ? 'needle' : 'chisel'), ...(saga ? { deed: saga } : {}) });
  } else if (source.kind === 'drop') drops.push({ npc: source.npc, item: key, chance: source.chance });
  else value = source.price;
  VALUE[key] = value;
  const top = Math.max(...wear.map(([, l]) => l));
  items.push({
    key, name, value, note,
    // Back items are worn on the body: a quiver takes the hide family's quiver, a cloak the cloth cape, in its own colours.
    look: { family: slot !== 'back' ? 'misc' : art[0] === 'quiver' ? 'hide' : 'fabric', material: key, tier: Math.min(8, 1 + Math.floor(top / 13)), piece: slot },
    ...(more.effect ? { effect: more.effect } : {}), ...(more.perk ? { perk: more.perk } : {}),
    equip: { slot, requires: wear.map(([skill, level]) => ({ skill, level })), ...(group === 'ranged' ? { style: 'ranged' as const } : group === 'magic' ? { style: 'magic' as const } : {}), ...(more.renown ? { renown: more.renown } : {}), ...stats },
  });
  list.push({ key, name, slot, ...(johns ? { john: true } : {}), group, wear, stats, source, note, art, ...(more.renown ? { renown: more.renown } : {}), ...(more.effect ? { effect: more.effect } : {}), ...(more.perk ? { perk: more.perk } : {}) });
}
const perk = (kind: PerkKind, skill: SkillId, amount: number) => ({ perk: { kind, skill, amount } });
const skillRing = (key: string, name: string, skill: SkillId, level: number, kind: PerkKind, amount: number, source: JewelSource, art: Jewel['art'], note: string) =>
  add('ring', 'skill', key, name, [[skill, level]], {}, source, art, note, perk(kind, skill, amount));
const skillNeck = (key: string, name: string, skill: SkillId, level: number, kind: PerkKind, amount: number, source: JewelSource, art: Jewel['art'], note: string) =>
  add('neck', 'skill', key, name, [[skill, level]], {}, source, art, note, perk(kind, skill, amount));

/* ================================ John's picture: names, levels and Renown as drawn, figures scaled ================================ */
johns = true;
/** The same figure for all three ways of fighting: his "all accuracy" and "power". */
const all = (acc: number, power = 0, def = 0): Stats => ({
  ...(acc ? { accuracy: acc, rangedAccuracy: acc, magicAccuracy: acc } : {}),
  ...(power ? { strength: power, rangedStrength: power, magicDamage: power } : {}),
  ...(def ? { defence: def } : {}),
});
const cast = (mould: 'neck_mould' | 'ring_mould', level: number, from: Inputs): JewelSource => ({ kind: 'make', skill: 'crafting', level, from, mould });
const neck = (level: number, from: Inputs) => cast('neck_mould', level, from);
const band = (level: number, from: Inputs) => cast('ring_mould', level, from);
const worn: Wear = [['defence', 1]];

add('neck', 'guard', 'tin_cord_pendulum', 'Tin Cord Pendulum', worn, all(0.5, 0, 0.5), neck(5, [['tin_bar', 1]]), ['drop', HIDE, 0xb0b8c0], 'A dull weight on a string. The first errands go easier in it.', { effect: 'starter_deed' });
add('neck', 'melee', 'bronze_wayfarer_amulet', 'Bronze Wayfarer Amulet', worn, { ...all(0.8), strength: 0.5, rangedStrength: 0.5 }, neck(12, [['bronze_bar', 2]]), ['wheel', 0xa86a34, HIDE], 'For long roads. You tire a little slower.', { effect: 'wayfarer_stride' });
add('neck', 'guard', 'iron_wardens_gorget', "Iron Warden's Gorget", worn, all(1.2, 0, 2), neck(25, [['iron_bar', 3]]), ['gorget', 0x565c62, BLACK], 'Stamped with a warrant seal. Your contracts feel it.', { effect: 'wardens_edge' });
add('neck', 'melee', 'black_steel_torc', 'Black Steel Torc', worn, { ...all(1.8), strength: 1.2 }, neck(40, [['blacksteel_bar', 3]]), ['blacktorc', 0x44474e, BLOOD], 'Barbed on the inside of every blow you land.', { effect: 'bleed' });
add('neck', 'magic', 'cobalt_leyline_pendant', 'Cobalt Leyline Pendant', worn, { ...all(2.4), magicDamage: 1.6 }, neck(55, [['cobalt_bar', 3], ['drowned_pearl', 1]]), ['crystal', COBALT, 0x4aa0f0], 'It hums over old lines in the ground.', { effect: 'shard_save', renown: 25 });
add('neck', 'skill', 'goldplate_merchants_seal', "Gold-Plate Merchant's Seal", worn, all(2), neck(65, [['goldplate_bar', 3], ['rough_gem', 2]]), ['seal', 0xc49a2c, HIDE], 'The Exchange knows the mark, and so do the old roads.', { effect: 'merchant', renown: 50 });
add('neck', 'melee', 'gloomstone_lantern_torc', 'Gloomstone Lantern-Torc', worn, all(3, 2), neck(78, [['gloomstone_bar', 3], ['ember_garnet', 1]]), ['lantern', GLOOM, 0xb050f0], 'A coal set in the clasp. It lights your own feet, wherever you are.', { effect: 'lantern_light', renown: 75 });
add('neck', 'melee', 'voidalloy_sovereign_collar', 'Voidalloy Sovereign Collar', worn, all(4, 2.8), neck(90, [['voidalloy_bar', 4], ['gravesteel_ingot', 2], ['gilded_thread', 1]]), ['collar', 0x32294a, 0x66409a], 'The great ones flinch.', { effect: 'slam_delay', renown: 150 });

add('ring', 'skill', 'copper_coin_band', 'Copper Coin-Band', worn, {}, band(1, [['copper_ore', 2]]), ['band', 0xa85a30, 0xd8a060], 'Money finds money, a little.', { effect: 'coin_gleaner' });
add('ring', 'skill', 'iron_reclaim_band', 'Iron Reclaim Band', worn, {}, band(22, [['iron_bar', 1]]), ['band', IRON, 0x8a8278], 'What you loose comes back a little more often.', { effect: 'reclaim_10' });
add('ring', 'guard', 'hearth_warmth_signet', 'Hearth-Warmth Signet', worn, all(0, 0, 1), band(35, [['blacksteel_bar', 1], ['tallow', 4]]), ['hearth', BRONZE, EMBER], 'By a fire it is warm all the way to the bone.', { effect: 'hearth_warmth', renown: 15 });
add('ring', 'melee', 'cobalt_thornback_ring', 'Cobalt Thornback Ring', worn, all(0.8), band(50, [['cobalt_bar', 2], ['flint', 6]]), ['thorn', COBALT, 0x6aa0e0], 'Bites back a hundred times, then crumbles.', { effect: 'thornback' });
add('ring', 'guard', 'goldplate_waystone_ring', 'Gold-Plate Waystone Ring', worn, all(0, 0, 2), band(60, [['goldplate_bar', 2], ['astral_shard', 8]]), ['square', GOLD, 0xf0d060], 'Five times a day, any town is a step away.', { effect: 'waystone', renown: 60 });
add('ring', 'melee', 'wardens_bounty_ring', "Warden's Bounty Ring", [['wardenry', 70]], { ...all(1.6), strength: 1.2 }, band(70, [['goldplate_bar', 1], ['wardens_seal', 2]]), ['cabochon', 0x8a9096, 0x2a9a9a], 'The Masters pay its wearer better.', { perk: { kind: 'marks', skill: 'wardenry', amount: 15 }, renown: 100 });
add('ring', 'skill', 'wild_tamer_ring', 'Ring of the Wild Tamer', [['taming', 55]], all(0, 0, 2), band(55, [['cobalt_bar', 1], ['snare_cord', 3]]), ['wild', IRON, 0x3a9a4a], 'Beasts trust the hand that wears it.', { perk: { kind: 'tame', skill: 'taming', amount: 12 }, effect: 'wild_rider', renown: 40 });
add('ring', 'guard', 'solari_signet', 'Solari Signet', [['defence', 75]], all(2.4), band(75, [['goldplate_bar', 1], ['ember_shard', 20]]), ['signet', GOLD, EMBER], 'The Sun zealots take you for one of theirs.', { effect: 'sun_guise' });
add('ring', 'guard', 'umbral_signet', 'Umbral Signet', [['defence', 75]], all(2.4), band(75, [['goldplate_bar', 1], ['astral_shard', 15]]), ['signet', VOID, 0x8a5ac0], 'The Shadow zealots take you for one of theirs.', { effect: 'shadow_guise' });
add('ring', 'guard', 'tempest_signet', 'Tempest Signet', [['defence', 75]], all(2.4), band(75, [['goldplate_bar', 1], ['gale_shard', 20]]), ['signet', 0x8a9096, 0x6ac0d0], 'The Storm zealots take you for one of theirs.', { effect: 'storm_guise' });
add('ring', 'melee', 'ring_of_reckless_fury', 'Ring of Reckless Fury', worn, all(0, 3.6, -8), band(82, [['gloomstone_bar', 2], ['ember_garnet', 2], ['gilded_thread', 1]]), ['fury', VOID, 0xd01c14], 'Hit harder. Be hit harder.', { effect: 'fury', renown: 120 });

add('back', 'guard', 'worn_wayfarer_cloak', 'Worn Wayfarer Cloak', worn, { accuracy: 0.2, rangedAccuracy: 0.2, magicAccuracy: 0.2, defence: 1 }, { kind: 'start', price: 20 }, ['cloak', 0x5a4a3a, 0x2a2018], 'Somebody walked a long way in it before you.');
add('back', 'ranged', 'gale_quiver', 'Kestrelgate Gale Quiver', [['ranged', 40]], { rangedAccuracy: 0.6, defence: 1.6 }, { kind: 'make', skill: 'fletching', level: 55, from: [['basilisk_hide', 3], ['waxed_cord', 4]] }, ['quiver', 0x2c4d7d, 0xc4b794], 'Cut for the wind off the walls.', { effect: 'reclaim_15' });
add('back', 'magic', 'cinderlea_bolt_pack', 'Cinderlea Bolt-Pack', worn, { defence: 1.5 }, { kind: 'make', skill: 'smithing', level: 70, from: [['gloomstone_bar', 2], ['padded_lining', 2]] }, ['quiver', 0x3c3a40, 0xd86a1c], 'Keeps your vials warm, and they last the longer.', { effect: 'long_vial' });
add('back', 'guard', 'faction_sanctum_cloak', 'Faction Sanctum Cloak', [['defence', 75]], all(1.6, 0, 3), { kind: 'make', skill: 'crafting', level: 75, from: [['gloomweave_cloth', 3], ['ember_shard', 20], ['gale_shard', 20], ['astral_shard', 10]] }, ['cloak', 0x5a1c14, 0xb0903a], 'Three colours, turned as needed. No zealot starts on you.', { effect: 'all_guise' });
add('back', 'ranged', 'aether_woven_quiver', 'Aether-Woven Quiver', [['ranged', 75]], { rangedAccuracy: 0.8, defence: 2 }, { kind: 'make', skill: 'fletching', level: 90, from: [['voidhide_hide', 3], ['gilded_thread', 2], ['astral_shard', 30]] }, ['quiver', 0x23252e, 0x7a8ae0], 'Arrows and shards both go further from it.', { effect: 'aether_quiver' });
johns = false;

/* ================================ necklaces: melee ================================ */
add('neck', 'melee', 'flint_fang_cord', 'Flint fang cord', [['attack', 5]], { accuracy: 0.4, strength: 0.2 },
  craft(8, [['flint', 2], ['waxed_cord', 1]]), ['fang', HIDE, 0x9a958c], 'A shard on a string. Every fighter starts with something.');
add('neck', 'melee', 'butchers_tooth_chain', "Butcher's tooth chain", [['attack', 40]], { accuracy: 0.9, strength: 0.8 },
  smith(48, [['cobalt_bar', 2], ['monster_trophy', 2]]), ['teeth', COBALT, BONE], 'One tooth for each thing that stopped moving.', { effect: 'blood_price' });
add('neck', 'melee', 'hangmans_knot', "Hangman's knot", [['strength', 60]], { accuracy: 0.8, strength: 1.4 },
  craft(66, [['gloomstone_bar', 2], ['waxed_cord', 6], ['heartwood', 1]]), ['noose', HIDE, GLOOM], 'Tied by someone who knew how. The first blow lands clean.', { effect: 'first_strike' });
add('neck', 'melee', 'sextons_bell', "Sexton's bell pendant", [['strength', 82]], { accuracy: 1.6, strength: 1.7 },
  smith(86, [['gravesteel_ingot', 2], ['ember_garnet', 2]], 'S04'), ['bell', GRAVE, PALE], 'It rings on its own when you are nearly dead.', { effect: 'last_stand' });

/* ================================ necklaces: guard ================================ */
add('neck', 'guard', 'coffin_nail_necklace', 'Coffin-nail necklace', [['defence', 15]], { defence: 1.2 },
  smith(14, [['bronze_bar', 1], ['black_rivets', 4]]), ['nails', BRONZE, IRON], 'Pulled from a lid that did not need them any more.');
add('neck', 'guard', 'gravestone_gorget', 'Gravestone gorget', [['defence', 50]], { defence: 2.6, magicDefence: 0.6 },
  smith(55, [['goldplate_bar', 2], ['grave_salt', 4]]), ['headstone', GRAVE, 0x9a958c], 'What bites it regrets it.', { effect: 'thorns' });
add('neck', 'guard', 'warding_knuckle', 'Warding knuckle', [['hitpoints', 65], ['defence', 60]], { defence: 2.5, magicDefence: 2.2 },
  craft(70, [['marrowstone', 2], ['witch_knot', 2], ['gloomweave_thread', 2]]), ['bone', BLACK, BONE], 'A saint’s knuckle, or somebody’s. Great blows glance.', { effect: 'steady', renown: 40 });
add('neck', 'guard', 'oathkeepers_torc', "Oathkeeper's torc", [['defence', 85]], { defence: 4, magicDefence: 2.2 },
  smith(92, [['voidalloy_bar', 3], ['gravesteel_ingot', 2], ['gilded_thread', 1]], 'S09'), ['torc', VOID, PALE], 'Given to those who did not run. Wounds close under it.', { effect: 'mend', renown: 150 });

/* ================================ necklaces: ranged ================================ */
add('neck', 'ranged', 'crowfoot_charm', 'Crowfoot charm', [['ranged', 10]], { rangedAccuracy: 0.5, rangedStrength: 0.1 },
  craft(12, [['fish_bones', 4], ['waxed_cord', 1]]), ['foot', HIDE, 0x14141c], 'For luck. Not the crow’s.');
add('neck', 'ranged', 'fletchers_eye', "Fletcher's eye", [['ranged', 45]], { rangedAccuracy: 1.4, rangedStrength: 0.4 },
  craft(52, [['drowned_pearl', 2], ['cobalt_bar', 1]]), ['eye', COBALT, PEARL], 'It watches where your arrows fall.', { effect: 'arrow_luck' });
add('neck', 'ranged', 'drake_tooth_string', 'Drake-tooth string', [['ranged', 72]], { rangedAccuracy: 1.8, rangedStrength: 1 },
  craft(76, [['drake_sinew', 1], ['monster_trophy', 3]]), ['drake', HIDE, BONE], 'The bigger they are, the truer it flies.', { effect: 'giant_slayer' });

/* ================================ necklaces: magic ================================ */
add('neck', 'magic', 'wick_locket', 'Wick locket', [['magic', 10]], { magicAccuracy: 0.5, magicDefence: 0.5 },
  craft(14, [['bronze_bar', 1], ['tallow', 4]]), ['candle', BRONZE, EMBER], 'A stub of candle that was lit for someone.');
add('neck', 'magic', 'moth_glass_pendant', 'Moth-glass pendant', [['magic', 50]], { magicAccuracy: 1.4, magicDamage: 0.6 },
  craft(58, [['goldplate_bar', 1], ['astral_shard', 10]]), ['moth', GOLD, ASTRAL], 'Something inside still beats at the glass.', { effect: 'ember_thrift' });
add('neck', 'magic', 'choir_of_teeth', 'Choir of teeth', [['magic', 80]], { magicAccuracy: 1.8, magicDamage: 1.1, magicDefence: 2 },
  craft(84, [['wyrm_marrow', 1], ['astral_shard', 20], ['gilded_thread', 1]], 'S18'), ['choir', BLACK, BONE], 'They whisper the words with you, and sometimes for you.', { effect: 'choir' });

/* ================================ necklaces: left by creatures ================================ */
add('neck', 'guard', 'gravediggers_rosary', "Gravedigger's rosary", [['defence', 5]], { defence: 0.8, magicDefence: 0.4 },
  left('crypt_shambler', 1 / 400), ['spade', 0x3a2a1c, BONE], 'Worn smooth by a nervous thumb.', { value: 40 });
add('neck', 'magic', 'drowned_bride_choker', "Drowned bride's choker", [['magic', 45]], { magicAccuracy: 1.2, magicDamage: 0.9, magicDefence: 1.5 },
  left('wraith', 1 / 500), ['choker', 0x3a5250, PEARL], 'Still wet. It never dries.', { value: 600 });

/* ================================ necklaces: skills and the road ================================ */
skillNeck('tallow_prayer_cord', 'Tallow prayer cord', 'firemaking', 30, 'light', 5, craft(28, [['tallow', 6], ['waxed_cord', 2]]), ['knots', 0xd8c690, EMBER], 'Knotted once for every cold night.');
skillNeck('salt_pouch_necklace', 'Salt pouch necklace', 'cooking', 35, 'burn', 10, craft(33, [['grave_salt', 3], ['waxed_cord', 2]]), ['pouch', HIDE, 0xbdb8aa], 'A pinch over the shoulder, a pinch in the pot.');
skillNeck('delvers_lodestone', "Delver's lodestone", 'mining', 55, 'gather', 3, smith(57, [['cobalt_bar', 2], ['flint', 6], ['rough_gem', 1]]), ['lodestone', HIDE, IRON], 'It leans toward the seam.');
skillNeck('eelbone_collar', 'Eel-bone collar', 'fishing', 55, 'gather', 3, craft(56, [['fish_bones', 12], ['bone_glue', 3], ['drowned_pearl', 1]]), ['spine', MOSS, 0xa8a084], 'Cold on the throat. The line twitches sooner.');
skillNeck('hanging_tree_splinter', 'Hanging-tree splinter', 'woodcutting', 55, 'gather', 3, craft(54, [['heartwood', 1], ['black_resin', 4], ['waxed_cord', 3]]), ['splinter', 0x3a1c14, 0x6a4424], 'The tree remembers where it is weakest.');
skillNeck('witchs_herb_bag', "Witch's herb bag", 'draughtcraft', 58, 'gather', 3, craft(60, [['witch_knot', 2], ['grave_moss', 8], ['waxed_cord', 2]]), ['herbbag', MOSS, 0x8a5a9a], 'Do not open it. Do not smell it.');
skillNeck('houndsmans_tag', "Houndsman's tag", 'companion', 35, 'bond', 6, smith(30, [['iron_bar', 1], ['waxed_cord', 2]]), ['tag', IRON, BRONZE], 'A name scratched on it, and not yours.');
add('neck', 'skill', 'ferrymans_coin', "Ferryman's coin", [['hitpoints', 10]], {},
  smith(52, [['gold_ore', 2], ['grave_salt', 2]]), ['coin', GOLD, BLACK], 'Paid in advance. Your legs tire less on the way.', { effect: 'light_step', renown: 20 });

/* ================================ rings: melee ================================ */
add('ring', 'melee', 'tin_bone_band', 'Tin bone band', [['attack', 1]], { accuracy: 0.2, strength: 0.1 },
  smith(3, [['tin_bar', 1], ['fish_bones', 1]]), ['band', TIN, BONE], 'Cheap, plain and yours.');
add('ring', 'melee', 'knuckle_ring', 'Knuckle ring', [['strength', 20]], { strength: 0.6 },
  smith(24, [['iron_bar', 1], ['flint', 2]]), ['claw', IRON, 0x9a958c], 'It leaves a mark that lasts.');
add('ring', 'melee', 'duellists_signet', "Duellist's signet", [['attack', 45]], { accuracy: 1.2 },
  smith(50, [['cobalt_bar', 1], ['whetstone', 2]]), ['signet', COBALT, 0xc4b794], 'The crest has been filed off.');
add('ring', 'melee', 'red_oath_ring', 'Red oath ring', [['strength', 70]], { accuracy: 0.5, strength: 0.9 },
  smith(74, [['gloomstone_bar', 1], ['ember_garnet', 1]]), ['stone', GLOOM, BLOOD], 'Sworn on it: the more you bleed, the harder you swear.', { effect: 'red_oath' });
add('ring', 'melee', 'widows_band', "Widow's band", [['attack', 88]], { accuracy: 1.2, strength: 1 },
  smith(90, [['gravesteel_ingot', 1], ['ember_garnet', 1], ['gilded_thread', 1]]), ['twist', GRAVE, BLOOD], 'She never let anything crawl away.', { effect: 'finisher' });

/* ================================ rings: guard ================================ */
add('ring', 'guard', 'iron_promise', 'Iron promise', [['defence', 25]], { defence: 0.9 },
  smith(28, [['iron_bar', 2]]), ['band', IRON, BLACK], 'Come home. That was the whole of it.');
add('ring', 'guard', 'gaolers_ring', "Gaoler's ring", [['defence', 55]], { defence: 1.4, magicDefence: 0.6 },
  smith(62, [['goldplate_bar', 1], ['black_rivets', 8]]), ['claw', BLACK, GOLD], 'Spiked on the inside of nobody’s door.', { effect: 'thorns' });
add('ring', 'guard', 'pallbearers_band', "Pallbearer's band", [['defence', 80]], { defence: 2, magicDefence: 1.5 },
  smith(83, [['voidalloy_bar', 1], ['marrowstone', 3]]), ['signet', VOID, PALE], 'Carried many. Has not been carried.', { effect: 'turn_aside' });
add('ring', 'guard', 'millers_wedding_ring', "Miller's wedding ring", [['hitpoints', 35]], { defence: 1, magicDefence: 1 },
  left('bog_horror', 1 / 400), ['band', GOLD, MOSS], 'Green with the bog. Wounds mend a little quicker.', { effect: 'mend', value: 150 });

/* ================================ rings: ranged ================================ */
add('ring', 'ranged', 'horn_ring', 'Horn ring', [['ranged', 20]], { rangedAccuracy: 0.5 },
  craft(22, [['oak_logs', 2], ['bone_glue', 1]]), ['band', 0x7a6a44, BONE], 'Saves the thumb.');
add('ring', 'ranged', 'archers_thumbring', "Yeoman's thumb ring", [['ranged', 50]], { rangedAccuracy: 1.1, rangedStrength: 0.3 },
  craft(54, [['shadowpelt_hide', 1], ['fish_bones', 6], ['rough_gem', 1]]), ['thumb', HIDE, 0x8a7448], 'The string slips off it like water.', { effect: 'arrow_luck' });
add('ring', 'ranged', 'nightjar_ring', 'Nightjar ring', [['ranged', 85]], { rangedAccuracy: 1.2, rangedStrength: 0.8 },
  craft(88, [['drake_sinew', 1], ['drowned_pearl', 3], ['gilded_thread', 1]]), ['stone', VOID, 0x6aa880], 'It sits still and sees far.', { effect: 'marksman' });

/* ================================ rings: magic ================================ */
add('ring', 'magic', 'soot_band', 'Soot band', [['magic', 25]], { magicAccuracy: 0.6 },
  smith(20, [['bronze_bar', 1], ['lampblack', 1]]), ['band', BLACK, 0x55504a], 'Leaves a black ring on the finger.');
add('ring', 'magic', 'astral_loop', 'Astral loop', [['magic', 55]], { magicAccuracy: 1.2, magicDamage: 0.4 },
  craft(61, [['goldplate_bar', 1], ['astral_shard', 6]]), ['stone', GOLD, ASTRAL], 'A little sky, held still.', { effect: 'ember_thrift' });
add('ring', 'magic', 'hollow_eye_ring', 'Hollow eye ring', [['magic', 86]], { magicAccuracy: 1.2, magicDamage: 0.8 },
  craft(89, [['lanternjaw', 1], ['wyrm_marrow', 1], ['gilded_thread', 1]]), ['eyering', VOID, 0xf0b040], 'It looks straight through hide and bone.', { effect: 'hollow_eye' });

/* ================================ rings: skills ================================ */
skillRing('pitmans_ring', "Pit-man's ring", 'mining', 30, 'gather', 2, smith(32, [['iron_bar', 1], ['flint', 3]]), ['band', IRON, 0x9a958c], 'Never take it off underground.');
skillRing('sawyers_ring', "Sawyer's ring", 'woodcutting', 30, 'gather', 2, craft(31, [['oak_logs', 3], ['black_resin', 3]]), ['band', 0x7a5228, 0xc4824a], 'Turned from the first tree you were proud of.');
skillRing('tide_ring', 'Tide ring', 'fishing', 30, 'gather', 2, craft(34, [['fish_bones', 8], ['drowned_pearl', 1]]), ['stone', 0x3a5250, PEARL], 'It tightens when the water moves.');
skillRing('stillroom_ring', 'Stillroom ring', 'draughtcraft', 30, 'gather', 2, craft(35, [['grave_moss', 6], ['witch_knot', 1]]), ['twist', MOSS, 0x8a5a9a], 'Green stain, no cure.');
skillRing('burnt_band', "Cook's burnt band", 'cooking', 15, 'burn', 10, smith(12, [['bronze_bar', 1], ['ash_logs', 1]]), ['band', BRONZE, 0x2a0e0c], 'Has been in more fires than you.');
skillRing('stokers_ring', "Stoker's ring", 'firemaking', 45, 'light', 5, smith(45, [['blacksteel_bar', 1], ['ember_salt', 1]]), ['stone', BLACK, EMBER], 'Warm when nothing else is.');
skillRing('seedkeepers_ring', "Seedkeeper's ring", 'farming', 40, 'yield', 5, craft(43, [['mandrake', 2], ['straw_sheaf', 6]]), ['twist', 0xb0903a, MOSS], 'Twisted from last year’s best stalk.');
skillRing('anvil_band', 'Anvil band', 'smithing', 50, 'spare', 2, smith(53, [['cobalt_bar', 2], ['bone_char', 3]]), ['anvil', COBALT, IRON], 'The hammer finds its mark, and wastes less.');
skillRing('quiver_pinch', 'Quill ring', 'fletching', 40, 'spare', 2, craft(41, [['yew_logs', 2], ['crow_fletchings', 5]]), ['quill', 0x3a4030, 0x14141c], 'Nothing falls from fingers that wear it.');
skillRing('tinkers_thimble_ring', "Tinker's thimble ring", 'crafting', 50, 'spare', 2, smith(46, [['iron_bar', 2], ['waxed_cord', 3]]), ['thimble', 0x6c727c, BRONZE], 'Dented all over, never pierced.');
skillRing('warrant_signet', 'Warrant signet', 'wardenry', 50, 'marks', 4, smith(63, [['goldplate_bar', 1], ['wardens_seal', 1], ['monster_trophy', 1]]), ['signet', GOLD, BLOOD], 'Press it in wax and the reeve pays.');
skillRing('snarers_loop', "Snarer's loop", 'taming', 35, 'tame', 2, craft(38, [['snare_cord', 3], ['witch_knot', 1]]), ['twist', 0x4a5a30, 0x9a8a50], 'Smells of nothing at all.');
skillRing('spur_ring', 'Spur ring', 'riding', 40, 'stamina', 8, smith(42, [['spur_irons', 4], ['iron_bar', 1]]), ['claw', IRON, 0x8a8278], 'The beast hears it and saves its breath.');
skillRing('kennel_ring', 'Kennel ring', 'companion', 45, 'bond', 4, craft(44, [['bear_jerky', 1], ['fish_bones', 6], ['waxed_cord', 2]]), ['band', HIDE, BONE], 'It tastes of supper. So the beast thinks.');
add('ring', 'skill', 'apothecary_band', "Apothecary's band", [['draughtcraft', 65]], {},
  smith(68, [['gloomstone_bar', 1], ['glass_vial', 3], ['drowned_pearl', 1]]), ['stone', GLOOM, 0x6aa880], 'Now and then a vial is not empty after all.', { effect: 'deep_sip' });
add('ring', 'guard', 'storytellers_ring', "Storyteller's ring", [['hitpoints', 70]], { defence: 1.5, magicDefence: 1.5 },
  smith(78, [['gravesteel_ingot', 1], ['ember_garnet', 2], ['drowned_pearl', 2]]), ['signet', GRAVE, GOLD], 'For those the Elderspire has written down.', { effect: 'tale_teller', renown: 200 });

/* ---- limited uses (uses.ts): the warning goes on the item, and a dull piece has a recharge recipe at the furnace ---- */
for (const [key, u] of Object.entries(JEWEL_USES)) {
  const item = items.find((i) => i.key === key)!;
  item.note = `${item.note} ${usesText(key)}`;
  if (u.recharge) recipes.push({ key: `recharge_${key}`, skill: 'crafting', station: 'furnace', level: u.recharge.level, xp: Math.round(8 + u.recharge.level * 0.4), inputs: [{ item: `${key}~0`, qty: 1 }, ...u.recharge.from.map(([i, qty]) => ({ item: i, qty }))], output: { item: key, qty: 1 }, tool: 'chisel' });
}
export const jewelItems = items;
export const jewelRecipes = recipes;
export const JEWELS: readonly Jewel[] = list;
export const JEWEL_DROPS = drops;
/** His figures for things already in the game, laid over them when the game data loads. */
export const JEWEL_UPGRADES: Record<string, { effect?: string; stats?: Stats }> = {
  leather_quiver: { effect: 'reclaim_10' },
  chronicle_cape: { stats: all(2.4, 0, 5) },
  chronicle_cape_trimmed: { stats: all(2.4, 0, 5) },
};
export const JEWEL_ART: Record<string, [JewelShape, number, number]> = Object.fromEntries(list.map((j) => [j.key, j.art]));
export const JEWEL_SKILL: Record<string, SkillId> = Object.fromEntries(list.map((j) => [j.key, j.wear[0]![0]]));
