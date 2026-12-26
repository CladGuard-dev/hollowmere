/**
 * Wanderers: characters of the game who walk the roads, rest by the fires and work at the edges of towns,
 * so that the realm is not empty. They are never passed off as players: they carry the title "Wanderer" and a
 * name colour of their own, and they are never counted in any number of people online.
 */

/** Ids from here up are wanderers. Accounts will never reach it, and it still fits the packets' id range. */
export const WANDERER_ID_BASE = 2_000_000_000;
export const isWandererId = (id: number) => id >= WANDERER_ID_BASE;
export const WANDERER_TITLE = 'Wanderer';

export type AmbientState = 'TRAVELING' | 'SKILLING' | 'BANKSTANDING' | 'HEARTH_RESTING' | 'COMBAT_LOOP' | 'EMOTE_PAUSE';
export type AmbientGearTier = 'STARTER' | 'IRON' | 'BLACK_STEEL' | 'COBALT' | 'GOLD_PLATE';

export interface AmbientAdventurerDef {
  id: string;
  username: string;
  combatLevel: number;
  equippedGearTier: AmbientGearTier;
  /** Beast Triad species ids. */
  mountSpeciesId?: string;
  companionSpeciesId?: string;
}

export interface AmbientSessionLifecycle {
  adventurerId: string;
  loginAtMs: number;
  scheduledLogoutAtMs: number;
  despawnTrigger: 'TIMER_EXPIRED' | 'POPULATION_TAPER' | 'HUB_ROTATION';
}

/** For staff only: it says how many wanderers are out, apart from how many people are on. */
export interface PresenceSnapshot {
  realPlayersOnline: number;
  activeAmbientSessions: number;
  /** About 0.25 in the small hours, 1 at the evening peak. */
  curveMultiplier: number;
  updatedAtIso: string;
}

/**
 * Who they are. The names are theirs alone: nobody can register one, so a wanderer is never mistaken for a
 * player, nor a player for a wanderer.
 */
export const WANDERERS: readonly AmbientAdventurerDef[] = [
  { id: 'w01', username: 'Bramwell', combatLevel: 7, equippedGearTier: 'STARTER' },
  { id: 'w02', username: 'Nora Kettle', combatLevel: 5, equippedGearTier: 'STARTER' },
  { id: 'w03', username: 'Davy Thorne', combatLevel: 9, equippedGearTier: 'STARTER', companionSpeciesId: 'ashen_fox' },
  { id: 'w04', username: 'Meg Sallow', combatLevel: 4, equippedGearTier: 'STARTER' },
  { id: 'w05', username: 'Old Harrow', combatLevel: 11, equippedGearTier: 'STARTER', mountSpeciesId: 'pack_mule' },
  { id: 'w06', username: 'Pip Ashford', combatLevel: 6, equippedGearTier: 'STARTER' },
  { id: 'w07', username: 'Cinder Jack', combatLevel: 27, equippedGearTier: 'IRON' },
  { id: 'w08', username: 'Sera of Moss', combatLevel: 31, equippedGearTier: 'IRON', companionSpeciesId: 'ashen_fox' },
  { id: 'w09', username: 'Hob Tanner', combatLevel: 24, equippedGearTier: 'IRON' },
  { id: 'w10', username: 'Ysa Fenn', combatLevel: 22, equippedGearTier: 'IRON' },
  { id: 'w11', username: 'Corm Blackwater', combatLevel: 29, equippedGearTier: 'IRON', mountSpeciesId: 'pack_mule' },
  { id: 'w12', username: 'Tansy Roe', combatLevel: 33, equippedGearTier: 'IRON' },
  { id: 'w13', username: 'Ulf Greyhand', combatLevel: 44, equippedGearTier: 'BLACK_STEEL' },
  { id: 'w14', username: 'Ilsa Varn', combatLevel: 47, equippedGearTier: 'BLACK_STEEL', mountSpeciesId: 'pack_mule' },
  { id: 'w15', username: 'Mother Quill', combatLevel: 39, equippedGearTier: 'BLACK_STEEL', companionSpeciesId: 'ashen_fox' },
  { id: 'w16', username: 'Rook Dunmoor', combatLevel: 42, equippedGearTier: 'BLACK_STEEL' },
  { id: 'w17', username: 'Bess Ironside', combatLevel: 49, equippedGearTier: 'BLACK_STEEL', mountSpeciesId: 'fernwick_stag' },
  { id: 'w18', username: 'Lank Peter', combatLevel: 37, equippedGearTier: 'BLACK_STEEL' },
  { id: 'w19', username: 'Aldous Crane', combatLevel: 63, equippedGearTier: 'COBALT', mountSpeciesId: 'fernwick_stag' },
  { id: 'w20', username: 'Sable Wren', combatLevel: 58, equippedGearTier: 'COBALT', companionSpeciesId: 'ashen_fox' },
  { id: 'w21', username: 'Gorse Mallory', combatLevel: 55, equippedGearTier: 'COBALT' },
  { id: 'w22', username: 'Edric Vell', combatLevel: 67, equippedGearTier: 'COBALT' },
  { id: 'w23', username: 'Widow Cray', combatLevel: 61, equippedGearTier: 'COBALT', mountSpeciesId: 'pack_mule' },
  { id: 'w24', username: 'Fitch Harrowgate', combatLevel: 57, equippedGearTier: 'COBALT' },
  { id: 'w25', username: 'Sir Osric Vane', combatLevel: 82, equippedGearTier: 'GOLD_PLATE', mountSpeciesId: 'fernwick_stag' },
  { id: 'w26', username: 'Ashen Maud', combatLevel: 76, equippedGearTier: 'GOLD_PLATE', companionSpeciesId: 'ashen_fox' },
  { id: 'w27', username: 'Kestrel Dane', combatLevel: 88, equippedGearTier: 'GOLD_PLATE' },
  { id: 'w28', username: 'Harl the Quiet', combatLevel: 71, equippedGearTier: 'GOLD_PLATE' },
  { id: 'w29', username: 'Isolde Marr', combatLevel: 79, equippedGearTier: 'GOLD_PLATE', mountSpeciesId: 'fernwick_stag' },
  { id: 'w30', username: 'Grim Tolliver', combatLevel: 84, equippedGearTier: 'GOLD_PLATE' },
];

const bare = (name: string) => name.toLowerCase().replace(/[ _-]/g, '').replace(/0/g, 'o').replace(/3/g, 'e').replace(/[1!]/g, 'i').replace(/5/g, 's').replace(/4/g, 'a');
const taken = new Set(WANDERERS.map((w) => bare(w.username)));
/** True if the name is a wanderer's, however it is spaced or spelt with figures. */
export const isWandererName = (name: string) => taken.has(bare(name));
