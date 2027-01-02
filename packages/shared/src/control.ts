/*
 * Deepwild control: three sites that can be held, each with a small gathering bonus and a vault that slowly
 * fills, and a supply wagon that now and then runs for the border and can be broken open on the way.
 */
export const CONTROL_RADIUS = 5;
export const CONTROL_CAPTURE_S = 60;
/** A holder who has left the game keeps a site this long. */
export const CONTROL_LAPSE_S = 1800;
export const CONTROL_VAULT_S = 720;
export const CONTROL_XP_BONUS = 0.1;

/** Where each one lies is in the world package (control.ts). */
export const CONTROL_SITES = [
  { key: 'mine', skill: 'mining', item: 'marrowstone', cap: 5 },
  { key: 'forge', skill: 'woodcutting', item: 'ember_pitch', cap: 5 },
  { key: 'shrine', skill: 'fishing', item: 'herb_wightsbane', cap: 8 },
] as const;
export type ControlSiteKey = (typeof CONTROL_SITES)[number]['key'];

export const CARAVAN_MIN_S = 1800;
export const CARAVAN_MAX_S = 3600;
export const CARAVAN_HP = 250;
export const CARAVAN_GUARDS = 3;
/** Where it sets out from, in Deepwild levels. */
export const CARAVAN_FROM_LEVEL = 26;
/** What is strewn about a broken wagon: [item, least, most]. */
export const CARAVAN_CARGO: readonly [string, number, number][] = [['coins', 600, 1200], ['marrowstone', 1, 3], ['ember_pitch', 1, 3], ['herb_wightsbane', 2, 4]];
