/**
 * Hearthwares: ten more things for each of the twenty skills. Kept apart from data.ts, which spreads these in.
 * No new skill, map node or database table. Three kinds of new use:
 *  - work clothes: worn pieces with a `perk` that helps one skill (summed, and capped by PERK_CAPS)
 *  - finds: by-products of gathering, which other skills make things from
 *  - mount feed, calming scents and companion treats
 * Combat pieces are mixes of the light and heavy sets of their tier, so none beats what was there before.
 */
import type { z } from 'zod';
import { round2 } from '@hollowmere/shared';
import type { Item, Recipe, SkillId } from './schema.js';
import { BASELINE, gearItems, scale, TIER_LEVELS, FABRICS, HIDES, METALS } from './gear.js';
import { fishItems } from './fishing.js';
import { herbItems, brewItems } from './draughtcraft.js';
import { magicItems } from './magic.js';
import { wardenItems } from './wardenry.js';
import { expansionItems } from './expansion.js';

type In<T extends z.ZodTypeAny> = z.input<T>;
type Inputs = [string, number][];
type Slot = 'weapon' | 'head' | 'body' | 'legs' | 'hands' | 'feet' | 'offhand' | 'back';
type Craft = In<typeof Recipe>['skill'];
/** Who makes it, where, at what level, from what (and how many come of it). */
type Make = [Craft, In<typeof Recipe>['station'], number, Inputs, number?];
export type PerkKind = 'gather' | 'burn' | 'light' | 'yield' | 'spare' | 'marks' | 'tame' | 'stamina' | 'bond';

/** The most a full outfit can give, in percent. */
export const PERK_CAPS: Record<PerkKind, number> = { gather: 15, burn: 60, light: 25, yield: 25, spare: 10, marks: 20, tame: 12, stamina: 36, bond: 25 };

const items: In<typeof Item>[] = [];
const recipes: In<typeof Recipe>[] = [];
const home: Record<string, SkillId> = {};
const art: Record<string, [string, number, number]> = {};

/** Values of what already exists, plus the few goods from data.ts that recipes here are made from. */
const VALUE: Record<string, number> = {
  raw_minnow: 2, raw_pike: 9, raw_tunny: 30, raw_void_eel: 90, rough_gem: 75, potato: 10, cabbage: 18, sweetcorn: 32, pumpkin: 60, moonberry: 120,
  ...Object.fromEntries([...gearItems, ...fishItems, ...herbItems, ...brewItems, ...magicItems, ...wardenItems, ...expansionItems].map((i) => [i.key, i.value])),
};
const worth = (from: Inputs) => from.reduce((a, [k, n]) => a + (VALUE[k] ?? 0) * n, 0);

const TOOL: Partial<Record<Craft, In<typeof Recipe>['tool']>> = { smithing: 'hammer', fletching: 'knife', crafting: 'needle', firemaking: 'tinderbox' };
const xpOf = (level: number, n: number) => Math.round(Math.min(n, 12) * (10 + level * 0.8));

function add(skill: SkillId, key: string, name: string, look: In<typeof Item>['look'], icon: [string, number, number], note: string, make: Make | null, more: Partial<In<typeof Item>>) {
  let value = more.value;
  if (make) {
    const [craft, station, level, from, qty = 1] = make;
    value ??= Math.max(2, Math.floor((worth(from) * 1.05) / qty)); // at 1 coin the Exchange would pay nothing for it
    const verb = { smithing: 'forge', fletching: 'fletch', crafting: 'craft', cooking: 'cook', firemaking: 'fire', draughtcraft: 'brew', magic: 'inscribe', farming: 'sow' }[craft];
    const tool = station === 'range_or_fire' || station === 'loom' || station === 'altar' ? undefined : TOOL[craft];
    recipes.push({ key: `${verb}_${key}`, skill: craft, station, level, xp: xpOf(level, from.reduce((a, [, n]) => a + n, 0)), inputs: from.map(([item, n]) => ({ item, qty: n })), output: { item: key, qty }, ...(tool ? { tool } : {}) });
  }
  VALUE[key] = value ?? 0;
  home[key] = skill;
  art[key] = icon;
  items.push({ note, look, ...more, key, name, value: value ?? 0 });
}
const misc = (key: string, piece: string, tier = 1) => ({ family: 'misc' as const, material: key, tier, piece });
const tierOf = (level: number) => TIER_LEVELS.reduce<number>((t, l, i) => (level >= l ? i + 1 : t), 1);

/* ---------- the builders ---------- */
/** A by-product of gathering. `node` is the lowest node that gives it up, `level` the skill needed to notice it. */
export interface Find { item: string; skill: SkillId; level: number; chance: number }
const finds: Find[] = [];
function find(skill: SkillId, key: string, name: string, level: number, chance: number, value: number, icon: [string, number, number], note: string) {
  finds.push({ item: key, skill, level, chance });
  add(skill, key, name, misc(key, 'find'), icon, note, null, { value });
}
/** Something made to be used in other making. */
const stuff = (skill: SkillId, key: string, name: string, make: Make, icon: [string, number, number], note: string) =>
  add(skill, key, name, misc(key, 'ware'), icon, note, make, { stackable: true });
const food = (skill: SkillId, key: string, name: string, heal: number, make: Make, icon: [string, number, number], note: string, more: Partial<In<typeof Item>> = {}) =>
  add(skill, key, name, misc(key, 'dish'), icon, note, make, { heal, ...more });
const drink = (skill: SkillId, key: string, name: string, effect: NonNullable<In<typeof Item>['potion']>['effect'], amount: number, make: Make, colour: number, note: string) =>
  add(skill, key, name, misc(key, 'potion'), ['bottle', colour, 0x8a8a80], note, make, { potion: { effect, amount } });
const shot = (skill: SkillId, key: string, name: string, kind: 'arrow' | 'bolt', metalTier: number, make: Make, colour: number, note: string) => {
  const lv = TIER_LEVELS[metalTier - 1]!;
  add(skill, key, name, { family: 'metal', material: METALS[metalTier - 1]!.k, tier: metalTier, piece: `${kind}s` }, [`${kind}s`, colour, 0xc4b794], note, make, { stackable: true, ammo: { kind, rangedStrength: round2(scale(kind === 'arrow' ? 5 : 7, metalTier)), level: lv } });
};
const feed = (key: string, name: string, stamina: number, make: Make, colour: number, note: string) =>
  add('riding', key, name, misc(key, 'ware'), ['loaf', colour, 0x8a7a50], note, make, { feed: stamina, stackable: true });
const calm = (key: string, name: string, bonus: number, make: Make, colour: number, note: string) =>
  add('taming', key, name, misc(key, 'ware'), ['pouch', colour, 0x4a5a30], note, make, { calm: bonus, stackable: true });
const treat = (key: string, name: string, xp: number, make: Make, colour: number, note: string) =>
  add('companion', key, name, misc(key, 'ware'), ['treat', colour, 0xc4b794], note, make, { treat: xp, stackable: true });

/* ---------- work clothes: four to a skill. Wearing all four wakes the set's own effect ---------- */
const WORK_SLOTS: Slot[] = ['head', 'body', 'hands', 'feet'];
const SHAPE: Record<Slot, string> = { head: 'hood', body: 'coat', legs: 'legs', hands: 'gloves', feet: 'boots', back: 'cloak', offhand: 'lantern', weapon: 'blade' };
const WEIGHT: Record<Slot, number> = { head: 0.5, body: 1, legs: 0.75, hands: 0.25, feet: 0.25, offhand: 0.6, back: 0.2, weapon: 0 };
const PERK_STEPS: Record<PerkKind, number[]> = { gather: [2, 3, 4, 6], burn: [10, 12, 16, 22], light: [3, 5, 7, 10], yield: [3, 5, 7, 10], spare: [1, 2, 3, 4], marks: [2, 3, 4, 6], tame: [1, 2, 3, 4], stamina: [4, 6, 8, 12], bond: [2, 4, 6, 8] };
const HIDE_KEY = (t: number) => `${HIDES[t - 1]!.k}_hide`;
const CLOTH_KEY = (t: number) => `${FABRICS[t - 1]!.k}_cloth`;

export interface WorkSet { id: string; name: string; skill: SkillId; effect: string }
const sets: WorkSet[] = [];
/** [name, its own line, the level to wear it, the Crafting level to make it, what else goes in] for head, body, hands and feet. */
type Piece = [string, string, number, number, Inputs];
function outfit(skill: SkillId, kind: PerkKind, cloth: boolean, colour: number, trim: number, setName: string, effect: string, pieces: [Piece, Piece, Piece, Piece]) {
  sets.push({ id: skill, name: setName, skill, effect });
  pieces.forEach(([name, note, level, make, extra], i) => {
    const slot = WORK_SLOTS[i]!, tier = tierOf(level);
    const key = name.toLowerCase().replace(/['’]/g, '').replace(/[^a-z]+/g, '_');
    const from: Inputs = [[cloth ? CLOTH_KEY(tier) : HIDE_KEY(tier), slot === 'body' ? 3 : slot === 'head' ? 2 : 1], ...extra];
    add(skill, key, name, { family: 'work', material: skill, tier, piece: slot }, [SHAPE[slot], colour, trim], note,
      ['crafting', 'pack', make, from],
      { set: skill, perk: { kind, skill, amount: PERK_STEPS[kind][i]! }, equip: { slot, requires: [{ skill, level }], defence: round2(scale(BASELINE.armourDefence * 0.25 * WEIGHT[slot], tier)) } });
  });
}

/* ---------- combat pieces: between the light and the heavy set of their tier ---------- */
type Stats = Partial<Record<'accuracy' | 'strength' | 'rangedAccuracy' | 'rangedStrength' | 'magicAccuracy' | 'magicDamage' | 'defence' | 'magicDefence', number>>;
const PROFILE = {
  melee: { light: { defence: 0.6, accuracy: 0.15, strength: 0.1 }, heavy: { defence: 1 } },
  ranged: { light: { defence: 0.5, rangedAccuracy: 0.2, rangedStrength: 0.05 }, heavy: { defence: 0.85, rangedAccuracy: 0.05 } },
  magic: { light: { defence: 0.3, magicDefence: 0.4, magicAccuracy: 0.2, magicDamage: 0.1 }, heavy: { defence: 0.7, magicDefence: 0.6, magicAccuracy: 0.1 } },
} as const;
/** `lean` is 0 for the light set's figures, 1 for the heavy set's. */
function mix(style: keyof typeof PROFILE, slot: Slot, tier: number, lean: number): Stats {
  const { light, heavy } = PROFILE[style] as { light: Stats; heavy: Stats };
  const keys = [...new Set([...Object.keys(light), ...Object.keys(heavy)])] as (keyof Stats)[];
  return Object.fromEntries(keys.map((k) => [k, round2(scale(((light[k] ?? 0) * (1 - lean) + (heavy[k] ?? 0) * lean) * BASELINE.armourDefence * WEIGHT[slot], tier))]));
}
function armour(skill: SkillId, key: string, name: string, slot: Slot, level: number, style: keyof typeof PROFILE, lean: number, extra: Inputs, make: number, colour: number, trim: number, note: string) {
  const tier = tierOf(level);
  const family = style === 'melee' ? 'metal' : style === 'ranged' ? 'hide' : 'fabric';
  const mats = style === 'melee' ? METALS : style === 'ranged' ? HIDES : FABRICS;
  const main = style === 'melee' ? `${METALS[tier - 1]!.k}_bar` : style === 'ranged' ? HIDE_KEY(tier) : CLOTH_KEY(tier);
  const qty = slot === 'body' ? 4 : slot === 'legs' || slot === 'offhand' ? 3 : slot === 'head' || slot === 'back' ? 2 : 1;
  const requires = [...new Set<SkillId>([skill, 'defence'])].map((s) => ({ skill: s, level }));
  add(skill, key, name, { family, material: mats[tier - 1]!.k, tier, piece: slot, heavy: lean >= 0.5 }, [SHAPE[slot], colour, trim], note,
    [style === 'melee' ? 'smithing' : 'crafting', style === 'melee' ? 'anvil' : 'pack', make, [[main, qty], ...extra]],
    { equip: { slot, style, requires, ...mix(style, slot, tier, lean) } });
}
function weapon(skill: SkillId, key: string, name: string, look: In<typeof Item>['look'], equip: Omit<NonNullable<In<typeof Item>['equip']>, 'slot' | 'requires'>, level: number, make: Make, icon: [string, number, number], note: string) {
  add(skill, key, name, look, icon, note, make, { equip: { slot: 'weapon', requires: [{ skill, level }], ...equip } });
}
const st = (base: number, tier: number) => round2(scale(base, tier));

/* ===================================================================== Woodcutting */
find('woodcutting', 'black_resin', 'Black resin', 1, 1 / 14, 4, ['lump', 0x1c1008, 0x7a4a1c], 'Bleeds from the cut. Glue, kindling and worse.');
find('woodcutting', 'owlbark', 'Owlbark strip', 30, 1 / 25, 28, ['logs', 0x6a5a44, 0xc4b794], 'Bark scored with marks that look like eyes.');
find('woodcutting', 'heartwood', 'Heartwood knot', 60, 1 / 45, 160, ['lump', 0x5a1c14, 0xc4824a], 'The red middle of an old tree. It is warm.');
add('woodcutting', 'resin_tap', "Resin tap", { family: 'wood', material: 'oak', tier: 2, piece: 'offhand' }, ['pot', 0x6a4a1c, 0x1c1008], "Hung on the trunk while you work. By-products come twice as often.",
  ['smithing', 'anvil', 24, [['bronze_bar', 2], ['black_resin', 3]]], { effect: 'finds_woodcutting', equip: { slot: 'offhand', requires: [{ skill: 'woodcutting', level: 18 }] } });
add('woodcutting', 'gibbet_charm', "Gibbet-oak charm", { family: 'wood', material: 'ghostwood', tier: 6, piece: 'back' }, ['seal', 0x3a1c14, 0xc4824a], "A splinter of the hanging tree. Now and then one stroke brings down two logs.",
  ['fletching', 'pack', 82, [['heartwood', 4], ['gallows_logs', 4], ['gilded_thread', 1]]], { effect: 'two_logs', equip: { slot: 'back', requires: [{ skill: 'woodcutting', level: 80 }] } });
stuff('woodcutting', 'heartwood_stock', 'Heartwood stock', ['fletching', 'pack', 72, [['heartwood', 2], ['ghostwood_logs', 4], ['black_resin', 3]]], ['plank', 0x6a2a1c, 0xc4824a], 'A stock that will not split, whatever it throws.');
outfit('woodcutting', 'gather', false, 0x343a26, 0x6a4424, "Feller's set", 'lasting', [
  ["Feller's cowl", "Keeps the sawdust out and the whispers muffled.", 8, 6, [['black_resin', 2]]],
  ["Feller's jerkin", "Stiff with old sap. An axe glances off it.", 26, 30, [['owlbark', 2]]],
  ["Splinter gloves", "The last owner counted his fingers each night.", 44, 47, [['owlbark', 3], ['black_resin', 4]]],
  ["Rootwalker boots", "No root has tripped the wearer yet.", 68, 70, [['heartwood', 3], ['waxed_cord', 4]]],
]);

/* ===================================================================== Mining */
find('mining', 'flint', 'Flint nodule', 1, 1 / 14, 4, ['lump', 0x2e3034, 0x9a958c], 'Takes an edge and gives a spark.');
find('mining', 'grave_salt', 'Grave salt', 30, 1 / 25, 28, ['powder', 0xbdb8aa, 0x6a5a4a], 'Grey salt from under the old burying grounds.');
find('mining', 'ember_garnet', 'Ember garnet', 60, 1 / 45, 160, ['gem', 0x8a1c14, 0xe0702a], 'A coal that never quite went out.');
stuff('mining', 'whetstone', 'Whetstone', ['crafting', 'pack', 10, [['flint', 2], ['ash_logs', 1]]], ['bar', 0x6a6a64, 0x3a2a1c], 'Every edge in Wyrdmere has met one.');
add('mining', 'splitting_wedge', "Splitting wedge", { family: 'metal', material: 'iron', tier: 3, piece: 'offhand' }, ['hook', 0x6c727c, 0x3c3a40], "Set in the seam, it sometimes breaks two ores loose.",
  ['smithing', 'anvil', 36, [['iron_bar', 3], ['flint', 4]]], { effect: 'two_ore', equip: { slot: 'offhand', requires: [{ skill: 'mining', level: 32 }] } });
add('mining', 'wardstone_lamp', "Wardstone lamp", { family: 'metal', material: 'gloomstone', tier: 7, piece: 'offhand' }, ['lantern', 0x46355f, 0xe0702a], "Its light finds what the rock is hiding: by-products come twice as often.",
  ['smithing', 'anvil', 84, [['gravesteel_ingot', 2], ['ember_garnet', 3], ['marrowstone', 4]]], { effect: 'finds_mining', equip: { slot: 'offhand', requires: [{ skill: 'mining', level: 82 }] } });
outfit('mining', 'gather', false, 0x453c33, 0x8a6a2a, "Delver's set", 'gem_eye', [
  ["Delver's candle cap", "A stub of tallow is all the daylight down there.", 10, 8, [['tallow', 2]]],
  ["Delver's harness", "Rope loops for a body you may have to haul.", 32, 33, [['flint', 4]]],
  ["Knuckle wraps", "Crusted white with salt and old blood.", 46, 50, [['grave_salt', 4]]],
  ["Deepshaft boots", "Iron-nailed, for ladders that have missing rungs.", 70, 72, [['ember_garnet', 2], ['black_rivets', 8]]],
]);

/* ===================================================================== Fishing */
find('fishing', 'fish_bones', 'Fish bones', 1, 1 / 14, 3, ['bone', 0xd8d2b4, 0x8a9a88], 'Fine needles, and the stuff of glue.');
find('fishing', 'drowned_pearl', 'Drowned pearl', 30, 1 / 28, 45, ['gem', 0x9aa8a8, 0x3a5250], 'Grey as a drowned eye.');
find('fishing', 'oil_gland', 'Black oil gland', 60, 1 / 45, 140, ['lump', 0x101418, 0x3a5250], 'Burns green and slow.');
stuff('fishing', 'bone_glue', 'Bone glue', ['cooking', 'range_or_fire', 12, [['fish_bones', 3]], 2], ['pot', 0x3c3a40, 0x9a8a50], 'Stinks. Holds anything.');
add('fishing', 'drowners_lamp', "Drowner's lamp", { family: 'metal', material: 'cobalt', tier: 5, piece: 'offhand' }, ['lantern', 0x3a5250, 0x6aa880], "Green light on black water. What the deep gives up, it gives up twice as often.",
  ['smithing', 'anvil', 46, [['cobalt_bar', 2], ['drowned_pearl', 2], ['tallow', 4]]], { effect: 'finds_fishing', equip: { slot: 'offhand', requires: [{ skill: 'fishing', level: 42 }] } });
add('fishing', 'lanternjaw_lure', "Lanternjaw lure", { family: 'wood', material: 'starwood', tier: 7, piece: 'offhand' }, ['lantern', 0x101418, 0xf0b040], "Something follows it up from the dark, and brings rough gems with it.",
  ['crafting', 'pack', 82, [['oil_gland', 3], ['lanternjaw', 1], ['gilded_thread', 1]]], { effect: 'deep_gems', equip: { slot: 'offhand', requires: [{ skill: 'fishing', level: 80 }] } });
outfit('fishing', 'gather', false, 0x263436, 0x5e6c62, "Drowner's set", 'two_fish', [
  ["Drowner's cap", "Taken off a man who had no more use for it.", 6, 5, [['fish_bones', 3]]],
  ["Eelskin coat", "Sheds water like it was never wet.", 30, 34, [['drowned_pearl', 2]]],
  ["Netmender's mitts", "Fingertips bare, for feeling the line move.", 48, 52, [['fish_bones', 6], ['drowned_pearl', 1]]],
  ["Mire waders", "Thigh high. Something bumps them now and then.", 66, 68, [['oil_gland', 3], ['bone_glue', 2]]],
]);

/* ===================================================================== Farming */
find('farming', 'straw_sheaf', 'Straw sheaf', 1, 1 / 3, 3, ['bundle', 0xb0903a, 0x6a4a1c], 'Left over when the harvest is in.');
find('farming', 'mandrake', 'Mandrake root', 35, 1 / 8, 60, ['root', 0x8a6a4a, 0x4a5a30], 'It was quiet when you pulled it. Mostly.');
stuff('farming', 'scarecrow_twine', 'Scarecrow twine', ['crafting', 'pack', 6, [['straw_sheaf', 3]], 2], ['cord', 0xb0903a, 0x6a5a30], 'Straw twisted hard. Snares are tied with it.');
add('farming', 'strawman_mantle', "Strawman mantle", { family: 'fabric', material: 'linen', tier: 1, piece: 'back' }, ['cloak', 0xb0903a, 0x3a2a1c], "The crows leave you be, and the field gives up its by-products twice as often.",
  ['crafting', 'pack', 24, [['straw_sheaf', 10], ['scarecrow_twine', 4]]], { effect: 'finds_farming', equip: { slot: 'back', requires: [{ skill: 'farming', level: 20 }] } });
food('farming', 'root_poultice', 'Root poultice', 16, ['draughtcraft', 'pack', 40, [['mandrake', 1], ['herb_marshwort', 2], ['straw_sheaf', 1]]], ['wrap', 0x7a6a44, 0x4a5a30], 'Bind it on. Do not ask what moves.');
add('farming', 'barrow_sickle', "Barrow sickle", { family: 'metal', material: 'voidalloy', tier: 8, piece: 'offhand' }, ['hook', 0x23252e, 0x7ac74f], "Buried with a reaper, and dug up again. Some harvests give one more.",
  ['smithing', 'anvil', 83, [['voidalloy_bar', 3], ['mandrake', 6], ['gilded_thread', 1]]], { effect: 'reap_more', equip: { slot: 'offhand', requires: [{ skill: 'farming', level: 82 }] } });
outfit('farming', 'yield', true, 0x554728, 0x3a4424, "Reaper's set", 'quick_soil', [
  ["Reaper's brim", "Wide enough to hide a face from crows.", 9, 7, [['straw_sheaf', 3]]],
  ["Sackcloth smock", "Still says whose grain it held.", 24, 28, [['straw_sheaf', 6]]],
  ["Thorn gloves", "For the plants that fight back.", 40, 45, [['mandrake', 2]]],
  ["Furrow clogs", "Carved to leave a sowing mark in every step.", 62, 66, [['heartwood', 1], ['straw_sheaf', 8]]],
]);

/* ===================================================================== Draughtcraft */
find('draughtcraft', 'grave_moss', 'Grave moss', 1, 1 / 12, 6, ['herb', 0x4a6a3a, 0x7a7a70], 'Grows on the north face of headstones.');
find('draughtcraft', 'witch_knot', "Witch's knot", 30, 1 / 25, 50, ['root', 0x3a2a3a, 0x8a5a9a], 'A root tied by no hand you know of.');
add('draughtcraft', 'forager_satchel', "Forager's satchel", { family: 'hide', material: 'studded', tier: 2, piece: 'back' }, ['pouch', 0x4a6a3a, 0x8a5a30], "Pockets within pockets. By-products of picking come twice as often.",
  ['crafting', 'pack', 22, [['studded_hide', 3], ['grave_moss', 6]]], { effect: 'finds_draughtcraft', equip: { slot: 'back', requires: [{ skill: 'draughtcraft', level: 18 }] } });
drink('draughtcraft', 'wakeful_draught', 'Wakeful draught', 'tireless', 50, ['draughtcraft', 'pack', 56, [['witch_knot', 1], ['herb_nightcap', 1], ['glass_vial', 1]]], 0x4a3a8a, "No sleep, and no tiring either.");
drink('draughtcraft', 'hexward_philtre', 'Hexward philtre', 'braced', 25, ['draughtcraft', 'pack', 68, [['witch_knot', 2], ['grave_salt', 1], ['glass_vial', 1]]], 0x3a5a5a, "The great blows land softer while it lasts.");
add('draughtcraft', 'nightmother_censer', "Nightmother's censer", { family: 'fabric', material: 'voidweave', tier: 8, piece: 'offhand' }, ['lantern', 0x2a1a3a, 0x8a5a9a], "Its smoke sweetens every draught: drinking one also closes your wounds a little.",
  ['smithing', 'anvil', 86, [['gravesteel_ingot', 2], ['witch_knot', 4], ['wyrm_marrow', 1]]], { effect: 'sweet_draught', equip: { slot: 'offhand', requires: [{ skill: 'draughtcraft', level: 85 }] } });
outfit('draughtcraft', 'gather', true, 0x243025, 0x56405a, "Hedgewitch set", 'long_draught', [
  ["Hedgewitch hood", "Smells of every pot it has leaned over.", 12, 10, [['grave_moss', 3]]],
  ["Stillroom apron", "Stained in colours that have no names.", 28, 31, [['grave_moss', 6]]],
  ["Nettle gloves", "Stings stop at the wrist.", 42, 48, [['witch_knot', 2]]],
  ["Mossfoot slippers", "So quiet the moss does not wake.", 69, 71, [['witch_knot', 5], ['mandrake', 1]]],
]);

/* ===================================================================== Cooking */
add('cooking', 'travellers_cauldron', "Traveller's cauldron", { family: 'metal', material: 'iron', tier: 3, piece: 'back' }, ['pot', 0x2e3034, 0xb89a5a], "Now and then a meal stretches to a second helping.",
  ['smithing', 'anvil', 34, [['iron_bar', 3], ['fish_bones', 4]]], { effect: 'second_helping', equip: { slot: 'back', requires: [{ skill: 'cooking', level: 25 }] } });
food('cooking', 'blood_pudding', 'Blood pudding', 15, ['cooking', 'range_or_fire', 36, [['raw_bear', 1], ['straw_sheaf', 1]]], ['loaf', 0x2a0e0c, 0x6a1c14], 'Better not to watch it made.');
food('cooking', 'ash_baked_eel', 'Ash-baked eel', 21, ['cooking', 'hearth', 64, [['raw_void_eel', 1], ['potash', 2], ['grave_salt', 1]]], ['fish', 0x4a3a2a, 0x9a958c], 'Wrapped in clay and buried in the embers.');
food('cooking', 'keepers_seedcake', "Keeper's seedcake", 24, ['cooking', 'range_or_fire', 74, [['gravewheat', 2], ['moonberry', 1]]], ['loaf', 0xa87030, 0x41366a], 'The old keepers baked these on the longest night.');
add('cooking', 'keepers_ladle', "Hearthkeeper's ladle", { family: 'wood', material: 'celestial', tier: 8, piece: 'offhand' }, ['horn', 0xa87030, 0x41366a], "Held by every keeper who fed a village through winter. Food heals you for more.",
  ['fletching', 'pack', 86, [['celestial_logs', 3], ['gravewheat', 6], ['gilded_thread', 1]]], { effect: 'hearty', equip: { slot: 'offhand', requires: [{ skill: 'cooking', level: 85 }] } });
food('cooking', 'hearthwake_banquet', 'Hearthwake banquet', 32, ['cooking', 'hearth', 99, [['raw_drake', 1], ['raw_lanternjaw', 1], ['corpse_lily', 1], ['ember_pepper', 1]]], ['board', 0x5a1c14, 0xb0903a], 'What a hearth is lit for.');
outfit('cooking', 'burn', true, 0x7a705c, 0x5a2018, "Scullion's set", 'hearth_hand', [
  ["Scullion's coif", "Every kitchen boy in Wyrdmere starts under one.", 5, 4, [['straw_sheaf', 2]]],
  ["Grease apron", "It would burn for a week if it caught.", 22, 26, [['tallow', 4]]],
  ["Singed mitts", "Each scorch is a supper remembered.", 38, 42, [['grave_salt', 3]]],
  ["Flagstone shoes", "Made for standing all night on cold stone.", 60, 64, [['ember_garnet', 1], ['waxed_cord', 4]]],
]);

/* ===================================================================== Firemaking */
stuff('firemaking', 'bone_char', 'Bone char', ['firemaking', 'hearth', 14, [['fish_bones', 3], ['ash_logs', 1]], 2], ['powder', 0x1c1a18, 0x55504a], 'Smiths pack it round steel to harden it.');
stuff('firemaking', 'lampblack', 'Lampblack', ['firemaking', 'hearth', 26, [['black_resin', 3], ['tallow', 1]], 2], ['pot', 0x0c0a08, 0x3c3a40], 'Soot for ink, dye and hiding in the dark.');
stuff('firemaking', 'ember_salt', 'Ember salt', ['firemaking', 'hearth', 48, [['grave_salt', 2], ['potash', 3]], 2], ['powder', 0xc4461a, 0x6a5a4a], 'Spits if you breathe on it.');
add('firemaking', 'vigil_candle', 'Vigil candle', { family: 'fabric', material: 'runedvelvet', tier: 4, piece: 'offhand' }, ['candle', 0xd8c690, 0xe0802a], 'Held through the long watch. Spells find their mark, and your fires sometimes leave potash behind.',
  ['firemaking', 'hearth', 40, [['tallow', 8], ['runedvelvet_thread', 2], ['black_resin', 2]]], { effect: 'ash_gift', equip: { slot: 'offhand', style: 'magic', requires: [{ skill: 'firemaking', level: 40 }, { skill: 'magic', level: 30 }], ...mix('magic', 'offhand', 4, 0.5) } });
food('firemaking', 'cinder_potato', 'Cinder potato', 8, ['firemaking', 'hearth', 6, [['potato', 1], ['ash_logs', 1]]], ['loaf', 0x3a2a1c, 0xb89a5a], 'Black outside. Still potato inside.');
add('firemaking', 'walking_hearth', "Walking hearth", { family: 'metal', material: 'goldplate', tier: 6, piece: 'back' }, ['lantern', 0x9c7a24, 0xd86a1c], "A hearth you carry. Make hearth dishes and fire work anywhere, with no fire by you.",
  ['smithing', 'anvil', 90, [['gravesteel_ingot', 3], ['ember_pitch', 3], ['ember_salt', 6]]], { effect: 'walking_hearth', equip: { slot: 'back', requires: [{ skill: 'firemaking', level: 88 }] } });
outfit('firemaking', 'light', true, 0x33201a, 0x8a451a, "Tallowman's set", 'long_fire', [
  ["Ashen hood", "Grey so the ash does not show.", 11, 9, [['black_resin', 2]]],
  ["Tallowman's coat", "Candle-makers wear them until they stand up alone.", 27, 32, [['tallow', 6]]],
  ["Cinder gauntlets", "You can turn a burning log by hand.", 49, 54, [['ember_salt', 2]]],
  ["Emberproof boots", "Walk the coals. Do not stop on them.", 72, 73, [['ember_salt', 4], ['heartwood', 2]]],
]);

/* ===================================================================== Smithing */
stuff('smithing', 'black_rivets', 'Black rivets', ['smithing', 'anvil', 8, [['bronze_bar', 1], ['bone_char', 1]], 12], ['nails', 0x3c3a40, 0x8a5a30], 'Hold work clothes and war gear together.');
stuff('smithing', 'spur_irons', 'Spur irons', ['smithing', 'anvil', 30, [['iron_bar', 1], ['flint', 1]], 2], ['spur', 0x6c727c, 0x3c3a40], 'For boots that mean to travel.');
stuff('smithing', 'wardens_seal', "Warden's seal", ['smithing', 'anvil', 52, [['cobalt_bar', 1], ['lampblack', 1]]], ['seal', 0x2c4d7d, 0xa8894a], 'Stamped on warrants, hoods and lanterns.');
stuff('smithing', 'gravesteel_ingot', 'Gravesteel ingot', ['smithing', 'anvil', 80, [['gloomstone_bar', 2], ['bone_char', 4], ['marrowstone', 2]]], ['bar', 0x2e3034, 0x8fd0c0], 'Steel quenched over old bones. The last pieces are cut from it.');
add('smithing', 'slag_sieve', "Slag sieve", { family: 'metal', material: 'blacksteel', tier: 4, piece: 'offhand' }, ['pot', 0x3c3a40, 0xd86a1c], "Rake the slag through it: smelting sometimes leaves a flint behind.",
  ['smithing', 'anvil', 38, [['blacksteel_bar', 2], ['black_rivets', 6]]], { effect: 'sieve', equip: { slot: 'offhand', requires: [{ skill: 'smithing', level: 30 }] } });
add('smithing', 'emberheart_tongs', "Emberheart tongs", { family: 'metal', material: 'voidalloy', tier: 8, piece: 'offhand' }, ['hook', 0x2a2624, 0xe0702a], "The metal stays hot in their grip, and the work goes quicker.",
  ['smithing', 'anvil', 87, [['gravesteel_ingot', 3], ['ember_garnet', 2], ['ember_pitch', 2]]], { effect: 'quick_forge', equip: { slot: 'offhand', requires: [{ skill: 'smithing', level: 85 }] } });
outfit('smithing', 'spare', false, 0x2c2826, 0x86481a, "Forgeborn set", 'field_anvil', [
  ["Soot hood", "Only the eyes come out clean.", 7, 8, [['black_rivets', 4]]],
  ["Forge apron", "Three hides thick and pocked like the moon.", 29, 35, [['black_rivets', 8]]],
  ["Anvilgrip gloves", "The hammer does not slip, however long the night.", 47, 55, [['black_rivets', 8], ['bone_char', 4]]],
  ["Slag boots", "Spatter beads off them and rolls away.", 71, 74, [['wardens_seal', 1], ['bone_char', 6]]],
]);

/* ===================================================================== Fletching */
stuff('fletching', 'glued_shafts', 'Glue-bound shafts', ['fletching', 'pack', 16, [['oak_logs', 1], ['bone_glue', 1]], 15], ['bundle', 0x9a7a4a, 0x9a8a50], 'Straighter than anything whittled.');
stuff('fletching', 'crow_fletchings', 'Crow fletchings', ['fletching', 'pack', 24, [['owlbark', 1], ['scarecrow_twine', 1]], 30], ['feather', 0x14141c, 0x4a4a6a], 'Black flights. You will not see them coming.');
add('fletching', 'patient_quiver', "Quiver of the patient", { family: 'hide', material: 'leather', tier: 1, piece: 'back' }, ['bundle', 0x2e4a40, 0xc4b794], "Some arrows find their way home after the hunt. Not those loosed at folk.",
  ['crafting', 'pack', 30, [['leather_hide', 4], ['crow_fletchings', 10]]], { effect: 'keen_quiver', equip: { slot: 'back', requires: [{ skill: 'fletching', level: 25 }] } });
shot('fletching', 'crow_arrows', 'Crow arrows', 'arrow', 6, ['fletching', 'pack', 55, [['glued_shafts', 15], ['goldplate_arrowheads', 15], ['crow_fletchings', 15]], 15], 0x2a2a3a, 'The flock that follows you out.');
add('fletching', 'owlsight_loop', "Owlsight loop", { family: 'wood', material: 'silverbark', tier: 5, piece: 'offhand' }, ['seal', 0x9aa4a8, 0xf0b040], "Sight down it: your arrows find beasts more often.",
  ['fletching', 'pack', 85, [['heartwood', 3], ['drowned_pearl', 4], ['gilded_thread', 1]]], { effect: 'long_shot', equip: { slot: 'offhand', requires: [{ skill: 'fletching', level: 84 }] } });
shot('fletching', 'riftwood_bolts', 'Heartwood bolts', 'bolt', 7, ['fletching', 'pack', 76, [['heartwood', 1], ['gloomstone_bolts', 15]], 15], 0x6a2a1c, 'Red wood, and it always flies true.');
outfit('fletching', 'spare', false, 0x3a4030, 0x7a6e54, "Bowyer's set", 'extra_shafts', [
  ["Bowyer's band", "Holds hair and shavings out of the eyes.", 13, 11, [['scarecrow_twine', 2]]],
  ["Quillwork vest", "A feather for every bow finished.", 33, 37, [['crow_fletchings', 20]]],
  ["Sinew fingerguards", "Three fingers, polished by the string.", 51, 56, [['bone_glue', 4]]],
  ["Softstep boots", "For walking up on the right tree.", 65, 67, [['heartwood', 2], ['waxed_cord', 6]]],
]);

/* ===================================================================== Crafting */
stuff('crafting', 'waxed_cord', 'Waxed cord', ['crafting', 'pack', 4, [['linen_thread', 2], ['tallow', 1]], 3], ['cord', 0x8a7a56, 0xd8c690], 'The thread that will not rot.');
stuff('crafting', 'padded_lining', 'Padded lining', ['crafting', 'pack', 28, [['woolweave_cloth', 1], ['straw_sheaf', 2]], 2], ['cloth', 0x8a7a64, 0x5c735c], 'Stuffed, stitched, and the difference between a bruise and a break.');
add('crafting', 'tinkers_spool', "Tinker's spool", { family: 'wood', material: 'yew', tier: 3, piece: 'offhand' }, ['cord', 0x6a3c2a, 0xc9a25a], "Cutting a gem sometimes yields a second blank orb.",
  ['fletching', 'pack', 26, [['yew_logs', 3], ['waxed_cord', 4]]], { effect: 'gem_cut', equip: { slot: 'offhand', requires: [{ skill: 'crafting', level: 22 }] } });
add('crafting', 'loomwife_frame', "Loomwife's hand frame", { family: 'wood', material: 'starwood', tier: 7, piece: 'offhand' }, ['book', 0x1e1a2c, 0xc9a25a], "Thread becomes cloth in your lap, wherever you sit.",
  ['fletching', 'pack', 80, [['starwood_logs', 4], ['gilded_thread', 2], ['bone_glue', 4]]], { effect: 'loomless', equip: { slot: 'offhand', requires: [{ skill: 'crafting', level: 78 }] } });
food('crafting', 'field_dressing', 'Field dressing', 11, ['crafting', 'pack', 20, [['linen_cloth', 1], ['grave_moss', 1]], 2], ['wrap', 0xa2937a, 0x7a1c18], 'Tie it tight and keep walking.');
stuff('crafting', 'gilded_thread', 'Gilded thread', ['crafting', 'pack', 84, [['gold_ore', 2], ['gloomweave_thread', 2]], 3], ['cord', 0xb0903a, 0xe8d080], 'The finest work is closed with it.');
outfit('crafting', 'spare', true, 0x34262e, 0x6e5a36, "Stitcher's set", 'quick_hands', [
  ["Stitcher's hood", "Needles stuck round the brim, always in reach.", 14, 14, [['waxed_cord', 3]]],
  ["Awlhung vest", "It clinks when its owner breathes.", 31, 36, [['waxed_cord', 6], ['padded_lining', 1]]],
  ["Thimbled gloves", "Ten thimbles and not one pricked finger.", 53, 58, [['black_rivets', 6]]],
  ["Cobbler's boots", "The one pair a cobbler made for himself.", 73, 75, [['padded_lining', 4], ['wardens_seal', 1]]],
]);

/* ===================================================================== Wardenry */
drink('wardenry', 'hunters_oil', "Hunter's oil", 'accuracy', 6, ['draughtcraft', 'pack', 36, [['monster_trophy', 1], ['black_resin', 2], ['glass_vial', 1]], 2], 0x55501c, 'Rubbed on the blade before a contract.');
drink('wardenry', 'bane_draught', 'Bane draught', 'defence', 7, ['draughtcraft', 'pack', 50, [['monster_trophy', 1], ['herb_nightcap', 1], ['glass_vial', 1]], 2], 0x2a4a2a, "A little of the beast, against the beast.");
food('wardenry', 'trail_ration', 'Trail ration', 13, ['cooking', 'range_or_fire', 32, [['raw_boar', 1], ['gravewheat', 1], ['grave_salt', 1]], 2], ['wrap', 0x6a4a2a, 0x3a2a1c], 'What a warden eats on the third night.');
shot('wardenry', 'bane_bolts', 'Banebolts', 'bolt', 6, ['smithing', 'anvil', 60, [['goldplate_bar', 1], ['monster_trophy', 1]], 25], 0x9c7a24, 'Each one notched for a name on a warrant.');
add('wardenry', 'warrant_lantern', 'Warrant lantern', { family: 'metal', material: 'cobalt', tier: 5, piece: 'offhand', heavy: true }, ['lantern', 0x2c4d7d, 0xe0a040], "Its light draws the old ones out: Elders answer your contracts more often.",
  ['smithing', 'anvil', 56, [['cobalt_bar', 3], ['wardens_seal', 1], ['oil_gland', 1]]], { effect: 'elder_call', equip: { slot: 'offhand', requires: [{ skill: 'wardenry', level: 45 }, { skill: 'defence', level: 40 }], ...mix('melee', 'offhand', 5, 0.7) } });
weapon('wardenry', 'gibbet_hook', 'Gibbet hook', { family: 'metal', material: 'gloomstone', tier: 7, piece: 'longsword' }, { accuracy: st(10 * 1.05, 7), strength: st(8 * 1.15, 7), speedTicks: 5, weaponType: 'longsword' }, 80,
  ['smithing', 'anvil', 78, [['gloomstone_bar', 3], ['wardens_seal', 2], ['monster_trophy', 3]]], ['hook', 0x46355f, 0x8a8278], 'It drags the quarry back to be counted. Bites deeper into the creature on your warrant.');
outfit('wardenry', 'marks', false, 0x1e1d21, 0x5e1c18, "Warrant set", 'cheap_skip', [
  ["Bounty hood", "Folk stop talking when it comes through the door.", 15, 13, [['monster_trophy', 1]]],
  ["Warrant coat", "The seal on the collar opens most doors.", 34, 40, [['wardens_seal', 1], ['monster_trophy', 1]]],
  ["Trackmaster gloves", "Good for turning over what a beast leaves behind.", 52, 57, [['waxed_cord', 6], ['monster_trophy', 1]]],
  ["Nighthunt boots", "Worn soft on a hundred contracts.", 70, 72, [['wardens_seal', 3], ['drowned_pearl', 2]]],
]);

/* ===================================================================== Taming */
calm('scent_pouch', 'Scent pouch', 0.08, ['crafting', 'pack', 6, [['grave_moss', 2], ['linen_thread', 1]]], 0x7a6a44, 'Smells of earth, not of you. A thrown tether holds a little better.');
calm('honeyed_oats', 'Honeyed oats', 0.12, ['cooking', 'range_or_fire', 18, [['straw_sheaf', 2], ['sweetcorn', 1]]], 0xc8a04a, 'Few beasts turn it down.');
calm('moonmash', 'Moonberry mash', 0.18, ['cooking', 'pack', 56, [['moonberry', 2], ['mandrake', 1]]], 0x41366a, 'Sweet and heavy. They grow slow and easy.');
add('taming', 'beastwarden_collar', "Beastwarden's collar", { family: 'hide', material: 'voidhide', tier: 8, piece: 'back' }, ['cord', 0x1a1a22, 0x8a5a30], "A thrown tether that fails often comes back to your hand unspoilt.",
  ['crafting', 'pack', 84, [['voidhide_hide', 3], ['snare_cord', 6], ['gilded_thread', 2]]], { effect: 'keep_tether', equip: { slot: 'back', requires: [{ skill: 'taming', level: 82 }] } });
stuff('taming', 'snare_cord', 'Snare cord', ['crafting', 'pack', 14, [['scarecrow_twine', 2], ['bone_glue', 1]], 2], ['cord', 0x4a5a30, 0x9a8a50], 'Snarers knot it into everything they wear.');
add('taming', 'callers_horn', "Caller's horn", { family: 'hide', material: 'basilisk', tier: 4, piece: 'offhand' }, ['horn', 0xc4b794, 0x6a2a22], 'One low note and the woods go still. You can throw a tether from further off.',
  ['crafting', 'pack', 48, [['wyvern_hide', 1], ['fish_bones', 8], ['snare_cord', 3]]], { effect: 'far_throw', perk: { kind: 'tame', skill: 'taming', amount: 2 }, equip: { slot: 'offhand', requires: [{ skill: 'taming', level: 40 }], defence: st(1.5, 4) } });
outfit('taming', 'tame', false, 0x45311f, 0x7e7058, "Snarer's set", 'long_window', [
  ["Snarer's hood", "Leaves and twine, and a very still head.", 10, 12, [['snare_cord', 2]]],
  ["Scentmasked coat", "Rubbed with moss until you smell of nobody.", 30, 33, [['scent_pouch', 4], ['snare_cord', 2]]],
  ["Biteproof mitts", "Covered in teeth marks. None went through.", 45, 49, [['padded_lining', 2]]],
  ["Stalker's boots", "You will hear yourself before the beast does, and you will not.", 67, 69, [['witch_knot', 3], ['snare_cord', 4]]],
]);

/* ===================================================================== Riding */
feed('oat_cake', 'Oat cake', 30, ['cooking', 'range_or_fire', 4, [['straw_sheaf', 2], ['potato', 1]], 2], 0xb0903a, 'Puts heart back in a tired mount.');
feed('horse_bread', 'Horse bread', 55, ['cooking', 'range_or_fire', 34, [['gravewheat', 1], ['pumpkin', 1]], 2], 0x8a5a2a, 'Coarse bread for the long road.');
feed('beet_mash', 'Black beet mash', 80, ['cooking', 'pack', 72, [['blood_beet', 1], ['gravewheat', 1]], 2], 0x5a1430, 'They come to the sound of the bucket.');
add('riding', 'nightmare_spurs', "Nightmare spurs", { family: 'metal', material: 'voidalloy', tier: 8, piece: 'offhand' }, ['spur', 0x23252e, 0x9a2a22], "The beast runs as though something is behind you both.",
  ['smithing', 'anvil', 86, [['spur_irons', 10], ['gravesteel_ingot', 2], ['drake_sinew', 1]]], { effect: 'swift_mount', equip: { slot: 'offhand', requires: [{ skill: 'riding', level: 84 }] } });
stuff('riding', 'farriers_nails', "Farrier's nails", ['smithing', 'anvil', 18, [['iron_bar', 1]], 12], ['nails', 0x5f6468, 0x8a8278], 'Riding gear is shod with them.');
add('riding', 'saddle_blanket_cloak', 'Saddleblanket cloak', { family: 'fabric', material: 'woolweave', tier: 2, piece: 'back' }, ['cloak', 0x6a2a22, 0x5c735c], 'Smells of horse. Your mount no longer tires faster on ash, dead wood or the Deepwild.',
  ['crafting', 'pack', 26, [['padded_lining', 2], ['woolweave_cloth', 3]]], { effect: 'sure_footed', perk: { kind: 'stamina', skill: 'riding', amount: 6 }, equip: { slot: 'back', requires: [{ skill: 'riding', level: 20 }], defence: st(0.8, 2) } });
outfit('riding', 'stamina', false, 0x30201d, 0x56595e, "Outrider's set", 'second_wind', [
  ["Outrider's hood", "Lashed down hard against the wind.", 9, 10, [['farriers_nails', 4]]],
  ["Longroad coat", "Split to the waist, to sit a saddle for days.", 25, 29, [['padded_lining', 2]]],
  ["Rein gloves", "The reins have worn two grooves in the palms.", 43, 46, [['waxed_cord', 6], ['farriers_nails', 4]]],
  ["Spurred boots", "They jingle, so the beast knows you are coming.", 64, 66, [['spur_irons', 6]]],
]);

/* ===================================================================== Companion */
treat('marrow_biscuit', 'Marrow biscuit', 40, ['cooking', 'range_or_fire', 8, [['fish_bones', 2], ['potato', 1]], 2], 0xa87030, 'Your companion learns a little for it.');
treat('smoked_sprats', 'Smoked sprats', 90, ['firemaking', 'hearth', 24, [['raw_minnow', 3], ['black_resin', 1]], 2], 0x8a6a3a, 'Every beast knows the smell.');
treat('bear_jerky', 'Bear jerky', 260, ['cooking', 'range_or_fire', 50, [['raw_bear', 1], ['grave_salt', 1]], 2], 0x3e2012, 'Tough enough to keep a jaw busy all night.');
add('companion', 'old_pack_collar', "Collar of the Old Pack", { family: 'hide', material: 'voidhide', tier: 8, piece: 'back' }, ['seal', 0x2a1a1a, 0xc4b794], "Your fighting companion remembers how the pack hunted, and staggers foes twice as often.",
  ['crafting', 'pack', 85, [['voidhide_hide', 3], ['bear_jerky', 4], ['gilded_thread', 2]]], { effect: 'old_pack', equip: { slot: 'back', requires: [{ skill: 'companion', level: 84 }] } });
add('companion', 'braided_leash', 'Braided leash', { family: 'hide', material: 'leather', tier: 1, piece: 'hands' }, ['cord', 0x7d5228, 0xc4b794], 'Wound round the fist. A retrieving companion goes out more eagerly.',
  ['crafting', 'pack', 10, [['leather_hide', 2], ['waxed_cord', 3]]], { effect: 'eager', perk: { kind: 'bond', skill: 'companion', amount: 3 }, equip: { slot: 'hands', requires: [{ skill: 'companion', level: 5 }], defence: st(0.6, 1) } });
add('companion', 'bone_whistle', 'Bone whistle', { family: 'hide', material: 'wolfpelt', tier: 3, piece: 'offhand' }, ['whistle', 0xd8d2b4, 0x6a2a22], 'Too high for you to hear. A retrieving companion hears it from much further off.',
  ['fletching', 'pack', 36, [['fish_bones', 6], ['owlbark', 2], ['waxed_cord', 1]]], { effect: 'far_fetch', perk: { kind: 'bond', skill: 'companion', amount: 5 }, equip: { slot: 'offhand', requires: [{ skill: 'companion', level: 30 }], defence: st(1.2, 3) } });
outfit('companion', 'bond', true, 0x2c3638, 0x7a6034, "Kennelmaster's set", 'rich_treats', [
  ["Kennel hood", "Has been slept on by better dogs than most.", 6, 6, [['waxed_cord', 3]]],
  ["Whistlehung coat", "Every whistle calls something different.", 28, 31, [['fish_bones', 10]]],
  ["Feeding gloves", "The pockets never quite empty of crumbs.", 54, 59, [['bear_jerky', 2]]],
  ["Houndsman boots", "The heel they learn to walk at.", 74, 75, [['bear_jerky', 2], ['padded_lining', 2]]],
]);

/* ===================================================================== Attack */
armour('attack', 'duellists_hood', "Duellist's hood", 'head', 20, 'melee', 0.3, [['whetstone', 1]], 26, 0x5f6468, 0x7a1c18, 'A clear line of sight and not much else.');
armour('attack', 'whetted_gauntlets', 'Whetted gauntlets', 'hands', 30, 'melee', 0.3, [['whetstone', 2], ['black_rivets', 4]], 34, 0x2e3034, 0x9a958c, 'Ground to an edge along the knuckles.');
armour('attack', 'fencers_hauberk', "Fencer's hauberk", 'body', 40, 'melee', 0.4, [['padded_lining', 2], ['black_rivets', 8]], 49, 0x2c4d7d, 0xc4b794, 'Light where the arm moves, thick where the heart is.');
armour('attack', 'stalking_tassets', 'Stalking tassets', 'legs', 50, 'melee', 0.4, [['lampblack', 2], ['padded_lining', 1]], 58, 0x23201c, 0x9c7a24, 'Blacked plates that do not clink.');
armour('attack', 'bloodrite_cape', 'Bloodrite cape', 'back', 60, 'melee', 0.3, [['ember_garnet', 1], ['gilded_thread', 1]], 74, 0x6a1430, 0xc4461a, 'Fastened with a red eye that watches your aim.');
weapon('attack', 'mercy_estoc', 'Mercy estoc', { family: 'metal', material: 'voidalloy', tier: 8, piece: 'longsword' }, { accuracy: st(10 * 1.14, 8), strength: st(8 * 1.02, 8), speedTicks: 4, weaponType: 'shortsword' }, 82,
  ['smithing', 'anvil', 90, [['gravesteel_ingot', 3], ['voidalloy_bar', 6], ['ember_garnet', 2], ['gilded_thread', 2]]], ['blade', 0x23252e, 0x8fd0c0], 'Long, thin and patient. It strikes truer at a beast near death.');
food('attack', 'sparring_bread', 'Sparring bread', 8, ['cooking', 'range_or_fire', 9, [['potato', 1], ['cabbage', 1]]], ['loaf', 0xa87030, 0x6a4a1c], 'Heavy loaf from the practice yard.');
drink('attack', 'keen_oil', 'Keen oil', 'accuracy', 4, ['draughtcraft', 'pack', 16, [['whetstone', 1], ['herb_yarrow', 1], ['glass_vial', 1]], 2], 0x8a8a50, 'A thin oil for a thin edge.');
drink('attack', 'duellists_tonic', "Duellist's tonic", 'accuracy', 8, ['draughtcraft', 'pack', 72, [['ember_garnet', 1], ['herb_wightsbane', 1], ['glass_vial', 1]]], 0x9a2a20, 'The hand stops shaking.');
drink('attack', 'red_mist', 'Red mist', 'bloodlust', 2, ['draughtcraft', 'pack', 94, [['mandrake', 2], ['ember_salt', 2], ['glass_vial', 1]], 2], 0xc4141c, "Each thing that falls puts a little back into you.");

/* ===================================================================== Strength */
armour('strength', 'brawlers_wraps', "Brawler's wraps", 'hands', 10, 'melee', 0.2, [['scarecrow_twine', 2]], 12, 0x8a5a30, 0x7a1c18, 'Knuckles first.');
armour('strength', 'oxyoke_harness', 'Oxyoke harness', 'body', 30, 'melee', 0.3, [['padded_lining', 2], ['black_rivets', 10]], 38, 0x3c3a40, 0x7a5228, 'Made for hauling. Serves for hitting.');
armour('strength', 'gravelifter_boots', 'Gravelifter boots', 'feet', 40, 'melee', 0.4, [['spur_irons', 2]], 43, 0x2c4d7d, 0x3c3a40, 'Planted, and nothing shifts you.');
armour('strength', 'skullcrown', 'Skullcrown helm', 'head', 50, 'melee', 0.4, [['monster_trophy', 1], ['black_rivets', 6]], 56, 0x9c7a24, 0xd8d2b4, "Something's skull, worn outside.");
armour('strength', 'sinew_greaves', 'Sinew greaves', 'legs', 75, 'melee', 0.3, [['drake_sinew', 1], ['gravesteel_ingot', 2]], 89, 0x23252e, 0xa8545c, 'Drake sinew pulls with you at every swing.');
weapon('strength', 'sextons_maul', "Sexton's maul", { family: 'metal', material: 'voidalloy', tier: 8, piece: 'twohander' }, { accuracy: st(10 * 0.8, 8), strength: st(8 * 1.9, 8), speedTicks: 6, weaponType: 'twohander', twoHanded: true }, 85,
  ['smithing', 'anvil', 93, [['gravesteel_ingot', 4], ['voidalloy_bar', 8], ['marrowstone', 8]]], ['maul', 0x2e3034, 0x8a8278], 'He used it to close the lids. It hits bosses harder.');
food('strength', 'bull_stew', 'Bull stew', 14, ['cooking', 'hearth', 30, [['raw_boar', 1], ['pumpkin', 1]]], ['bowl', 0x6a2a1c, 0xb89a5a], 'Meat, marrow and no manners.');
drink('strength', 'marrow_ale', 'Marrow ale', 'breath', 60, ['draughtcraft', 'pack', 24, [['fish_bones', 3], ['herb_nettle', 1], ['glass_vial', 1]]], 0x8a5a1c, "One swallow and your legs are under you again.");
drink('strength', 'oxblood_tonic', 'Oxblood tonic', 'mending', 1, ['draughtcraft', 'pack', 52, [['raw_bear', 1], ['herb_bloodroot', 2], ['glass_vial', 1]], 2], 0x6a0e0c, "Cuts close while you watch. Do not watch.");
drink('strength', 'berserk_root', 'Berserk root', 'strength', 12, ['draughtcraft', 'pack', 98, [['mandrake', 3], ['witch_knot', 2], ['ember_salt', 2], ['glass_vial', 1]]], 0x8a1c3a, 'The strongest thing a hedge witch will sell you.');

/* ===================================================================== Defence */
armour('defence', 'mourners_helm', "Mourner's helm", 'head', 10, 'melee', 0.85, [['lampblack', 1]], 16, 0x23201c, 0x7a7a70, 'Blacked for the funeral, kept for the war.');
armour('defence', 'coffinlid_shield', 'Coffinlid shield', 'offhand', 30, 'melee', 0.85, [['yew_logs', 3], ['black_rivets', 8]], 39, 0x5a3a24, 0x3c3a40, 'It has stopped worse than you.');
armour('defence', 'pallbearers_plate', "Pallbearer's plate", 'body', 40, 'melee', 0.8, [['padded_lining', 3], ['black_rivets', 8]], 52, 0x2c4d7d, 0x23201c, 'Made to bear a weight and keep walking.');
armour('defence', 'headstone_greaves', 'Headstone greaves', 'legs', 60, 'melee', 0.8, [['grave_salt', 4], ['black_rivets', 8]], 68, 0x46355f, 0x9a958c, 'Grey, square and very hard to move.');
armour('defence', 'sextons_sabatons', "Sexton's sabatons", 'feet', 75, 'melee', 0.8, [['gravesteel_ingot', 1]], 85, 0x23252e, 0x8fd0c0, 'Stand where you are told and no further back.');
armour('defence', 'vigil_wall', 'Vigil wall', 'offhand', 75, 'melee', 0.95, [['gravesteel_ingot', 3], ['void_plate', 1], ['gilded_thread', 1]], 95, 0x23252e, 0xc4b794, 'The shield of those who kept the last watch. A boss\'s great blows land softer on it.');
food('defence', 'sentry_dumpling', 'Sentry dumpling', 9, ['cooking', 'range_or_fire', 12, [['cabbage', 1], ['straw_sheaf', 1]]], ['loaf', 0xc0b8a0, 0x6a5a30], 'Cold, dense and sticks to the ribs.');
drink('defence', 'ironbark_tea', 'Ironbark tea', 'defence', 5, ['draughtcraft', 'pack', 28, [['owlbark', 1], ['herb_nettle', 1], ['glass_vial', 1]]], 0x5a4a2a, 'Bitter as a winter watch.');
drink('defence', 'tomb_dust_ward', 'Tombdust ward', 'defence', 8, ['draughtcraft', 'pack', 62, [['grave_salt', 2], ['herb_wightsbane', 1], ['glass_vial', 1]]], 0x9a958c, 'You drink it grit and all.');
drink('defence', 'stoneskin_draught', 'Stoneskin draught', 'defence', 11, ['draughtcraft', 'pack', 95, [['ember_garnet', 2], ['witch_knot', 2], ['marrowstone', 1], ['glass_vial', 1]]], 0x6a6a64, 'For a while, blows feel far away.');

/* ===================================================================== Hitpoints */
armour('hitpoints', 'surgeons_hood', "Surgeon's hood", 'head', 20, 'ranged', 0.6, [['field_dressing', 2]], 24, 0x8a8278, 0x7a1c18, 'Worn by people who see a lot of blood and stay standing.');
armour('hitpoints', 'bandaged_coat', 'Bandaged coat', 'body', 30, 'ranged', 0.7, [['field_dressing', 4], ['padded_lining', 1]], 37, 0xa2937a, 0x6a1c14, 'Already patched. Ready for more.');
armour('hitpoints', 'quilted_chausses', 'Quilted chausses', 'legs', 40, 'ranged', 0.7, [['padded_lining', 3]], 47, 0x6a5a4a, 0xc4b794, 'Thick enough to turn a tooth.');
armour('hitpoints', 'bonesetters_gloves', "Bonesetter's gloves", 'hands', 50, 'ranged', 0.6, [['bone_glue', 3], ['waxed_cord', 3]], 53, 0x6a4a34, 0xd8d2b4, 'Steady hands, even with your own arm.');
armour('hitpoints', 'leechwalker_boots', 'Leechwalker boots', 'feet', 60, 'ranged', 0.6, [['grave_moss', 6], ['oil_gland', 1]], 66, 0x23322a, 0x9a2a22, 'Waded in worse than this and lived.');
armour('hitpoints', 'lifebinder_cloak', 'Lifebinder cloak', 'back', 75, 'ranged', 0.8, [['gilded_thread', 2], ['corpse_lily', 2], ['wyrm_marrow', 1]], 91, 0x1c2430, 0x9a2a22, 'Stitched closed by someone who refused to die. Wounds heal twice as fast.');
food('hitpoints', 'barrow_broth', 'Barrow broth', 18, ['cooking', 'hearth', 46, [['raw_sturgeon', 1], ['grave_salt', 1], ['cabbage', 1]]], ['bowl', 0x3a4a3a, 0xc4b794], 'Fish from the barrow water. Restores a surprising amount.');
food('hitpoints', 'red_poultice', 'Red poultice', 20, ['draughtcraft', 'pack', 60, [['herb_bloodroot', 2], ['field_dressing', 2]]], ['wrap', 0x7a1c18, 0xa2937a], 'Slapped on mid-fight.');
food('hitpoints', 'gravetide_loaf', 'Gravetide loaf', 25, ['cooking', 'range_or_fire', 78, [['gravewheat', 2], ['blood_beet', 1]]], ['loaf', 0x5a1430, 0xb8a878], 'Dark red bread for dark red days.');
food('hitpoints', 'heartmeat_roast', 'Heartmeat roast', 30, ['cooking', 'range_or_fire', 96, [['raw_drake', 2], ['ember_salt', 1], ['mandrake', 1]]], ['meat', 0x3a1c14, 0x9a2a22], 'One bite and the wound forgets itself.');

/* ===================================================================== Ranged */
armour('ranged', 'crowfeather_cowl', 'Crowfeather cowl', 'head', 20, 'ranged', 0.3, [['crow_fletchings', 10]], 25, 0x14141c, 0x4a4a6a, 'You sit still enough and the crows join you.');
armour('ranged', 'poachers_jerkin', "Poacher's jerkin", 'body', 30, 'ranged', 0.3, [['lampblack', 2], ['waxed_cord', 4]], 36, 0x2e3a22, 0x6a4a2a, 'Many pockets, none of them searched.');
armour('ranged', 'snarewire_chaps', 'Snarewire chaps', 'legs', 40, 'ranged', 0.4, [['snare_cord', 4]], 46, 0x4a3a2a, 0x4a5a30, 'Laced against thorns and teeth.');
armour('ranged', 'hawkbone_vambraces', 'Hawkbone vambraces', 'hands', 50, 'ranged', 0.3, [['fish_bones', 10], ['bone_glue', 3]], 54, 0x6a5a44, 0xd8d2b4, 'The bowstring never finds skin.');
weapon('ranged', 'gibbet_crossbow', 'Gibbet crossbow', { family: 'wood', material: 'starwood', tier: 7, piece: 'crossbow' }, { style: 'ranged', rangedAccuracy: st(10 * 1.25, 7), rangedStrength: st(7 * 1.32, 7), range: 8, speedTicks: 5, weaponType: 'crossbow', twoHanded: true }, 70,
  ['fletching', 'pack', 80, [['heartwood_stock', 1], ['gloomstone_bar', 3], ['waxed_cord', 6]]], ['crossbow', 0x3a1c14, 0x8a8278], 'Steady and sure. It gives up a little bite for it.');
armour('ranged', 'gloamcloak', 'Gloam cloak', 'back', 75, 'ranged', 0.2, [['gilded_thread', 2], ['lampblack', 4], ['drake_sinew', 1]], 92, 0x191526, 0x2fbdbd, 'At dusk there is nothing there at all. Lesser beasts do not attack first.');
shot('ranged', 'barbed_arrows', 'Barbed arrows', 'arrow', 4, ['fletching', 'pack', 36, [['glued_shafts', 15], ['blacksteel_arrowheads', 15], ['flint', 2]], 15], 0x3c3a40, 'Flint barbs behind a steel point.');
shot('ranged', 'salted_arrows', 'Grave-salted arrows', 'arrow', 7, ['fletching', 'pack', 68, [['glued_shafts', 15], ['gloomstone_arrowheads', 15], ['grave_salt', 3]], 15], 0xbdb8aa, 'Salt in the wound, to start with.');
food('ranged', 'poachers_pasty', "Poacher's pasty", 17, ['cooking', 'range_or_fire', 42, [['raw_bear', 1], ['gravewheat', 1]], 2], ['loaf', 0x8a5a2a, 0x2e3a22], 'Eaten cold, in a hedge, quietly.');
drink('ranged', 'owl_drops', 'Owl drops', 'accuracy', 5, ['draughtcraft', 'pack', 30, [['drowned_pearl', 1], ['owlbark', 1], ['glass_vial', 1]], 2], 0xb8a86a, 'Two drops in each eye.');

/* ===================================================================== Magic */
armour('magic', 'vigil_cowl', 'Vigil cowl', 'head', 20, 'magic', 0.5, [['lampblack', 1], ['tallow_wick', 1]], 27, 0x2a2438, 0xd8c690, 'For reading by a guttering flame.');
armour('magic', 'tallowstained_robe', 'Tallowstained robe', 'body', 30, 'magic', 0.4, [['tallow', 6], ['waxed_cord', 3]], 40, 0x5a4a2a, 0xd8c690, 'Every drip is a night spent awake.');
armour('magic', 'runescrawled_leggings', 'Scrawled leggings', 'legs', 40, 'magic', 0.4, [['lampblack', 4]], 48, 0x23323a, 0x8fd0c0, 'Somebody wrote all over them. It helps.');
armour('magic', 'candlewright_boots', 'Candlewright boots', 'feet', 50, 'magic', 0.5, [['tallow', 4], ['drowned_pearl', 1]], 55, 0x3a2a2a, 0xe0802a, 'Warm on a cold floor.');
armour('magic', 'mothwing_gloves', 'Mothwing gloves', 'hands', 60, 'magic', 0.3, [['witch_knot', 2], ['grave_moss', 4]], 69, 0x4a4460, 0xbdb8aa, 'Soft as a moth, and as drawn to fire.');
weapon('magic', 'keepers_crook', "Keeper's crook", { family: 'wood', material: 'celestial', tier: 8, piece: 'staff' }, { style: 'magic', magicAccuracy: st(10, 8), magicDamage: st(6, 8), range: 10, speedTicks: 5, weaponType: 'staff' }, 80,
  ['fletching', 'pack', 87, [['celestial_logs', 4], ['wraithsilk_cloth', 4], ['astral_shard', 20], ['ember_garnet', 1]]], ['crook', 0x3a231c, 0x5d8cc4], 'The hearth keepers carried one. Now and then a spell costs no shards against a beast.');
food('magic', 'aether_cake', 'Aether cake', 16, ['cooking', 'range_or_fire', 44, [['gravewheat', 1], ['raw_aether', 2]]], ['loaf', 0x41366a, 0x8fd0c0], 'It hums while you chew.');
drink('magic', 'moth_cordial', 'Moth cordial', 'luck', 2, ['draughtcraft', 'pack', 18, [['grave_moss', 2], ['herb_marshwort', 1], ['glass_vial', 1]]], 0x8a80a0, "Small things catch the eye that you would have walked past.");
drink('magic', 'astral_draught', 'Astral draught', 'focus', 100, ['draughtcraft', 'pack', 60, [['astral_shard', 6], ['herb_nightcap', 1], ['glass_vial', 1]]], 0x2a3a8a, "Cold as the sky between stars, and the mind clears.");
drink('magic', 'witchfire_philtre', 'Witchfire philtre', 'arcane', 6, ['draughtcraft', 'pack', 76, [['ember_salt', 1], ['witch_knot', 1], ['glass_vial', 1]], 2], 0x2fbd6a, 'Green fire behind the eyes.');

/* ---------- what the finest pieces do, and the saga each asks of whoever makes it ---------- */
const EFFECT_OF: Record<string, string> = { mercy_estoc: 'mercy', sextons_maul: 'grave_blow', vigil_wall: 'braced_wall', lifebinder_cloak: 'mend', gloamcloak: 'unseen', keepers_crook: 'kept_flame', gibbet_hook: 'hooked' };
const SAGA_OF: Record<string, string> = { gibbet_charm: 'S13', wardstone_lamp: 'S04', lanternjaw_lure: 'S19', barrow_sickle: 'S03', nightmother_censer: 'S11', keepers_ladle: 'S09', walking_hearth: 'S10', emberheart_tongs: 'S17', owlsight_loop: 'S15', loomwife_frame: 'S16', gibbet_hook: 'S02', beastwarden_collar: 'S12', nightmare_spurs: 'S05', old_pack_collar: 'S14', mercy_estoc: 'S01', sextons_maul: 'S04', vigil_wall: 'S17', keepers_crook: 'S18' };
for (const i of items) if (EFFECT_OF[i.key]) i.effect = EFFECT_OF[i.key];
for (const r of recipes) if (r.output && SAGA_OF[r.output.item]) r.deed = SAGA_OF[r.output.item];

/* Pack pictures that must show their own thing: the outfits' hats and bodies as they are worn, and the odd shapes. */
const SET_ART: Record<string, [string, string]> = {
  woodcutting: ['hood', 'vest'], mining: ['candlecap', 'vest'], fishing: ['felthat', 'robecoat'], farming: ['strawhat', 'apron'], draughtcraft: ['pointhood', 'robecoat'], cooking: ['coif', 'apron'], firemaking: ['hood', 'vest'],
  smithing: ['visor', 'apron'], fletching: ['cap', 'vest'], crafting: ['cap', 'apron'], wardenry: ['felthat', 'robecoat'], taming: ['earhood', 'vest'], riding: ['earcap', 'robecoat'], companion: ['hood', 'vest'],
};
const OWN_ART: Record<string, string> = {
  coffinlid_shield: 'coffin', vigil_wall: 'tower', keepers_ladle: 'ladle', loomwife_frame: 'frame', slag_sieve: 'sieve', splitting_wedge: 'wedge', beastwarden_collar: 'collar', emberheart_tongs: 'tongs', tinkers_spool: 'spool',
  mourners_helm: 'helm', skullcrown: 'skull', crowfeather_cowl: 'pointhood', fencers_hauberk: 'plate', oxyoke_harness: 'plate', pallbearers_plate: 'plate', poachers_jerkin: 'vest', tallowstained_robe: 'robecoat',
};
for (const i of items) {
  const a = art[i.key]!, set = i.set ? SET_ART[i.set] : undefined, slot = i.equip?.slot;
  const shape = OWN_ART[i.key] ?? (set && slot === 'head' ? set[0] : set && slot === 'body' ? set[1] : undefined);
  if (shape) art[i.key] = [shape, a[1], a[2]];
}

export const wareItems = items;
export const wareRecipes = recipes;
export const FINDS: readonly Find[] = finds;
export const WORK_SETS: readonly WorkSet[] = sets;
/** What each effect does, in words. */
export const EFFECT_TEXT: Record<string, string> = {
  lasting: 'trees you cut fall half as often', gem_eye: 'rough gems turn up twice as often when mining', two_fish: '8% chance to land two fish', quick_soil: 'crops you plant are ready a tenth sooner',
  long_draught: 'your draughts last 15 minutes', hearth_hand: 'an open fire burns no more food than a range', long_fire: 'your fires burn twice as long', field_anvil: 'you can work at any lit fire as if at an anvil',
  extra_shafts: 'three more arrow shafts from each log', quick_hands: 'you make things by hand faster', cheap_skip: 'passing a contract costs half the marks', long_window: 'a brought-low beast stays tameable half as long again',
  second_wind: 'your mount recovers three times as fast at rest', rich_treats: 'treats give half as much Companion XP again',
  finds_woodcutting: 'woodcutting by-products twice as often', finds_mining: 'mining by-products twice as often', finds_fishing: 'fishing by-products twice as often', finds_farming: 'harvest by-products twice as often', finds_draughtcraft: 'picking by-products twice as often',
  two_logs: '8% chance of two logs', two_ore: '6% chance of two ores', deep_gems: 'fishing sometimes brings up a rough gem', reap_more: 'another 10% chance of one more at harvest', sweet_draught: 'a draught also heals 6, out of player fights',
  second_helping: '5% chance food is not used up, out of player fights', hearty: 'food heals 3 more, out of player fights', ash_gift: 'lighting a fire sometimes leaves potash', walking_hearth: 'make hearth dishes and fire work anywhere',
  sieve: 'smelting sometimes leaves a flint', quick_forge: 'you make things by hand faster', keen_quiver: '20% chance an arrow or bolt loosed at a beast is not used up', long_shot: 'your aim: +8% ranged accuracy against beasts', gem_cut: '10% chance of a second blank orb',
  loomless: 'weave cloth without a loom', elder_call: 'Elders answer contracts more often', hooked: '+1 max hit against your contract creature', far_throw: 'tethers reach 2 tiles further', keep_tether: 'half of failed throws keep the tether',
  sure_footed: 'harsh ground does not tire your mount faster', swift_mount: 'your mount is 8% faster', eager: 'a retrieving companion fetches more often', far_fetch: 'a retrieving companion fetches from 3 tiles further', old_pack: 'your companion staggers twice as often',
  blood_price: 'each beast you fell heals 1, out of player fights', first_strike: '+12% accuracy against beasts that are unhurt', last_stand: '+15% accuracy against beasts while you are under a third of your health',
  thorns: 'a beast that strikes you sometimes takes 2 damage', steady: "a boss's great blows do 10% less", arrow_luck: '10% chance an arrow or bolt loosed at a beast is not used up', ember_thrift: '7% chance a spell at a beast costs no shards', light_step: 'running tires you 15% less', deep_sip: '10% chance a draught is not used up, out of player fights',
  giant_slayer: '+12% accuracy against beasts of a higher combat level than yours', choir: '10% chance a spell at a beast costs no Focus', red_oath: '+1 max hit against beasts while you are under half health', finisher: '+2 max hit against beasts below a quarter health', turn_aside: "10% chance a beast's ordinary blow does no harm", marksman: '+12% ranged accuracy against beasts four or more tiles away', hollow_eye: 'your spells pass 10% of a beast\'s defence', tale_teller: '5% more XP from finished quests',
  starter_deed: '5% more XP from errands', wayfarer_stride: 'running tires you 5% less', wardens_edge: '10% more damage to your contract creature', bleed: '10% chance a hit makes a beast bleed', shard_save: '10% chance a spell at a beast costs no shards', merchant: 'Exchange tax 0.25% lower, and old roads rest half as long', lantern_light: 'you carry your own light', slam_delay: "15% chance a hit holds back a boss's next great blow",
  coin_gleaner: '5% more coins from beasts', reclaim_10: '10% chance an arrow or bolt loosed at a beast is not used up', hearth_warmth: 'beside a fire, Focus and health return twice as fast, out of player fights', thornback: 'returns a tenth of melee damage to beasts', waystone: 'five teleports a day to any town at any Magic level, with no rest', wild_rider: 'your mount tires 15% less', sun_guise: 'Solari Zealots leave you alone', shadow_guise: 'Umbral Zealots leave you alone', storm_guise: 'Tempest Zealots leave you alone', fury: '8% more damage dealt, 12% more taken',
  reclaim_15: '15% chance an arrow or bolt loosed at a beast is not used up', long_vial: 'leyline vials last 10% longer', all_guise: 'no Sanctum zealot starts on you', aether_quiver: '15% chance an arrow is not used up, and 10% chance a spell costs no shards, against beasts',
  mercy: '+15% accuracy against beasts below a quarter health', grave_blow: '+2 max hit against bosses', braced_wall: "a boss's great blows do 30% less", mend: 'health returns twice as fast out of player fights', unseen: 'weaker beasts do not attack first', kept_flame: '15% chance a spell at a beast costs no shards',
};
/** Which skill each of these belongs to. */
export const WARE_SKILL: Readonly<Record<string, SkillId>> = home;
/** Pack picture: shape, main colour, trim. */
export const WARE_ART: Readonly<Record<string, [string, number, number]>> = art;

/** What a worn piece or a new kind of supply does, in words. */
export function perkText(p: { kind: PerkKind; skill: string; amount: number }) {
  const skill = p.skill[0]!.toUpperCase() + p.skill.slice(1);
  return {
    gather: `${p.amount}% faster ${skill}`, burn: `${p.amount}% less burning`, light: `${p.amount}% surer fire lighting`, yield: `${p.amount}% chance of one more at harvest`,
    spare: `${p.amount}% chance ${skill} keeps the materials`, marks: `${p.amount}% more Bounty Marks`, tame: `+${p.amount}% to tame`, stamina: `mount tires ${p.amount}% slower`, bond: `${p.amount}% more Companion XP`,
  }[p.kind];
}
