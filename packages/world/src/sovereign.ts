// The Sovereign Hall: a walled, open-roofed court outside Thistlecombe where the last quest ends. It is not
// part of the built map. The server and the client each raise it when the finale is in the game, on open
// ground where nothing lives, so the rest of the map and every creature on it stay exactly where they were.
import { rawSpawns, type World } from './index.js';

export interface Sovereign {
  /** The outer walls, inclusive. */
  x0: number; y0: number; x1: number; y1: number;
  door: { x: number; y: number };
  /** Where one stands after passing the door, each way. */
  inside: { x: number; y: number };
  outside: { x: number; y: number };
  chronicler: { x: number; y: number };
}

export const SOVEREIGN_NAME = 'Sovereign Hall';
const WIDTH = 17, HEIGHT = 15, MARGIN = 2;
/** No creature that attacks unprovoked lives this close: the walk to the door is safe. */
const BERTH = 14;
const GENTLE = new Set(['mudling', 'sheep', 'boar']);
const GRASS = new Set([0, 3, 8]);
const WALL = 12, FLOOR = 4;

export const inSovereign = (h: Sovereign | null, x: number, y: number) => !!h && x >= h.x0 && x <= h.x1 && y >= h.y0 && y <= h.y1;

function findGround(world: World) {
  const { settlements, obj, reach } = world.data, W = world.W;
  const town = settlements.find((s) => s.name === 'Thistlecombe')!;
  const spawns = rawSpawns(world), lived = new Set(spawns.map((m) => m.y * W + m.x)), fierce = spawns.filter((m) => !GENTLE.has(m.kind));
  const free = (x0: number, y0: number) => {
    if (fierce.some((m) => m.x >= x0 - BERTH && m.x < x0 + WIDTH + BERTH && m.y >= y0 - BERTH && m.y < y0 + HEIGHT + BERTH)) return false;
    for (let y = y0 - MARGIN; y < y0 + HEIGHT + MARGIN; y++) for (let x = x0 - MARGIN; x < x0 + WIDTH + MARGIN; x++) {
      const i = y * W + x;
      if (!world.inBounds(x, y) || !GRASS.has(world.tile(x, y)) || obj[i] || lived.has(i) || reach[i] !== 1) return false;
    }
    return true;
  };
  // rings outward from the town's edge, so the hall is a short walk from it
  for (let r = town.r + 8; r < 260; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx += Math.abs(dy) === r ? 1 : 2 * r) {
    const x0 = town.x + dx - (WIDTH >> 1), y0 = town.y + dy - (HEIGHT >> 1);
    if (free(x0, y0)) return { x0, y0 };
  }
  throw new Error('No open ground near Thistlecombe for the Sovereign Hall.');
}

export interface Footprint { x0: number; y0: number; x1: number; y1: number }
const raised = new WeakMap<object, Sovereign>();
const sited = new WeakMap<object, Footprint>();
/** The ground the hall stands on, or will once raised: creatures that are moved keep off it either way. */
export function sovereignGround(world: World): Footprint {
  const had = raised.get(world.data) ?? sited.get(world.data);
  if (had) return had;
  const { x0, y0 } = findGround(world);
  const rect = { x0, y0, x1: x0 + WIDTH - 1, y1: y0 + HEIGHT - 1 };
  sited.set(world.data, rect);
  return rect;
}
/** The hall on this world, raising it the first time. Writes into the world's tiles and objects. */
export function raiseSovereign(world: World): Sovereign {
  const had = raised.get(world.data);
  if (had) return had;
  const { x0, y0 } = findGround(world);
  const x1 = x0 + WIDTH - 1, y1 = y0 + HEIGHT - 1, mid = x0 + (WIDTH >> 1);
  const { tiles, obj } = world.data, W = world.W;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tiles[y * W + x] = x === x0 || x === x1 || y === y0 || y === y1 ? WALL : FLOOR;
  const put = (x: number, y: number, o: { t: string; k?: string; name?: string; face?: number; home?: string }) => { obj[y * W + x] = o as (typeof obj)[number]; };
  tiles[y1 * W + mid] = FLOOR;
  put(mid, y1, { t: 'sovereign', k: 'door' });
  put(mid, y0 + 2, { t: 'npc', k: 'chronicler', name: 'The Chronicler', face: 0, home: 'Thistlecombe' });
  put(mid - 2, y0 + 3, { t: 'sovereign', k: 'lectern' });
  for (const x of [x0 + 3, x1 - 3]) {
    for (const y of [y0 + 3, y0 + 7, y0 + 11]) put(x, y, { t: 'sovereign', k: 'pillar' });
    for (const y of [y0 + 5, y0 + 9]) put(x, y, { t: 'sovereign', k: 'brazier' });
  }
  const hall: Sovereign = { x0, y0, x1, y1, door: { x: mid, y: y1 }, inside: { x: mid, y: y1 - 1 }, outside: { x: mid, y: y1 + 1 }, chronicler: { x: mid, y: y0 + 2 } };
  raised.set(world.data, hall);
  return hall;
}
