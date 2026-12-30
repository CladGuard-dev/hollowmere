/**
 * The magic rules both sides read: shards, Focus, the eight attack spells, the utility spells, sigils,
 * soul wicks and leyline vials. The server decides every cast; the client uses these only to show them.
 */

export type MagicElement = 'fire' | 'water' | 'air' | 'earth';
export type ShardKey = 'tide_shard' | 'stone_shard' | 'ember_shard' | 'gale_shard' | 'astral_shard';

/** The shard an elemental spell burns. */
export const SHARD_OF: Record<MagicElement, ShardKey> = { water: 'tide_shard', earth: 'stone_shard', fire: 'ember_shard', air: 'gale_shard' };
/** One mote of raw aether splits into this many shards. */
export const SHARDS_PER_AETHER = 10;

/**
 * The eight spell tiers, at the same Magic levels as the eight staff woods. Strength follows the game's own
 * +10% a tier: a spell hits `power` times as hard as the free strike of the staff casting it.
 */
export const ATTACK_SPELLS = [
  { key: 'spark', name: 'Spark', level: 1, shards: 1, focus: 2 },
  { key: 'dart', name: 'Dart', level: 10, shards: 1, focus: 4 },
  { key: 'spear', name: 'Spear', level: 20, shards: 1, focus: 6 },
  { key: 'lash', name: 'Lash', level: 30, shards: 2, focus: 8 },
  { key: 'burst', name: 'Burst', level: 40, shards: 2, focus: 11 },
  { key: 'torrent', name: 'Torrent', level: 50, shards: 2, focus: 14 },
  { key: 'tempest', name: 'Tempest', level: 60, shards: 3, focus: 17 },
  { key: 'cataclysm', name: 'Cataclysm', level: 75, shards: 3, focus: 20 },
] as const;
/** `tier` is 1 to 8. */
export const spellPower = (tier: number) => Math.round(120 * Math.pow(1.1, tier - 1)) / 100;

/** What a spell of this tier and element does besides damage. Creatures only: players take the damage alone. */
export function spellEffect(tier: number, el: MagicElement): string {
  if (tier === 1) return { water: 'Chills: the foe slows', earth: 'Staggers: delays its next blow', fire: 'Leaves a brief burn', air: 'Casts quicker' }[el];
  if (tier === 2) return 'Surer aim against a weakness';
  if (tier === 3 && el === 'earth') return 'Sunders 5% of armour';
  if (tier === 3 && el === 'water') return 'Slows its step for 3s';
  if (tier === 4 && el === 'air') return 'Arcs to a second foe';
  if (tier === 5 && el === 'fire') return 'Sets the foe alight';
  if (tier === 5 && el === 'earth') return 'Stops it casting';
  if (tier === 6 && el === 'water') return 'Slows its attacks';
  if (tier === 7) return el === 'air' ? 'Passes 20% of defence and chains to 3' : 'Passes 20% of defence';
  if (tier === 8) return 'Bursts over 3×3 and staggers';
  return 'A heavier blow';
}

export const focusMax = (magicLevel: number) => 30 + magicLevel;
/** One Focus comes back every this many ticks; a burning wick adds another every `FOCUS_WICK_TICKS`. */
export const FOCUS_TICKS = 2;
export const FOCUS_WICK_TICKS = 4;
export const WARD_TICKS = 33;
export const ROOT_TICKS = 7;
export const SOUL_LINK_TICKS = 25;
export const SOUL_LINK_REFUND = 0.25;
export const HOME_COOLDOWN_MS = 10 * 60_000;
export const HOME_CHANNEL_TICKS = 10;
export const HOME_TOWN = 'Thistlecombe';

export type WyrdKey = 'homeward' | 'lesser_gilding' | 'bind_roots' | 'mend' | 'ward' | 'greater_gilding' | 'timber_shift' | 'recall' | 'soul_link';
export interface WyrdSpell {
  key: WyrdKey;
  name: string;
  level: number;
  /** Astral shards. */
  shards: number;
  focus: number;
  renown?: number;
  /** A deed that opens it. Until that deed is in the game, `renown` stands in for it. */
  deed?: string;
  text: string;
  xp: number;
}
export const GILDING_RATE = { lesser_gilding: 0.4, greater_gilding: 0.6 } as const;
export const WYRD_SPELLS: readonly WyrdSpell[] = [
  { key: 'homeward', name: 'Homeward Call', level: 12, shards: 0, focus: 0, renown: 15, text: 'Stand still six seconds and go to Thistlecombe. Rests ten minutes.', xp: 0 },
  { key: 'lesser_gilding', name: 'Lesser Gilding', level: 18, shards: 1, focus: 0, text: 'Turn one item into 40% of its worth in coins.', xp: 24 },
  { key: 'bind_roots', name: 'Bind Roots', level: 25, shards: 2, focus: 12, text: 'Root the creature you are fighting for four seconds.', xp: 30 },
  { key: 'mend', name: 'Mend', level: 35, shards: 2, focus: 18, text: 'Restore 15 to 30 Hitpoints to yourself or someone beside you.', xp: 40 },
  { key: 'ward', name: 'Ward', level: 42, shards: 2, focus: 16, text: 'A barrier takes 20% of your health in damage for 20 seconds.', xp: 45 },
  { key: 'greater_gilding', name: 'Greater Gilding', level: 48, shards: 2, focus: 0, renown: 30, text: 'Turn one item into 60% of its worth in coins.', xp: 62 },
  { key: 'timber_shift', name: 'Timber Shift', level: 52, shards: 1, focus: 0, deed: 'E21', renown: 20, text: 'Split up to five logs into arrow shafts at once.', xp: 40 },
  { key: 'recall', name: 'Waystone Recall', level: 60, shards: 2, focus: 0, renown: 60, text: 'Go back to where you stood before your last teleport.', xp: 50 },
  { key: 'soul_link', name: 'Soul Link', level: 68, shards: 3, focus: 25, text: 'For 15 seconds; then a quarter of the shards you spent return.', xp: 70 },
];

export type SigilKey = 'sigil_splash' | 'sigil_pierce' | 'sigil_leech' | 'sigil_swift' | 'sigil_save';
export const SIGILS: Record<SigilKey, { name: string; shard: ShardKey; text: string }> = {
  sigil_splash: { name: 'Splash', shard: 'ember_shard', text: 'Spells spill 30% of their damage onto foes beside the target' },
  sigil_pierce: { name: 'Armour Pierce', shard: 'stone_shard', text: 'Spells pass 15% of a foe’s defence' },
  sigil_leech: { name: 'Life Leech', shard: 'tide_shard', text: 'Spells heal you 10% of the damage they deal' },
  sigil_swift: { name: 'Swift Cast', shard: 'gale_shard', text: 'Spells cast one tick quicker' },
  sigil_save: { name: 'Shard Save', shard: 'astral_shard', text: 'One cast in ten spends no shards' },
};
/** Sockets on a staff of wood tier 1 to 8. */
export const socketsFor = (tier: number) => (tier <= 2 ? 0 : tier === 3 ? 1 : tier <= 5 ? 2 : 3);

export const WICKS: Record<string, { save: number; ticks: number }> = {
  tallow_wick: { save: 0.1, ticks: 1500 },
  silk_wick: { save: 0.18, ticks: 2500 },
  wraith_wick: { save: 0.25, ticks: 3000 },
};
/** What the Solstice Fair's soul wick gives while it burns: a shard saved this often, and the same quicker Focus. */
export const SOUL_WICK_SAVE = 0.2;
/** Ten minutes. */
export const VIAL_TICKS = 1000;
export const VIAL_STRENGTHS = [
  { k: 'faint', name: 'Faint', bonus: 0.1, herb: 'herb_yarrow', level: 12, xp: 45 },
  { k: 'true', name: 'Deep', bonus: 0.18, herb: 'herb_bloodroot', level: 32, xp: 90 },
  { k: 'fierce', name: 'Fierce', bonus: 0.25, herb: 'herb_wightsbane', level: 62, xp: 160 },
] as const;
/** The element and strength of a leyline vial's item key, or null if it is not one. */
export function vialOf(key: string): { element: MagicElement; bonus: number } | null {
  const m = /^(faint|true|fierce)_(fire|water|air|earth)_vial$/.exec(key);
  if (!m) return null;
  return { element: m[2] as MagicElement, bonus: VIAL_STRENGTHS.find((v) => v.k === m[1])!.bonus };
}

/**
 * Gathering at a hearth: a lit fire, or a soul wick someone carries alight. Each player cooking or making there adds
 * to everyone's recovery, and more hands on the logs widen the fire's reach.
 */
export const HEARTH = { reach: 2, moreReach: 3, recover: 0.05, most: 4, spare: 0.03, lastsTicks: 100, logTicks: 50, longestTicks: 600, tendEveryTicks: 16 } as const;
