import type { GeneratedWorld } from './generate.js';

/** Rocks and trees of this level or higher are shut to new accounts in these places and in the whole Deepwild. */
export const WARDED = { minLevel: 20, towns: ['Mossbank', 'Stonereach'] as readonly string[], radius: 60 };

/** Whether this tile is ground whose richer rocks and trees the border wardens keep from new arrivals. */
export function wardedGround(data: GeneratedWorld, x: number, y: number) {
  if (y < data.deepwildY) return true;
  return data.settlements.some((s) => WARDED.towns.includes(s.name) && (s.x - x) ** 2 + (s.y - y) ** 2 <= WARDED.radius ** 2);
}
