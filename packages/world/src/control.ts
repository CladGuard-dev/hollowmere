// Where the Deepwild's three holdable sites lie, and the road the supply wagon takes. Worked out from the
// map, as the PvP ruins are, so the map file and saved positions stay as they are.
import { DEEPWILD_BAND, type World } from './index.js';

export interface ControlSite { key: string; name: string; x: number; y: number }

const PLACES = [
  // how far across the map (0 to 1), Deepwild level
  { key: 'mine', name: 'the Abandoned Mine', across: 0.38, level: 12 },
  { key: 'forge', name: 'the Blood-Iron Forge', across: 0.6, level: 22 },
  { key: 'shrine', name: 'the Runestone Shrine', across: 0.84, level: 29 },
];

const cache = new WeakMap<World, ControlSite[]>();

/** The nearest square to a spot that has open ground for two squares about it. */
export function openNear(world: World, cx: number, cy: number) {
  const open = (x: number, y: number) => {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (!world.passable(x + dx, y + dy)) return false;
    return true;
  };
  for (let d = 0; d < 80; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) === d && open(cx + dx, cy + dy)) return { x: cx + dx, y: cy + dy };
  }
  return null;
}

/** The row of the map at a Deepwild level. */
export const deepwildRow = (world: World, level: number) => world.data.deepwildY - 1 - (level - 1) * DEEPWILD_BAND - DEEPWILD_BAND / 2;

export function controlSites(world: World) {
  let got = cache.get(world);
  if (!got) {
    cache.set(world, (got = PLACES.flatMap((s) => {
      const at = openNear(world, Math.round(world.W * s.across), Math.round(deepwildRow(world, s.level)));
      return at ? [{ key: s.key, name: s.name, ...at }] : [];
    })));
  }
  return got;
}
