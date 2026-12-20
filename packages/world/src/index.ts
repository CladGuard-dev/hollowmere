import { generateWorld, type GeneratedWorld } from './generate.js';

export * from './generate.js';

export const TILE = { GRASS: 0, WATER: 1, PATH: 2, SAND: 3, FLOOR: 4, WALL: 5, ROCKY: 6, BRIDGE: 7, MUD: 8, BOULDER: 9, ROAD: 10, PAVING: 11, CITY_WALL: 12 } as const;
const BLOCKING = new Set<number>([TILE.WATER, TILE.WALL, TILE.BOULDER, TILE.CITY_WALL]);

/** Eight directions; diagonal moves may not cut past a blocked corner. */
export const DIRS: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export class World {
  readonly W: number;
  readonly H: number;
  readonly data: GeneratedWorld;
  readonly spawn: { x: number; y: number };
  private readonly seen: Uint32Array;
  private readonly prev: Int32Array;
  private readonly queue: Int32Array;
  private gen = 0;

  constructor(data: GeneratedWorld = generateWorld()) {
    this.data = data;
    this.W = data.W;
    this.H = data.H;
    this.seen = new Uint32Array(this.W * this.H);
    this.prev = new Int32Array(this.W * this.H);
    this.queue = new Int32Array(this.W * this.H);
    const s = data.start;
    const found = this.findPath(s.x, s.y, (x, y) => this.passable(x, y) && !(x === s.x && y === s.y), 400, true);
    const last = found?.at(-1);
    this.spawn = last ? { x: last % this.W, y: Math.floor(last / this.W) } : { x: s.x, y: s.y };
  }

  inBounds(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.W && y < this.H;
  }
  tile(x: number, y: number) {
    return this.inBounds(x, y) ? this.data.tiles[y * this.W + x]! : TILE.WATER;
  }
  object(x: number, y: number) {
    return this.inBounds(x, y) ? this.data.obj[y * this.W + x] ?? null : null;
  }
  passable(x: number, y: number) {
    return this.inBounds(x, y) && !BLOCKING.has(this.tile(x, y)) && !this.object(x, y);
  }
  /** True if a single step from (x,y) by (dx,dy) is legal, including the no-corner-cutting rule. */
  canStep(x: number, y: number, dx: number, dy: number) {
    if (!this.passable(x + dx, y + dy)) return false;
    if (dx && dy && (!this.passable(x + dx, y) || !this.passable(x, y + dy))) return false;
    return true;
  }

  /**
   * Breadth-first search over walkable tiles from (sx,sy) until `goal` matches.
   * Returns the tile indices to step through (excluding the start), or null if nothing matched within `limit` expansions.
   */
  findPath(sx: number, sy: number, goal: (x: number, y: number) => boolean, limit = 20_000, startMayBeBlocked = false): number[] | null {
    if (!this.inBounds(sx, sy) || (!startMayBeBlocked && !this.passable(sx, sy) && !this.object(sx, sy))) return null;
    const W = this.W;
    const g = ++this.gen;
    const start = sy * W + sx;
    let head = 0;
    let tail = 0;
    this.queue[tail++] = start;
    this.seen[start] = g;
    this.prev[start] = start;
    while (head < tail && head < limit) {
      const c = this.queue[head++]!;
      const cx = c % W;
      const cy = (c - cx) / W;
      if (goal(cx, cy)) {
        const path: number[] = [];
        for (let k = c; k !== start; k = this.prev[k]!) path.push(k);
        return path.reverse();
      }
      for (const [dx, dy] of DIRS) {
        if (!this.canStep(cx, cy, dx, dy)) continue;
        const n = (cy + dy) * W + cx + dx;
        if (this.seen[n] === g) continue;
        this.seen[n] = g;
        this.prev[n] = c;
        this.queue[tail++] = n;
      }
    }
    return null;
  }

  /** Path to a tile, or to the nearest tile next to it if the tile itself is blocked. */
  pathTo(sx: number, sy: number, tx: number, ty: number, limit = 20_000) {
    return this.findPath(sx, sy, (x, y) => x === tx && y === ty, limit) ?? (this.passable(tx, ty) ? null : this.findPath(sx, sy, (x, y) => Math.max(Math.abs(x - tx), Math.abs(y - ty)) <= 1, limit));
  }
}
