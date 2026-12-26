// Line-ups for the screenshot studio (see HM_SHOT.studio in game.js): creatures, townsfolk and every kind of worn gear.
export const KINDS = ['mudling', 'sheep', 'boar', 'thornwolf', 'grub', 'duskbear', 'weavespider', 'basilisk', 'rune_moth', 'wyvern', 'aether_wisp', 'shadow_stalker', 'wraith', 'gloomdrake', 'void_beast', 'warden'];
export const NPCS = ['wren', 'smith', 'elder', 'trader', 'banker', 'broker', 'captain', 'reeve', 'inn'];
import { rangedScenes } from './studio-ranged.mjs';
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

/* Close, front-lit pictures for judging the metal gear: SIZE=big. */
const DAYLIGHT = [-5, 7, 8];
const METAL_PIECES = [['full_helm', 'platebody', 'platelegs', 'heavy_gauntlets', 'sabatons', 'kite_shield', 'heavy_cloak'], ['open_helm', 'chainbody', 'greaves', 'gauntlets', 'boots', 'buckler', 'cape']];
/** weapon, head, body, legs, hands, feet, offhand, back */
function kit(i, heavy, { weapon = 'longsword', shield = true, cape = false } = {}) {
  const p = METAL_PIECES[heavy ? 0 : 1].map((n) => `${METAL[i]}_${n}`);
  return [weapon && `${METAL[i]}_${weapon}`, ...p.slice(0, 5), shield ? p[5] : null, cape ? p[6] : null];
}
const FEM = { female: true, hairStyle: 1, hair: 0x6a3a22 };
const four = (items, extra = {}) => ({ items, cols: 4, dx: 1.02, turn: 0.42, pitch: 0.07, pad: 1.02, sun: DAYLIGHT, ground: 0x565044, ...extra });
const wall = (items, extra = {}) => ({ items, wall: true, cols: 8, pitch: 0, pad: 1.03, sun: [-9, 8, 4], ground: 0x4e483e, ...extra });
const hung = (types, turn = 0.35) => types.flatMap((t) => METAL.map((m) => ({ weapon: `${m}_${t}`, yaw: turn })));
function metalScenes() {
  const low = [0, 1, 2, 3], high = [4, 5, 6, 7], all = [...low, ...high];
  const s = {
    melee_weapons: wall(hung(['dagger', 'shortsword', 'mace']), { dx: 0.4, dz: 1.02 }),
    melee_great: wall(hung(['longsword', 'battleaxe', 'twohander']), { dx: 0.58, dz: 1.55 }),
    shields: wall([true, false].flatMap((h) => all.map((i) => ({ shield: ['metal', i + 1, h], yaw: h ? 1.35 : 1.35 }))), { cols: 4, dx: 0.56, dz: 0.76 }),
    shields_back: wall([true, false].flatMap((h) => all.map((i) => ({ shield: ['metal', i + 1, h], yaw: -1.9 }))), { cols: 8, dx: 0.56, dz: 0.8 }),
    metal_night: { items: [true, false].flatMap((h) => all.map((i) => ({ eq: kit(i, h) }))), cols: 8, dx: 1.05, dz: 2.6, turn: 0.42, pitch: 0.16, hour: 23, ground: 0x565044 },
    // mid-swing, weapons levelled, to check the grips
    // mid-swing, to check the grips
    metal_fight: four([['tin', 'dagger', true], ['bronze', 'mace', false], ['cobalt', 'battleaxe', true], ['voidalloy', 'twohander', true]].map(([m, w, h]) => ({ eq: kit(METAL.indexOf(m), h, { weapon: w, shield: false }), ...(w === 'dagger' || w === 'mace' ? { aim: true, pose: { 'arms.1.sh': -1.5, 'arms.1.el': -0.35 } } : { swing: 0.55 }) })), { turn: 1.15, dx: 1.5 }),
    metal_female: four([1, 3, 5, 7].map((i) => ({ eq: kit(i, true, { weapon: null, shield: false }), look: FEM }))),
    metal_female_light: four([1, 3, 5, 7].map((i) => ({ eq: kit(i, false, { weapon: null, shield: false }), look: FEM }))),
    metal_mixed: four([
      { eq: ['voidalloy_dagger', 'tin_full_helm', 'basilisk_ranger_body', 'iron_platelegs', 'wyvern_vambraces', 'cobalt_sabatons', 'bronze_buckler', 'voidweave_mage_cape'] },
      { eq: ['yew_staff', 'gloomstone_open_helm', 'aethercloth_robe_top', 'goldplate_platelegs', 'blacksteel_heavy_gauntlets', 'linen_wizard_boots', 'gloomstone_kite_shield', 'iron_heavy_cloak'], look: FEM },
      { eq: ['cobalt_battleaxe', 'leather_coif', 'voidalloy_platebody', 'arcanesilk_robe_bottoms', 'tin_gauntlets', 'goldplate_boots', null, 'leather_quiver'] },
      { eq: ['bronze_mace', 'aethercloth_wizard_hat', 'blacksteel_chainbody', 'wolfpelt_chaps', 'gloomstone_heavy_gauntlets', 'voidalloy_sabatons', 'cobalt_kite_shield', 'wolfpelt_heavy_cloak'], look: FEM },
    ]),
  };
  // two-handed: every one wears a shield as well, to show it is not drawn; a bow among them for the same reason
  const two = (m, w, female, extra = {}) => ({ eq: kit(METAL.indexOf(m), true, { weapon: w, cape: true }), ...(female ? { look: FEM } : {}), ...extra });
  const pair = [['cobalt', 'twohander'], ['iron', 'battleaxe']];
  for (const [suffix, yaw] of [['', 0.15], ['_side', 1.5708]]) {
    s[`twohand_idle${suffix}`] = wall(pair.flatMap(([m, w]) => [two(m, w, false), two(m, w, true), { eq: [`${m}_${w}`, null, null, null, null, null, `${m}_kite_shield`] }]).map((it) => ({ ...it, yaw })), { cols: 3, dx: 1.5, dz: 2.35, sun: DAYLIGHT });
    s[`twohand_walk${suffix}`] = wall(pair.flatMap(([m, w]) => [0, 1.57, 3.14, 4.71].map((walk, i) => two(m, w, i % 2 === 1, { walk, yaw }))), { cols: 4, dx: 1.5, dz: 2.35, sun: DAYLIGHT });
    s[`twohand_swing${suffix}`] = wall(pair.flatMap(([m, w]) => [0, 0.38, 0.53, 0.63, 0.77].map((swing) => two(m, w, false, { swing, yaw }))), { cols: 5, dx: 1.55, dz: 2.6, pad: 1.01, sun: DAYLIGHT });
  }
  s.twohand_bow = four([{ eq: ['yew_longbow', null, null, null, null, null, 'iron_kite_shield'] }, { eq: ['yew_crossbow', null, null, null, null, null, 'iron_kite_shield'] }, { eq: ['yew_staff', null, null, null, null, null, 'iron_kite_shield'] }, { eq: ['iron_longsword', null, null, null, null, null, 'iron_kite_shield'] }]);
  for (const [suffix, list] of [['', low], ['_b', high]]) {
    s[`metal_heavy${suffix}`] = four(list.map((i) => ({ eq: kit(i, true, { weapon: ['longsword', 'mace', 'battleaxe', 'twohander'][i % 4], shield: i % 4 < 2 }) })));
    s[`metal_light${suffix}`] = four(list.map((i) => ({ eq: kit(i, false, { weapon: ['shortsword', 'dagger', 'longsword', 'mace'][i % 4] }) })));
    s[`metal_plain_heavy${suffix}`] = four(list.map((i) => ({ eq: kit(i, true, { weapon: null, shield: false }) })), { turn: 0 });
    s[`metal_plain_light${suffix}`] = four(list.map((i) => ({ eq: kit(i, false, { weapon: null, shield: false }) })), { turn: 0 });
    s[`metal_back${suffix}`] = four(list.map((i, n) => ({ eq: kit(i, n % 2 === 0, { weapon: null, shield: false }) })), { turn: 2.75, sun: [5, 7, 8] });
    s[`metal_cloaks${suffix}`] = four(list.map((i, n) => ({ eq: kit(i, n % 2 === 0, { weapon: null, shield: false, cape: true }) })), { turn: 2.75, sun: [5, 7, 8] });
  }
  return s;
}

/* The legs: each swing in six moments, each stride in four, and the weapon stowed for work. */
function stanceScenes() {
  const s = {}, stage = (items, cols, turn) => four(items, { cols, dx: 1.75, dz: 2.6, turn, pitch: 0.12 });
  const swings = {
    sweep: [kit(4, true, { weapon: 'twohander', shield: false }), [2, 0.3, 0.45, 0.53, 0.63, 0.88]],
    chop: [kit(2, true, { weapon: 'battleaxe', shield: false }), [2, 0.3, 0.45, 0.56, 0.66, 0.89]],
    one: [kit(3, false, { weapon: 'longsword' }), [2, 0.2, 0.35, 0.5, 0.65, 0.9]],
    cross: [['yew_crossbow', 'leather_heavy_coif', 'studded_reinforced_body', 'studded_heavy_chaps', 'leather_heavy_vambraces', 'leather_heavy_boots', null, null], [2, 0.07, 0.25, 0.45, 0.68, 0.85]],
  };
  const carried = {
    two: kit(4, true, { weapon: 'twohander', shield: false, cape: true }),
    one: kit(3, false, { weapon: 'longsword' }),
    bow: ['yew_longbow', 'wolfpelt_coif', 'wolfpelt_ranger_body', 'wolfpelt_chaps', 'wolfpelt_vambraces', 'wolfpelt_boots', null, 'wolfpelt_quiver'],
    cross: swings.cross[0],
    staff: robes(3, false, { el: 'fire' }),
  };
  for (const [view, turn] of [['front', 0.12], ['side', 1.5708]]) {
    for (const [n, [eq, ks]] of Object.entries(swings)) s[`step_${n}_${view}`] = stage(ks.map((k) => ({ eq, swing: k })), 6, turn);
    for (const [n, eq] of Object.entries(carried)) for (const [pace, run] of [['walk', 0], ['run', 1]])
      s[`${pace}_${n}_${view}`] = stage([0, 1.57, 3.14, 4.71].map((walk) => ({ eq, walk, run })), 4, turn);
  }
  const stowed = [carried.two, kit(2, true, { weapon: 'battleaxe', shield: false }), carried.bow, ['oak_longbow', null, null, null, null, null, null, null], carried.cross,
    kit(6, false, { weapon: 'twohander', shield: false })].map((eq) => ({ eq, sling: true }));
  for (const [view, turn] of [['front', 0.3], ['side', 1.5708], ['back', 2.9]]) s[`slung_${view}`] = { ...stage(stowed, 6, turn), sun: view === 'back' ? [5, 7, 8] : DAYLIGHT };
  return s;
}

/* Mage gear: staves, orbs, the eight fabrics in both builds, the cast and the spells. */
const ELEMENT = ['fire', 'water', 'air', 'earth'];
const CLOTH_PIECES = [['wizard_hat', 'robe_top', 'robe_bottoms', 'wizard_gloves', 'wizard_boots', 'spellbook', 'mage_cape'], ['battlemage_helm', 'battlemage_robe', 'heavy_robe_bottoms', 'runed_gauntlets', 'heavy_wizard_boots', 'arcane_sigil', 'heavy_cloak']];
function robes(i, heavy, { staff = true, el = null, offhand = true, cape = false } = {}) {
  const p = CLOTH_PIECES[heavy ? 1 : 0].map((n) => `${FABRIC[i]}_${n}`);
  return [staff ? `${WOOD[i]}_staff${el ? `_${el}` : ''}` : null, ...p.slice(0, 5), offhand ? p[5] : null, cape ? p[6] : null];
}
function mageScenes() {
  const low = [0, 1, 2, 3], high = [4, 5, 6, 7], all = [...low, ...high];
  const staves = (rows) => wall(rows.flatMap((el) => WOOD.map((w) => ({ weapon: `${w}_staff${el ? `_${el}` : ''}`, yaw: 0 }))), { dx: 0.52, dz: 2.05 });
  const cast = [2, 0.16, 0.27, 0.5, 0.8].map((k) => ({ eq: robes(4, false, { el: 'fire' }), cast: k }));
  const s = {
    staves: staves([null]),
    staves_orbs: staves(['fire', 'water']),
    staves_orbs_b: staves(['air', 'earth']),
    cloth_night: { items: [false, true].flatMap((h) => all.map((i) => ({ eq: robes(i, h, { el: ELEMENT[i % 4] }) }))), cols: 8, dx: 1.05, dz: 2.6, turn: 0.42, pitch: 0.16, hour: 23, ground: 0x565044 },
    cloth_walk: four([false, true].flatMap((h) => [0, 1.57, 3.14, 4.71].map((walk) => ({ walk, eq: robes(h ? 4 : 3, h, { el: 'water' }) }))), { turn: 1.25, dx: 1.25, dz: 2.4 }),
    cast: { ...four(cast, { turn: 1.2, dx: 1.5 }), cols: 5 },
    cast_front: { ...four(cast.map((c, n) => ({ ...c, eq: robes(2, n % 2 === 1, { el: 'air' }) })), { turn: 0.5, dx: 1.5 }), cols: 5 },
    spells: { items: ['magic', ...ELEMENT].map((e) => ({ spell: e })).concat(['magic', ...ELEMENT].map((e) => ({ spell: e, impact: 0.15 }))), wall: true, cols: 5, dx: 1.05, dz: 0.95, pitch: 0, pad: 1.05, ground: 0x2a2824 },
    strikes: { items: ['blade', 'arrow', 'blunt'].flatMap((k) => [0.1, 0.4, 0.7].map((at) => ({ strike: k, at }))), wall: true, cols: 3, dx: 1.05, dz: 0.95, pitch: 0, pad: 1.05, ground: 0x2a2824 },
    spells_day: { items: ['magic', ...ELEMENT].map((e) => ({ spell: e })).concat(['magic', ...ELEMENT].map((e) => ({ spell: e, impact: 0.4 }))), wall: true, cols: 5, dx: 1.05, dz: 0.95, pitch: 0, pad: 1.05, ground: 0x6a6252 },
  };
  for (const [suffix, list] of [['', low], ['_b', high]]) {
    s[`cloth_light${suffix}`] = four(list.map((i) => ({ eq: robes(i, false, { el: ELEMENT[i % 4] }) })), { turn: 0.3 });
    s[`cloth_heavy${suffix}`] = four(list.map((i) => ({ eq: robes(i, true, { el: i % 2 ? ELEMENT[i % 4] : null }) })), { turn: 0.3 });
    s[`cloth_plain_light${suffix}`] = four(list.map((i) => ({ eq: robes(i, false, { staff: false, offhand: false }) })), { turn: 0 });
    s[`cloth_plain_heavy${suffix}`] = four(list.map((i) => ({ eq: robes(i, true, { staff: false, offhand: false }) })), { turn: 0 });
    s[`cloth_back${suffix}`] = four(list.map((i, n) => ({ eq: robes(i, n % 2 === 0, { staff: false, offhand: false }) })), { turn: 2.75, sun: [5, 7, 8] });
    s[`cloth_cloaks${suffix}`] = four(list.map((i, n) => ({ eq: robes(i, n % 2 === 0, { cape: true }) })), { turn: 2.75, sun: [5, 7, 8] });
    s[`cloth_female${suffix}`] = four(list.map((i) => ({ eq: robes(i, false, { el: ELEMENT[i % 4] }), look: FEM })), { turn: 0.3 });
    s[`cloth_female_heavy${suffix}`] = four(list.map((i) => ({ eq: robes(i, true), look: FEM })), { turn: 0.3 });
  }
  return s;
}

/* Cloaks from the side and back: standing, then three moments of a walk and of a run. */
function capeScenes() {
  const gear = (fam, heavy) => (fam === 'metal' ? kit(heavy ? 4 : 5, heavy, { weapon: null, shield: false, cape: true })
    : fam === 'hide' ? [null, ...['coif', 'ranger_body', 'chaps', 'vambraces', 'boots'].map((p) => (heavy ? ['gloomscale_heavy_coif', 'gloomscale_reinforced_body', 'gloomscale_heavy_chaps', 'gloomscale_heavy_vambraces', 'gloomscale_heavy_boots'][['coif', 'ranger_body', 'chaps', 'vambraces', 'boots'].indexOf(p)] : `wolfpelt_${p}`)), null, heavy ? 'gloomscale_heavy_cloak' : 'wolfpelt_heavy_cloak']
      : robes(heavy ? 4 : 2, heavy, { staff: false, offhand: false, cape: true }));
  const poses = [{}, { walk: 0 }, { walk: 1.57 }, { walk: 4.71 }, { walk: 0, run: 1 }, { walk: 1.57, run: 1 }, { walk: 4.71, run: 1 }];
  const row = (fam, heavy, extra = {}) => poses.map((p) => ({ eq: gear(fam, heavy), ...p, ...extra }));
  const sheet = (items, turn) => wall(items, { cols: 7, dx: 1.35, dz: 2.25, turn, pad: 1.02, sun: turn > 2 ? [5, 7, 8] : DAYLIGHT });
  const s = {};
  for (const fam of ['metal', 'hide', 'fabric']) {
    s[`cape_${fam}_side`] = sheet([...row(fam, false), ...row(fam, true)], 1.5708);
    s[`cape_${fam}_back`] = sheet([...row(fam, false), ...row(fam, true)], 2.75);
    s[`cape_${fam}_female`] = sheet([...row(fam, false, { look: FEM }), ...row(fam, true, { look: FEM })], 1.5708);
  }
  /* every tier, standing: back and side */
  const tiers = (fam, heavy) => METAL.map((_, i) => ({ eq: fam === 'metal' ? kit(i, heavy, { weapon: null, shield: false, cape: true }) : [null, `${HIDE[i]}_coif`, `${HIDE[i]}_ranger_body`, `${HIDE[i]}_chaps`, null, `${HIDE[i]}_boots`, null, `${HIDE[i]}_${heavy ? 'heavy_cloak' : 'heavy_cloak'}`] }));
  for (const [n, yaw] of [['back', 3.1416], ['quarter', 2.3], ['side', 1.5708]]) s[`cape_tiers_${n}`] = wall([...tiers('metal', false), ...tiers('metal', true), ...tiers('hide', false)], { cols: 8, dx: 1.05, dz: 2.2, turn: yaw, sun: yaw > 2 ? [5, 7, 8] : DAYLIGHT });
  /* what is carried with a cloak on */
  const cloak = (w, fam = 'hide') => [w, null, `${fam === 'hide' ? 'wolfpelt_ranger_body' : fam === 'metal' ? 'iron_platebody' : 'arcanesilk_robe_top'}`, fam === 'fabric' ? 'arcanesilk_robe_bottoms' : null, null, null, null, fam === 'hide' ? 'wolfpelt_heavy_cloak' : fam === 'metal' ? 'iron_heavy_cloak' : 'arcanesilk_mage_cape'];
  const inUse = [
    ...[0, 0.38, 0.63].map((swing) => ({ eq: cloak('cobalt_twohander', 'metal'), swing })), { eq: cloak('iron_battleaxe', 'metal'), walk: 1.57 }, { eq: cloak('iron_battleaxe', 'metal'), walk: 4.71, run: 1 },
    ...[0.3, 0.7, 2].map((draw) => ({ eq: cloak('yew_longbow'), draw })), { eq: cloak('yew_longbow'), walk: 1.57, run: 1 }, { eq: cloak('yew_crossbow'), walk: 4.71 },
    ...[2, 0.16, 0.3].map((cast) => ({ eq: cloak('yew_staff_fire', 'fabric'), cast })), { eq: cloak('yew_staff_fire', 'fabric'), walk: 1.57, run: 1 }, { eq: cloak('yew_crossbow'), draw: 0.45 },
  ];
  for (const [n, yaw, sun] of [['side', 1.5708, DAYLIGHT], ['back', 2.6, [5, 7, 8]], ['left', -1.5708, [5, 7, 8]]]) s[`cape_use_${n}`] = wall(inUse.map((it) => ({ ...it })), { cols: 5, dx: 1.5, dz: 2.35, turn: yaw, sun });
  /* stowed on the back for work, over a cloak of each family */
  const stowed = [['hide'], ['metal'], ['fabric']].flatMap(([fam]) => ['cobalt_twohander', 'iron_battleaxe', 'yew_longbow', 'yew_crossbow'].map((w) => ({ eq: cloak(w, fam), sling: true })));
  for (const [n, yaw, sun] of [['side', 1.5708, DAYLIGHT], ['back', 2.7, [5, 7, 8]]]) s[`cape_slung_${n}`] = wall(stowed.map((it) => ({ ...it })), { cols: 4, dx: 1.7, dz: 2.35, turn: yaw, sun });
  return s;
}

export function studioScenes() {
  const s = {
    people: { items: people, cols: 5, dx: 1.15, dz: 2.4, turn: 0.45, pitch: 0.2 },
    people_back: { items: people, cols: 5, dx: 1.15, dz: 2.4, turn: 2.6, pitch: 0.2 },
    hair: { items: hair, cols: 4, dx: 1.1, dz: 2.2, turn: 0.4 },
    face: { items: [{ look: {} }, { look: { female: true, hairStyle: 1 } }, { npc: 'smith' }, { npc: 'elder' }], cols: 4, dx: 0.9, turn: 0.35 },
    portrait: { items: [{ look: {} }, { look: { female: true, hairStyle: 1, hair: 0xb03a2a } }, { npc: 'smith' }, { npc: 'elder' }, { look: { beard: true, hairStyle: 2 } }], dx: 0.55, turn: 0.35, pitch: 0.05, fromY: 1.3 },
    heads: { items: [{ look: {} }, { look: { female: true, hairStyle: 1, hair: 0xb03a2a } }, { look: { beard: true, hairStyle: 2, skin: 0x7c4f30 } }], dx: 0.4, turn: 0.35, pitch: 0.02, fromY: 1.48, pad: 1.0 },
    trial: { items: [{ look: { beard: true } }, { eq: kit(2, true, { weapon: 'twohander', shield: false, cape: true }) }, { eq: ['yew_longbow', 'wolfpelt_coif', 'wolfpelt_ranger_body', 'wolfpelt_chaps', 'wolfpelt_vambraces', 'wolfpelt_boots', null, 'wolfpelt_quiver'], look: FEM }, { eq: robes(3, false, { el: 'fire' }) }, { eq: kit(5, false, { weapon: 'longsword' }), look: FEM }], cols: 5, dx: 1.05, turn: 0.4, pitch: 0.1, pad: 1.02, sun: DAYLIGHT, ground: 0x565044 },
    plate: { items: [0, 0.7, 2.6].map((yaw) => ({ eq: kit(2, true, { weapon: yaw === 0.7 ? 'twohander' : null, shield: false }), yaw })), cols: 3, dx: 1.05, pitch: 0.06, pad: 1.0, sun: DAYLIGHT, ground: 0x565044 },
    women: { items: [{ look: FEM, yaw: 0.1 }, { look: { ...FEM, hairStyle: 2, hair: 0x1a1410, skin: 0x7c4f30 }, yaw: 0.5 }, { look: {}, yaw: 0.3 }], dx: 0.42, pitch: 0.02, fromY: 1.46, pad: 1.0, sun: DAYLIGHT },
    helm_close: { items: [0.15, 0.9].map((yaw) => ({ eq: kit(2, true, { weapon: null, shield: false }), yaw })), dx: 0.42, pitch: 0.02, fromY: 1.5, pad: 1.0, sun: DAYLIGHT, ground: 0x565044 },
    clean: { items: [{ look: {}, yaw: 0.12 }, { look: {}, yaw: 0.7 }], dx: 0.4, pitch: 0.02, fromY: 1.55, pad: 1.0, sun: DAYLIGHT },
    tiers: { items: [0, 1, 2, 3, 4, 5, 6, 7].map((t) => ({ eq: kit(t, true, { weapon: null, shield: false }), yaw: 0.3 })), cols: 8, dx: 0.95, pitch: 0.07, pad: 1.0, sun: DAYLIGHT, ground: 0x565044 },
    tiers_back: { items: [0, 1, 2, 3, 4, 5, 6, 7].map((t) => ({ eq: kit(t, true, { weapon: null, shield: false }), yaw: 2.75 })), cols: 8, dx: 0.95, pitch: 0.07, pad: 1.0, sun: DAYLIGHT, ground: 0x565044 },
    tiers_arms: { items: [0, 1, 3, 4, 5, 6, 7].map((t, i) => ({ eq: kit(t, true, { weapon: 'twohander', shield: false, cape: true }), yaw: i % 2 ? 1.2 : 0.4, pose: { 'arms.1.sh': -2.2, 'arms.1.el': -0.6, 'arms.0.sh': -2.0, 'arms.0.el': -0.9 } })), cols: 4, dx: 1.5, dz: 2.6, pitch: 0.1, pad: 1.0, sun: DAYLIGHT, ground: 0x565044 },
    ...Object.fromEntries(['hide', 'fabric'].flatMap((f) => [false, true].map((h) => [`tiers_${f}${h ? '_heavy' : ''}`, { items: [0, 1, 2, 3, 4, 5, 6, 7].map((t) => ({ eq: [null, ...SETS[f](t, h).slice(1, 6), null, null], yaw: 0.3 })), cols: 8, dx: 0.95, pitch: 0.07, pad: 1.0, sun: DAYLIGHT, ground: 0x565044 }]))),
    special: { items: [{ eq: kit(7, true, { weapon: null, shield: false }) }, { eq: [null, 'sun_forged_helm', 'sun_forged_platebody', 'sun_forged_platelegs'] }, { eq: [null, 'dusk_woven_hood', 'dusk_woven_robe_top', 'dusk_woven_robe_bottoms'] }, { eq: [null, null, null, null, null, 'gale_step_boots'] }].flatMap((i) => [{ ...i, yaw: 0.3 }, { ...i, yaw: 2.75 }]), cols: 8, dx: 0.95, pitch: 0.07, pad: 1.0, sun: DAYLIGHT, ground: 0x565044 },
    tiers_light: { items: [0, 1, 2, 3, 4, 5, 6, 7].map((t) => ({ eq: kit(t, false, { weapon: null, shield: false }), yaw: 0.3 })), cols: 8, dx: 0.95, pitch: 0.07, pad: 1.0, sun: DAYLIGHT, ground: 0x565044 },
    plate_close: { items: [0.5, 2.6].map((yaw) => ({ eq: kit(2, true, { weapon: null, shield: false }), yaw })), dx: 0.8, pitch: 0.08, fromY: 0.95, pad: 1.0, sun: DAYLIGHT, ground: 0x565044 },
    face_close: { items: [{ look: FEM, yaw: 0.15 }, { look: { ...FEM, hairStyle: 2, hair: 0x1a1410, skin: 0x7c4f30 }, yaw: 0.6 }], dx: 0.4, pitch: 0.02, fromY: 1.55, pad: 1.0, sun: DAYLIGHT },
    backs: { items: [{ look: {}, yaw: 3.14 }, { look: FEM, yaw: 3.14 }, { eq: kit(2, true, { weapon: null, shield: false }), yaw: 3.14 }, { look: {}, yaw: 0.4 }], dx: 1.0, pitch: 0.2, sun: [4, 7, -6], ground: 0x565044 },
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
  Object.assign(s, metalScenes(), mageScenes(), rangedScenes(), stanceScenes(), capeScenes());
  // the night line-ups again at noon, to show that what helps at night leaves the day alone
  for (const k of ['metal', 'cloth', 'hide']) s[`${k}_day`] = { ...s[`${k}_night`], hour: 12 };
  for (const mon of KINDS) s[`m_${mon}`] = { items: [{ mon }], turn: 0.7, pitch: 0.3, pad: 1.15 };
  for (const mon of KINDS) s[`s_${mon}`] = { items: [{ mon }], turn: 1.57, pitch: 0.12, pad: 1.15 };
  return s;
}
