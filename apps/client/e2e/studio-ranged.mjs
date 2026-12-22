// Studio line-ups for the hide armour, bows and crossbows (see HM_SHOT.studio in game.js). SIZE=big.
const HIDE = ['leather', 'studded', 'wolfpelt', 'basilisk', 'wyvern', 'shadowpelt', 'gloomscale', 'voidhide'];
const WOOD = ['ash', 'oak', 'yew', 'ironwood', 'silverbark', 'ghostwood', 'starwood', 'celestial'];
const PIECES = { heavy: ['heavy_coif', 'reinforced_body', 'heavy_chaps', 'heavy_vambraces', 'heavy_boots', 'hide_shield', 'heavy_cloak'], light: ['coif', 'ranger_body', 'chaps', 'vambraces', 'boots', 'buckler', 'quiver'] };
/** weapon, head, body, legs, hands, feet, offhand, back */
function kit(i, heavy, { weapon = heavy ? 'crossbow' : i % 2 ? 'longbow' : 'shortbow', shield = false, back = !heavy } = {}) {
  const p = PIECES[heavy ? 'heavy' : 'light'].map((n) => `${HIDE[i]}_${n}`);
  return [weapon && `${WOOD[i]}_${weapon}`, ...p.slice(0, 5), shield ? p[5] : null, back ? p[6] : null];
}
const FEM = { female: true, hairStyle: 1, hair: 0x6a3a22 };
const DAYLIGHT = [-5, 7, 8], ALL = [0, 1, 2, 3, 4, 5, 6, 7];
const four = (items, extra = {}) => ({ items, cols: 4, dx: 1.08, turn: 0.3, pitch: 0.07, pad: 1.02, sun: DAYLIGHT, ground: 0x565044, ...extra });
const wall = (items, extra = {}) => ({ items, wall: true, cols: 8, pitch: 0, pad: 1.03, sun: [-9, 8, 4], ground: 0x4e483e, ...extra });
/* bows are seen from the side, so the curve shows; crossbows are tipped up to show their tops */
const weapons = (type) => WOOD.map((w) => ({ weapon: `${w}_${type}`, ...(type === 'crossbow' ? { tilt: 1.15, yaw: -0.35 } : { yaw: 1.57 }) }));

export function rangedScenes() {
  const s = {
    bows: wall(['shortbow', 'longbow', 'crossbow'].flatMap((t) => weapons(t)), { dx: 0.82, dz: 1.55 }),
    bows_short: wall(weapons('shortbow'), { dx: 0.42 }),
    bows_long: wall(weapons('longbow'), { dx: 0.56 }),
    crossbows: wall(weapons('crossbow'), { cols: 4, dx: 0.9, dz: 0.95 }),
    crossbows_side: wall(WOOD.map((w) => ({ weapon: `${w}_crossbow`, yaw: 1.57 })), { cols: 4, dx: 0.98, dz: 0.55 }),
    hide_night: { items: [true, false].flatMap((h) => ALL.map((i) => ({ eq: kit(i, h) }))), cols: 8, dx: 1.1, dz: 2.6, turn: 0.42, pitch: 0.16, hour: 23, ground: 0x565044 },
    hide_grey: { items: [false, true].flatMap((h) => ALL.map((i) => ({ eq: kit(i, h) }))), cols: 8, dx: 1.05, dz: 2.5, turn: 0.35, pitch: 0.1, sun: DAYLIGHT, ground: 0x565044 },
    // one shot from release to full draw, seen from the archer's right; the second row on the female body
    bow_draw: { items: [false, true].flatMap((f) => [0.05, 0.3, 0.52, 0.7, 1].map((draw) => ({ eq: kit(f ? 4 : 2, f, { weapon: 'longbow' }), draw, look: f ? FEM : {} }))), cols: 5, dx: 1.5, dz: 2.6, turn: 1.57, pitch: 0.12, sun: DAYLIGHT, ground: 0x565044 },
    bow_draw_front: { items: [false, true].flatMap((f) => [0.05, 0.3, 0.52, 0.7, 1].map((draw) => ({ eq: kit(f ? 6 : 1, !f, { weapon: 'shortbow' }), draw, look: f ? FEM : {} }))), cols: 5, dx: 1.35, dz: 2.6, turn: 0.45, pitch: 0.12, sun: DAYLIGHT, ground: 0x565044 },
    crossbow_fire: { items: [false, true].flatMap((f) => [0.07, 0.3, 0.45, 0.68, 1].map((draw) => ({ eq: kit(f ? 3 : 5, f, { weapon: 'crossbow' }), draw, look: f ? FEM : {} }))), cols: 5, dx: 1.4, dz: 2.6, turn: 1.25, pitch: 0.16, sun: DAYLIGHT, ground: 0x565044 },
  };
  for (const [suffix, list] of [['', [0, 1, 2, 3]], ['_b', [4, 5, 6, 7]]]) {
    for (const [name, heavy] of [['light', false], ['heavy', true]]) {
      s[`hide_${name}${suffix}`] = four(list.map((i) => ({ eq: kit(i, heavy) })));
      s[`hide_plain_${name}${suffix}`] = four(list.map((i) => ({ eq: kit(i, heavy, { weapon: null, back: false }) })), { turn: 0 });
      s[`hide_shield_${name}${suffix}`] = four(list.map((i) => ({ eq: kit(i, heavy, { weapon: null, shield: true, back: false }) })), { turn: 1.1 });
    }
    s[`hide_back${suffix}`] = four(list.map((i, n) => ({ eq: kit(i, n % 2 === 1) })), { turn: 2.75, sun: [5, 7, 8] });
    s[`hide_back_alt${suffix}`] = four(list.map((i, n) => ({ eq: kit(i, n % 2 === 0) })), { turn: 3.14, sun: [5, 7, 8] });
    s[`hide_female${suffix}`] = four(list.map((i, n) => ({ eq: kit(i, n % 2 === 1), look: FEM })));
  }
  return s;
}
