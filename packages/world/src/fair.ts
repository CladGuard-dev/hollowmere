/**
 * Where the Solstice Fair stands. Nothing here is part of the map: the fair is laid over it for three weeks
 * and taken away again. Both sides work it out from the same world, so no coordinate is sent or saved.
 */
import type { GeneratedWorld } from './generate.js';

export interface FairSpot { id: string; x: number; y: number; /** tiles that cannot be walked through while the fair stands */ solid: [number, number][] }
export interface FairLayout {
  /** Every prop and person, by id. */
  spots: Map<string, FairSpot>;
  /** Where the thieving imp and the arena's imps may stand. */
  impPads: { x: number; y: number }[];
  arena: { x: number; y: number; r: number };
  /** Frosted footprints from the pine to the thief. */
  prints: { x: number; y: number }[];
  blocked: Set<number>;
  centre: { x: number; y: number };
}

const BLOCKS = new Set([1, 5, 9, 12]);
/** [id, settlement, east, south, how it stands]: 'big' fills a plus of five tiles, 'solid' one, 'flat' none. */
const PLAN: [string, string, number, number, 'big' | 'solid' | 'flat'][] = [
  ['pine', 'Thistlecombe', 0, 0, 'big'],
  ['yule', 'Thistlecombe', 0, 3, 'solid'],
  ['quartermaster', 'Thistlecombe', -5, 2, 'solid'], ['stall', 'Thistlecombe', -6, 2, 'solid'], ['giftstall', 'Thistlecombe', 6, 5, 'solid'],
  ['bram', 'Thistlecombe', 5, -3, 'solid'], ['oven', 'Thistlecombe', 7, -3, 'solid'], ['oven2', 'Thistlecombe', 8, -1, 'solid'],
  ['flour', 'Thistlecombe', 8, 2, 'solid'], ['currants', 'Thistlecombe', 9, 4, 'solid'], ['apples', 'Thistlecombe', 7, 3, 'solid'],
  ['keg', 'Thistlecombe', 4, -6, 'solid'], ['cellar', 'Thistlecombe', 7, -7, 'solid'],
  ['sleigh', 'Thistlecombe', -2, 8, 'solid'],
  ['drift', 'Thistlecombe', -7, 19, 'solid'], ['thief', 'Thistlecombe', 3, 25, 'flat'],
  ['bough', 'Thistlecombe', -20, -3, 'solid'], ['tallow', 'Thistlecombe', -19, 2, 'solid'], ['shed', 'Thistlecombe', -23, 1, 'big'],
  ['lamp1', 'Thistlecombe', -4, -4, 'solid'], ['lamp2', 'Thistlecombe', 4, 4, 'solid'], ['lamp3', 'Thistlecombe', -4, 6, 'solid'], ['lamp4', 'Thistlecombe', 4, -4, 'solid'],
  ['sleigh_home', 'Hollowmere', -7, -5, 'solid'],
  ['bonfire', 'Varnholt', 6, 6, 'solid'],
];

export function fairLayout(data: GeneratedWorld): FairLayout {
  const { W, H, tiles, obj } = data;
  const houses = data.houses;
  const taken = new Set<number>();
  const indoors = (x: number, y: number) => houses.some(([x0, y0, x1, y1]) => x >= x0 - 1 && x <= x1 + 1 && y >= y0 - 1 && y <= y1 + 1);
  const open = (x: number, y: number) => x > 1 && y > 1 && x < W - 2 && y < H - 2 && !BLOCKS.has(tiles[y * W + x]!) && !obj[y * W + x] && !indoors(x, y) && !taken.has(y * W + x);
  /* a solid prop keeps open ground all round it, so it can never shut anywhere off */
  const roomy = (x: number, y: number, r: number) => {
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (!open(x + i, y + j)) return false;
    return true;
  };
  const nearest = (x: number, y: number, ok: (x: number, y: number) => boolean) => {
    for (let r = 0; r <= 14; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++)
      if (Math.max(Math.abs(i), Math.abs(j)) === r && ok(x + i, y + j)) return { x: x + i, y: y + j };
    throw new Error(`No room for the fair near ${x},${y}`);
  };
  const town = (n: string) => data.settlements.find((s) => s.name === n)!;
  const spots = new Map<string, FairSpot>();
  const blocked = new Set<number>();
  for (const [id, at, dx, dy, stand] of PLAN) {
    const s = town(at);
    const p = nearest(s.x + dx, s.y + dy, (x, y) => roomy(x, y, stand === 'big' ? 2 : stand === 'solid' ? 1 : 0));
    const solid: [number, number][] = stand === 'big' ? [[p.x, p.y], [p.x + 1, p.y], [p.x - 1, p.y], [p.x, p.y + 1], [p.x, p.y - 1]] : stand === 'solid' ? [[p.x, p.y]] : [];
    for (const [x, y] of solid) blocked.add(y * W + x);
    taken.add(p.y * W + p.x);
    for (const [x, y] of solid) taken.add(y * W + x);
    spots.set(id, { id, x: p.x, y: p.y, solid });
  }
  const drift = spots.get('drift')!, thief = spots.get('thief')!, pine = spots.get('pine')!;
  const impPads: { x: number; y: number }[] = [];
  for (const [dx, dy] of [[3, 0], [-3, 1], [0, 4], [4, 3], [-4, -2], [1, -4], [5, -2], [-2, 5]]) impPads.push(nearest(drift.x + dx!, drift.y + dy!, open));
  const prints: { x: number; y: number }[] = [];
  const n = 16;
  for (let i = 2; i < n; i++) prints.push({ x: Math.round(pine.x + ((thief.x - pine.x) * i) / n), y: Math.round(pine.y + ((thief.y - pine.y) * i) / n) });
  return { spots, impPads, arena: { x: drift.x, y: drift.y, r: 7 }, prints, blocked, centre: { x: pine.x, y: pine.y } };
}
