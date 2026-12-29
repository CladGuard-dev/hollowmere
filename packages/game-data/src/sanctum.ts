// The Shattered Sanctum's creatures, the three Relicblades and their parts, and the three sagas.
// Where things stand is in the world package; what happens there is in the server's engine/sanctum.ts.
import type { z } from 'zod';
import type { Deed, Item, Npc, Recipe } from './schema.js';
import { BASELINE, gearItems, scale } from './gear.js';

const round2 = (n: number) => Math.round(n * 100) / 100;

const BLADES = [
  { god: 'sun', name: 'Sun Relicblade', hilt: 'dawn_hilt', hiltName: 'Dawn Hilt', core: 'solar_core', coreName: 'Solar Core' },
  { god: 'shadow', name: 'Shadow Relicblade', hilt: 'umbral_hilt', hiltName: 'Umbral Hilt', core: 'void_core', coreName: 'Void Core' },
  { god: 'storm', name: 'Storm Relicblade', hilt: 'storm_hilt', hiltName: 'Storm Hilt', core: 'gale_core', coreName: 'Gale Core' },
] as const;

/** Coins to the forge for one Relicblade. 200 Renown takes a quarter off (the server applies it). */
export const FORGE_FEE = 100_000;

/** A two-hander of the eighth tier: the blade's edge is in its special attack, not in bigger numbers. */
export const sanctumItems: z.input<typeof Item>[] = BLADES.flatMap((b) => [
  { key: b.hilt, name: b.hiltName, value: 40_000, look: { family: 'relic', material: b.god, tier: 8, piece: 'hilt' } },
  { key: b.core, name: b.coreName, value: 1, tradeable: false, look: { family: 'relic', material: b.god, tier: 8, piece: 'core' } },
  {
    key: `${b.god}_relicblade`, name: b.name, value: 150_000, tradeable: false, look: { family: 'relic', material: b.god, tier: 8, piece: 'relicblade' },
    equip: { slot: 'weapon', style: 'melee', requires: [{ skill: 'attack', level: 75 }], accuracy: round2(scale(BASELINE.shortsword.accuracy, 8)), strength: round2(scale(BASELINE.shortsword.strength * 1.9, 8)), speedTicks: 6, weaponType: 'twohander', twoHanded: true },
  },
]);

/**
 * The guardians' own armour and the crossfire's key. Each piece has exactly the numbers of the eighth
 * tier's matching kind (heavy plate, light robes, light boots): what sets them apart is how they look.
 */
const RELIC_ARMOUR = [
  { key: 'sun_forged_helm', name: 'Sun-forged Helm', god: 'sun', like: 'voidalloy_full_helm', heavy: true },
  { key: 'sun_forged_platebody', name: 'Sun-forged Platebody', god: 'sun', like: 'voidalloy_platebody', heavy: true },
  { key: 'sun_forged_platelegs', name: 'Sun-forged Platelegs', god: 'sun', like: 'voidalloy_platelegs', heavy: true },
  { key: 'dusk_woven_hood', name: 'Dusk-woven Hood', god: 'shadow', like: 'voidweave_wizard_hat', heavy: false },
  { key: 'dusk_woven_robe_top', name: 'Dusk-woven Robe Top', god: 'shadow', like: 'voidweave_robe_top', heavy: false },
  { key: 'dusk_woven_robe_bottoms', name: 'Dusk-woven Robe Bottoms', god: 'shadow', like: 'voidweave_robe_bottoms', heavy: false },
  { key: 'gale_step_boots', name: 'Gale-step Boots', god: 'storm', like: 'voidhide_boots', heavy: false },
] as const;

sanctumItems.push(...RELIC_ARMOUR.map((a) => {
  const like = gearItems.find((i) => i.key === a.like);
  if (!like?.equip) throw new Error(`no armour to copy: ${a.like}`);
  return { key: a.key, name: a.name, value: 30_000, look: { family: 'relic' as const, material: a.god, tier: 8, piece: like.equip.slot, heavy: a.heavy }, equip: like.equip };
}));
/** Spent at a warded door instead of lighting its three wards. */
sanctumItems.push({ key: 'sanctum_key', name: 'Sanctum Key', value: 8_000, look: { family: 'relic', material: 'key', tier: 8, piece: 'key' } });

export const sanctumRecipes: z.input<typeof Recipe>[] = BLADES.map((b) => ({
  key: `forge_${b.god}_relicblade`, skill: 'smithing', station: 'relicforge', level: 75, xp: 5000,
  inputs: [{ item: b.hilt, qty: 1 }, { item: b.core, qty: 1 }, { item: 'void_shard', qty: 1 }, { item: 'coins', qty: FORGE_FEE }],
  output: { item: `${b.god}_relicblade`, qty: 1 },
}));

const coins = (min: number, max: number) => ({ item: 'coins', chance: 1, min, max });
const piece = (item: string, chance: number) => ({ item, chance, min: 1, max: 1 });
const guardian = { combatLevel: 140, hitpoints: 420, attack: 82, defence: 70, maxHit: 10, attackSpeedTicks: 5, aggressive: true, respawnTicks: 100 };
const follower = { combatLevel: 80, hitpoints: 70, attack: 55, defence: 45, maxHit: 7, attackSpeedTicks: 4, aggressive: true, respawnTicks: 60 };

export const sanctumNpcs: z.input<typeof Npc>[] = [
  { key: 'aurelia', name: 'Aurelia, Dawn-Warden', ...guardian, weakness: 'water', drops: [coins(600, 1200), piece('dawn_hilt', 1 / 32), piece('sanctum_tension_core', 1 / 200), piece('sun_forged_helm', 1 / 64), piece('sun_forged_platebody', 1 / 64), piece('sun_forged_platelegs', 1 / 64)] },
  { key: 'vaelen', name: 'Vaelen, Eclipse-Keeper', ...guardian, weakness: 'fire', drops: [coins(600, 1200), piece('umbral_hilt', 1 / 32), piece('sanctum_tension_core', 1 / 200), piece('dusk_woven_hood', 1 / 64), piece('dusk_woven_robe_top', 1 / 64), piece('dusk_woven_robe_bottoms', 1 / 64)] },
  { key: 'caelor', name: 'Caelor, Storm-Caller', ...guardian, weakness: 'earth', drops: [coins(600, 1200), piece('storm_hilt', 1 / 32), piece('sanctum_tension_core', 1 / 200), piece('gale_step_boots', 1 / 32)] },
  { key: 'solari_zealot', name: 'Solari Zealot', ...follower, weakness: 'water', drops: [coins(40, 120)] },
  { key: 'umbral_zealot', name: 'Umbral Zealot', ...follower, weakness: 'fire', drops: [coins(40, 120)] },
  { key: 'tempest_zealot', name: 'Tempest Zealot', ...follower, weakness: 'earth', drops: [coins(40, 120)] },
];

/* The design asks for Prayer, Thieving and Agility, which the game does not have: Defence, Crafting and
   Ranged stand in for them. Each saga pays its relic core once. */
const stat = (s: string, gte: number) => ({ kind: 'stat' as const, stat: s, gte });
export const sanctumDeeds: z.input<typeof Deed>[] = [
  {
    id: 'S06', name: 'Solari\'s Dawn: The Sun Blade', tier: 'saga', giver: { npc: 'reeve', home: 'Embervale' },
    offer: ['The ground has split outside the walls and it breathes like a forge. My grandmother called what lies under it the Sanctum.', 'The Solari still keep a flame down there, and a Warden over it. If there is a sun-blade left in the world, it sleeps in that fire. Go down, if you can bear it.'],
    requires: { combat: 85, skills: [['smithing', 80], ['defence', 75]] },
    items: [{ item: 'gloomstone_bar', qty: 8 }],
    steps: [
      { text: 'Climb down the breach outside Embervale and kill 10 Solari Zealots', check: stat('kill_solari_zealot', 10) },
      { text: 'Light the three wards in the Sun-Forge', check: stat('ward_sun', 3) },
      { text: 'Bring the reeve of Embervale 8 gloomstone bars for a warding brace', check: { kind: 'deliver', npc: 'reeve', home: 'Embervale', items: [{ item: 'gloomstone_bar', qty: 8 }] }, lines: ['These will hold against the heat long enough. Now kill the thing that tends it.'] },
      { text: 'Relight the three wards if they have gone out, then defeat Aurelia, the Dawn-Warden', check: stat('kill_aurelia', 1) },
      { text: 'Report to the reeve of Embervale', check: { kind: 'talk', npc: 'reeve', home: 'Embervale' }, lines: ['You smell of cinders. She dropped this as she fell: a heart of the old sun.', 'Find her hilt, bring one void shard, and her forge will do the rest.'] },
    ],
    reward: { xp: [['smithing', 40000], ['defence', 30000], ['attack', 30000]], items: [['solar_core', 1]] },
  },
  {
    id: 'S07', name: 'Umbral Eclipse: The Shadow Blade', tier: 'saga', giver: { npc: 'reeve', home: 'Duskwater' },
    offer: ['Graves outside town have been emptying downward. Not dug. Pulled.', 'There is a stair by the water that was not there at midsummer. Something called the Eclipse-Keeper holds court at the bottom of it.'],
    requires: { combat: 85, skills: [['crafting', 80], ['magic', 75]] },
    items: [{ item: 'gloomweave_cloth', qty: 5 }],
    steps: [
      { text: 'Climb down the breach outside Duskwater and kill 10 Umbral Zealots', check: stat('kill_umbral_zealot', 10) },
      { text: 'Light the three wards in the Eclipse-Crypt', check: stat('ward_shadow', 3) },
      { text: 'Bring the reeve of Duskwater 5 gloomweave cloth for a shroud', check: { kind: 'deliver', npc: 'reeve', home: 'Duskwater', items: [{ item: 'gloomweave_cloth', qty: 5 }] }, lines: ['A shroud for a living back. He may take you for one of his own, for a moment.'] },
      { text: 'Relight the three wards if they have gone out, then defeat Vaelen, the Eclipse-Keeper', check: stat('kill_vaelen', 1) },
      { text: 'Report to the reeve of Duskwater', check: { kind: 'talk', npc: 'reeve', home: 'Duskwater' }, lines: ['That thing you carry drinks the lamplight. Keep it wrapped.', 'With his hilt and one void shard, his own altar will forge it.'] },
    ],
    reward: { xp: [['crafting', 40000], ['magic', 30000], ['strength', 30000]], items: [['void_core', 1]] },
  },
  {
    id: 'S08', name: 'Tempest Sovereign: The Storm Blade', tier: 'saga', giver: { npc: 'captain', home: 'Kestrelgate' },
    offer: ['Lightning has struck the same cliff thirty nights running. My lookouts will not stand watch under it.', 'The rock opened on the thirty-first. There are towers down there, and something with wings walking between them.'],
    requires: { combat: 85, skills: [['ranged', 80], ['fletching', 75]] },
    items: [{ item: 'starwood_logs', qty: 40 }],
    steps: [
      { text: 'Climb down the breach outside Kestrelgate and kill 10 Tempest Zealots', check: stat('kill_tempest_zealot', 10) },
      { text: 'Light the three wards in the Storm-Spire', check: stat('ward_storm', 3) },
      { text: 'Bring the captain at Kestrelgate 40 starwood logs to shore up the stair', check: { kind: 'deliver', npc: 'captain', home: 'Kestrelgate', items: [{ item: 'starwood_logs', qty: 40 }] }, lines: ['The stair will hold. I cannot promise the same for you.'] },
      { text: 'Relight the three wards if they have gone out, then defeat Caelor, the Storm-Caller', check: stat('kill_caelor', 1) },
      { text: 'Report to the captain at Kestrelgate', check: { kind: 'talk', npc: 'captain', home: 'Kestrelgate' }, lines: ['The sky went quiet the moment it fell. Take what was left of it.', 'Find its hilt, bring one void shard, and work it at the altar on the spire.'] },
    ],
    reward: { xp: [['fletching', 40000], ['ranged', 30000], ['hitpoints', 30000]], items: [['gale_core', 1]] },
  },
];
