// The Long Night: hold a ruined chapel until dawn. What the server and the client must agree on.
// The night itself (what comes, what it hits, who is standing) is decided on the server
// (apps/server/src/longnight/).

export const LONGNIGHT_NPC = { key: 'sexton', name: 'Sexton Morrow', title: 'Keeper of the Last Chapel', hub: 'Hollowmere' } as const;
export const LONGNIGHT_MAX_PLAYERS = 6;
export const LONGNIGHT_HP = 100;
export const LONGNIGHT_WAVES = 8;
export const LONGNIGHT_TIMBER_MAX = 5;
export const LONGNIGHT_FUEL_MAX = 100;
export const LONGNIGHT_DOOR_MAX = 100;
/** The hour each wave stands for, then dawn. */
export const LONGNIGHT_HOURS = ['10 at night', '11 at night', 'Midnight', '1 in the morning', '2 in the morning', '3 in the morning', '4 in the morning', '5 in the morning', 'Dawn'] as const;
export const LONGNIGHT_DOORS = ['West', 'East', 'North', 'South'] as const;
export const LONGNIGHT_FIRES = ['Vestry fire', 'Bell fire', 'Altar fire'] as const;

export interface LongNightShopEntry { id: string; name: string; marks: number; line: string }
export const LONGNIGHT_SHOP: readonly LongNightShopEntry[] = [
  { id: 'dawnwatch_lantern', name: 'Dawnwatch Lantern', marks: 60, line: 'A lantern burning the colour of first light.' },
  { id: 'vigil_cloak', name: 'Vigil Cloak', marks: 120, line: 'A cloak for looks. No defence.' },
  { id: 'gravewarden_cloak', name: "Gravewarden's Shroud", marks: 240, line: 'A cloak for looks. No defence.' },
];

/** Marks for a night: two for each wave seen off, and at dawn ten more with one for each fire still burning. */
export function longNightMarks(wavesHeld: number, dawn: boolean, firesLit: number): number {
  return Math.max(0, wavesHeld * 2 + (dawn ? 10 + firesLit : 0));
}
