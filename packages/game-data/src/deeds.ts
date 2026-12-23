import type { z } from 'zod';
import type { Deed } from './schema.js';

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
/** What all hundred deeds in the design add up to. */
export const MAX_RENOWN = 280;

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
      { text: "Tell Wren you're ready", check: { kind: 'talk', ...COURT_GUIDE }, lines: ["Wren: You can feed yourself, arm yourself and hold your own. That'll do.", 'Wren: Take this for the road. The gate is yours: go up to Hollowmere and find Elder Mabry, in the south-east of the village.'] },
    ],
    reward: { coins: 100, items: [['tin_open_helm', 1], ['tin_buckler', 1], ['minnow', 5]] },
  },
  {
    id: 'E02', name: 'Copper and Grit', tier: 'errand', giver: { npc: 'inn', home: 'Cinderlea' },
    offer: ['Every stove in Cinderlea has gone hungry since the pit crew walked off.', 'The copper seam is a day\'s trudge, but there is good tin just up the road. Cut some out and bring it to me, and the village will remember who did.'],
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
      { text: 'Tell the innkeeper in Varnholt the fires are lit', check: { kind: 'talk', npc: 'inn', home: 'Varnholt' }, lines: ['I saw them from the window. First night in a month I have not barred the shutters.'] },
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
    offer: ['The baker hanged himself in the autumn and nobody has fed his yeast since. It is nearly dead.', 'It wants warmth and fish broth, the way he did it. Do not make that face.'],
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
    offer: ['My salt came up the road mixed with sand, and the hides are turning. You can smell it from the well.', 'Bring me hides that have not started to weep, and I will let you at the vat.'],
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
      { text: 'Bring 60 ash arrow shafts to the fletcher in Fernwick', check: { kind: 'deliver', npc: 'fletcher', home: 'Fernwick', items: [{ item: 'ash_shafts', qty: 60 }] }, lines: ['Straight. Better than I cut with these hands. My bench is yours, and my jigs waste less wood than your knee does.'] },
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
  /* ----- Larkhollow ----- */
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
      { text: 'Take 12 tin ore to the mason in Pebblecross', check: { kind: 'deliver', npc: 'mason', home: 'Pebblecross', items: [{ item: 'tin_ore', qty: 12 }] }, lines: ['Good weight. The crushing basin will take your ore and give you points for it, if you have something that wants a point in it.'] },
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
      { text: 'Tell the crofter in Mossbank', check: { kind: 'talk', npc: 'crofter', home: 'Mossbank' }, lines: ['Four. Good. Use my soil bed: put a crop in, take its seed out. Waste nothing, the ground does not.'] },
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
    offer: ['Our masons bank their tools in town and lose half the light walking there and back.', 'The depot at the workings wants new fittings. Copper, fifteen ore, and you may use it too.'],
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
      { text: 'Take 20 oak logs to the sawyer in Gorsefield', check: { kind: 'deliver', npc: 'sawyer', home: 'Gorsefield', items: [{ item: 'oak_logs', qty: 20 }] }, lines: ['Twenty. The book balances and nobody hangs. The planer takes the hard woods; mind your fingers, it has had a few.'] },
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
];
