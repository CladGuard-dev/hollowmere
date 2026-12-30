// The Long Night's chapels: three ruined chapels in their own graveyards, out on open sea that nothing walks or
// rows to. Players are only ever put there by the minigame (apps/server/src/longnight/). Three, so that one
// company's night does not keep the next waiting. The Sexton's plot by Hollowmere is laid by generate.js.
// Like the Crucible this is laid on open water without the random stream, so nothing else moves.

export const LONGNIGHT_NAME = 'The Last Chapel';
export const LONGNIGHT = { x0: 16, y0: 1862, w: 40, h: 40, gap: 8, count: 3 } as const;
export const LONGNIGHT_BOUNDS = { x: LONGNIGHT.x0, y: LONGNIGHT.y0, w: LONGNIGHT.count * LONGNIGHT.w + (LONGNIGHT.count - 1) * LONGNIGHT.gap, h: LONGNIGHT.h } as const;
export const inLongNight = (x: number, y: number) => x >= LONGNIGHT_BOUNDS.x && x < LONGNIGHT_BOUNDS.x + LONGNIGHT_BOUNDS.w && y >= LONGNIGHT_BOUNDS.y && y < LONGNIGHT_BOUNDS.y + LONGNIGHT_BOUNDS.h;

export interface LongNightThing { x: number; y: number; t: string; k?: string; n?: number; face?: number; home?: string }
type At = { x: number; y: number };
export interface LongNightDoor extends At {
  /** The step inside it and the step outside it. */
  inside: At; outside: At;
  /** Where in the dark the things that come for this door rise. */
  spawns: At[];
}
export interface Chapel {
  doors: LongNightDoor[];
  fires: At[];
  wood: At;
  /** Where the company stands as the night begins. */
  start: At[];
}
export interface LongNightPlan { tiles: Uint8Array; things: LongNightThing[]; chapels: Chapel[] }

const T = { GRASS: 0, WATER: 1, PATH: 2, FLOOR: 4, ROCKY: 6, MUD: 8 } as const;
const hash = (x: number, y: number, s: number) => {
  let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/* inside one plot: the chapel's walls run from (13,15) to (27,25), its middle at (20,20) */
const WALLS: { x0: number; y0: number; x1: number; y1: number } = { x0: 13, y0: 15, x1: 27, y1: 25 };
const DOORS = [
  { x: 13, y: 20, dx: -1, dy: 0 }, // west
  { x: 27, y: 20, dx: 1, dy: 0 }, // east
  { x: 20, y: 15, dx: 0, dy: -1 }, // north
  { x: 20, y: 25, dx: 0, dy: 1 }, // south
] as const;
const FIRES = [[16, 18], [24, 18], [20, 22]] as const;
const WOOD = [24, 23] as const;
const START = [[19, 20], [21, 20], [20, 19], [19, 18], [21, 18], [20, 20]] as const;

let planned: LongNightPlan | null = null;
export function planLongNight(): LongNightPlan {
  if (planned) return planned;
  const { w, h, gap, count, x0, y0 } = LONGNIGHT;
  const width = LONGNIGHT_BOUNDS.w;
  const tiles = new Uint8Array(width * h).fill(T.WATER);
  const things: LongNightThing[] = [];
  const chapels: Chapel[] = [];
  for (let c = 0; c < count; c++) {
    const left = c * (w + gap);
    const taken = new Set<number>();
    const set = (x: number, y: number, t: number) => { tiles[y * width + left + x] = t; };
    const world = (x: number, y: number): At => ({ x: x0 + left + x, y: y0 + y });
    const put = (x: number, y: number, t: string, more: Omit<LongNightThing, 'x' | 'y' | 't'> = {}) => {
      taken.add(y * w + x);
      things.push({ ...world(x, y), t, ...more });
    };
    /* the graveyard: an island of black earth */
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = Math.hypot((x - 20) / 19, (y - 20) / 18) + (hash(x >> 2, y >> 2, 11 + c) - 0.5) * 0.16;
      if (d < 1) set(x, y, hash(x, y, 12) > 0.6 ? T.MUD : d > 0.86 ? T.ROCKY : T.GRASS);
    }
    /* the chapel floor and its broken walls */
    for (let y = WALLS.y0; y <= WALLS.y1; y++) for (let x = WALLS.x0; x <= WALLS.x1; x++) {
      set(x, y, T.FLOOR);
      const edge = x === WALLS.x0 || x === WALLS.x1 || y === WALLS.y0 || y === WALLS.y1;
      const door = DOORS.findIndex((o) => o.x === x && o.y === y);
      if (door >= 0) put(x, y, 'vigil', { k: 'door', n: door, face: DOORS[door]!.dx ? Math.PI / 2 : 0 });
      else if (edge) {
        const corner = (x === WALLS.x0 || x === WALLS.x1) && (y === WALLS.y0 || y === WALLS.y1);
        /* the near (south) wall has fallen low, so the floor can be seen into */
        const k = corner ? 'pier' : y === WALLS.y1 ? 'low' : (x === WALLS.x0 || x === WALLS.x1 ? y : x) % 3 === 1 ? 'arch' : 'wall';
        put(x, y, 'vigil', { k, face: x === WALLS.x0 || x === WALLS.x1 ? Math.PI / 2 : 0 });
      }
    }
    FIRES.forEach(([x, y], n) => put(x, y, 'vigil', { k: 'fire', n }));
    put(WOOD[0], WOOD[1], 'vigil', { k: 'wood' });
    put(20, 17, 'vigil', { k: 'altar' });
    for (const y of [20, 22]) for (const x of [16, 17, 23]) if (hash(x, y, 13 + c) > 0.3) put(x, y === 20 ? 22 : 23, 'vigil', { k: 'pew' });
    /* a path out from each door, kept clear for what comes up it */
    const doors: LongNightDoor[] = DOORS.map((o) => {
      for (let i = 1; i <= 12; i++) for (const q of [-1, 0, 1]) {
        const x = o.x + o.dx * i + o.dy * q, y = o.y + o.dy * i + o.dx * q;
        if (x >= 0 && y >= 0 && x < w && y < h && tiles[y * width + left + x] === T.WATER) set(x, y, T.ROCKY);
        if (q === 0) set(o.x + o.dx * i, o.y + o.dy * i, T.PATH);
      }
      const far = o.dy > 0 ? 10 : 11;
      return {
        ...world(o.x, o.y), inside: world(o.x - o.dx, o.y - o.dy), outside: world(o.x + o.dx, o.y + o.dy),
        spawns: [0, -1, 1].map((q) => world(o.x + o.dx * far + o.dy * q, o.y + o.dy * far + o.dx * q)),
      };
    });
    /* graves and dead trees, clear of the paths and the walls */
    for (let y = 3; y < h - 3; y++) for (let x = 3; x < w - 3; x++) {
      if (x >= WALLS.x0 - 2 && x <= WALLS.x1 + 2 && y >= WALLS.y0 - 2 && y <= WALLS.y1 + 2) continue;
      if (DOORS.some((o) => (o.dx ? Math.abs(y - o.y) <= 2 && (x - o.x) * o.dx > 0 : Math.abs(x - o.x) <= 2 && (y - o.y) * o.dy > 0))) continue;
      if (tiles[y * width + left + x] === T.WATER) continue;
      const r = hash(x, y, 14 + c);
      if (r < 0.05 && x % 2 === 0) put(x, y, 'vigil', { k: 'grave', face: (hash(x, y, 15) - 0.5) * 0.5, n: Math.floor(hash(x, y, 16) * 3) });
      else if (r > 0.975) put(x, y, 'deadtree', { k: 'dead' });
    }
    chapels.push({ doors, fires: FIRES.map(([x, y]) => world(x, y)), wood: world(WOOD[0], WOOD[1]), start: START.map(([x, y]) => world(x, y)) });
  }
  return (planned = { tiles, things, chapels });
}
