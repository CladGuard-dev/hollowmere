import type { z } from 'zod';
import type { Deed } from './schema.js';
import { tales } from './deeds-tales.js';
import { sagas } from './deeds-sagas.js';

/** Renown paid by each kind of deed. Only deeds give Renown; tasks, discoveries and achievements give Favour. */
export const RENOWN_BY_TIER = { errand: 1, tale: 3, saga: 6 } as const;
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
  ...tales,
  ...sagas,
];
