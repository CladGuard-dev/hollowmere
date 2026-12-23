/**
 * What a finished quest opens. Each entry is one thing standing in the world (the world generator's WORKS
 * list places it, under the same key); the server refuses it until the deed is done.
 *
 * - station: recipes whose `station` is the key are made there.
 * - bank: opens the character's own bank.
 * - passage: two ends share the deed; going through one puts you beside the other.
 * - claim: hands out `item` × `qty` once a day (UTC).
 *
 * Nothing here takes away anything anyone could already do.
 */
import { taleUnlocks } from './unlocks-tales.js';

export type Unlock = { key: string; deed: string; label: string; text: string; examine: string } & (
  | { kind: 'station'; skill: string }
  | { kind: 'bank' }
  | { kind: 'passage'; to: string; arrive: string }
  | { kind: 'claim'; item: string; qty: number }
);

export const UNLOCKS: readonly Unlock[] = [
  { key: 'hopper', deed: 'E01', kind: 'station', skill: 'cooking', label: "The miller's hopper", text: "The miller's hopper in Thistlecombe: two potatoes make a loaf that fills better than either", examine: 'A grain hopper over a squat clay oven. Flour has settled in every crack.' },
  { key: 'crock', deed: 'E10', kind: 'claim', item: 'sourdough', qty: 5, label: "The baker's crock", text: "Five loaves of sourdough a day from the baker's crock in Thistlecombe", examine: 'A lidded crock under sacking. It smells sour and warm.' },
  { key: 'cellar', deed: 'E29', kind: 'bank', label: 'The tavern cellar store', text: 'A cellar store by the Thistlecombe tavern that opens your bank', examine: 'Iron-strapped doors over a cellar stair.' },
  { key: 'fernwick_gap', deed: 'E04', kind: 'passage', to: 'thistle_gap', arrive: 'You squeeze through the gap and come out in Thistlecombe.', label: "The courier's gap", text: "The courier's gap between Fernwick and Thistlecombe: no Magic needed", examine: 'A low wall with its stones worked loose.' },
  { key: 'thistle_gap', deed: 'E04', kind: 'passage', to: 'fernwick_gap', arrive: 'You squeeze through the gap and come out in Fernwick.', label: "The courier's gap", text: '', examine: 'A low wall with its stones worked loose.' },
  { key: 'tannery', deed: 'E14', kind: 'station', skill: 'crafting', label: "The tanner's vat", text: "The tanner's vat in Fernwick: studded leather from two hides, with no tin and no needle", examine: 'A vat of grey brine. Something hide-shaped turns under the surface.' },
  { key: 'bench', deed: 'E27', kind: 'station', skill: 'fletching', label: "The fletcher's bench", text: "The fletcher's bench in Fernwick: 18 shafts from a log instead of 15", examine: 'A scarred bench with a row of jigs and a pot of stinking glue.' },
  { key: 'brine_vat', deed: 'E36', kind: 'station', skill: 'cooking', label: 'The brine vat', text: 'The brine vat in Fernwick: pickle cabbages and potatoes so they heal more', examine: 'An oak vat, weighted shut with a millstone.' },
  { key: 'wheel', deed: 'E12', kind: 'station', skill: 'crafting', label: 'The spinning annex', text: 'The spinning wheel in Larkhollow: two cloths from three threads of flax or wool, not four', examine: 'A great wheel, black with lanolin.' },
  { key: 'larkhollow_stile', deed: 'E22', kind: 'passage', to: 'kestrel_stile', arrive: "You climb the drovers' stiles, field after field, down to Kestrelgate.", label: "The drovers' stile", text: "The drovers' stile between Larkhollow and Kestrelgate: no Magic needed", examine: 'A stile of split timber. Tufts of grey wool hang from the nails.' },
  { key: 'kestrel_stile', deed: 'E22', kind: 'passage', to: 'larkhollow_stile', arrive: "You climb the drovers' stiles, field after field, up to Larkhollow.", label: "The drovers' stile", text: '', examine: 'A stile of split timber. Tufts of grey wool hang from the nails.' },
  { key: 'basin', deed: 'E11', kind: 'station', skill: 'smithing', label: 'The crushing basin', text: 'The crushing basin in Pebblecross: tin arrowheads straight from the ore, with no furnace', examine: 'A stone basin and a crushing wheel worn to a thin moon.' },
  ...taleUnlocks,
];
export const unlockMap: ReadonlyMap<string, Unlock> = new Map(UNLOCKS.map((u) => [u.key, u]));
