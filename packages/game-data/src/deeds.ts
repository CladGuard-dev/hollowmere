import type { z } from 'zod';
import type { Deed } from './schema.js';
import { tales } from './deeds-tales.js';
import { sagas } from './deeds-sagas.js';
import { sanctumDeeds } from './sanctum.js';
import { palehytheDeeds } from './palehythe.js';

/** Renown paid by each kind of deed. Only deeds give Renown; tasks, discoveries and achievements give Favour. */
export const RENOWN_BY_TIER = { errand: 1, tale: 3, saga: 6 } as const;
/** The starter courtyard's deed, and the guide who gives it. New characters start with it running. */
export const COURT_DEED = 'E00';
export const COURT_GUIDE = { npc: 'wren', home: "Wayfarer's Reach" } as const;
/** What the guide says when asked again, for each step that is not a conversation. */
export const COURT_HINTS: readonly string[] = [
  '',
  'The ash trees are just east of me. Tap one and keep at it.',
  "Tap the logs in your pack and choose Light. Stand on open ground, and don't mind if the first spark fails.",
  'The spring is to the south-east. Tap the ripples.',
  'The fire pit is by the spring. Tap it with the fish in your pack.',
  'The tin is in the rocks to the west. Tap one.',
  'The furnace is just north of the rocks. Tap it with the ore in your pack.',
  'Stand by the anvil, tap it, and choose the tin dagger.',
  'Tap the dagger in your pack to wield it.',
  'The pen is north of me. Tap a rat, then tap whatever it leaves behind.',
  'The chest is up by the gate. Tap it, then tap something in your pack to put it away.',
  'Open your Journal and choose Quests. It tells you what each job needs, and can pin it on your map.',
];
/** What all hundred deeds in the design add up to (283), and Palehythe's ten after them. */
export const MAX_RENOWN = 325;

/** What a character has, for judging whether a deed may be started. */
export interface DeedStanding { level(skill: string): number; combat: number; renown: number; done(id: string): boolean }

export interface DeedNeed { kind: 'skill' | 'combat' | 'deed' | 'renown'; key: string; need: number; have: number; met: boolean }

/** Every requirement of a deed, met or not. The server refuses a start unless all are met; the journal lists them. */
export function deedNeeds(deed: Deed, s: DeedStanding): DeedNeed[] {
  const out: DeedNeed[] = [];
  const add = (kind: DeedNeed['kind'], key: string, need: number, have: number) => out.push({ kind, key, need, have, met: have >= need });
  for (const [skill, level] of deed.requires.skills) add('skill', skill, level, s.level(skill));
  if (deed.requires.combat) add('combat', 'combat', deed.requires.combat, s.combat);
  for (const id of deed.requires.deeds) add('deed', id, 1, s.done(id) ? 1 : 0);
  if (deed.requires.renown) add('renown', 'renown', deed.requires.renown, s.renown);
  return out;
}

/**
 * The deeds that are built. Numbers follow the design spec. Every one here can be finished with today's
 * skills and places; a deed that is not built is not listed, so the journal never shows an empty entry.
 */
export const deeds: z.input<typeof Deed>[] = [
  {
    id: COURT_DEED, name: "The Wayfarer's Arrival", tier: 'errand', giver: COURT_GUIDE,
    offer: ['Never had a proper welcome, had you? My yard is open: show me you can feed and arm yourself.'],
    items: [{ tool: 'axe', label: 'A hatchet' }, { tool: 'net', label: 'A small net' }, { tool: 'tinderbox', label: 'A tinderbox' }, { tool: 'pickaxe', label: 'A pickaxe' }],
    steps: [
      { text: 'Talk to Wren the Guide', check: { kind: 'talk', ...COURT_GUIDE }, lines: ['Wren: There you are! The carter said a traveller was coming.', "Wren: Drag to look about you, pinch to come closer, and tap where you want to walk. Your belt already carries what a traveller can't do without.", 'Wren: Nobody goes through that gate who cannot feed themselves. Chop me a log off one of those ash trees.'] },
      { text: 'Chop an ash log', check: { kind: 'stat', stat: 'gather_ash_tree', gte: 1 } },
      { text: 'Light a fire: tap the logs in your pack, then Light', check: { kind: 'stat', stat: 'fires', gte: 1 } },
      { text: 'Catch a minnow at the spring', check: { kind: 'stat', stat: 'gather_minnow_shoal', gte: 1 } },
      { text: 'Cook the minnow at the fire pit', check: { kind: 'stat', stat: 'cook_minnow', gte: 1 } },
      { text: 'Mine a lump of tin ore', check: { kind: 'stat', stat: 'gather_tin_rock', gte: 1 } },
      { text: 'Smelt a tin bar at the furnace', check: { kind: 'stat', stat: 'smelt_tin_bar', gte: 1 } },
      { text: 'Forge a tin dagger at the anvil', check: { kind: 'stat', stat: 'make_forge_tin_dagger', gte: 1 } },
      { text: 'Wield your tin dagger', check: { kind: 'wear', item: 'tin_dagger' } },
      { text: 'Kill a courtyard rat in the pen, and take what it drops', check: { kind: 'stat', stat: 'kill_courtyard_rat', gte: 1 } },
      { text: 'Put something in the bank chest by the gate', check: { kind: 'stat', stat: 'deposits', gte: 1 } },
      { text: 'Open your Journal and look at Quests', check: { kind: 'stat', stat: 'journal_reads', gte: 1 } },
      { text: "Tell Wren you're ready", check: { kind: 'talk', ...COURT_GUIDE }, lines: ["Wren: You can feed yourself, arm yourself and hold your own. That'll do.", 'Wren: One thing before you go. The Ember Hearths are failing across Wyrdmere. Hollowmere\'s went cold a month ago, and the wild grows bolder every night.', 'Wren: And an odd thing. The carter who brought you in: I have known him for years, and this morning I cannot think of his name.', 'Wren: Take this for the road. The gate is yours: go up to Hollowmere and find Elder Mabry, in the south-east of the village.'] },
    ],
    reward: { coins: 100, items: [['tin_open_helm', 1], ['tin_buckler', 1], ['worn_wayfarer_cloak', 1], ['minnow', 5]] },
  },
  {
    id: 'E02', name: 'Copper and Grit', tier: 'errand', giver: { npc: 'inn', home: 'Cinderlea' },
    offer: ['Every stove in Cinderlea has gone hungry since the pit crew walked off.', 'The copper seam is a day\'s trudge, but the copper gang will not walk it until the stoves are lit. There is good tin just up the road. Cut some out to keep us going and bring it to me, and the village will remember who did.'],
    requires: { skills: [['mining', 5]] },
    items: [{ tool: 'pickaxe', label: 'A pickaxe' }, { item: 'tin_ore', qty: 6 }],
    steps: [
      { text: 'Mine 6 tin ore', check: { kind: 'stat', stat: 'gather_tin_rock', gte: 6 } },
      { text: 'Bring 6 tin ore to the innkeeper in Cinderlea', check: { kind: 'deliver', npc: 'inn', home: 'Cinderlea', items: [{ item: 'tin_ore', qty: 6 }] }, lines: ['Six good lumps, and no rubble packed in to make up the weight. You would be surprised how rare that is.'] },
    ],
    reward: { xp: [['mining', 300]], coins: 60 },
  },
  {
    id: 'E03', name: 'Duskwater Driftnets', tier: 'errand', giver: { npc: 'inn', home: 'Duskwater' },
    offer: ['The netters went out on the night tide and only two of them came home. Nobody fishes now.', 'I have guests to feed. Find a shoal, net me eight minnows, and ask nothing about the other boats.'],
    requires: { skills: [['fishing', 5]] },
    items: [{ tool: 'net', label: 'A small net' }, { item: 'raw_minnow', qty: 8 }],
    steps: [
      { text: 'Net 8 minnows', check: { kind: 'stat', stat: 'gather_minnow_shoal', gte: 8 } },
      { text: 'Take 8 raw minnows to the innkeeper in Duskwater', check: { kind: 'deliver', npc: 'inn', home: 'Duskwater', items: [{ item: 'raw_minnow', qty: 8 }] }, lines: ['Fresh. Good. Sit by the fire a while, and keep your eyes off the water after dark.'] },
    ],
    reward: { xp: [['fishing', 300]], coins: 60 },
  },
  {
    id: 'E05', name: 'The Forager\'s Satchel', tier: 'errand', giver: { npc: 'inn', home: 'Gorsefield' },
    offer: ['The basket weaver\'s hands have gone. She cannot split a withy, and her shelves are bare.', 'Bring me ten ash logs, cut clean, and I will see she has something to work.'],
    requires: { skills: [['woodcutting', 10]] },
    items: [{ tool: 'axe', label: 'A hatchet' }, { item: 'ash_logs', qty: 10 }],
    steps: [
      { text: 'Chop 10 ash logs', check: { kind: 'stat', stat: 'gather_ash_tree', gte: 10 } },
      { text: 'Carry 10 ash logs to the innkeeper in Gorsefield', check: { kind: 'deliver', npc: 'inn', home: 'Gorsefield', items: [{ item: 'ash_logs', qty: 10 }] }, lines: ['Straight grain, too. She will cry over these, and pretend it is the sawdust.'] },
    ],
    reward: { xp: [['woodcutting', 350]], coins: 70 },
  },
  {
    id: 'E07', name: 'Hearthside Embers', tier: 'errand', giver: { npc: 'inn', home: 'Varnholt' },
    offer: ['The lamps fail and the watch will not walk the common in the dark. Three gone missing this month.', 'Light five fires. Let whatever is out there see that Varnholt is awake.'],
    requires: { skills: [['firemaking', 10]] },
    items: [{ tool: 'tinderbox', label: 'A tinderbox' }, { item: 'ash_logs', qty: 5 }],
    steps: [
      { text: 'Light 5 fires', check: { kind: 'stat', stat: 'fires', gte: 5 } },
      { text: 'Tell the innkeeper in Varnholt the fires are lit', check: { kind: 'talk', npc: 'inn', home: 'Varnholt' }, lines: ['I saw them from the window. First night in a month I have not barred the shutters.', '"Three went missing, I told you. This morning I can only name two of them."'] },
    ],
    reward: { xp: [['firemaking', 350]], coins: 70 },
  },
  {
    id: 'E23', name: 'The Toll Collector\'s Favour', tier: 'errand', giver: { npc: 'captain', home: 'Kestrelgate' },
    offer: ['My toll collector will not leave the gatehouse. Boars took his mule, and he swears they took it on purpose.', 'Kill five of them on the Kestrelgate side. I want the road open by nightfall.'],
    requires: { combat: 8 },
    steps: [
      { text: 'Kill 5 woodland boars', check: { kind: 'stat', stat: 'kill_boar', gte: 5 } },
      { text: 'Report to the captain in Kestrelgate', check: { kind: 'talk', npc: 'captain', home: 'Kestrelgate' }, lines: ['Five. He will want to see the tusks, and I will tell him to go and look for himself.'] },
    ],
    reward: { xp: [['attack', 150], ['strength', 150], ['defence', 150]], coins: 90 },
  },
  /* ----- Thistlecombe ----- */
  {
    id: 'E01', name: "The Miller's Measure", tier: 'errand', giver: { npc: 'miller', home: 'Thistlecombe' },
    offer: ['The Reeve says my measure runs short. He says it loudly, in the square, where people who owe me money can hear.', 'Feed his table something that never went through my hopper, and let him chew on that while he counts.'],
    items: [{ tool: 'net', label: 'A small net' }, { item: 'minnow', qty: 3 }],
    steps: [
      { text: 'Net 3 minnows', check: { kind: 'stat', stat: 'gather_minnow_shoal', gte: 3 } },
      { text: 'Cook 3 minnows on a fire or range', check: { kind: 'stat', stat: 'cook_minnow', gte: 3 } },
      { text: 'Take 3 cooked minnows to the Reeve in Thistlecombe', check: { kind: 'deliver', npc: 'reeve', home: 'Thistlecombe', items: [{ item: 'minnow', qty: 3 }] }, lines: ['He eats the lot without looking at you. "Tell the miller the measure stands. For this month."'] },
      { text: 'Tell the miller in Thistlecombe', check: { kind: 'talk', npc: 'miller', home: 'Thistlecombe' }, lines: ['This month. That is how he keeps a man. Here, use the hopper when you like, and do not ask what else goes through it.'] },
    ],
    reward: { xp: [['cooking', 250]], coins: 40 },
  },
  {
    id: 'E10', name: "The Baker's Yeast", tier: 'errand', giver: { npc: 'inn', home: 'Thistlecombe' },
    offer: ['The old baker hanged himself in the autumn and nobody has fed his yeast since. It is nearly dead.', 'It wants warmth and fish broth, the way he did it. Do not make that face.'],
    requires: { skills: [['cooking', 10]] },
    items: [{ item: 'raw_minnow', qty: 5 }, { item: 'ash_logs', qty: 3 }],
    steps: [
      { text: 'Light 3 fires to warm the bakehouse stones', check: { kind: 'stat', stat: 'fires', gte: 3 } },
      { text: 'Take 5 raw minnows to the innkeeper in Thistlecombe', check: { kind: 'deliver', npc: 'inn', home: 'Thistlecombe', items: [{ item: 'raw_minnow', qty: 5 }] }, lines: ['It is bubbling. God help me, it is bubbling. Come to the crock each day and take what you can carry, up to five.'] },
    ],
    reward: { xp: [['cooking', 300]], coins: 50 },
  },
  {
    id: 'E29', name: 'Cellar Rats', tier: 'errand', giver: { npc: 'reeve', home: 'Thistlecombe' },
    offer: ['The tavern cellar is lost to rats. Big ones. The potboy went down for a cask and came up short two fingers.', 'Kill six where they come up behind the inn. Do it, and the cellar store is as much yours as anyone\'s.'],
    requires: { combat: 12 },
    steps: [
      { text: 'Kill 6 cellar rats behind the Thistlecombe inn', check: { kind: 'stat', stat: 'kill_cellar_rat', gte: 6 } },
      { text: 'Tell the Reeve in Thistlecombe', check: { kind: 'talk', npc: 'reeve', home: 'Thistlecombe' }, lines: ['Six, and you still have your fingers. The cellar doors are unbarred to you. Do not ask about the smell in the far corner.'] },
    ],
    reward: { xp: [['attack', 120], ['strength', 120], ['defence', 120]], coins: 80 },
  },
  /* ----- Fernwick ----- */
  {
    id: 'E04', name: 'Patchwork Courier', tier: 'errand', giver: { npc: 'courier', home: 'Fernwick' },
    offer: ['Three couriers quit this round and the fourth is in the ditch with a broken jaw. I do not ask what is in the parcels. Neither will you.', 'Cinderlea first. Then come back and tell me you are still alive.'],
    steps: [
      { text: 'Take word to the innkeeper in Cinderlea', check: { kind: 'talk', npc: 'inn', home: 'Cinderlea' }, lines: ['She reads the knot on the cord and goes pale. "Tell Fernwick it is paid. Tell them never to send that knot again."'] },
      { text: 'Report back to the courier in Fernwick', check: { kind: 'talk', npc: 'courier', home: 'Fernwick' }, lines: ['Paid? Good. You have earned the gap in the wall. It comes out in Thistlecombe, and it is faster than any road with witnesses on it.'] },
    ],
    reward: { coins: 90 },
  },
  {
    id: 'E14', name: "The Tanner's Salt", tier: 'errand', giver: { npc: 'tanner', home: 'Fernwick' },
    offer: ['My salt came up the road mixed with sand, too little left to save a bad hide, and mine are turning. You can smell it from the well.', 'Bring me hides that have not started to weep, and I will let you at the vat.'],
    requires: { skills: [['crafting', 14]] },
    items: [{ item: 'leather_hide', qty: 4 }],
    steps: [
      { text: 'Kill 4 woodland boars', check: { kind: 'stat', stat: 'kill_boar', gte: 4 } },
      { text: 'Take 4 leather to the tanner in Fernwick', check: { kind: 'deliver', npc: 'tanner', home: 'Fernwick', items: [{ item: 'leather_hide', qty: 4 }] }, lines: ['Clean off the bone. Use the vat when you like. Salt is on me, what there is of it.'] },
    ],
    reward: { xp: [['crafting', 350]], coins: 60 },
  },
  {
    id: 'E27', name: "The Fletcher's Feathers", tier: 'errand', giver: { npc: 'fletcher', home: 'Fernwick' },
    offer: ['Something took every goose in Fernwick in one night and left the heads. No geese, no flights.', 'Carve me shafts while I work out what to fletch them with.'],
    requires: { skills: [['fletching', 15]] },
    items: [{ tool: 'knife', label: 'A fletching knife' }, { item: 'ash_shafts', qty: 60 }],
    steps: [
      { text: 'Bring 60 ash arrow shafts to the fletcher in Fernwick', check: { kind: 'deliver', npc: 'fletcher', home: 'Fernwick', items: [{ item: 'ash_shafts', qty: 60 }] }, lines: ['Straight. Better than I cut with these hands. My bench is yours, and my jigs waste less wood than your knee does.', '"Flights? Crow will have to do. They owe me."'] },
    ],
    reward: { xp: [['fletching', 400]], coins: 60 },
  },
  {
    id: 'E36', name: 'Pickled Vegetables', tier: 'errand', giver: { npc: 'inn', home: 'Fernwick' },
    offer: ['Last winter we ate the seed corn, then the dog. I mean to have the vat full before the next one.', 'Cook me fish to salt down with the roots. Then the vat is open to anyone who helped fill it.'],
    requires: { skills: [['cooking', 22]] },
    items: [{ item: 'pike', qty: 6 }],
    steps: [
      { text: 'Cook 6 pike', check: { kind: 'stat', stat: 'cook_pike', gte: 6 } },
      { text: 'Take 6 cooked pike to the innkeeper in Fernwick', check: { kind: 'deliver', npc: 'inn', home: 'Fernwick', items: [{ item: 'pike', qty: 6 }] }, lines: ['That is a month nobody starves. The brine vat is yours to use. Weight the lid. Things float.'] },
    ],
    reward: { xp: [['cooking', 500]], coins: 80 },
  },
  {
    id: 'E19', name: "The Apothecary's Vial", tier: 'errand', giver: { npc: 'apothecary', home: 'Thistlecombe' },
    offer: ['Three of my patients died of the cure. It was not the herb. It was what was still in the glass from the week before.', 'Brew me draughts that are clean, and I will know you can be trusted near my basin.'],
    requires: { skills: [['draughtcraft', 12]] },
    items: [{ item: 'marshwort_draught', qty: 5 }],
    steps: [
      { text: 'Brew 5 marshwort draughts', check: { kind: 'stat', stat: 'make_brew_marshwort_draught', gte: 5 } },
      { text: 'Take 5 marshwort draughts to the apothecary in Thistlecombe', check: { kind: 'deliver', npc: 'apothecary', home: 'Thistlecombe', items: [{ item: 'marshwort_draught', qty: 5 }] }, lines: ['Clear to the bottom. No hair, no grit, no tooth.', 'The rack is washed each dawn. Take your share of glass. Bring none of it back dirty.'] },
    ],
    reward: { xp: [['draughtcraft', 350]], coins: 60 },
  },
  /* ----- Larkhollow ----- */
  {
    id: 'E35', name: "The Herbalist's Pestle", tier: 'errand', giver: { npc: 'herbalist', home: 'Larkhollow' },
    offer: ['My hands will not close round the pestle any more. Forty years of grinding, and they curl like dead spiders.', 'Show me you can brew a gallows ward that would hold, and the old stone goes with you. It wastes nothing.'],
    requires: { skills: [['draughtcraft', 20]] },
    items: [{ item: 'gallows_ward', qty: 4 }],
    steps: [
      { text: 'Brew 4 gallows wards', check: { kind: 'stat', stat: 'make_brew_gallows_ward', gte: 4 } },
      { text: 'Take 4 gallows wards to the herbalist in Larkhollow', check: { kind: 'deliver', npc: 'herbalist', home: 'Larkhollow', items: [{ item: 'gallows_ward', qty: 4 }] }, lines: ['Bitter as it should be. Hang the mortar on your belt.', 'Three herbs will do the work of four in it. Do not wash it. The black is the good part.'] },
    ],
    reward: { xp: [['draughtcraft', 700]], coins: 100 },
  },
  {
    id: 'E12', name: 'Larkhollow Spindle', tier: 'errand', giver: { npc: 'spinner', home: 'Larkhollow' },
    offer: ['My daughter span for the whole village. She went to the city with a wool buyer and has not written.', 'The wheel stands idle. Bring me thread and show me your hands are not useless.'],
    requires: { skills: [['crafting', 10]] },
    items: [{ item: 'woolweave_thread', qty: 8 }],
    steps: [
      { text: 'Take 8 wool to the spinner in Larkhollow', check: { kind: 'deliver', npc: 'spinner', home: 'Larkhollow', items: [{ item: 'woolweave_thread', qty: 8 }] }, lines: ['Hm. Burrs and dung, but it will do. Sit at the wheel whenever you like. She will not be wanting it.'] },
    ],
    reward: { xp: [['crafting', 350]], coins: 60 },
  },
  {
    id: 'E22', name: 'Sheepfold Stakes', tier: 'errand', giver: { npc: 'shepherd', home: 'Larkhollow' },
    offer: ['Lost nine ewes through a fence that was sound at dusk. No blood. Just the stakes pulled up and laid out in a row.', 'Cut me new ones. I will drive them deeper this time.'],
    requires: { skills: [['woodcutting', 10]] },
    items: [{ tool: 'axe', label: 'A hatchet' }, { item: 'ash_logs', qty: 12 }],
    steps: [
      { text: 'Carry 12 ash logs to the shepherd in Larkhollow', check: { kind: 'deliver', npc: 'shepherd', home: 'Larkhollow', items: [{ item: 'ash_logs', qty: 12 }] }, lines: ["That'll hold, or it won't. Use my stiles down to Kestrelgate. Shut your eyes past the third field."] },
    ],
    reward: { xp: [['woodcutting', 350]], coins: 70 },
  },
  /* ----- Pebblecross ----- */
  {
    id: 'E11', name: 'Pebblecross Shingle', tier: 'errand', giver: { npc: 'mason', home: 'Pebblecross' },
    offer: ['Every grave in Pebblecross wants edging with shingle, and there have been a lot of graves.', 'Break me tin spoil from the rocks. The stone around it is what I am after.'],
    requires: { skills: [['mining', 15]] },
    items: [{ tool: 'pickaxe', label: 'A pickaxe' }, { item: 'tin_ore', qty: 12 }],
    steps: [
      { text: 'Mine 12 tin ore', check: { kind: 'stat', stat: 'gather_tin_rock', gte: 12 } },
      { text: 'Take 12 tin ore to the mason in Pebblecross', check: { kind: 'deliver', npc: 'mason', home: 'Pebblecross', items: [{ item: 'tin_ore', qty: 12 }] }, lines: ['Good weight. The crushing basin will take your ore and give you points for it, if you have something that wants a point in it.', '"Three of the old stones have gone smooth. I cut those names myself, and I cannot tell you what they were."'] },
    ],
    reward: { xp: [['mining', 400]], coins: 70 },
  },
  {
    id: 'E06', name: 'Reedholm Tether', tier: 'errand', giver: { npc: 'boatman', home: 'Reedholm' },
    offer: ['My brother tied his dugout to a rotten post. We found the post.', 'Ash will hold where willow did not. Bring me enough for two moorings, one here and one at the far end.'],
    requires: { skills: [['woodcutting', 8]] },
    items: [{ tool: 'axe', label: 'An axe' }, { item: 'ash_logs', qty: 10 }],
    steps: [
      { text: 'Take 10 ash logs to the boatman in Reedholm', check: { kind: 'deliver', npc: 'boatman', home: 'Reedholm', items: [{ item: 'ash_logs', qty: 10 }] }, lines: ['That will hold. Take the dugout to Mossbank when you need it, and do not look over the side after dusk.'] },
    ],
    reward: { xp: [['woodcutting', 300]], coins: 60 },
  },
  {
    id: 'E08', name: 'Muddy Boots', tier: 'errand', giver: { npc: 'crofter', home: 'Mossbank' },
    offer: ['Mudlings come up through the beds at night and take the seed with them. I have not slept since the first frost.', 'Put four of them back in the ground. Any four. They all look like the one that bit me.'],
    items: [],
    steps: [
      { text: 'Kill 4 mudlings', check: { kind: 'stat', stat: 'kill_mudling', gte: 4 } },
      { text: 'Tell the crofter in Mossbank', check: { kind: 'talk', npc: 'crofter', home: 'Mossbank' }, lines: ['Four. Good. Use my soil bed: six of a crop in, one seed out. Waste nothing, the ground does not.'] },
    ],
    reward: { xp: [['farming', 250]], coins: 40 },
  },
  {
    id: 'E09', name: 'The Watchman\'s Tallow', tier: 'errand', giver: { npc: 'watchman', home: 'Kestrelgate' },
    offer: ['The night watch burns tallow by the pound and the quartermaster drinks the wick money.', 'Spin me wicks from wool. Six good threads, and the ladder behind the gatehouse never saw you.'],
    requires: { skills: [['crafting', 12]] },
    items: [{ item: 'woolweave_thread', qty: 6 }],
    steps: [
      { text: 'Take 6 woolweave threads to the watchman in Kestrelgate', check: { kind: 'deliver', npc: 'watchman', home: 'Kestrelgate', items: [{ item: 'woolweave_thread', qty: 6 }] }, lines: ['These will burn. The ladder goes over the wall and a long way further than it should. Brackenford at the bottom of it. Tell nobody.'] },
    ],
    reward: { xp: [['crafting', 350]], coins: 60 },
  },
  {
    id: 'E13', name: 'Cinderlea Slag', tier: 'errand', giver: { npc: 'slagger', home: 'Cinderlea' },
    offer: ['Nothing in Cinderlea has been forged since the big anvil cracked and took Dorran\'s foot with it.', 'I have a smaller one at the East Pit and nothing to patch its face with. Five tin bars.'],
    requires: { skills: [['smithing', 12]] },
    items: [{ item: 'tin_bar', qty: 5 }],
    steps: [
      { text: 'Take 5 tin bars to the slagger in Cinderlea', check: { kind: 'deliver', npc: 'slagger', home: 'Cinderlea', items: [{ item: 'tin_bar', qty: 5 }] }, lines: ['She will ring again. The East Pit anvil is there for whoever has a hammer, and you first.'] },
    ],
    reward: { xp: [['smithing', 350]], coins: 60 },
  },
  {
    id: 'E15', name: 'Bramble Tenders', tier: 'errand', giver: { npc: 'orchardman', home: 'Aldermere' },
    offer: ['The orchard gate rotted shut the year they hanged the last gardener from it.', 'Twelve oak logs and I hang a new one. The path behind runs further than the city knows.'],
    requires: { skills: [['woodcutting', 15]] },
    items: [{ tool: 'axe', label: 'An axe' }, { item: 'oak_logs', qty: 12 }],
    steps: [
      { text: 'Take 12 oak logs to the orchardman in Aldermere', check: { kind: 'deliver', npc: 'orchardman', home: 'Aldermere', items: [{ item: 'oak_logs', qty: 12 }] }, lines: ['Swings clean. Through the gate and along the old hedge, and you come out at Stonereach.'] },
    ],
    reward: { xp: [['woodcutting', 450]], coins: 70 },
  },
  {
    id: 'E16', name: 'The Stonereach Chisel', tier: 'errand', giver: { npc: 'reeve', home: 'Stonereach' },
    offer: ['Our masons bank their tools in town and lose half the light walking there and back.', 'The depot at the workings wants new fittings, and somewhere safe to leave their chisels. Copper, fifteen ore, and you may use it too.'],
    requires: { skills: [['mining', 18]] },
    items: [{ tool: 'pickaxe', label: 'A pickaxe' }, { item: 'copper_ore', qty: 15 }],
    steps: [
      { text: 'Take 15 copper ore to the Reeve in Stonereach', check: { kind: 'deliver', npc: 'reeve', home: 'Stonereach', items: [{ item: 'copper_ore', qty: 15 }] }, lines: ['The depot is fitted. Your strongbox is as safe there as in the bank, which is to say the same men guard it.'] },
    ],
    reward: { xp: [['mining', 500]], coins: 80 },
  },
  {
    id: 'E17', name: 'Riverbank Traps', tier: 'errand', giver: { npc: 'trapper', home: 'Reedholm' },
    offer: ['Something has been emptying my traps and leaving them neatly closed. That is not an otter.', 'Bring me pike so I can bait them heavy and sit up with a gaff.'],
    requires: { skills: [['fishing', 15]] },
    items: [{ tool: 'rod', label: 'A rod' }, { item: 'raw_pike', qty: 8 }],
    steps: [
      { text: 'Take 8 raw pike to the trapper in Reedholm', check: { kind: 'deliver', npc: 'trapper', home: 'Reedholm', items: [{ item: 'raw_pike', qty: 8 }] }, lines: ['I sat up. I will not say what I saw. The traps are full again, so take your share each day and go before dark.'] },
    ],
    reward: { xp: [['fishing', 450]], coins: 70 },
  },
  {
    id: 'E18', name: 'The Smuggler\'s Crevice', tier: 'errand', giver: { npc: 'smuggler', home: 'Duskwater' },
    offer: ['There is a split in the rock that comes out past Gorsefield. Very useful to a person who dislikes tollgates.', 'Wolves have denned in my end of it. Five dead ones and you can use it as if you were family.'],
    requires: { combat: 15 },
    items: [],
    steps: [
      { text: 'Kill 5 thornwolves', check: { kind: 'stat', stat: 'kill_thornwolf', gte: 5 } },
      { text: 'Tell the smuggler in Duskwater', check: { kind: 'talk', npc: 'smuggler', home: 'Duskwater' }, lines: ['Five. The crevice is yours. If you meet my cousin halfway, you have not.'] },
    ],
    reward: { xp: [['attack', 150], ['strength', 150], ['defence', 150]], coins: 90 },
  },
  {
    id: 'E20', name: 'The Timber Yard Ledger', tier: 'errand', giver: { npc: 'sawyer', home: 'Gorsefield' },
    offer: ['The ledger says twenty oak came into this yard. The yard says none did. The man who wrote it has left in a hurry.', 'Make the ledger true and I will let you at my planer.'],
    requires: { skills: [['woodcutting', 18]] },
    items: [{ tool: 'axe', label: 'An axe' }, { item: 'oak_logs', qty: 20 }],
    steps: [
      { text: 'Take 20 oak logs to the sawyer in Gorsefield', check: { kind: 'deliver', npc: 'sawyer', home: 'Gorsefield', items: [{ item: 'oak_logs', qty: 20 }] }, lines: ['Twenty. The book balances and nobody hangs. The planer takes the hard woods; mind your fingers, it has had a few.', '"Queer thing. He signed every page of that ledger, and now there is a clean gap wherever he signed."'] },
    ],
    reward: { xp: [['woodcutting', 550]], coins: 90 },
  },
  {
    id: 'E21', name: 'Embervale Cinders', tier: 'errand', giver: { npc: 'reeve', home: 'Embervale' },
    offer: ['The kiln has been cold since the potter was found inside it. We do not discuss how.', 'Keep ten fires going about the town until the damp is out of the bricks, then tell me.'],
    requires: { skills: [['firemaking', 20]] },
    items: [{ tool: 'tinderbox', label: 'A tinderbox' }, { item: 'oak_logs', qty: 10 }],
    steps: [
      { text: 'Light 10 fires', check: { kind: 'stat', stat: 'fires', gte: 10 } },
      { text: 'Tell the Reeve in Embervale', check: { kind: 'talk', npc: 'reeve', home: 'Embervale' }, lines: ['The bricks are dry. The kiln is yours to fire. Look inside before you light it.'] },
    ],
    reward: { xp: [['firemaking', 600]], coins: 80 },
  },
  {
    id: 'E24', name: 'Bog Iron Seams', tier: 'errand', giver: { npc: 'bogwife', home: 'Mossbank' },
    offer: ['There is iron sweating up through the peat again. My husband dug it, until the bog dug him.', 'Bring me eighteen iron ore to shore the old cut and you can help yourself from it.'],
    requires: { skills: [['mining', 22]] },
    items: [{ tool: 'pickaxe', label: 'A pickaxe' }, { item: 'iron_ore', qty: 18 }],
    steps: [
      { text: 'Take 18 iron ore to the bogwife in Mossbank', check: { kind: 'deliver', npc: 'bogwife', home: 'Mossbank', items: [{ item: 'iron_ore', qty: 18 }] }, lines: ['The cut will stand. Take what surfaces each day. Leave anything that surfaces wearing a ring.'] },
    ],
    reward: { xp: [['mining', 700]], coins: 110 },
  },
  {
    id: 'E25', name: 'Salted Herring', tier: 'errand', giver: { npc: 'salter', home: 'Duskwater' },
    offer: ['We call them herring. They are not herring. Eat enough and you stop asking.', 'Ten pike for the racks and the smokehouse fire is yours.'],
    requires: { skills: [['cooking', 20], ['fishing', 20]] },
    items: [{ tool: 'rod', label: 'A rod' }, { item: 'raw_pike', qty: 10 }],
    steps: [
      { text: 'Take 10 raw pike to the salter in Duskwater', check: { kind: 'deliver', npc: 'salter', home: 'Duskwater', items: [{ item: 'raw_pike', qty: 10 }] }, lines: ['Hung and smoking. Use the house when you like; nothing burns in there, not even the things that should.'] },
    ],
    reward: { xp: [['cooking', 350], ['fishing', 350]], coins: 100 },
  },
  {
    id: 'E26', name: 'The Varnholt Steelyard', tier: 'errand', giver: { npc: 'steelman', home: 'Varnholt' },
    offer: ['Half the blades in this city came off dead men and nobody wants them back.', 'Give me eight tin bars for a lining and the basin will melt the dead men down.'],
    requires: { skills: [['smithing', 20]] },
    items: [{ item: 'tin_bar', qty: 8 }],
    steps: [
      { text: 'Take 8 tin bars to the steelman in Varnholt', check: { kind: 'deliver', npc: 'steelman', home: 'Varnholt', items: [{ item: 'tin_bar', qty: 8 }] }, lines: ['Lined. Two short blades in, one bar out. You lose half. They always lose half.'] },
    ],
    reward: { xp: [['smithing', 700]], coins: 110 },
  },
  {
    id: 'E28', name: 'The Rookery Perch', tier: 'errand', giver: { npc: 'rookkeeper', home: 'Kestrelgate' },
    offer: ['The rooks nest on the upper walk and the walk has not been walked since one of the guard went off it.', 'Build them new perches further along. Sixteen oak. After that the way is clear, mostly.'],
    requires: { skills: [['woodcutting', 22]] },
    items: [{ tool: 'axe', label: 'An axe' }, { item: 'oak_logs', qty: 16 }],
    steps: [
      { text: 'Take 16 oak logs to the rook keeper in Kestrelgate', check: { kind: 'deliver', npc: 'rookkeeper', home: 'Kestrelgate', items: [{ item: 'oak_logs', qty: 16 }] }, lines: ['They have moved. Along the wall, down the far stair, and you are most of the way to Owlbrook.'] },
    ],
    reward: { xp: [['woodcutting', 700]], coins: 100 },
  },
  {
    id: 'E30', name: 'The Clay Basin Shovel', tier: 'errand', giver: { npc: 'potter', home: 'Aldermere' },
    offer: ['My shovel drops half of what it lifts, and my pit throws up more than clay. Stones. The pretty kind, that people get knifed over.', 'Bring six woolweave threads for sieves and we will share what the sieves catch.'],
    requires: { skills: [['crafting', 20]] },
    items: [{ item: 'woolweave_thread', qty: 6 }],
    steps: [
      { text: 'Take 6 woolweave threads to the potter in Aldermere', check: { kind: 'deliver', npc: 'potter', home: 'Aldermere', items: [{ item: 'woolweave_thread', qty: 6 }] }, lines: ['Fine mesh. One stone a day is yours from the basin. Do not take two. I count.'] },
    ],
    reward: { xp: [['crafting', 700]], coins: 90 },
  },
  {
    id: 'E31', name: 'The Charcoal Burner', tier: 'errand', giver: { npc: 'burner', home: 'Cinderlea' },
    offer: ['Coal costs more than bread and the burner before me breathed his own smoke to death.', 'Fifteen oak to prime the kilns. Then burn your own and save your purse.'],
    requires: { skills: [['firemaking', 22]] },
    items: [{ tool: 'tinderbox', label: 'A tinderbox' }, { item: 'oak_logs', qty: 15 }],
    steps: [
      { text: 'Take 15 oak logs to the burner in Cinderlea', check: { kind: 'deliver', npc: 'burner', home: 'Cinderlea', items: [{ item: 'oak_logs', qty: 15 }] }, lines: ['Caught. Four logs in, one coal out. Stand upwind.'] },
    ],
    reward: { xp: [['firemaking', 700]], coins: 90 },
  },
  {
    id: 'E33', name: 'The Stable Master\'s Halter', tier: 'errand', giver: { npc: 'ostler', home: 'Gorsefield' },
    offer: ['No horse has stayed in my stable since the wolves learned the latch.', 'Kill eight of them. There is a strongroom behind the stalls doing nothing but keeping oats dry.'],
    requires: { combat: 20 },
    items: [],
    steps: [
      { text: 'Kill 8 thornwolves', check: { kind: 'stat', stat: 'kill_thornwolf', gte: 8 } },
      { text: 'Tell the ostler in Gorsefield', check: { kind: 'talk', npc: 'ostler', home: 'Gorsefield' }, lines: ['Eight. The strongroom is yours to use. The oats can get wet.'] },
    ],
    reward: { xp: [['attack', 250], ['strength', 250], ['defence', 250]], coins: 120 },
  },
  {
    id: 'E34', name: 'Sedge Weaving', tier: 'errand', giver: { npc: 'weaver', home: 'Reedholm' },
    offer: ['Five children share one blanket in this house, and every other loom between here and the city charges by the breath.', 'Mine is broken. Eight woolweave threads to restring it and it is free to you for life. Mine or yours, whichever ends first.'],
    requires: { skills: [['crafting', 24]] },
    items: [{ item: 'woolweave_thread', qty: 8 }],
    steps: [
      { text: 'Take 8 woolweave threads to the weaver in Reedholm', check: { kind: 'deliver', npc: 'weaver', home: 'Reedholm', items: [{ item: 'woolweave_thread', qty: 8 }] }, lines: ['Strung tight. Weave what you like on it.'] },
    ],
    reward: { xp: [['crafting', 850]], coins: 110 },
  },
  {
    id: 'E37', name: 'Stonereach Grout', tier: 'errand', giver: { npc: 'mason', home: 'Stonereach' },
    offer: ['Without grout the wall round the pit mouth falls down every night, and something comes up through the gap. The grinder is seized with something that used to be a sleeve.', 'Twelve bronze bars for new teeth. It grinds iron as happily as stone.'],
    requires: { skills: [['mining', 25]] },
    items: [{ item: 'bronze_bar', qty: 12 }],
    steps: [
      { text: 'Take 12 bronze bars to the mason in Stonereach', check: { kind: 'deliver', npc: 'mason', home: 'Stonereach', items: [{ item: 'bronze_bar', qty: 12 }] }, lines: ['Turning. Two ore in and it spits points. Feed it nothing else.'] },
    ],
    reward: { xp: [['mining', 850]], coins: 120 },
  },
  {
    id: 'E38', name: 'Orchard Pruning', tier: 'errand', giver: { npc: 'orchardman', home: 'Aldermere' },
    offer: ['Blight in the far rows. It goes from the branch to the man who cuts it, the old women say.', 'Bring me twelve sweetcorn to feed the heap and I will teach you what rots into seed.'],
    requires: { skills: [['farming', 25]] },
    items: [{ item: 'sweetcorn', qty: 12 }],
    steps: [
      { text: 'Take 12 sweetcorn to the orchardman in Aldermere', check: { kind: 'deliver', npc: 'orchardman', home: 'Aldermere', items: [{ item: 'sweetcorn', qty: 12 }] }, lines: ['Smells right. The bin takes your crop and gives back its seed. Do not dig deep in it.'] },
    ],
    reward: { xp: [['farming', 900]], coins: 120 },
  },
  {
    id: 'E39', name: 'The Hearthkeeper\'s Iron', tier: 'errand', giver: { npc: 'reeve', home: 'Embervale' },
    offer: ['The keeper of the town forge burned half the winter coal in one night, trying to warm someone already cold.', 'Twelve iron bars to mend the bellows. With good bellows she takes two bars of black steel at once.'],
    requires: { skills: [['smithing', 25]] },
    items: [{ tool: 'hammer', label: 'A hammer' }, { item: 'iron_bar', qty: 12 }],
    steps: [
      { text: 'Take 12 iron bars to the Reeve in Embervale', check: { kind: 'deliver', npc: 'reeve', home: 'Embervale', items: [{ item: 'iron_bar', qty: 12 }] }, lines: ['She draws like a young woman. Two bars to a heat.'] },
    ],
    reward: { xp: [['smithing', 900]], coins: 130 },
  },
  {
    id: 'E40', name: 'The Deepwild Boundary Ward', tier: 'errand', giver: { npc: 'reeve', home: 'Thistlecombe' },
    offer: ['The ward stone at the south Deepwild gate has gone dark. Things have been standing at the line, looking.', 'Bring me a fire orb and a water orb to set in it. Then the beacon will carry you there when you are needed.'],
    requires: { skills: [['magic', 20]] },
    items: [{ item: 'fire_orb', qty: 1 }, { item: 'water_orb', qty: 1 }],
    steps: [
      { text: 'Take a fire orb and a water orb to the Reeve in Thistlecombe', check: { kind: 'deliver', npc: 'reeve', home: 'Thistlecombe', items: [{ item: 'fire_orb', qty: 1 }, { item: 'water_orb', qty: 1 }] }, lines: ['It is lit. The beacon goes to the gate and back. What waits past the gate is your own affair.', '"The old stone had a warden\'s name cut in it. It is bare now. I would have sworn to that name a week ago."'] },
    ],
    reward: { xp: [['magic', 1000]], coins: 130 },
  },
  /* ----- Hollowmere: work for someone who has only just come up through the gate. ----- */
  {
    id: 'E41', name: 'Cold Larder', tier: 'errand', giver: { npc: 'inn', home: 'Hollowmere' },
    offer: ['The hearth went out and took the heat with it. I have a house full of people sleeping in their boots.', 'Cut me six ash logs. I will burn them in the kitchen stove and pretend it is the same thing.'],
    items: [{ tool: 'axe', label: 'A hatchet' }, { item: 'ash_logs', qty: 6 }],
    steps: [
      { text: 'Chop 6 ash logs', check: { kind: 'stat', stat: 'gather_ash_tree', gte: 6 } },
      { text: 'Carry 6 ash logs to Hesta the innkeeper in Hollowmere', check: { kind: 'deliver', npc: 'inn', home: 'Hollowmere', items: [{ item: 'ash_logs', qty: 6 }] }, lines: ['That will see us to morning. Ask Mabry who kept that hearth, and watch his face. He knew her forty years.'] },
    ],
    reward: { xp: [['woodcutting', 200]], coins: 30 },
  },
  {
    id: 'E42', name: 'Bars on the Shutters', tier: 'errand', giver: { npc: 'smith', home: 'Hollowmere' },
    offer: ['Folk want their shutters barred and I have nothing to bar them with.', 'Dig me four tin ore, run two bars out of my furnace, and bring me the bars. Do not ask what has been trying the latches.'],
    items: [{ tool: 'pickaxe', label: 'A pickaxe' }, { item: 'tin_bar', qty: 2 }],
    steps: [
      { text: 'Mine 4 tin ore', check: { kind: 'stat', stat: 'gather_tin_rock', gte: 4 } },
      { text: 'Smelt 2 tin bars', check: { kind: 'stat', stat: 'smelt_tin_bar', gte: 2 } },
      { text: 'Bring 2 tin bars to Brannoc the Smith', check: { kind: 'deliver', npc: 'smith', home: 'Hollowmere', items: [{ item: 'tin_bar', qty: 2 }] }, lines: ['Good enough to stop a shoulder. Not good enough to stop whatever scored my door that high up.'] },
    ],
    reward: { xp: [['smithing', 200]], coins: 40 },
  },
  {
    id: 'E43', name: 'Teeth in the Stores', tier: 'errand', giver: { npc: 'trader', home: 'Hollowmere' },
    offer: ['Mudlings. They came up out of the wet ground the week the hearth died and they have been into every sack since.', 'Put four of them down. I will not pay for tails. I do not want to see what they have been chewing.'],
    steps: [
      { text: 'Kill 4 mudlings', check: { kind: 'stat', stat: 'kill_mudling', gte: 4 } },
      { text: 'Tell the trader in Hollowmere', check: { kind: 'talk', npc: 'trader', home: 'Hollowmere' }, lines: ['Four fewer. One of them had a button in its mouth. Off a child\'s coat, and there is no child in this village missing one. Is there?'] },
    ],
    reward: { xp: [['attack', 80], ['strength', 80], ['defence', 80]], coins: 40 },
  },
  ...tales,
  ...sagas,

  ...sanctumDeeds, ...palehytheDeeds,
];
