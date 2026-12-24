// The last quest and its cape. Both stay out of the game until the other ninety-nine quests are in it,
// so nothing here needs switching on: when the last of them is listed, this appears.
import type { z } from 'zod';
import type { Deed, Item } from './schema.js';

export const FINALE_ID = 'S20';
export const CAPE = 'chronicle_cape';
export const CAPE_TRIMMED = 'chronicle_cape_trimmed';

const run = (tier: string, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `${tier}${String(from + i).padStart(2, '0')}`);
/** The other ninety-nine: E00, the courtyard, stands in the place of E32. */
export const BEFORE_FINALE: readonly string[] = [...run('E', 0, 40).filter((id) => id !== 'E32'), ...run('T', 1, 40), ...run('S', 1, 19)];

export const finaleReady = (built: ReadonlySet<string>) => BEFORE_FINALE.every((id) => built.has(id));

/** The cape a finisher wears: trimmed while every saga in the game is done, plain once a new one arrives. */
export function capeFor(deeds: readonly { id: string; tier: string }[], done: (id: string) => boolean) {
  return deeds.every((q) => q.tier !== 'saga' || done(q.id)) ? CAPE_TRIMMED : CAPE;
}

const cape = (key: string, name: string, material: 'plain' | 'gilded'): z.input<typeof Item> => ({
  key, name, value: 0, tradeable: false,
  look: { family: 'chronicle', material, tier: 8, piece: 'back' },
  equip: { slot: 'back', requires: [{ skill: 'defence', level: 1 }] },
});
export const finaleItems: z.input<typeof Item>[] = [
  cape(CAPE, 'Wyrdmere Chronicle Cape', 'plain'),
  cape(CAPE_TRIMMED, 'Wyrdmere Chronicle Cape (gilded)', 'gilded'),
];

const witness = (npc: 'inn' | 'captain', home: string, text: string, ...lines: string[]) =>
  ({ text, check: { kind: 'talk' as const, npc, home }, lines });

export const finaleDeed: z.input<typeof Deed> = {
  id: FINALE_ID, name: 'Chronicle of Wyrdmere', tier: 'saga', giver: { npc: 'reeve', home: 'Thistlecombe' },
  offer: [
    'There is a book under this island that writes itself. Every hearth lit, every debt paid, every grave filled.',
    'Since autumn the ink has been lifting. Where a name goes blank, something that used to answer to it gets up again, and whatever fire it tended goes cold. It began, as near as I can tell, with a keeper in Hollowmere.',
    'You have done more of what is written there than any soul living. Go to the ones who remember, and bring me their words before the pages are clean.',
  ],
  requires: { deeds: [...BEFORE_FINALE] },
  items: [{ item: 'celestial_logs', qty: 20 }, { item: 'voidalloy_bar', qty: 8 }, { item: 'voidweave_thread', qty: 10 }],
  steps: [
    witness('inn', 'Duskwater', 'Hear the names of the drowned from the innkeeper in Duskwater', 'Hild Fenner. Old Cobb. The Sallis boy, who was nine. I say them every night over the slops, so the water knows they are taken.'),
    witness('inn', 'Varnholt', 'Hear the names of the missing from the innkeeper in Varnholt', 'Three from the common. We never found so much as a boot. Write that they were looked for. Write that first.'),
    witness('captain', 'Kestrelgate', 'Take the watch roll from the captain in Kestrelgate', 'Every man who stood my gate and did not come off it. You will find I am on it twice. A clerk\'s error, I am nearly sure.'),
    witness('inn', 'Cinderlea', 'Hear the pit crew\'s tally from the innkeeper in Cinderlea', 'Twelve went down. The company paid for seven and called the rest deserters. Put all twelve.'),
    witness('inn', 'Mossbank', 'Ask the innkeeper in Mossbank what the bog gave back', 'It gives back the shoes. Only the shoes. Twenty-two pair on my back wall, and I know whose is whose.'),
    witness('inn', 'Stonereach', 'Take the quarry\'s marks from the innkeeper in Stonereach', 'Masons do not write. They cut a mark, and the mark is the man. Here is every one I could rub off the face.'),
    {
      text: 'Bring the Reeve the binding: 20 celestial logs, 8 voidalloy bars and 10 voidweave thread',
      check: { kind: 'deliver', npc: 'reeve', home: 'Thistlecombe', items: [{ item: 'celestial_logs', qty: 20 }, { item: 'voidalloy_bar', qty: 8 }, { item: 'voidweave_thread', qty: 10 }] },
      lines: ['Boards, clasps and stitching. It will hold the names if anything will.', 'And the seal wants a living fire. The Stone Warden has got up again with one in its chest. You know what I am asking.'],
    },
    { text: 'Put down the Stone Warden and take back the fire for the seal', check: { kind: 'stat', stat: 'kill_stone_warden', gte: 1 } },
    {
      text: 'Carry the Chronicle into the Sovereign Hall, outside Thistlecombe, and give it to the Chronicler',
      check: { kind: 'talk', npc: 'chronicler', home: 'Thistlecombe' },
      lines: [
        'Set it down. Gently. You are carrying rather more people than you think.',
        'There. The ink takes. Listen: nothing is scratching under the floor tonight.',
        'One name was never entered, because it had not finished. Stand still while I write yours.',
      ],
    },
  ],
  reward: {},
};
