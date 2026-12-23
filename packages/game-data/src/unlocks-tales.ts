/**
 * What the medium and long quests open (same rules as unlocks.ts). Only what the game can support today:
 * daily supplies, extra bank doors, two piers and four faster or thriftier workplaces. None of it takes away
 * anything anyone could already do.
 */
import type { z } from 'zod';
import type { Recipe } from './schema.js';
import type { Unlock } from './unlocks.js';

const claim = (key: string, deed: string, item: string, qty: number, label: string, text: string, examine: string): Unlock =>
  ({ key, deed, kind: 'claim', item, qty, label, text, examine });
const bank = (key: string, deed: string, label: string, text: string, examine: string): Unlock => ({ key, deed, kind: 'bank', label, text, examine });
const station = (key: string, deed: string, skill: string, label: string, text: string, examine: string): Unlock => ({ key, deed, kind: 'station', skill, label, text, examine });
const pier = (a: string, b: string, deed: string, label: string, text: string, toA: string, toB: string): Unlock[] => [
  { key: a, deed, kind: 'passage', to: b, arrive: toB, label, text, examine: 'Black planks on tarred posts. A flat boat knocks against them.' },
  { key: b, deed, kind: 'passage', to: a, arrive: toA, label, text: '', examine: 'Black planks on tarred posts. A flat boat knocks against them.' },
];

export const taleUnlocks: readonly Unlock[] = [
  claim('coal_truck', 'T03', 'coal', 12, 'The coal truck', 'Twelve coal a day off the coal truck in Cinderlea', 'An iron truck heaped with coal, still warm from the deep.'),
  claim('brewery', 'T06', 'mulled_ale', 5, 'The brewery tap', 'Five mugs of ale a day from the brewery in Thistlecombe', 'A row of casks under a sacking roof.'),
  claim('granite_basin', 'T07', 'iron_ore', 10, 'The quarry basin', 'Ten iron ore a day from the quarry basin at Stonereach', 'Broken stone, streaked rust red.'),
  claim('keep_net', 'T09', 'raw_sturgeon', 6, "The fishery's keep net", 'Six raw sturgeon a day from the keep net at Reedholm', 'A net staked in the shallows. Something long turns in it.'),
  claim('mushroom_cave', 'T11', 'herb_nightcap', 5, 'The dark beds', 'Five nightcap a day from the dark beds at Mossbank', 'A hatch over a black, sweet-smelling hole.'),
  claim('seam', 'T13', 'cobalt_ore', 5, 'The tube seam', 'Five cobalt ore a day from the magma tube at Embervale', 'Glassy black rock with blue in the cracks.'),
  claim('yew_stack', 'T23', 'yew_logs', 20, 'The timber concession', 'Twenty yew logs a day from the timber concession at Varnholt', 'Yew stacked under tarred cloth.'),
  claim('poacher_stash', 'T25', 'tallow', 4, 'The poacher stash', 'Four tallow a day from the poacher stash at Aldermere', 'A split oak with a sack wedged inside.'),
  claim('strongbox', 'T27', 'rough_gem', 2, 'The salvage platform', 'Two rough gems a day from the salvage platform at Reedholm', 'A winch over dark water and a row of drowned strongboxes.'),
  claim('silo', 'T28', 'potato', 20, 'The grain silo', 'Twenty potatoes a day from the silo at Gorsefield', 'A tarred wooden silo that smells of earth.'),
  claim('sluice', 'T35', 'gold_ore', 4, 'The gold sluice', 'Four gold ore a day from the sluice at Varnholt', 'Riffled boards under running water. Grit glints in them.'),
  claim('munitions', 'T39', 'cobalt_arrows', 40, 'The siege store', 'Forty cobalt arrows a day from the siege store at Kestrelgate', 'Sheaves of arrows under oiled canvas.'),
  claim('herb_patch', 'T40', 'herb_wightsbane', 3, 'The glasshouse bed', "Three wight's bane a day from the glasshouse bed at Aldermere", 'A walled bed under new glass.'),
  claim('vial_rack', 'T19', 'glass_vial', 20, 'The bottling racks', 'Twenty glass vials a day from the bottling racks at Fernwick', 'Green glass in straw, row on row.'),
  bank('freight_depot', 'T04', 'The freight depot', 'A freight depot at Kestrelgate that opens your bank', 'Banded chests under a waybill nailed to a post.'),
  bank('outpost_vault', 'T16', 'The outpost vault', 'A vault at a camp just over the Deepwild line that opens your bank', 'An iron box sunk in the ground beside a cold fire.'),
  bank('backroom_vault', 'T36', 'The backroom vault', 'The wool barons’ vault at Larkhollow opens your bank', 'A small iron door behind the wool bales.'),
  ...pier('spirit_pier', 'reed_jetty', 'T17', 'The estuary pier', 'A boat between Duskwater and Reedholm from the estuary pier', 'The boat noses back into Duskwater.', 'The boat takes you through the reeds to Reedholm.'),
  ...pier('mooring_pier', 'alder_mooring', 'T31', 'The mooring pier', 'A boat between Duskwater and Aldermere from the mooring pier', 'The boat rounds the breakwater into Duskwater.', 'The boat runs you down the coast to Aldermere.'),
  station('infernal_basin', 'S10', 'smithing', 'The infernal basin', 'The infernal basin in Cinderlea: cobalt, goldplate and gloomstone bars five at a time', 'A basin of rock that has never cooled.'),
  station('steam_hammer', 'T26', 'smithing', 'The steam hammer', 'The steam hammer in Cinderlea: blacksteel bars three at a time', 'A great iron head on a greased piston.'),
  station('silk_loom', 'T18', 'crafting', 'The silk loom', 'The silk loom in Larkhollow: two arcane silk, runed velvet or aethercloth from three threads, not four', 'A tall loom strung with thread that catches no light.'),
  station('fletch_depot', 'S13', 'fletching', 'The master depot', "The fletchers' depot in Aldermere: 18 shafts from a ghostwood, starwood or celestial log instead of 15", 'Jigs, clamps and a wall of drying shafts.'),
];

type In = z.input<typeof Recipe>;
/** Several bars at a time, at the furnace's own price for each: the gain is time, never ore, coal or experience. */
const bars = (key: string, station: string, level: number, xp: number, n: number, inputs: [string, number][]): In =>
  ({ key: `${station}_${key}`, skill: 'smithing', station: station as In['station'], level, xp: xp * n, inputs: inputs.map(([item, qty]) => ({ item, qty: qty * n })), output: { item: key, qty: n } });
const cloth = (k: string, level: number, xp: number): In =>
  ({ key: `silk_${k}`, skill: 'crafting', station: 'silk_loom', level, xp, inputs: [{ item: `${k}_thread`, qty: 3 }], output: { item: `${k}_cloth`, qty: 2 } });
const shafts = (k: string, level: number, xp: number): In =>
  ({ key: `depot_${k}_shafts`, skill: 'fletching', station: 'fletch_depot', level, xp, inputs: [{ item: `${k}_logs`, qty: 1 }], output: { item: `${k}_shafts`, qty: 18 }, tool: 'knife' });

export const taleRecipes: In[] = [
  bars('cobalt_bar', 'infernal_basin', 40, 42, 5, [['cobalt_ore', 1], ['coal', 2]]),
  bars('goldplate_bar', 'infernal_basin', 50, 50, 5, [['gold_ore', 1], ['iron_ore', 1], ['coal', 2]]),
  bars('gloomstone_bar', 'infernal_basin', 60, 58, 5, [['gloomstone_ore', 1], ['coal', 3]]),
  bars('blacksteel_bar', 'steam_hammer', 30, 34, 3, [['iron_ore', 1], ['coal', 2]]),
  cloth('arcanesilk', 20, 78), cloth('runedvelvet', 30, 102), cloth('aethercloth', 40, 126),
  shafts('ghostwood', 49, 50), shafts('starwood', 59, 58), shafts('celestial', 74, 70),
];
