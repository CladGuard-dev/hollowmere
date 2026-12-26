/**
 * The Beast Triad's goods, recipes, wild beasts and species. Kept apart from data.ts, which spreads these in.
 */
import type { z } from 'zod';
import type { BeastSpeciesDef } from '@hollowmere/shared';
import type { Item, Npc, Recipe } from './schema.js';
import { METALS, TIER_LEVELS, makeLevel, xpFor } from './gear.js';

type In<T extends z.ZodTypeAny> = z.input<T>;

export interface Species extends BeastSpeciesDef {
  /** The wild creature that is caught, or null for one that only comes out of a boss's hoard. */
  npcKey: string | null;
  /** How strong a tether it takes. */
  tier: 1 | 2 | 3 | 4;
  /** Taming XP for a catch. */
  xp: number;
  /** The lowest saddle that will stay on it. */
  saddleTier?: number;
  /** What a crate of it is worth to a shop. Kept below what catching one costs. */
  value: number;
  /** For the journal: where to look and what it does. */
  where: string;
  does: string;
}
type Row = Omit<Species, 'tameHpThreshold' | 'isTradeableAsCrate'>;
const row = (r: Row): Species => ({ tameHpThreshold: 0.35, isTradeableAsCrate: true, ...r });

export const SPECIES: readonly Species[] = [
  row({ speciesId: 'pack_mule', npcKey: 'moor_mule', name: 'Pack Mule', homeRegion: 'Hollowmere', tamingLevelReq: 1, tier: 1, xp: 45, preferredBaitItemId: 'grain_mash', role: 'MOUNT', ridingLevelReq: 1, speedBonusPercent: 0.25, terrainPerk: 'CARGO_SLOTS', cargoSlots: 4, saddleTier: 1, value: 6, where: 'Grazing the fields round Hollowmere.', does: 'Steady, and carries four more things in its saddlebags.' }),
  row({ speciesId: 'ashen_fox', npcKey: 'ashen_fox', name: 'Ashen Fox', homeRegion: 'Owlbrook', tamingLevelReq: 5, tier: 1, xp: 70, preferredBaitItemId: 'raw_minnow', role: 'COMPANION', companionLevelReq: 1, companionRole: 'PACK_RETRIEVER', value: 8, where: 'The woods about Owlbrook and Hollowmere.', does: 'Fetches what your kills drop.' }),
  row({ speciesId: 'glow_moth', npcKey: 'glow_moth', name: 'Corpse-light Moth', homeRegion: 'Pebblecross', tamingLevelReq: 10, tier: 1, xp: 95, preferredBaitItemId: 'grain_mash', role: 'COMPANION', companionLevelReq: 5, companionRole: 'SCOUT_LIGHT', value: 10, where: 'Over the old graves near Pebblecross.', does: 'Gives light in the dark and marks what can be gathered nearby.' }),
  row({ speciesId: 'thornwolf_pup', npcKey: 'thornwolf', name: 'Thornwolf', homeRegion: 'Brackenford', tamingLevelReq: 20, tier: 2, xp: 180, preferredBaitItemId: 'hearth_pie', role: 'COMPANION', companionLevelReq: 10, companionRole: 'COMBAT_SUPPORT', value: 20, where: 'Any wild wood off the road.', does: 'Snaps at your foe to stagger it, quickens your Focus and spares materials by a fire.' }),
  row({ speciesId: 'fernwick_stag', npcKey: 'fernwick_stag', name: 'Fernwick Stag', homeRegion: 'Fernwick', tamingLevelReq: 30, tier: 2, xp: 320, preferredBaitItemId: 'hearth_pie', role: 'MOUNT', ridingLevelReq: 30, speedBonusPercent: 0.4, terrainPerk: 'ROAD_SPEED', saddleTier: 3, value: 35, where: 'The woodland round Fernwick.', does: 'Fast on the trail, and lesser beasts let it pass on the roads.' }),
  row({ speciesId: 'bog_strider', npcKey: 'bog_strider', name: 'Bog-Strider', homeRegion: 'Mossbank', tamingLevelReq: 50, tier: 3, xp: 700, preferredBaitItemId: 'tide_lure', role: 'MOUNT', ridingLevelReq: 60, speedBonusPercent: 0.45, terrainPerk: 'BOG_STRIDER', saddleTier: 5, value: 60, where: 'The wet ground by Mossbank and Reedholm.', does: 'Runs on mud where every other mount wades.' }),
  row({ speciesId: 'cinder_hound', npcKey: 'cinder_hound', name: 'Cinder-Hound', homeRegion: 'Embervale', tamingLevelReq: 65, tier: 3, xp: 1100, preferredBaitItemId: 'ember_lure', role: 'BOTH', ridingLevelReq: 75, speedBonusPercent: 0.55, terrainPerk: 'HEAT_RESIST', saddleTier: 6, companionLevelReq: 50, companionRole: 'COMBAT_SUPPORT', value: 90, where: 'The burnt ground near Embervale.', does: 'Untiring in the ashlands, with a lantern hook that leaves your off hand free. Also fights beside you.' }),
  row({ speciesId: 'gloomdrake_whelp', npcKey: 'gloomdrake_hatchling', name: 'Gloomdrake Whelp', homeRegion: 'Deepwild', tamingLevelReq: 75, tier: 4, xp: 1700, preferredBaitItemId: 'gale_lure', role: 'MOUNT', ridingLevelReq: 90, speedBonusPercent: 0.6, terrainPerk: 'DARK_RESIST', saddleTier: 7, value: 140, where: 'The deep Deepwild.', does: 'The swiftest there is. Untiring in dead woods and the Deepwild, with a lantern hook.' }),
  row({ speciesId: 'relic_solari', npcKey: null, name: 'Ember Mote of Solari', homeRegion: 'Sanctum', tamingLevelReq: 1, tier: 4, xp: 0, preferredBaitItemId: 'grain_mash', role: 'COMPANION', companionLevelReq: 1, companionRole: 'PRESTIGE', value: 250, where: 'Very rarely from Aurelia in the Shattered Sanctum.', does: 'Follows you, and does nothing but be seen.' }),
  row({ speciesId: 'relic_umbral', npcKey: null, name: 'Shade Mote of Umbral', homeRegion: 'Sanctum', tamingLevelReq: 1, tier: 4, xp: 0, preferredBaitItemId: 'grain_mash', role: 'COMPANION', companionLevelReq: 1, companionRole: 'PRESTIGE', value: 250, where: 'Very rarely from Vaelen in the Shattered Sanctum.', does: 'Follows you, and does nothing but be seen.' }),
  row({ speciesId: 'relic_tempest', npcKey: null, name: 'Storm Mote of Tempest', homeRegion: 'Sanctum', tamingLevelReq: 1, tier: 4, xp: 0, preferredBaitItemId: 'grain_mash', role: 'COMPANION', companionLevelReq: 1, companionRole: 'PRESTIGE', value: 250, where: 'Very rarely from Caelor in the Shattered Sanctum.', does: 'Follows you, and does nothing but be seen.' }),
];
export const SPECIES_BY_ID = new Map(SPECIES.map((s) => [s.speciesId, s]));
export const SPECIES_BY_NPC = new Map(SPECIES.flatMap((s) => (s.npcKey ? [[s.npcKey, s] as const] : [])));
/** Which Sanctum boss may give up which mote, and how often. */
export const RELIC_DROPS: Record<string, string> = { aurelia: 'relic_solari', vaelen: 'relic_umbral', caelor: 'relic_tempest' };
export const RELIC_ODDS = 1 / 200;
export const crateKey = (speciesId: string) => `crate_${speciesId}`;
export const speciesOfCrate = (item: string) => (item.startsWith('crate_') ? SPECIES_BY_ID.get(item.slice(6)) : undefined);
export const CALMING_ITEM = 'calming_draught';

/** Tethers, weakest first: a beast needs one of its own tier or better. */
export const TETHERS = [
  { key: 'snare_net', name: 'Snare net', tier: 1, level: 1, xp: 14, value: 12, inputs: [['linen_thread', 3]] },
  { key: 'leather_tether', name: 'Leather tether', tier: 2, level: 18, xp: 45, value: 45, inputs: [['leather_hide', 2], ['bronze_bar', 1]] },
  { key: 'iron_bridle', name: 'Iron-bit bridle', tier: 3, level: 40, xp: 110, value: 150, inputs: [['leather_hide', 3], ['blacksteel_bar', 1]] },
  { key: 'gloom_bridle', name: 'Gloom bridle', tier: 4, level: 62, xp: 260, value: 520, inputs: [['leather_hide', 4], ['gloomstone_bar', 1]] },
] as const;

const goods = (key: string, name: string, value: number, material: string, piece: string, extra: Partial<In<typeof Item>> = {}): In<typeof Item> => ({ key, name, value, look: { family: 'misc', material, tier: 1, piece }, ...extra });

export const saddleKey = (metal: string) => `saddle_${metal}`;
/** 1-8, or 0 for anything that is not a saddle. */
export const saddleTier = (item: string | undefined) => (item?.startsWith('saddle_') ? METALS.findIndex((m) => saddleKey(m.k) === item) + 1 : 0);

export const beastItems: In<typeof Item>[] = [
  ...TETHERS.map((t) => goods(t.key, t.name, t.value, t.key, 'tether')),
  ...METALS.map((m, i): In<typeof Item> => ({ key: saddleKey(m.k), name: `${m.name} saddle`, value: 40 * (i + 1) * (i + 1), look: { family: 'metal', material: m.k, tier: i + 1, piece: 'saddle' } })),
  goods('grain_mash', 'Grain mash', 14, 'grain', 'bait'),
  goods('hearth_pie', 'Hearth pie', 40, 'pie', 'bait', { heal: 10 }),
  goods('tide_lure', 'Tide lure', 45, 'tide', 'bait'),
  goods('ember_lure', 'Ember lure', 80, 'ember', 'bait'),
  goods('gale_lure', 'Gale lure', 120, 'gale', 'bait'),
  goods('calming_draught', 'Calming draught', 22, 'yarrow', 'potion'),
  ...SPECIES.map((s) => goods(crateKey(s.speciesId), `Crated ${s.name}`, s.value, s.speciesId, 'crate')),
];

const make = (key: string, skill: In<typeof Recipe>['skill'], station: In<typeof Recipe>['station'], level: number, xp: number, inputs: readonly (readonly [string, number])[], extra: Partial<In<typeof Recipe>> = {}, out = key): In<typeof Recipe> =>
  ({ key, skill, station, level, xp, inputs: inputs.map(([item, qty]) => ({ item, qty })), output: { item: out, qty: 1 }, ...extra });

export const beastRecipes: In<typeof Recipe>[] = [
  ...TETHERS.map((t) => make(`tie_${t.key}`, 'crafting', 'pack', t.level, t.xp, t.inputs, { tool: 'needle' }, t.key)),
  ...METALS.map((m, i) => make(`forge_saddle_${m.k}`, 'smithing', 'anvil', makeLevel(TIER_LEVELS[i]!, 3), xpFor(3, TIER_LEVELS[i]!), [[`${m.k}_bar`, 2], ['leather_hide', 2]], { tool: 'hammer' }, saddleKey(m.k))),
  make('mix_grain_mash', 'cooking', 'pack', 1, 18, [['potato', 1], ['cabbage', 1]], {}, 'grain_mash'),
  make('bake_hearth_pie', 'cooking', 'pack', 15, 55, [['pike', 1], ['potato', 1]], {}, 'hearth_pie'),
  make('mix_tide_lure', 'cooking', 'pack', 35, 110, [['raw_pike', 1], ['tide_shard', 3]], {}, 'tide_lure'),
  make('mix_ember_lure', 'cooking', 'pack', 50, 170, [['raw_tunny', 1], ['ember_shard', 4]], {}, 'ember_lure'),
  make('mix_gale_lure', 'cooking', 'pack', 62, 240, [['raw_void_eel', 1], ['gale_shard', 5]], {}, 'gale_lure'),
  make('brew_calming_draught', 'draughtcraft', 'pack', 12, 45, [['herb_yarrow', 1], ['herb_marshwort', 1], ['glass_vial', 1]], {}, 'calming_draught'),
];

/** The wild beasts that exist to be tamed. Thornwolves and gloomdrake hatchlings were here already. */
const wild = (key: string, name: string, lvl: number, drops: In<typeof Npc>['drops'] = []): In<typeof Npc> => ({
  key, name, combatLevel: lvl, hitpoints: Math.round(10 + lvl * 1.6), attack: Math.round(lvl * 0.7), defence: Math.round(lvl * 0.7),
  maxHit: 1 + Math.floor(lvl / 10), attackSpeedTicks: 5, aggressive: false, respawnTicks: 30 + lvl, drops: [{ item: 'coins', chance: 1, min: lvl, max: lvl * 2 }, ...drops],
});
export const beastNpcs: In<typeof Npc>[] = [
  wild('moor_mule', 'Moor mule', 5),
  wild('ashen_fox', 'Ashen fox', 7),
  wild('glow_moth', 'Corpse-light moth', 9),
  wild('fernwick_stag', 'Fernwick stag', 30, [{ item: 'leather_hide', chance: 0.5, min: 1, max: 2 }]),
  wild('bog_strider', 'Bog-strider', 48),
  wild('cinder_hound', 'Cinder-hound', 62, [{ item: 'ember_shard', chance: 0.3, min: 1, max: 3 }]),
];
