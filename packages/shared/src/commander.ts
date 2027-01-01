/*
 * Commander Mode: two squads on the Ashen Crucible island, each of one commander who sees a war map and three
 * fighters on foot. What the server and the client must agree on; the server decides everything.
 */
export const COMMANDER_FIGHTERS = 3;
export const COMMANDER_HP = 100;
/** A sworn hand filling an empty place fights a little worse than a player. */
export const COMMANDER_SWORN_HP = 75;
/** With this many waiting, there are two squads of players; fewer, and they face the Ember Sworn. */
export const COMMANDER_TWO_SQUADS = 5;
export const COMMANDER_COUNTDOWN_S = 20;
export const COMMANDER_TIMEOUT_S = 8 * 60;
export const COMMANDER_TEAMS = ['Ash', 'Ember'] as const;
export const COMMANDER_MARKS = { won: 10, lost: 4 } as const;

export const ESSENCE_START = 50;
export const ESSENCE_MAX = 250;
export const ESSENCE_CACHE = 30;
export const ESSENCE_KILL = 30;
/** One point every this many ticks, so that a squad is never wholly without. */
export const ESSENCE_TRICKLE_TICKS = 3;
export const CACHE_BACK_S = 45;

export const PING_KINDS = ['attack', 'defend', 'loot', 'retreat'] as const;
export type PingKind = (typeof PING_KINDS)[number];

export const ABILITIES = {
  ward: { name: 'Watch Ward', cost: 15, sight: 10, hp: 30, seconds: 60, line: 'Sees a wide ring for a minute' },
  wall: { name: 'Elemental Wall', cost: 30, sight: 3, hp: 60, seconds: 45, line: 'Three squares of cover. Blows break it' },
  shrine: { name: 'Healing Shrine', cost: 50, sight: 6, hp: 60, seconds: 24, line: 'Heals your own close by' },
  barrage: { name: 'Ashen Barrage', cost: 60, sight: 0, hp: 0, seconds: 0, line: 'Fire falls after 2.5 seconds' },
  beacon: { name: 'Respawn Beacon', cost: 120, sight: 8, hp: 80, seconds: 0, line: 'Raises your fallen. All can see it' },
} as const;
export type Ability = keyof typeof ABILITIES;

export const BARRAGE_TICKS = 4;
export const BARRAGE_RADIUS = 2;
export const BARRAGE_DAMAGE = 45;
export const BARRAGE_REST_S = 8;
export const SHRINE_RADIUS = 3;
export const SHRINE_HEAL = 5;
export const BEACON_TICKS = 8;
export const SIGHT_FIGHTER = 9;
export const SIGHT_HOUND = 9;
