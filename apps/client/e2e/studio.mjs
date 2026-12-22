// Line-ups for the screenshot studio (see HM_SHOT.studio in game.js): creatures, townsfolk and every kind of worn gear.
export const KINDS = ['mudling', 'sheep', 'boar', 'thornwolf', 'grub', 'duskbear', 'weavespider', 'basilisk', 'rune_moth', 'wyvern', 'aether_wisp', 'shadow_stalker', 'wraith', 'gloomdrake', 'void_beast', 'warden'];
export const NPCS = ['wren', 'smith', 'elder', 'trader', 'banker', 'broker', 'captain', 'reeve', 'inn'];
const TIERS = [0, 2, 4, 7];
const METAL = ['tin', 'bronze', 'iron', 'blacksteel', 'cobalt', 'goldplate', 'gloomstone', 'voidalloy'];
const HIDE = ['leather', 'studded', 'wolfpelt', 'basilisk', 'wyvern', 'shadowpelt', 'gloomscale', 'voidhide'];
const FABRIC = ['linen', 'woolweave', 'arcanesilk', 'runedvelvet', 'aethercloth', 'wraithsilk', 'gloomweave', 'voidweave'];
const WOOD = ['ash', 'oak', 'yew', 'ironwood', 'silverbark', 'ghostwood', 'starwood', 'celestial'];
// eq order: weapon, head, body, legs, hands, feet, offhand, back
const SETS = {
  metal: (i, heavy) => {
    const m = METAL[i];
    return heavy
      ? [`${m}_${['longsword', 'mace', 'battleaxe', 'twohander'][TIERS.indexOf(i)]}`, `${m}_full_helm`, `${m}_platebody`, `${m}_platelegs`, `${m}_heavy_gauntlets`, `${m}_sabatons`, TIERS.indexOf(i) < 2 ? `${m}_kite_shield` : null, `${m}_heavy_cloak`]
      : [`${m}_${['dagger', 'shortsword', 'longsword', 'mace'][TIERS.indexOf(i)]}`, `${m}_open_helm`, `${m}_chainbody`, `${m}_greaves`, `${m}_gauntlets`, `${m}_boots`, `${m}_buckler`, `${m}_cape`];
  },
  hide: (i, heavy) => {
    const h = HIDE[i], w = WOOD[i];
    return heavy
      ? [`${w}_crossbow`, `${h}_heavy_coif`, `${h}_reinforced_body`, `${h}_heavy_chaps`, `${h}_heavy_vambraces`, `${h}_heavy_boots`, `${h}_hide_shield`, `${h}_heavy_cloak`]
      : [`${w}_${TIERS.indexOf(i) % 2 ? 'longbow' : 'shortbow'}`, `${h}_coif`, `${h}_ranger_body`, `${h}_chaps`, `${h}_vambraces`, `${h}_boots`, `${h}_buckler`, `${h}_quiver`];
  },
  fabric: (i, heavy) => {
    const f = FABRIC[i], w = WOOD[i], staff = `${w}_${['staff', 'staff_fire', 'staff_water', 'staff_earth'][TIERS.indexOf(i)]}`;
    return heavy
      ? [staff, `${f}_battlemage_helm`, `${f}_battlemage_robe`, `${f}_heavy_robe_bottoms`, `${f}_runed_gauntlets`, `${f}_heavy_wizard_boots`, `${f}_arcane_sigil`, `${f}_heavy_cloak`]
      : [staff, `${f}_wizard_hat`, `${f}_robe_top`, `${f}_robe_bottoms`, `${f}_wizard_gloves`, `${f}_wizard_boots`, `${f}_spellbook`, `${f}_mage_cape`];
  },
};
export const GEARED = ['metal', 'hide', 'fabric'].flatMap((f) => [false, true].flatMap((h) => TIERS.map((i) => SETS[f](i, h))));
const people = [
  ...NPCS.map((npc) => ({ npc })),
  { look: {} }, { look: { female: true, hairStyle: 1, tunic: 0x8a2f2f, hair: 0xb03a2a, skin: 0xeec39f } }, { look: { hairStyle: 2, beard: true, tunic: 0x4a7a3c, skin: 0x7c4f30, hair: 0x1a1410 } },
  { npc: { tunic: 0x6a3a3a, hair: 0x6a4a2a, skin: 0xc98d6c, legs: 0x3b3328, robe: true, female: true, fork: 1 } },
  { npc: { tunic: 0x3a5a42, hair: 0x1a1410, skin: 0x9a6a48, legs: 0x3b3328, strawhat: true, apron: 0x74563a } },
  { npc: { tunic: 0x4a3a5a, hair: 0x8a8a8a, skin: 0xe0b090, legs: 0x3b3328, hood: 0x4a3a5a } },
];
const grid = (rows, turn) => ({ items: rows, cols: 4, dx: 1.5, dz: 2.6, turn, pitch: 0.2 });
const family = (fam, turn) => grid([false, true].flatMap((h) => TIERS.map((i) => ({ eq: SETS[fam](i, h) }))), turn);
const hair = [false, true].flatMap((female) => [0, 1, 2, 3].map((hairStyle) => ({ look: { female, hairStyle, hair: 0x6a4a2a, beard: !female && hairStyle % 2 === 1, tunic: female ? 0x5a3a7a : 0x7a5a32 } })));
const heavy = SETS.metal(4, true), light = SETS.hide(2, false);
const walking = [0, 1.57, 3.14, 4.71].flatMap((walk) => [{ walk, eq: heavy }]).concat([0, 1.57, 3.14, 4.71].map((walk) => ({ walk, eq: light })));
const swing = [-0.4, -1.4, -2.3, -3].map((v) => ({ eq: heavy, pose: { 'arms.1.sh': v, 'arms.1.el': -0.3 } }));

export function studioScenes() {
  const s = {
    people: { items: people, cols: 5, dx: 1.15, dz: 2.4, turn: 0.45, pitch: 0.2 },
    people_back: { items: people, cols: 5, dx: 1.15, dz: 2.4, turn: 2.6, pitch: 0.2 },
    hair: { items: hair, cols: 4, dx: 1.1, dz: 2.2, turn: 0.4 },
    face: { items: [{ look: {} }, { look: { female: true, hairStyle: 1 } }, { npc: 'smith' }, { npc: 'elder' }], cols: 4, dx: 0.9, turn: 0.35 },
    portrait: { items: [{ look: {} }, { look: { female: true, hairStyle: 1, hair: 0xb03a2a } }, { npc: 'smith' }, { npc: 'elder' }, { look: { beard: true, hairStyle: 2 } }], dx: 0.55, turn: 0.35, pitch: 0.05, fromY: 1.3 },
    hero: { items: [{ look: {}, yaw: 0 }, { look: {}, yaw: 0.7 }, { look: {}, yaw: 1.57 }, { look: {}, yaw: 3.14 }], dx: 1.1 },
    gear_close: { items: [2, 4, 7].flatMap((i) => [{ eq: SETS.metal(i, true) }, { eq: SETS.metal(i, false) }]).concat([4, 7].flatMap((i) => [{ eq: SETS.hide(i, false) }, { eq: SETS.hide(i, true) }, { eq: SETS.fabric(i, false) }, { eq: SETS.fabric(i, true) }])), cols: 7, dx: 1.25, dz: 2.6, turn: 0.45, pitch: 0.12 },
    gear_female: { items: [['metal', true], ['metal', false], ['hide', true], ['hide', false], ['fabric', true], ['fabric', false]].map(([f, h]) => ({ eq: SETS[f](4, h), look: { female: true, hairStyle: 1, hair: 0x8a5a2a } })), cols: 6, dx: 1.25, turn: 0.55, pitch: 0.12 },
    weapons: { items: ['iron_dagger', 'iron_shortsword', 'iron_longsword', 'iron_twohander', 'iron_battleaxe', 'iron_mace', 'yew_shortbow', 'yew_longbow', 'yew_crossbow', 'yew_staff', 'cobalt_dagger', 'voidalloy_shortsword', 'voidalloy_twohander', 'voidalloy_mace', 'celestial_staff_fire', 'celestial_longbow'].map((w) => ({ eq: [w] })), cols: 6, dx: 1.5, dz: 2.6, turn: 1.1, pitch: 0.15 },
    aiming: { items: ['yew_longbow', 'yew_crossbow', 'iron_longsword'].map((w, i) => ({ eq: [w], aim: true, pose: i < 2 ? { 'arms.1.sh': -1.35, 'arms.1.el': -0.25, 'arms.0.sh': -1.35, 'arms.0.el': -0.6 } : { 'arms.1.sh': -1.6, 'arms.1.el': -0.3 } })), cols: 3, dx: 1.8, turn: 1.3, pitch: 0.12 },
    gear_metal: family('metal', 0.5), gear_hide: family('hide', 0.5), gear_fabric: family('fabric', 0.5),
    gear_metal_back: family('metal', 2.7), gear_fabric_side: family('fabric', 1.57),
    gear_motion: { items: walking.concat(swing), cols: 4, dx: 1.5, dz: 2.6, turn: 1.2 },
    mon_all: { items: KINDS.map((mon) => ({ mon })), cols: 4, dx: 3, dz: 3.2, turn: 0.75, pitch: 0.45 },
    mon_side: { items: KINDS.map((mon) => ({ mon })), cols: 4, dx: 3, dz: 3, turn: 1.57, pitch: 0.2 },
    mon_scale: { items: [{ npc: 'trader' }, ...['sheep', 'thornwolf', 'duskbear', 'wyvern', 'void_beast', 'warden'].map((mon) => ({ mon }))], dx: 2.2, turn: 0.6, pitch: 0.2 },
  };
  for (const mon of KINDS) s[`m_${mon}`] = { items: [{ mon }], turn: 0.7, pitch: 0.3, pad: 1.15 };
  for (const mon of KINDS) s[`s_${mon}`] = { items: [{ mon }], turn: 1.57, pitch: 0.12, pad: 1.15 };
  return s;
}
