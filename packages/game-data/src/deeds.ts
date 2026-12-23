import type { z } from 'zod';
import type { Deed } from './schema.js';
import { sanctumDeeds } from './sanctum.js';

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
  ...sanctumDeeds,
];
