/**
 * What a finished quest opens. Each entry is one thing standing in the world (the world generator's WORKS
 * list places it, under the same key); the server refuses it until the deed is done.
 *
 * - station: recipes whose `station` is the key are made there. With `as`, it works as that ordinary station instead.
 * - bank: opens the character's own bank.
 * - passage: two ends share the deed; going through one puts you beside the other.
 * - claim: hands out `item` × `qty` once a day (UTC).
 *
 * Nothing here takes away anything anyone could already do.
 */
export type Unlock = { key: string; deed: string; label: string; text: string; examine: string } & (
  | { kind: 'station'; skill: string; as?: 'anvil' }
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
  { key: 'reed_dugout', deed: 'E06', kind: 'passage', to: 'moss_dugout', arrive: 'You paddle hard and step out at Mossbank.', label: 'The dugout', text: 'The dugout between Reedholm and Mossbank: no Magic needed', examine: 'A hollowed trunk tied to a new ash post.' },
  { key: 'moss_dugout', deed: 'E06', kind: 'passage', to: 'reed_dugout', arrive: 'You paddle hard and step out at Reedholm.', label: 'The dugout', text: '', examine: 'A hollowed trunk tied to a new ash post.' },
  { key: 'soil_bed', deed: 'E08', kind: 'station', skill: 'farming', label: 'The crofter\'s soil bed', text: 'The soil bed in Mossbank: turn a potato or a cabbage into its seed', examine: 'Black earth in a plank frame. It steams a little.' },
  { key: 'kestrel_ladder', deed: 'E09', kind: 'passage', to: 'bracken_ladder', arrive: 'You climb, drop and walk until you see Brackenford.', label: 'The gatehouse ladder', text: 'The gatehouse ladder between Kestrelgate and Brackenford: no Magic needed', examine: 'A tarred ladder, newer than the wall it leans on.' },
  { key: 'bracken_ladder', deed: 'E09', kind: 'passage', to: 'kestrel_ladder', arrive: 'You climb, drop and walk until you see Kestrelgate.', label: 'The gatehouse ladder', text: '', examine: 'A tarred ladder, newer than the wall it leans on.' },
  { key: 'east_anvil', deed: 'E13', kind: 'station', skill: 'smithing', as: 'anvil', label: 'The East Pit anvil', text: 'The East Pit anvil in Cinderlea: forge anything an anvil can', examine: 'A squat anvil on an oak stump, its face patched bright.' },
  { key: 'orchard_gate', deed: 'E15', kind: 'passage', to: 'orchard_far', arrive: 'You follow the hedge out to Stonereach.', label: 'The orchard gate', text: 'The orchard gate between Aldermere and Stonereach: no Magic needed', examine: 'A new oak gate in a very old hedge.' },
  { key: 'orchard_far', deed: 'E15', kind: 'passage', to: 'orchard_gate', arrive: 'You follow the hedge back to Aldermere.', label: 'The orchard gate', text: '', examine: 'A new oak gate in a very old hedge.' },
  { key: 'depot', deed: 'E16', kind: 'bank', label: 'The masons\' tool depot', text: 'The masons\' depot by the Stonereach workings opens your bank', examine: 'An iron-bound tool store with three locks.' },
  { key: 'traps', deed: 'E17', kind: 'claim', item: 'raw_pike', qty: 3, label: 'The trapper\'s traps', text: 'Three raw pike a day from the trapper\'s traps in Reedholm', examine: 'Wicker traps on a line. Something thrashes in one.' },
  { key: 'dusk_crevice', deed: 'E18', kind: 'passage', to: 'gorse_crevice', arrive: 'You squeeze through the dark and come out at Gorsefield.', label: 'The smuggler\'s crevice', text: 'The smuggler\'s crevice between Duskwater and Gorsefield: no Magic needed', examine: 'A split in a boulder, just wide enough to regret.' },
  { key: 'gorse_crevice', deed: 'E18', kind: 'passage', to: 'dusk_crevice', arrive: 'You squeeze through the dark and come out at Duskwater.', label: 'The smuggler\'s crevice', text: '', examine: 'A split in a boulder, just wide enough to regret.' },
  { key: 'planer', deed: 'E20', kind: 'station', skill: 'fletching', label: 'The sawyer\'s planer', text: 'The planer in Gorsefield: 18 shafts from ironwood, silverbark and ghostwood logs instead of 15', examine: 'A long bed and a blade that has not been wiped.' },
  { key: 'kiln', deed: 'E21', kind: 'station', skill: 'firemaking', label: 'The Embervale kiln', text: 'The kiln in Embervale: two blank orbs from one rough gem and two coal', examine: 'A beehive of blackened brick.' },
];
export const unlockMap: ReadonlyMap<string, Unlock> = new Map(UNLOCKS.map((u) => [u.key, u]));
