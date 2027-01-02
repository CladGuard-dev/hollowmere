import { LAIRS, type BossKind } from './lairs.js';
import { courtyardOf, inCourtyard } from './courtyard.js';
import { sovereignGround, type Footprint } from './sovereign.js';
import { CELLAR_RATS, dcos, dsin, REGION, type GeneratedWorld, type Settlement } from './generate.js';

export * from './generate.js';
export * from './codec.js';
export * from './hall.js';
export * from './hollowmere.js';
export * from './courtyard.js';
export * from './sovereign.js';
export * from './reach.js';
export * from './resources.js';
export * from './warded.js';
export * from './sanctum.js';
export * from './beasts.js';
export * from './palehythe.js';
export * from './living.js';
export * from './drowned.js';
export * from './bastion.js';
import { SANCTUM_SPAWNS } from './sanctum.js';
import { CRUCIBLE, inCrucible } from './crucible.js';
import { LONGNIGHT_BOUNDS, inLongNight } from './longnight.js';
import { DROWNED, inDrowned } from './drowned.js';
import { GALLOWS, inGallows } from './gallows.js';
import { CONVOY, inConvoy } from './convoy.js';
import { FORGEWAR, inForgeWar } from './forgewar.js';
import { BASTION, inBastion } from './bastion.js';
import { laySites } from './control.js';
import { PALEHYTHE, PALEHYTHE_LAIRS, inPalehythe, planPalehythe, type PalehytheCreature } from './palehythe.js';
import { hallOf, inHall } from './hall.js';

/** Where `new World()` gets its map from. Node registers the built file (see node.ts); browsers pass theirs in. */
let source: (() => GeneratedWorld) | null = null;
export function setWorldSource(load: () => GeneratedWorld) {
  source = load;
}
function defaultWorld() {
  if (!source) throw new Error('No world file loaded: pass decoded data to new World().');
  return source();
}

import { placeAetherVeins } from './aether.js';

export { placeAetherVeins, aetherVeins } from './aether.js';

export const TILE = { GRASS: 0, WATER: 1, PATH: 2, SAND: 3, FLOOR: 4, WALL: 5, ROCKY: 6, BRIDGE: 7, MUD: 8, BOULDER: 9, ROAD: 10, PAVING: 11, CITY_WALL: 12, SANCTUM_FLOOR: 13, SANCTUM_ROCK: 14, SANCTUM_CHASM: 15, SANCTUM_LAVA: 16 } as const;
const BLOCKING = new Set<number>([TILE.WATER, TILE.WALL, TILE.BOULDER, TILE.CITY_WALL, TILE.SANCTUM_ROCK, TILE.SANCTUM_CHASM, TILE.SANCTUM_LAVA]);

/** Eight directions; diagonal moves may not cut past a blocked corner. */
export const DIRS: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** Bumped whenever the map changes so much that saved positions no longer mean anything. */
export const WORLD_VERSION = 5;
/**
 * Side of the square around the start that path searches cover: moves are capped at 64 tiles, and this
 * leaves ample room for detours. Only a search asking for more expansions than the square holds
 * (tests and tools) pays for whole-map buffers.
 */
const WINDOW = 384;
const SETT_CELL = 64;
/** How near an unreachable tile a walker must be able to get for a move towards it to be worth making. */
export const NEAR_ENOUGH = 10;

interface Scratch { seen: Uint32Array; prev: Int32Array; queue: Int32Array; gen: number }
const scratch = (size: number): Scratch => ({ seen: new Uint32Array(size), prev: new Int32Array(size), queue: new Int32Array(size), gen: 0 });

export class World {
  readonly W: number;
  readonly H: number;
  readonly data: GeneratedWorld;
  readonly spawn: { x: number; y: number };
  private readonly window: Scratch;
  private readonly settCells = new Map<number, Settlement[]>();
  /** Tiles shut for a while by something laid over the map (the Solstice Fair). */
  overlay: ReadonlySet<number> | null = null;
  /** Squares under the Deepwild sites' landmarks (control.ts). */
  private shut?: ReadonlySet<number>;
  /** Squares walled for as long as a Commander's wall stands (the server's crucible/commander.ts). */
  readonly walls = new Set<number>();

  constructor(data: GeneratedWorld = defaultWorld()) {
    this.data = data;
    this.W = data.W;
    this.H = data.H;
    this.window = scratch(Math.min(WINDOW, this.W) * Math.min(WINDOW, this.H));
    placeAetherVeins(data);
    // Which settlements reach into each cell, so per-tick lookups never scan the whole list.
    for (const t of data.settlements) {
      for (let cy = Math.floor((t.y - t.r) / SETT_CELL); cy <= Math.floor((t.y + t.r) / SETT_CELL); cy++)
        for (let cx = Math.floor((t.x - t.r) / SETT_CELL); cx <= Math.floor((t.x + t.r) / SETT_CELL); cx++) {
          const key = cy * 4096 + cx;
          this.settCells.set(key, [...(this.settCells.get(key) ?? []), t]);
        }
    }
    const s = data.start;
    const found = this.findPath(s.x, s.y, (x, y) => this.passable(x, y) && !(x === s.x && y === s.y), 400, true);
    const last = found?.at(-1);
    this.spawn = last ? { x: last % this.W, y: Math.floor(last / this.W) } : { x: s.x, y: s.y };
    this.shut = laySites(this);
  }

  /** The settlement this tile lies within, if any. */
  settlementAt(x: number, y: number): Settlement | undefined {
    const near = this.settCells.get(Math.floor(y / SETT_CELL) * 4096 + Math.floor(x / SETT_CELL));
    const found = near?.find((s) => (s.x - x) ** 2 + (s.y - y) ** 2 <= s.r * s.r);
    if (found) return found;
    // places were opened out, and their outer houses stand a little past the circle: they are still in them
    const house = this.data.houses.find(([x0, y0, x1, y1, , kind]) => kind !== 'hall' && x >= x0 && x <= x1 && y >= y0 && y <= y1);
    return house && this.data.settlements.find((s) => Math.max(Math.abs(house[0] - s.x), Math.abs(house[1] - s.y)) <= s.r + 8);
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
    return this.inBounds(x, y) && !BLOCKING.has(this.tile(x, y)) && !this.object(x, y) && !this.overlay?.has(y * this.W + x) && !this.shut?.has(y * this.W + x) && !this.walls?.has(y * this.W + x);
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
    const whole = limit > this.window.queue.length;
    const ww = whole ? W : Math.min(WINDOW, W), wh = whole ? this.H : Math.min(WINDOW, this.H);
    const x0 = Math.max(0, Math.min(W - ww, sx - (ww >> 1))), y0 = Math.max(0, Math.min(this.H - wh, sy - (wh >> 1)));
    const s = whole ? scratch(ww * wh) : this.window;
    const { seen, prev, queue } = s;
    const g = ++s.gen;
    const start = (sy - y0) * ww + sx - x0;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    seen[start] = g;
    prev[start] = start;
    while (head < tail && head < limit) {
      const c = queue[head++]!;
      const lx = c % ww;
      const cx = x0 + lx;
      const cy = y0 + (c - lx) / ww;
      if (goal(cx, cy)) {
        const path: number[] = [];
        for (let k = c; k !== start; k = prev[k]!) path.push((y0 + Math.floor(k / ww)) * W + x0 + (k % ww));
        return path.reverse();
      }
      for (const [dx, dy] of DIRS) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < x0 || ny < y0 || nx >= x0 + ww || ny >= y0 + wh) continue;
        const n = (ny - y0) * ww + nx - x0;
        // Most neighbours have been reached already, so ask that before the dearer question of whether the step is legal.
        if (seen[n] === g || !this.canStep(cx, cy, dx, dy)) continue;
        seen[n] = g;
        prev[n] = c;
        queue[tail++] = n;
      }
    }
    return null;
  }

  /**
   * Path to a tile, or to the nearest tile next to it if the tile itself is blocked. A tile that cannot be
   * reached at all (across water, behind a fence) takes the walker as near to it as they can get, so long
   * as that is within `NEAR_ENOUGH` tiles of it and nearer than where they stand. Null otherwise.
   */
  pathTo(sx: number, sy: number, tx: number, ty: number, limit = 20_000, startMayBeBlocked = false): number[] | null {
    const away = (x: number, y: number) => (x - tx) ** 2 + (y - ty) ** 2;
    let bx = sx, by = sy, best = away(sx, sy);
    // A blocked tile can never be stepped on, so for one of those the first tile beside it is the answer:
    // searching for the tile itself first would cross the whole area on every tap at a tree or a rock.
    const blocked = !this.passable(tx, ty);
    const found = this.findPath(sx, sy, (x, y) => {
      const d = away(x, y);
      if (d < best && Math.max(Math.abs(x - tx), Math.abs(y - ty)) <= NEAR_ENOUGH) (best = d), (bx = x), (by = y);
      return d === 0 || (blocked && Math.max(Math.abs(x - tx), Math.abs(y - ty)) <= 1);
    }, limit, startMayBeBlocked);
    if (found) return found;
    return bx === sx && by === sy ? null : this.findPath(sx, sy, (x, y) => x === bx && y === by, limit, startMayBeBlocked);
  }
}

export type MonsterKind =
  | 'mudling' | 'sheep' | 'boar' | 'thornwolf' | 'cave_grub' | 'duskbear' | 'weavespider' | 'basilisk' | 'rune_moth'
  | 'wyvern' | 'aether_wisp' | 'shadow_stalker' | 'wraith' | 'gloomdrake' | 'void_beast' | 'stone_warden'
  | 'field_rat' | 'moss_sprite' | 'crypt_shambler' | 'quarry_golem' | 'crag_falcon' | 'deepwild_poacher' | 'courtyard_rat'
  | 'sporeling' | 'bog_leech' | 'bog_horror' | 'bog_wyrm' | 'gloomdrake_hatchling' | 'pebblecross_wraith' | 'deepwild_gloomdrake' | 'void_ravager' | 'cellar_rat' | BossKind | PalehytheCreature | (typeof PALEHYTHE_LAIRS)[number]['kind']
  | 'moor_mule' | 'ashen_fox' | 'glow_moth' | 'fernwick_stag' | 'bog_strider' | 'cinder_hound'
  | 'aurelia' | 'vaelen' | 'caelor' | 'solari_zealot' | 'umbral_zealot' | 'tempest_zealot';
export interface MonsterSpawn { kind: MonsterKind; x: number; y: number }

type Pos = { x: number; y: number };
/** Creatures that attack only when hit first. Mirrors the game data. */
const PASSIVE = new Set<MonsterKind>(['moor_mule', 'ashen_fox', 'glow_moth', 'fernwick_stag', 'bog_strider', 'cinder_hound', 'mudling', 'sheep', 'boar', 'field_rat', 'moss_sprite', 'courtyard_rat', 'cellar_rat']);
/** Aggressive creatures keep this far from roads, so travelling is safe and leaving the road is the risk. */
const ROAD_BERTH = 8;
/** How far from a settlement's edge aggressive creatures must stay. */
const TOWN_BERTH = 14;
/**
 * A settlement's footprint is measured square, as its city walls are built: tiles beyond `r`, east or south.
 * No creature of the wild lives nearer than SPAWN_CLEAR, or ever steps nearer than TOWN_GROUND.
 */
export const SPAWN_CLEAR = 12;
/** Those that attack on sight stand further out still, so their wandering and their eye stop well short of town. */
export const FIERCE_CLEAR = 20;
export const TOWN_GROUND = 6;
export const townGap = (world: World, x: number, y: number) =>
  world.data.settlements.reduce((best, t) => Math.min(best, Math.max(Math.abs(x - t.x), Math.abs(y - t.y)) - t.r), Infinity);
export const onTownGround = (world: World, x: number, y: number) => townGap(world, x, y) <= TOWN_GROUND;
export const isWayTile = (t: number) => t === TILE.PATH || t === TILE.BRIDGE || t === TILE.ROAD || t === TILE.PAVING;
/** These live in town on purpose: the rats of the courtyard pen and of the Thistlecombe cellar. */
const TOWN_DWELLERS = new Set<MonsterKind>(['courtyard_rat', 'cellar_rat']);
/** Within this of Hollowmere only the gentle creatures live. */
export const GENTLE_RADIUS = 90;
/** The creatures of each settlement's countryside, by its tier. */
const TIER_MONSTERS: MonsterKind[][] = [
  ['mudling', 'sheep', 'boar'],
  ['boar', 'thornwolf', 'sheep', 'mudling'],
  ['thornwolf', 'cave_grub', 'weavespider', 'boar'],
  ['weavespider', 'basilisk', 'duskbear', 'cave_grub'],
  ['basilisk', 'rune_moth', 'wyvern', 'duskbear'],
];
/** Deepwild creatures by the highest level each group reaches. */
const DEPTHS: [number, MonsterKind[]][] = [
  [8, ['thornwolf', 'thornwolf', 'duskbear']],
  [16, ['duskbear', 'aether_wisp']],
  [26, ['aether_wisp', 'shadow_stalker']],
  [34, ['shadow_stalker', 'wraith']],
  [43, ['wraith', 'gloomdrake']],
  [Infinity, ['gloomdrake', 'void_beast']],
];
const depthKinds = (level: number) => DEPTHS.find(([max]) => level <= max)![1];

/** The Thistlecombe cellar rats, on the open ground behind the tavern. */
function cellarRats(world: World): MonsterSpawn[] {
  const s = world.data.settlements.find((x) => x.name === CELLAR_RATS.home);
  if (!s) return [];
  return CELLAR_RATS.at.map(([dx, dy]) => ({ kind: 'cellar_rat' as const, x: s.x + dx!, y: s.y + dy! })).filter((m) => world.passable(m.x, m.y));
}

/**
 * Where monsters live. Deterministic for a given world and seed, so the server and an offline client agree.
 * Each settlement has hunting grounds suited to its countryside, the land beside the roads and the wild
 * between them holds more, the Deepwild grows deadlier the further north you go, and the Stone Warden
 * guards its lair. About a third live in the Deepwild.
 */
/** The map as it stood before the starter courtyard was laid. */
function withoutCourt(world: World): World {
  const d = world.data;
  // real copies: in Node the decoded layers can be Buffers, whose slice() is a view of the live map
  const tiles = new Uint8Array(d.tiles), reach = new Uint8Array(d.reach), obj = d.obj.slice();
  for (const [i, t, o, r] of d.beforeCourt) (tiles[i] = t), (obj[i] = o), (reach[i] = r);
  // and with Palehythe still under the sea, or its ways would draw the roadside creatures to other places
  for (let y = PALEHYTHE.y0; y < PALEHYTHE.y0 + PALEHYTHE.h; y++) for (let x = PALEHYTHE.x0; x < PALEHYTHE.x0 + PALEHYTHE.w; x++) (tiles[y * d.W + x] = TILE.WATER), (obj[y * d.W + x] = null);
  // the Crucible's island likewise: nothing of the wild is ever placed on it
  for (let y = CRUCIBLE.y0; y < CRUCIBLE.y0 + CRUCIBLE.h; y++) for (let x = CRUCIBLE.x0; x < CRUCIBLE.x0 + CRUCIBLE.w; x++) (tiles[y * d.W + x] = TILE.WATER), (obj[y * d.W + x] = null);
  // and the Long Night's graveyards
  for (let y = LONGNIGHT_BOUNDS.y; y < LONGNIGHT_BOUNDS.y + LONGNIGHT_BOUNDS.h; y++) for (let x = LONGNIGHT_BOUNDS.x; x < LONGNIGHT_BOUNDS.x + LONGNIGHT_BOUNDS.w; x++) (tiles[y * d.W + x] = TILE.WATER), (obj[y * d.W + x] = null);
  // and the Drowned Vault's tombs
  for (let y = DROWNED.y0; y < DROWNED.y0 + DROWNED.h; y++) for (let x = DROWNED.x0; x < DROWNED.x0 + DROWNED.w; x++) (tiles[y * d.W + x] = TILE.WATER), (obj[y * d.W + x] = null);
  // and the race moor
  for (let y = GALLOWS.y0; y < GALLOWS.y0 + GALLOWS.h; y++) for (let x = GALLOWS.x0; x < GALLOWS.x0 + GALLOWS.w; x++) (tiles[y * d.W + x] = TILE.WATER), (obj[y * d.W + x] = null);
  // and the Black Convoy's night road
  for (let y = CONVOY.y0; y < CONVOY.y0 + CONVOY.h; y++) for (let x = CONVOY.x0; x < CONVOY.x0 + CONVOY.w; x++) (tiles[y * d.W + x] = TILE.WATER), (obj[y * d.W + x] = null);
  for (let y = FORGEWAR.y0; y < FORGEWAR.y0 + FORGEWAR.h; y++) for (let x = FORGEWAR.x0; x < FORGEWAR.x0 + FORGEWAR.w; x++) (tiles[y * d.W + x] = TILE.WATER), (obj[y * d.W + x] = null);
  for (let y = BASTION.y0; y < BASTION.y0 + BASTION.h; y++) for (let x = BASTION.x0; x < BASTION.x0 + BASTION.stride * BASTION.yards; x++) (tiles[y * d.W + x] = TILE.WATER), (obj[y * d.W + x] = null);
  return new World({ ...d, tiles, reach, obj });
}

export function spawnMonsters(world: World, seed = 777, count = 5500): MonsterSpawn[] {
  return clearOfTowns(world, rawSpawns(world, seed, count), sovereignGround(world));
}

/** The creatures as first drawn, before any is moved back from a town. The Sovereign Hall is sited by these. */
export function rawSpawns(world: World, seed = 777, count = 5500): MonsterSpawn[] {
  // Placed on the map without the courtyard, so that building it moves no creature elsewhere.
  return intoCourt(world, placeMonsters(withoutCourt(world), seed, count));
}

/**
 * Moves every creature that was drawn too near a settlement further out, away from its middle. It keeps its
 * place in the list, and so its number; no dice are thrown and the map is not touched.
 */
function clearOfTowns(world: World, out: MonsterSpawn[], sovereign: Footprint): MonsterSpawn[] {
  const { settlements, reach, deepwildY, start, warden } = world.data;
  const W = world.W;
  const court = courtyardOf(world.data), hall = hallOf(world.data);
  const taken = new Set(out.map((m) => m.y * W + m.x));
  const wayNear = (x: number, y: number) => {
    for (let j = y - ROAD_BERTH; j <= y + ROAD_BERTH; j++) for (let i = x - ROAD_BERTH; i <= x + ROAD_BERTH; i++) if (world.inBounds(i, j) && isWayTile(world.tile(i, j))) return true;
    return false;
  };
  const inRect = (x: number, y: number, r: Footprint, pad: number) => x >= r.x0 - pad && x <= r.x1 + pad && y >= r.y0 - pad && y <= r.y1 + pad;
  const clearance = (kind: MonsterKind) => (PASSIVE.has(kind) ? SPAWN_CLEAR : FIERCE_CLEAR);
  // nothing that bites waits by the Ferryman's skiff: newcomers to the Crucible may be of any level
  const camps = ['cael', 'ulla', 'hesk'].map((k) => world.data.obj.findIndex((o) => o?.t === 'npc' && o.k === k)).filter((i) => i >= 0);
  const byCamp = (kind: MonsterKind, x: number, y: number) => !PASSIVE.has(kind) && camps.some((at) => Math.max(Math.abs(x - (at % W)), Math.abs(y - Math.floor(at / W))) <= 24);
  const fits = (kind: MonsterKind, x: number, y: number, deep: boolean) => {
    if (!world.passable(x, y) || y < deepwildY !== deep || reach[y * W + x] !== 1 || taken.has(y * W + x)) return false;
    const t = world.tile(x, y);
    if (isWayTile(t) || t === TILE.FLOOR || townGap(world, x, y) < clearance(kind)) return false;
    if (inHall(hall, x, y, 2) || inCourtyard(court, x, y, 2) || inPalehythe(x, y) || inCrucible(x, y) || inLongNight(x, y) || inDrowned(x, y) || inGallows(x, y) || inConvoy(x, y) || inForgeWar(x, y) || inBastion(x, y) || byCamp(kind, x, y)) return false;
    if (warden && Math.max(Math.abs(x - warden[0]), Math.abs(y - warden[1])) <= 16) return false;
    if (PASSIVE.has(kind)) return !inRect(x, y, sovereign, 2) && !(deep && kind === 'sheep');
    return !inRect(x, y, sovereign, TOWN_BERTH) && !wayNear(x, y) && !(y >= deepwildY && (x - start.x) ** 2 + (y - start.y) ** 2 <= GENTLE_RADIUS ** 2);
  };
  return out.map((m) => {
    const camped = byCamp(m.kind, m.x, m.y);
    if (TOWN_DWELLERS.has(m.kind) || (!camped && townGap(world, m.x, m.y) >= clearance(m.kind))) return m;
    const from = settlements.reduce((a, b) => (Math.max(Math.abs(m.x - b.x), Math.abs(m.y - b.y)) - b.r < Math.max(Math.abs(m.x - a.x), Math.abs(m.y - a.y)) - a.r ? b : a));
    const dx = m.x - from.x, dy = m.y - from.y, len = Math.max(Math.abs(dx), Math.abs(dy), 1);
    // spread over a band, so that they do not stand in a line round the town
    const to = from.r + clearance(m.kind) + 1 + ((m.x * 7 + m.y * 13) % 14);
    // one moved for the camp's sake looks for ground round where it stood
    const cx = camped ? m.x : from.x + Math.round((dx * to) / len), cy = camped ? m.y : from.y + Math.round((dy * to) / len);
    const deep = m.y < deepwildY;
    for (let r = 0; r < 120; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i += Math.abs(j) === r ? 1 : 2 * r || 1) {
      if (!fits(m.kind, cx + i, cy + j, deep)) continue;
      taken.add((cy + j) * W + cx + i);
      return { kind: m.kind, x: cx + i, y: cy + j };
    }
    return m;
  });
}

function placeMonsters(world: World, seed: number, count: number): MonsterSpawn[] {
  let s = seed;
  const rng = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const RI = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1));
  const pick = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)]!;
  const { start, warden, reach, tiles, settlements, deepwildY } = world.data;
  const W = world.W, H = world.H;
  const isWay = isWayTile;

  // Mark everything too close to a road once, rather than searching round each candidate.
  const nearWay = new Uint8Array(W * H);
  const roads: number[] = [];
  for (let i = 0; i < tiles.length; i++) {
    if (!isWay(tiles[i]!)) continue;
    const x = i % W, y = (i - x) / W;
    if (tiles[i] !== TILE.PAVING) roads.push(i);
    for (let j = Math.max(0, y - ROAD_BERTH); j <= Math.min(H - 1, y + ROAD_BERTH); j++)
      nearWay.fill(1, j * W + Math.max(0, x - ROAD_BERTH), j * W + Math.min(W - 1, x + ROAD_BERTH) + 1);
  }
  const d2 = (x: number, y: number, a: Pos) => (x - a.x) ** 2 + (y - a.y) ** 2;
  const nearTown = (x: number, y: number, pad: number) => settlements.some((t) => d2(x, y, t) < (t.r + pad) ** 2);
  const gentle = (x: number, y: number) => y >= deepwildY && d2(x, y, start) <= GENTLE_RADIUS ** 2;

  const taken = new Set<number>();
  const out: MonsterSpawn[] = [];
  const hall = hallOf(world.data);
  // Herbs were added to the map after the creatures were settled. A herb's tile still counts as open while
  // choosing, so the draws (and every creature's place) stay as they were; any that lands on one steps aside below.
  const herbAt = (x: number, y: number) => world.object(x, y)?.t === 'herb';
  const open = (x: number, y: number) => {
    const herb = herbAt(x, y);
    return (herb || world.passable(x, y)) && !inHall(hall, x, y, 2) && reach[y * W + (herb ? x + 1 : x)] === 1 && !taken.has(y * W + x) && !isWay(world.tile(x, y)) &&
      !(warden && Math.max(Math.abs(x - warden[0]), Math.abs(y - warden[1])) <= 16);
  };
  const safeFor = (kind: MonsterKind, x: number, y: number) =>
    PASSIVE.has(kind)
      ? !nearTown(x, y, 3) && (y >= deepwildY || kind !== 'sheep')
      : !nearWay[y * W + x] && !nearTown(x, y, TOWN_BERTH) && !gentle(x, y);
  const add = (kind: MonsterKind, x: number, y: number) => {
    taken.add(y * W + x);
    out.push({ kind, x, y });
  };
  /** A group of one kind scattered round a spot, never across the line. */
  const group = (kind: MonsterKind, x: number, y: number, size: number, spread = 5) => {
    let n = 0;
    for (let tr = 0; tr < size * 5 && n < size; tr++) {
      const a = tr ? x + RI(-spread, spread) : x, b = tr ? y + RI(-spread, spread) : y;
      if (b >= deepwildY === y >= deepwildY && open(a, b) && safeFor(kind, a, b)) add(kind, a, b), n++;
    }
    return n;
  };
  /** The creatures that belong at a tile. */
  const kindsAt = (x: number, y: number): MonsterKind[] => {
    // the raw depth, haven or not: moving it would renumber every creature
    if (y < deepwildY) return depthKinds(rawDepth(world, y));
    if (gentle(x, y)) return TIER_MONSTERS[0]!;
    let near = settlements[0]!;
    for (const t of settlements) if (d2(x, y, t) < d2(x, y, near)) near = t;
    // Hollowmere's further fields step up gently.
    const tier = near === start ? (d2(x, y, start) < 200 ** 2 ? 2 : 3) : near.tier;
    return TIER_MONSTERS[tier - 1]!;
  };

  /*
   * The grounds of the creatures the Warden Masters send you after. Added after everything else, from their own
   * random stream, so no older creature moves and every older id stays what it was.
   */
  function wardenCamps() {
    let z = (seed ^ 0x57a2d) >>> 0;
    const own = () => {
      z = (Math.imul(z, 1664525) + 1013904223) >>> 0;
      return z / 4294967296;
    };
    const at = (name: string) => settlements.find((s) => s.name === name) ?? start;
    const camps = (kind: MonsterKind, centre: Pos, min: number, max: number, want: number, size = 6, deep = false) => {
      for (let tr = 0, have = 0; have < want && tr < 6000; tr++) {
        const a = own() * 6.28, d = min + own() * (max - min);
        const x = Math.round(centre.x + dcos(a) * d), y = Math.round(centre.y + dsin(a) * d);
        if (y < deepwildY !== deep) continue;
        for (let k = 0, n = 0; k < size * 4 && n < size && have < want; k++) {
          const i = x + (k ? Math.floor(own() * 11) - 5 : 0), j = y + (k ? Math.floor(own() * 11) - 5 : 0);
          if (j < deepwildY !== deep || !open(i, j)) continue;
          if (PASSIVE.has(kind) ? nearTown(i, j, 3) : nearWay[j * W + i] || nearTown(i, j, TOWN_BERTH) || gentle(i, j)) continue;
          add(kind, i, j), n++, have++;
        }
      }
    };
    for (const home of ['Thistlecombe', 'Fernwick']) {
      camps('field_rat', at(home), at(home).r + 4, at(home).r + 26, 18);
      camps('moss_sprite', at(home), at(home).r + 8, at(home).r + 34, 18);
    }
    camps('crypt_shambler', at('Thistlecombe'), at('Thistlecombe').r + 24, at('Thistlecombe').r + 90, 30);
    camps('quarry_golem', at('Stonereach'), at('Stonereach').r + 16, at('Stonereach').r + 70, 36, 5);
    camps('crag_falcon', at('Kestrelgate'), at('Kestrelgate').r + 16, at('Kestrelgate').r + 80, 30, 4);
    camps('deepwild_poacher', { x: at('Kestrelgate').x, y: deepwildY - 40 }, 0, 90, 36, 4, true);
    const moss = at('Mossbank');
    camps('sporeling', moss, moss.r + 16, moss.r + 60, 30, 5);
    camps('bog_leech', moss, moss.r + 20, moss.r + 70, 30, 5);
    camps('bog_horror', moss, moss.r + 30, moss.r + 90, 30, 4);
    camps('bog_wyrm', moss, moss.r + 40, moss.r + 110, 24, 3);
    camps('gloomdrake_hatchling', { x: at('Wyndle').x, y: deepwildY - 45 }, 0, 90, 36, 4, true);
    // the High Warden's quarry, one of each
    camps('pebblecross_wraith', at('Pebblecross'), at('Pebblecross').r + 24, at('Pebblecross').r + 70, 1, 1);
    camps('deepwild_gloomdrake', { x: at('Larkhollow').x, y: at('Larkhollow').y - 60 }, 30, 100, 1, 1, true);
    camps('void_ravager', at('Thistlecombe'), 120, 200, 1, 1);
  }

  // The first creatures a new player meets.
  for (const [kind, minD, maxD, want] of [['mudling', 11, 23, 10], ['sheep', 20, 50, 12], ['boar', 30, 70, 12], ['mudling', 40, 80, 12]] as const) {
    for (let n = 0, tr = 0; n < want && tr < 4000; tr++) {
      const a = rng() * 6.28, d = minD + rng() * (maxD - minD);
      const x = Math.round(start.x + dcos(a) * d), y = Math.round(start.y + dsin(a) * d);
      if (open(x, y) && !nearTown(x, y, 3)) add(kind, x, y), n++;
    }
  }
  // Each settlement's own hunting grounds: a few camps a short walk out.
  for (const t of settlements) {
    const kinds = t === start ? (['boar', 'sheep', 'mudling', 'boar', 'thornwolf', 'thornwolf'] as MonsterKind[]) : TIER_MONSTERS[t.tier - 1]!;
    for (let camp = 0; camp < 6; camp++) {
      const kind = kinds[camp % kinds.length]!;
      const far = t === start && kind === 'thornwolf';
      for (let tr = 0, placed = 0; tr < 60 && !placed; tr++) {
        const a = rng() * 6.28, d = far ? 110 + rng() * 60 : t.r + 22 + rng() * 60;
        placed = group(kind, Math.round(t.x + dcos(a) * d), Math.round(t.y + dsin(a) * d), RI(6, 9), 7);
      }
    }
  }
  // Along the country the roads cross.
  let target = out.length + Math.round(count * 0.2);
  for (let tr = 0; out.length < target && tr < 20_000; tr++) {
    const i = pick(roads);
    const x = (i % W) + RI(-34, 34), y = Math.floor(i / W) + RI(-34, 34);
    if (y < deepwildY || !open(x, y)) continue;
    let kind = pick(kindsAt(x, y));
    if (!safeFor(kind, x, y)) kind = pick(['sheep', 'boar', 'mudling'] as const);
    group(kind, x, y, RI(2, 4));
  }
  // The wild between: one group to a patch of country, patches visited in a shuffled order.
  const CELL = 34;
  const cells: Pos[] = [];
  for (let y = 0; y < H; y += CELL) for (let x = 0; x < W; x += CELL) cells.push({ x, y });
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cells[i], cells[j]] = [cells[j]!, cells[i]!];
  }
  const deepShare = Math.round(count * 0.34);
  for (const deep of [true, false]) {
    let left = deep ? deepShare - out.filter((m) => m.y < deepwildY).length : count - out.length;
    for (let pass = 0; pass < 3 && left > 0; pass++) for (const c of cells) {
      if (left <= 0) break;
      for (let tr = 0; tr < 6; tr++) {
        const x = c.x + RI(0, CELL - 1), y = c.y + RI(0, CELL - 1);
        if (!world.inBounds(x, y) || y < deepwildY !== deep || !open(x, y)) continue;
        let kind = pick(kindsAt(x, y));
        if (!safeFor(kind, x, y)) {
          if (deep) continue;
          kind = pick(['sheep', 'boar', 'mudling'] as const);
        }
        left -= group(kind, x, y, Math.min(left, RI(2, 4)));
        break;
      }
    }
  }
  // Every creature, and so every hide and thread, can be found in numbers: the far top of the map is narrow.
  for (const kind of new Set([...TIER_MONSTERS.flat(), ...DEPTHS.flatMap(([, ks]) => ks)])) {
    let have = out.filter((m) => m.kind === kind).length;
    for (let tr = 0; have < 100 && tr < 60_000; tr++) {
      const x = RI(4, W - 5), y = RI(4, H - 5);
      if (open(x, y) && kindsAt(x, y).includes(kind)) have += group(kind, x, y, 3);
    }
  }
  for (const m of out) {
    if (!herbAt(m.x, m.y)) continue;
    const beside = DIRS.find(([dx, dy]) => world.passable(m.x + dx, m.y + dy) && !taken.has((m.y + dy) * W + m.x + dx));
    if (beside) m.x += beside[0], m.y += beside[1], taken.add(m.y * W + m.x);
  }
  if (warden) out.push({ kind: 'stone_warden', x: warden[0], y: warden[1] });
  wardenCamps();
  // last, so every creature above keeps its place in the list and therefore its id
  for (const s of SANCTUM_SPAWNS) out.push({ kind: s.kind as MonsterKind, x: s.x, y: s.y });
  // Quest bosses go last and take no dice, so nothing before them moves. Each wants a clear patch round it.
  const clear = (x: number, y: number) => [-1, 0, 1].every((dy) => [-1, 0, 1].every((dx) => open(x + dx, y + dy) && !obj(x + dx, y + dy)));
  const obj = (x: number, y: number) => world.object(x, y);
  for (const l of LAIRS) {
    const t = settlements.find((s) => s.name === l.home)!;
    search: for (let r = 0; r < 60; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = t.x + l.dx + dx, y = t.y + l.dy + dy;
      if (!world.inBounds(x, y) || nearTown(x, y, TOWN_BERTH) || nearWay[y * W + x] || !clear(x, y)) continue;
      add(l.kind, x, y);
      break search;
    }
  }
  return out;
}

/** Nothing wanders into the starter courtyard from the wild; its pen holds rats and nothing else. */
function intoCourt(world: World, out: MonsterSpawn[]): MonsterSpawn[] {
  const court = courtyardOf(world.data);
  // nor does anything stand where a quest's workplace or quest giver has since been put
  const built = new Set(world.data.beforeCourt.filter(([i, , o]) => !o && world.data.obj[i]).map(([i]) => i));
  return [...out.filter((m) => !inCourtyard(court, m.x, m.y, 2) && !built.has(m.y * world.data.W + m.x)), ...court.rats.map((r) => ({ kind: 'courtyard_rat' as const, x: r.x, y: r.y })), ...cellarRats(world), ...palehytheSpawns()];
}

/** The island's creatures and its three masters, after every other so that no older id changes. */
function palehytheSpawns(): MonsterSpawn[] {
  return [...planPalehythe().creatures, ...PALEHYTHE_LAIRS.map(({ kind, x, y }) => ({ kind, x, y }))];
}

export const DEEPWILD_NAME = 'the Deepwild';
/** Rows of tiles to each Deepwild level. */
export const DEEPWILD_BAND = 10;
/**
 * The Deepwild: everything north of the line. Players may fight each other there, and whoever falls
 * there drops their whole pack.
 */
export function inDeepwild(world: World, x: number, y: number) {
  return world.inBounds(x, y) && y < world.data.deepwildY && !inHaven(world, x, y);
}
/** How far from where the Stone Warden stands the ground is safe: past its leash and the reach of its casting. */
export const HAVEN_RADIUS = 14;
/** The Warden's ground: no player can be attacked there, and dying there does not cost the pack. */
export function inHaven(world: World, x: number, y: number) {
  const w = world.data.warden;
  return !!w && Math.max(Math.abs(x - w[0]), Math.abs(y - w[1])) <= HAVEN_RADIUS;
}
const rawDepth = (world: World, y: number) => 1 + Math.floor((world.data.deepwildY - 1 - y) / DEEPWILD_BAND);
/** 0 south of the line; 1 in the first band north of it, rising by one for every band further north. */
export function deepwildLevel(world: World, x: number, y: number) {
  return inDeepwild(world, x, y) ? rawDepth(world, y) : 0;
}
export * from './fair.js';
export * from './lairs.js';
export * from './pvp.js';
export * from './control.js';
export * from './crucible.js';
export * from './longnight.js';
export * from './gallows.js';
export * from './convoy.js';
export * from './forgewar.js';
