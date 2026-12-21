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

export type MonsterKind =
  | 'mudling' | 'sheep' | 'boar' | 'thornwolf' | 'cave_grub' | 'duskbear' | 'weavespider' | 'basilisk' | 'rune_moth'
  | 'wyvern' | 'aether_wisp' | 'shadow_stalker' | 'wraith' | 'gloomdrake' | 'void_beast' | 'stone_warden';
export interface MonsterSpawn { kind: MonsterKind; x: number; y: number }

/**
 * Where monsters live. Deterministic for a given world and seed, so the server and an offline client agree.
 * Gentle mudlings ring the starting village; tougher creatures live further out; the Stone Warden guards its lair.
 */
export function spawnMonsters(world: World, seed = 777, count = 260): MonsterSpawn[] {
  let s = seed;
  const rng = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const RI = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1));
  const { start, settlements, warden } = world.data;
  const near = (x: number, y: number, pad: number) => settlements.some((st) => Math.hypot(st.x - x, st.y - y) < st.r + pad);
  const isWay = (t: number) => t === TILE.PATH || t === TILE.BRIDGE || t === TILE.ROAD || t === TILE.PAVING;
  const taken = new Set<number>();
  const out: MonsterSpawn[] = [];
  const add = (kind: MonsterKind, x: number, y: number) => {
    taken.add(y * world.W + x);
    out.push({ kind, x, y });
  };
  for (let n = 0, tr = 0; n < 7 && tr < 3000; tr++) {
    const a = rng() * 6.28, d = 11 + rng() * 12;
    const x = Math.round(start.x + Math.cos(a) * d), y = Math.round(start.y + Math.sin(a) * d);
    if (world.passable(x, y) && !near(x, y, 3) && !isWay(world.tile(x, y)) && !taken.has(y * world.W + x)) {
      add('mudling', x, y);
      n++;
    }
  }
  for (let tr = 0; out.length < count && tr < 60_000; tr++) {
    const x = RI(3, world.W - 4), y = RI(3, world.H - 4);
    if (!world.passable(x, y) || near(x, y, 6) || taken.has(y * world.W + x)) continue;
    const t = world.tile(x, y);
    if (isWay(t)) continue;
    const d = Math.hypot(x - start.x, y - start.y);
    if (d < 24) continue;
    // Each band of distance has its own creatures; tougher ones, and the rarer hides and threads they carry, live further out.
    const pick = (...ks: MonsterKind[]) => ks[Math.floor(rng() * ks.length)]!;
    const kind: MonsterKind = t === TILE.ROCKY && d >= 40 && d < 100 ? pick('cave_grub', 'cave_grub', 'basilisk')
      : t === TILE.MUD && d < 90 ? pick('mudling', 'mudling', 'boar')
      : d < 42 ? pick('mudling', 'sheep', 'boar', 'sheep')
      : d < 62 ? pick('thornwolf', 'boar', 'mudling', 'sheep')
      : d < 80 ? pick('thornwolf', 'thornwolf', 'weavespider', 'boar')
      : d < 98 ? pick('weavespider', 'basilisk', 'thornwolf', 'duskbear')
      : d < 112 ? pick('rune_moth', 'wyvern', 'duskbear', 'basilisk')
      : d < 126 ? pick('aether_wisp', 'shadow_stalker', 'wyvern', 'rune_moth')
      : d < 140 ? pick('wraith', 'shadow_stalker', 'gloomdrake', 'aether_wisp')
      : pick('gloomdrake', 'void_beast', 'wraith');
    add(kind, x, y);
  }
  // Guarantee every creature (and so every hide and thread) can be found, in its own band.
  const BANDS: [MonsterKind, number, number, number][] = [
    ['sheep', 18, 45, 8], ['boar', 20, 60, 8], ['weavespider', 62, 98, 8], ['basilisk', 80, 112, 8], ['rune_moth', 98, 126, 8],
    ['wyvern', 98, 126, 8], ['aether_wisp', 112, 140, 8], ['shadow_stalker', 112, 140, 8], ['wraith', 126, 160, 8], ['gloomdrake', 126, 170, 8], ['void_beast', 138, 190, 6],
  ];
  for (const [kind, minD, maxD, want] of BANDS) {
    let have = out.filter((m) => m.kind === kind).length;
    for (let tr = 0; have < want && tr < 80_000; tr++) {
      const x = RI(2, world.W - 3), y = RI(2, world.H - 3);
      const d = Math.hypot(x - start.x, y - start.y);
      if (d < minD || d > maxD || !world.passable(x, y) || near(x, y, 4) || taken.has(y * world.W + x) || isWay(world.tile(x, y))) continue;
      add(kind, x, y);
      have++;
    }
  }
  if (warden) add('stone_warden', warden[0], warden[1]);
  return out;
}

/** How far from Hollowmere the Deepwild begins. */
export const DEEPWILD_DISTANCE = 100;
export const DEEPWILD_NAME = 'the Deepwild';
/**
 * The Deepwild: the far reaches of Vael, beyond any settlement's walls.
 * Players may fight each other there, and whoever falls there drops their whole pack.
 */
export function inDeepwild(world: World, x: number, y: number) {
  const { start, settlements } = world.data;
  if (Math.hypot(x - start.x, y - start.y) < DEEPWILD_DISTANCE) return false;
  return !settlements.some((s) => Math.hypot(s.x - x, s.y - y) < s.r + 4);
}
