import type { GeneratedWorld } from './generate.js';

/** Rocks and trees of this level or higher are shut to new accounts in these places and in the whole Deepwild. */
export const WARDED = { minLevel: 20, towns: ['Mossbank', 'Stonereach'] as readonly string[], radius: 60 };

/** Whether this tile is ground whose richer rocks and trees the border wardens keep from new arrivals. */
export function wardedGround(data: GeneratedWorld, x: number, y: number) {
  if (y < data.deepwildY) return true;
  return data.settlements.some((s) => WARDED.towns.includes(s.name) && (s.x - x) ** 2 + (s.y - y) ** 2 <= WARDED.radius ** 2);
}

/** The places a border sentry holds: the two warded towns and the Deepwild. */
export type WardName = 'Mossbank' | 'Stonereach' | 'Deepwild';

/** Which of the warded places this tile is in, or null for open country. */
export function wardName(data: GeneratedWorld, x: number, y: number): WardName | null {
  if (y < data.deepwildY) return 'Deepwild';
  const town = data.settlements.find((s) => WARDED.towns.includes(s.name) && (s.x - x) ** 2 + (s.y - y) ** 2 <= WARDED.radius ** 2);
  return (town?.name as WardName | undefined) ?? null;
}
