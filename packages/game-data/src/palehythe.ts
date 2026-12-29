/**
 * Palehythe, the island of the next chapter: its creatures and three masters, what they leave, what grows
 * and lies there, what those make, and its quests. Kept apart from data.ts and deeds.ts, which spread these
 * in. No new skill and no database table. The island itself is world/src/palehythe.ts.
 *
 * Nothing here but the chapter's ending (S24) may speak of the last quest or say why anything is missing:
 * the island is open to players who have not finished it.
 */
import type { z } from 'zod';
import { round2 } from '@hollowmere/shared';
import type { Item, Npc, Recipe, ResourceNode } from './schema.js';
import { cook, give, kill, make, mine, saga, talk, tale, type DeedIn } from './deed-kit.js';
import { BASELINE, scale, xpFor } from './gear.js';

type In<T extends z.ZodTypeAny> = z.input<T>;

const items: In<typeof Item>[] = [];
const recipes: In<typeof Recipe>[] = [];
type Inputs = [string, number][];

const thing = (key: string, name: string, value: number, material: string, piece: string, more: Partial<In<typeof Item>> = {}) =>
  items.push({ key, name, value, look: { family: 'misc', material, tier: 8, piece }, ...more });
const make_ = (key: string, skill: In<typeof Recipe>['skill'], station: In<typeof Recipe>['station'], level: number, xp: number, from: Inputs, out: string, qty = 1, more: Partial<In<typeof Recipe>> = {}) =>
  recipes.push({ key, skill, station, level, xp, inputs: from.map(([item, n]) => ({ item, qty: n })), output: out ? { item: out, qty } : null, ...more });

/* ----- what the creatures leave ----- */
thing('corpse_wax', 'Corpse wax', 180, 'corpse_wax', 'wax');
thing('grey_thread', 'Grey thread', 240, 'grey_thread', 'thread_coil');
thing('grave_iron', 'Grave iron', 260, 'grave_iron', 'iron_scrap');
thing('pumice_stone', 'Pumice stone', 300, 'pumice', 'pumice');
thing('shade_gall', 'Shade gall', 320, 'shade_gall', 'gall');
/* one from each master: the heart of each unique piece */
thing('wick_heart', "Wick Mother's heart", 1_000, 'wick_heart', 'trophy');
thing('bailiff_seal', "Bailiff's seal", 1_400, 'bailiff_seal', 'trophy');
thing('scraper_edge', "Scraper's edge", 1_200, 'scraper_edge', 'trophy');

/* ----- what grows and lies there ----- */
thing('drownwood_logs', 'Drownwood logs', 130, 'drownwood_logs', 'logs');
thing('bone_chalk', 'Bone chalk', 150, 'bone_chalk', 'ore');
thing('raw_palefin', 'Raw palefin', 100, 'raw_palefin', 'fish');
thing('palefin', 'Palefin', 170, 'palefin', 'fish', { heal: 23 });
thing('herb_inkcap', 'Inkcap', 90, 'inkcap', 'herb');
thing('nightwatch_draught', 'Nightwatch draught', 260, 'nightwatch_draught', 'potion', { potion: { effect: 'accuracy', amount: 8 } });

export const palehytheNodes: In<typeof ResourceNode>[] = [
  { key: 'drown_tree', name: 'Drownwood', skill: 'woodcutting', level: 72, xp: 230, product: 'drownwood_logs', tool: 'axe', depleteChance: 0.1, respawnTicks: 90 },
  { key: 'chalk_rock', name: 'Bone chalk bed', skill: 'mining', level: 70, xp: 200, product: 'bone_chalk', tool: 'pickaxe', depleteChance: 0.8, respawnTicks: 100 },
  { key: 'pallid_spot', name: 'Pallid shallows', skill: 'fishing', level: 68, xp: 150, product: 'raw_palefin', tool: 'harpoon', depleteChance: 0, respawnTicks: 0 },
  { key: 'inkcap_herb', name: 'Inkcap', skill: 'draughtcraft', level: 68, xp: 135, product: 'herb_inkcap', tool: 'hands', depleteChance: 0.45, respawnTicks: 100 },
];

make_('cook_palefin', 'cooking', 'range_or_fire', 70, 170, [['raw_palefin', 1]], 'palefin', 1, { failItem: 'burnt_fish', stopFailLevel: 86 });
make_('light_drownwood', 'firemaking', 'ground', 72, 290, [['drownwood_logs', 1]], '', 1, { tool: 'tinderbox' });
make_('render_corpse_wax', 'firemaking', 'hearth', 66, 90, [['corpse_wax', 1]], 'tallow', 6, { tool: 'tinderbox' });
make_('brew_nightwatch_draught', 'draughtcraft', 'pack', 72, 230, [['herb_inkcap', 1], ['shade_gall', 1], ['glass_vial', 1]], 'nightwatch_draught');

/* ----- gear: level with the best metal, hide and weave, and stronger in one thing each ----- */
type Wear = NonNullable<In<typeof Item>['equip']>;
function gear(key: string, name: string, family: 'hide' | 'metal' | 'fabric', material: string, piece: string, equip: Wear, from: Inputs, skill: 'crafting' | 'smithing', level: number, value: number, dye?: string) {
  items.push({ key, name, value, look: { family, material, tier: 8, piece, heavy: piece !== 'dagger', ...(dye ? { dye } : {}) }, equip });
  make_(`${skill === 'smithing' ? 'forge' : 'craft'}_${key}`, skill, skill === 'smithing' ? 'anvil' : 'pack', level, xpFor(from.reduce((a, [, n]) => a + n, 0), level), from, key, 1, { tool: skill === 'smithing' ? 'hammer' : 'needle' });
}
const D = BASELINE.armourDefence;
const at = (base: number) => round2(scale(base, 8));
/* three from the island's common leavings */
gear('greythread_cowl', 'Greythread cowl', 'fabric', 'voidweave', 'head',
  { slot: 'head', style: 'magic', requires: [{ skill: 'magic', level: 75 }, { skill: 'defence', level: 70 }], magicAccuracy: at(D * 0.13), magicDamage: at(D * 0.04), magicDefence: at(D * 0.22), defence: at(D * 0.14) },
  [['grey_thread', 8], ['voidweave_cloth', 2]], 'crafting', 78, 6200, '#56524a');
gear('waxed_wreckers_boots', "Waxed wrecker's boots", 'hide', 'voidhide', 'feet',
  { slot: 'feet', requires: [{ skill: 'ranged', level: 75 }, { skill: 'defence', level: 70 }], rangedAccuracy: at(D * 0.06), rangedStrength: at(D * 0.025), defence: at(D * 0.2), magicDefence: at(D * 0.12) },
  [['corpse_wax', 8], ['voidhide_hide', 2]], 'crafting', 76, 5200, '#453418');
gear('chalkbone_buckler', 'Chalkbone buckler', 'metal', 'voidalloy', 'offhand',
  { slot: 'offhand', requires: [{ skill: 'attack', level: 75 }, { skill: 'defence', level: 75 }], accuracy: at(D * 0.1), strength: at(D * 0.07), defence: at(D * 0.4) },
  [['grave_iron', 6], ['bone_chalk', 8], ['drownwood_logs', 4]], 'smithing', 80, 6800, '#5e5848');
/* and one built round each master's own */
gear('wickmans_lantern', "Wickman's lantern", 'fabric', 'voidweave', 'offhand',
  { slot: 'offhand', style: 'magic', requires: [{ skill: 'magic', level: 82 }], magicDamage: at(D * 0.14), magicAccuracy: at(D * 0.1), defence: at(D * 0.08) },
  [['wick_heart', 1], ['grave_iron', 4], ['corpse_wax', 10]], 'crafting', 84, 24_000, '#7a521c');
gear('bailiffs_coat', "Bailiff's coat", 'hide', 'voidhide', 'body',
  { slot: 'body', requires: [{ skill: 'ranged', level: 82 }, { skill: 'defence', level: 75 }], rangedAccuracy: at(D * 0.24), rangedStrength: at(D * 0.09), defence: at(D * 0.6), magicDefence: at(D * 0.3) },
  [['bailiff_seal', 1], ['grey_thread', 10], ['voidhide_hide', 4]], 'crafting', 85, 26_000, '#32121a');
const dagger = BASELINE.shortsword;
gear('scrapers_knife', "Scraper's knife", 'metal', 'voidalloy', 'dagger',
  { slot: 'weapon', style: 'melee', requires: [{ skill: 'attack', level: 85 }, { skill: 'strength', level: 80 }], accuracy: at(dagger.accuracy * 1.3), strength: at(dagger.strength * 0.72), speedTicks: 3, weaponType: 'dagger' },
  [['scraper_edge', 1], ['pumice_stone', 10], ['voidalloy_bar', 6]], 'smithing', 88, 32_000, '#9aa2ac');

export const palehytheItems = items;
export const palehytheRecipes = recipes;

/* ----- the creatures and the three masters ----- */
type Drop = In<typeof Npc>['drops'][number];
const drop = (item: string, chance: number, min = 1, max = min): Drop => ({ item, chance, min, max });
type Style = 'melee' | 'ranged' | 'magic';
type Element = 'fire' | 'water' | 'air' | 'earth';
function foe(key: string, name: string, lvl: number, style: Style, weakness: Element, drops: Drop[]): In<typeof Npc> {
  return { key, name, combatLevel: lvl, hitpoints: Math.round(lvl * 1.65), attack: Math.round(lvl * 0.92), defence: Math.round(lvl * 0.78), maxHit: Math.floor(lvl / 7), attackSpeedTicks: 5, aggressive: true, respawnTicks: 45, attackStyle: style, range: style === 'melee' ? 1 : 5, weakness,
    drops: [drop('coins', 1, lvl, lvl * 2), ...drops] };
}
function master(key: string, name: string, quest: string, lvl: number, style: Style, weakness: Element, slam: number, cry: string, heart: string, leaves: Drop): In<typeof Npc> {
  return { key, name, combatLevel: lvl, hitpoints: lvl * 4, attack: Math.round(lvl * 0.9), defence: Math.round(lvl * 0.7), maxHit: Math.floor(lvl / 7), attackSpeedTicks: 5, aggressive: false, respawnTicks: 100, attackStyle: style, range: style === 'melee' ? 1 : 6, weakness, quest, slam, cry,
    drops: [drop('coins', 1, lvl, lvl * 2), drop(heart, 1 / 8), leaves] };
}

export const palehytheNpcs: In<typeof Npc>[] = [
  foe('tallow_drowned', 'Tallow-drowned', 68, 'melee', 'fire', [drop('corpse_wax', 0.5)]),
  foe('wick_crawler', 'Wick crawler', 74, 'ranged', 'water', [drop('corpse_wax', 0.55, 1, 2)]),
  foe('blank_townsman', 'Blank townsman', 80, 'melee', 'air', [drop('grey_thread', 0.45)]),
  foe('ledger_hound', 'Warrant hound', 84, 'melee', 'earth', [drop('grave_iron', 0.4), drop('grey_thread', 0.15)]),
  foe('pumice_scribe', 'Pumice scribe', 92, 'magic', 'earth', [drop('pumice_stone', 0.5)]),
  foe('erased_shade', 'Pale shade', 96, 'magic', 'fire', [drop('shade_gall', 0.4), drop('grey_thread', 0.2)]),
  master('wick_mother', 'The Wick Mother', 'S21', 100, 'magic', 'water', 4, 'The Wick Mother\'s every candle flares at once. "Stay by me. It is so dark out there."', 'wick_heart', drop('corpse_wax', 1, 1, 2)),
  master('bailiff_of_none', 'The Bailiff of No One', 'S22', 108, 'melee', 'air', 3, 'The Bailiff rings his handbell. "Nobody lives here. Nobody is leaving."', 'bailiff_seal', drop('grave_iron', 1)),
  master('the_scraper', 'The Scraper', 'S23', 116, 'ranged', 'fire', 4, 'The Scraper stops being careful.', 'scraper_edge', drop('pumice_stone', 1)),
];

/* ----- the quests ----- */
const at_ = (npc: string) => `${npc}@Palehythe` as const;
const FERRY = at_('ferrywoman'), CHANDLER = at_('chandler'), BELLMAN = at_('bellman'), LIMNER = at_('limner');
/** The chapter's ending: the one thing on the island that knows about the last quest. */
export const CHAPTER_END = 'S24';

export const palehytheDeeds: DeedIn[] = [
  tale({
    id: 'T41', name: 'Rowing for the Dead', giver: FERRY, combat: 55,
    offer: ['I row people over. I have never yet rowed one back.', 'The wrecked ones on the shore keep trying to climb into my boat. Make them stop.'],
    steps: [
      kill('tallow_drowned', 12, 'Put down 12 of the tallow-drowned on the shore'),
      talk(FERRY, 'Tell Ketta the shore is quieter', 'Quieter. They never say who they are, you notice. Not even the ones in good coats.'),
    ],
    xp: [['defence', 5000], ['hitpoints', 3000]], coins: 900,
  }),
  tale({
    id: 'T42', name: 'Wax and Wick', giver: CHANDLER, combat: 60,
    offer: ['Light is all that keeps them off my door, and my light crawls about on the beach.', 'Catch me some wax.'],
    steps: [
      kill('wick_crawler', 10, 'Kill 10 wick crawlers'),
      give(CHANDLER, [['corpse_wax', 8]], 'Bring Jutta 8 corpse wax', 'Still warm. Do not tell me where it was warm from.'),
    ],
    xp: [['firemaking', 6000], ['ranged', 3000]], coins: 900,
  }),
  tale({
    id: 'T43', name: 'Drownwood', giver: FERRY, skills: [['woodcutting', 72]], after: ['T41'],
    offer: ['My boat is mostly patches now. Only one wood here will not rot, having done all its rotting.'],
    tools: [['axe', 'A hatchet']],
    steps: [
      mine('drown_tree', 15, 'Fell 15 drownwood logs on the western shore'),
      give(FERRY, [['drownwood_logs', 15]], 'Bring Ketta 15 drownwood logs', 'She will float. I did not say for how long.'),
    ],
    xp: [['woodcutting', 9000], ['crafting', 3000]], coins: 1100,
  }),
  tale({
    id: 'T44', name: 'The Night Bell', giver: BELLMAN, combat: 70,
    offer: ['Nine of the clock and all is... someone lives in these houses. Lived. I ring so they know the hour.', 'They have started coming out to take the bell off me.'],
    steps: [
      kill('blank_townsman', 12, 'Clear 12 blank townsmen from the streets'),
      kill('ledger_hound', 8, 'Kill 8 warrant hounds'),
      talk(BELLMAN, 'Tell the Last Bellman the streets are clear', 'Then I will ring it properly. You are the first to hear it who could say their own name after.'),
    ],
    xp: [['strength', 8000], ['attack', 5000]], coins: 1300,
  }),
  tale({
    id: 'T45', name: 'The Limner\'s Chalk', giver: LIMNER, skills: [['mining', 70], ['draughtcraft', 68]],
    offer: ['I paint name boards. Fifty doors, fifty boards, and the paint will not stay.', 'Bone chalk underneath and inkcap on top. That ought to bite.'],
    tools: [['pickaxe', 'A pickaxe']],
    steps: [
      mine('chalk_rock', 10, 'Mine 10 bone chalk on the northern ridge'),
      mine('inkcap_herb', 6, 'Pick 6 inkcaps'),
      give(LIMNER, [['bone_chalk', 10], ['herb_inkcap', 6]], 'Bring Corin 10 bone chalk and 6 inkcaps', 'Watch. There. It holds... it holds... no. Longer than yesterday, though.'),
    ],
    xp: [['mining', 7000], ['draughtcraft', 6000]], coins: 1200,
  }),
  tale({
    id: 'T46', name: 'Salt Fish for the Watch', giver: BELLMAN, skills: [['fishing', 68], ['cooking', 70]], after: ['T44'],
    offer: ['A watch needs supper. Mine has been coming for some while.'],
    tools: [['harpoon', 'A harpoon']],
    steps: [
      cook('palefin', 10, 'Cook 10 palefin from the southern shallows'),
      give(BELLMAN, [['palefin', 10]], 'Bring the Last Bellman 10 cooked palefin', 'Sit. Eat one. A man should not have to eat alone on a street like this.'),
    ],
    xp: [['cooking', 8000], ['fishing', 6000]], coins: 1100,
  }),
  saga({
    id: 'S21', name: 'The Wick Mother', giver: CHANDLER, combat: 80, skills: [['firemaking', 60]], after: ['T41', 'T42'],
    offer: ['Every candle on this shore was dipped by the same hands, and they are not mine.', 'She keeps the drowned sitting round her like children. They cannot leave while she burns.'],
    steps: [
      kill('wick_crawler', 20, 'Snuff 20 wick crawlers so she comes looking for them'),
      give(CHANDLER, [['corpse_wax', 10]], 'Bring Jutta 10 corpse wax for a candle of your own', 'Carry it in. She will think you are one of hers until you are close.'),
      kill('wick_mother', 1, 'Put out the Wick Mother'),
      talk(CHANDLER, 'Tell Jutta the candles are out', 'All of them? Then why can I still see? ...Oh. Morning. I had forgotten it did that.'),
    ],
    xp: [['magic', 45000], ['firemaking', 25000], ['hitpoints', 15000]], coins: 7000,
  }),
  saga({
    id: 'S22', name: 'The Bailiff of No One', giver: BELLMAN, combat: 90, skills: [['smithing', 80]], after: ['T44'],
    offer: ['He goes door to door with a writ. Whoever answers is put out, and nobody has answered in a long time.', 'He has started knocking on mine.'],
    steps: [
      kill('blank_townsman', 20, 'Turn back 20 blank townsmen who walk for him'),
      kill('ledger_hound', 15, 'Kill 15 of his warrant hounds'),
      make('forge_chalkbone_buckler', 1, 'Forge a chalkbone buckler to meet him with'),
      kill('bailiff_of_none', 1, 'Serve notice on the Bailiff of No One'),
      talk(LIMNER, 'Show Corin the empty writ', 'No name on it. No name anywhere on it, and he served it fifty times.'),
    ],
    xp: [['defence', 45000], ['strength', 35000], ['smithing', 20000]], coins: 8000,
  }),
  saga({
    id: 'S23', name: 'The Scraping House', giver: LIMNER, combat: 95, skills: [['magic', 70]], after: ['S21', 'S22', 'T45'],
    offer: ['North of the town there is a yard full of frames with skins stretched on them, and somebody working late.', 'Whatever holds my paint off those boards is in there.'],
    steps: [
      kill('pumice_scribe', 20, 'Kill 20 pumice scribes at their desks'),
      kill('erased_shade', 15, 'Lay 15 pale shades to rest'),
      give(LIMNER, [['pumice_stone', 8]], 'Bring Corin 8 pumice stones', 'Worn hollow. Somebody has rubbed and rubbed at something that would not come away.'),
      kill('the_scraper', 1, 'Stop the Scraper'),
      talk(LIMNER, 'Tell Corin it is finished', 'One board has kept its paint. I did not choose the letters. Come and see, when you are ready for it.'),
    ],
    xp: [['magic', 55000], ['ranged', 40000], ['hitpoints', 25000]], coins: 10000,
  }),
  saga({
    id: CHAPTER_END, name: 'The Keeper of Hollowmere', giver: LIMNER, combat: 95, after: ['S20', 'S23'],
    offer: ['You wrote the Chronicle whole, they tell me. All but the holes. Ink will not sit on a hole.', 'What was cut out of it washed up here. One board has kept half a name, and it is a keeper\'s.'],
    steps: [
      kill('the_scraper', 1, 'Take the last parchings from the Scraper, who has not lain still'),
      give(LIMNER, [['bone_chalk', 10], ['pumice_stone', 6]], 'Bring Corin 10 bone chalk and 6 pumice to patch the page', 'Chalk into the hole, rubbed smooth. Now it is page again. Now it will take.'),
      talk(LIMNER, 'Read the board with Corin', 'A, N, N... Annis. Annis Thorne. Keeper of the hearth at Hollowmere.', 'Say it over on the boat. Do not stop saying it.'),
      talk('elder@Hollowmere', 'Give Elder Mabry the name', '...Say it again.', 'Annis. She took two sugars she could not afford and swore at the kindling. How did I lose that? Forty years.', 'Go on. I want to sit with her a while.'),
    ],
    xp: [['hitpoints', 60000], ['defence', 40000], ['magic', 40000]], coins: 15000, loot: [['scraper_edge', 1]],
  }),
];
