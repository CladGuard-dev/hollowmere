// Where the Deepwild's three holdable sites lie, and the road the supply wagon takes. Worked out from the
// map, as the PvP ruins are, so the map file and saved positions stay as they are.
import { DEEPWILD_BAND, TILE, type World } from './index.js';
import type { GeneratedWorld } from './generate.js';

export interface ControlSite { key: string; name: string; x: number; y: number }

const PLACES = [
  // how far across the map (0 to 1), Deepwild level
  { key: 'mine', name: 'the Abandoned Mine', across: 0.38, level: 12 },
  { key: 'forge', name: 'the Blood-Iron Forge', across: 0.6, level: 22 },
  { key: 'shrine', name: 'the Runestone Shrine', across: 0.84, level: 29 },
];

/*
 * Each site has something to know it by from a distance, standing just outside its ring: the squares it fills
 * cannot be walked on. The client draws to the same squares.
 */
export const SITE_SOLIDS: Record<string, readonly (readonly [number, number])[]> = {
  /* the collapsed mouth of the mine, and a cart to each side of it */
  mine: [...[-8, -7].flatMap((y) => [-3, -2, -1, 0, 1, 2, 3].map((x) => [x, y] as const)), [-5, -6], [5, -6]],
  /* the furnace and its chimney, the anvil and the slag heap */
  forge: [...[-9, -8, -7].flatMap((y) => [-1, 0, 1].map((x) => [x, y] as const)), [3, -7], [-3, -7]],
  /* the altar to the north, and rune stones round the rest of the ring */
  shrine: [[-1, -7], [0, -7], [1, -7], [-3, -7], [3, -7], [5, -5], [7, 0], [5, 5], [0, 7], [-5, 5], [-7, 0], [-5, -5]],
};
/** Dead wood and trees are felled this far about a site, so that it stands in a glade of its own. */
const GLADE = 9;

/* by the ground, not the World: laying the landmarks changes what is open, and a second World must agree */
const cache = new WeakMap<Uint8Array, ControlSite[]>();

/** Shuts the squares under each landmark and clears the dead wood about it. Returns what is shut. */
export function laySites(world: World) {
  const shut = new Set<number>(), { W } = world;
  for (const s of controlSites(world)) {
    const under = new Set((SITE_SOLIDS[s.key] ?? []).map(([dx, dy]) => (s.y + dy) * W + s.x + dx));
    for (let y = s.y - GLADE; y <= s.y + GLADE; y++) for (let x = s.x - GLADE; x <= s.x + GLADE; x++) {
      const i = y * W + x, o = world.data.obj[i];
      if (o && (o.t === 'deadtree' || o.t === 'tree' || under.has(i))) world.data.obj[i] = null;
    }
    for (const i of under) shut.add(i);
  }
  return shut;
}

/** The nearest square to a spot that has open ground for two squares about it. */
export function openNear(world: World, cx: number, cy: number, dry = 0) {
  const open = (x: number, y: number) => {
    for (let dy = -dry; dy <= dry; dy++) for (let dx = -dry; dx <= dry; dx++) if (world.tile(x + dx, y + dy) === TILE.WATER) return false;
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
  let got = cache.get(world.data.tiles);
  if (!got) {
    cache.set(world.data.tiles, (got = PLACES.flatMap((s) => {
      const at = openNear(world, Math.round(world.W * s.across), Math.round(deepwildRow(world, s.level)), GLADE);
      return at ? [{ key: s.key, name: s.name, ...at }] : [];
    })));
  }
  return got;
}
