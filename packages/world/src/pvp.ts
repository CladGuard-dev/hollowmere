// Places in the Deepwild that change how a fight goes: the multi-way ruins and altar rings, and the
// exit shrines of the Deep Core. Worked out from the map, so client and server always agree.
import { DEEPWILD_BAND, inDeepwild, type World } from './index.js';

export interface PvpSite { name: string; x: number; y: number; r: number }

const RUINS: [string, number, number][] = [
  // name, how far across the map (0 to 1), Deepwild level
  ['the Broken Chapel', 0.3, 18], ['the Sunken Altar Ring', 0.66, 21], ['Hangman\'s Ruin', 0.45, 27],
  ['the Ashen Altar', 0.22, 31], ['the Crowless Tower', 0.74, 34],
];
const SHRINES: [string, number, number][] = [['the West Exit Shrine', 0.28, 40], ['the East Exit Shrine', 0.7, 40]];

const cache = new WeakMap<World, { ruins: PvpSite[]; shrines: PvpSite[] }>();

export function pvpSites(world: World) {
  let got = cache.get(world);
  if (got) return got;
  /** The nearest open ground to a spot. */
  const settle = ([name, fx, level]: [string, number, number], r: number): PvpSite => {
    const cx = Math.round(world.W * fx), cy = world.data.deepwildY - 1 - (level - 1) * DEEPWILD_BAND - DEEPWILD_BAND / 2;
    for (let d = 0; d < 60; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) === d && world.passable(cx + dx, cy + dy)) return { name, x: cx + dx, y: cy + dy, r };
    }
    return { name, x: cx, y: cy, r };
  };
  cache.set(world, (got = { ruins: RUINS.map((s) => settle(s, 12)), shrines: SHRINES.map((s) => settle(s, 4)) }));
  return got;
}

export const siteAt = (list: PvpSite[], x: number, y: number) => list.find((s) => Math.max(Math.abs(x - s.x), Math.abs(y - s.y)) <= s.r) ?? null;

/** Whether this spot, in depth tier `tier` (shared/deepwild.ts), is single-way or multi-way; null outside the Deepwild. */
export function deepwildMode(world: World, x: number, y: number, tier: number): 'SINGLE_WAY' | 'MULTI_WAY' | null {
  if (!inDeepwild(world, x, y)) return null;
  if (tier === 5) return 'MULTI_WAY';
  return tier >= 3 && siteAt(pvpSites(world).ruins, x, y) ? 'MULTI_WAY' : 'SINGLE_WAY';
}
