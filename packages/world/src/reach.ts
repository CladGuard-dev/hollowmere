/*
 * Who can strike whom, and from where. The server resolves combat with these and the client draws its
 * ground markers with them, so a marked tile is exactly what the server would do.
 */
import { DIRS, TILE, type World } from './index.js';

/** A monster this far from its spawn gives up before it can strike. */
export const LEASH_FROM_SPAWN = 9;
/** Tiles a projectile cannot pass. Water and low objects don't block a shot; walls, boulders and trees do. */
const blocksShot = (t: number) => t === TILE.WALL || t === TILE.CITY_WALL || t === TILE.BOULDER;

/** Whether a straight shot from a to b is clear. */
export function lineOfSight(world: World, ax: number, ay: number, bx: number, by: number) {
  let x = ax, y = ay;
  const dx = Math.abs(bx - ax), dy = -Math.abs(by - ay), sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
  let err = dx + dy;
  while (!(x === bx && y === by)) {
    const e2 = 2 * err;
    if (e2 >= dy) (err += dy), (x += sx);
    if (e2 <= dx) (err += dx), (y += sy);
    if (x === bx && y === by) break;
    if (blocksShot(world.tile(x, y)) || world.object(x, y)?.t === 'tree') return false;
  }
  return true;
}

/** Can an attacker at (ax, ay) with this range hit a target at (bx, by)? Melee needs to be adjacent; shots need a clear line. */
export function inReach(world: World, ax: number, ay: number, bx: number, by: number, range: number) {
  const d = Math.max(Math.abs(ax - bx), Math.abs(ay - by));
  if (d === 0) return false;
  if (range <= 1) return d === 1;
  return d <= range && lineOfSight(world, ax, ay, bx, by);
}

/** The tiles that can be struck from one standing place, as tile numbers. */
export function strikeTiles(world: World, x: number, y: number, range: number, into: Set<number> = new Set()) {
  const r = Math.max(1, range);
  for (let ty = y - r; ty <= y + r; ty++)
    for (let tx = x - r; tx <= x + r; tx++)
      if (world.inBounds(tx, ty) && inReach(world, x, y, tx, ty, range)) into.add(ty * world.W + tx);
  return into;
}

/** How much ground a monster searches for a way to its target before it gives up and stands still. */
export const CHASE_SEARCH = 900;
/** How near a player must come before an aggressive monster starts on them, and how far it wanders from its spawn. */
export const AGGRO_RANGE = 3;
export const WANDER_RANGE = 4;

export interface Hunter { x: number; y: number; range: number }

/**
 * Every tile a monster could strike from where it stands now: it may strike from where it is, or walk to
 * any ground its own search finds and strike from there. A tile outside this set gives it no way in.
 */
export function huntTiles(world: World, m: Hunter, into: Set<number> = new Set()) {
  strikeTiles(world, m.x, m.y, m.range, into);
  // a search for nothing visits exactly the ground the server's search for a target can
  world.findPath(m.x, m.y, (x, y) => (strikeTiles(world, x, y, m.range, into), false), CHASE_SEARCH);
  return into;
}

export interface Creature extends Hunter { id: number; sx: number; sy: number; aggressive: boolean }
export interface SafeSearch {
  px: number;
  py: number;
  /** How far from the player to look, in tiles. */
  near: number;
  /** The reach of the player's bow or staff. */
  range: number;
  /** The live creatures about. */
  mons: Creature[];
  /** Whether the player can stand on a tile. */
  open: (x: number, y: number) => boolean;
  /** Keeps each creature's hunting ground between calls, while it has not moved. */
  cache?: Map<string, Set<number>>;
}

/**
 * Tiles a ranged or magic player can stand on, shoot some creature from, and have it find no way to strike
 * back, with no aggressive creature from nearby able to get at them either. Judged on where each creature
 * stands now. Only ground the player can walk to inside the search square counts.
 */
export function safeSpots(world: World, { px, py, near: span, range, mons, open, cache = new Map() }: SafeSearch): [number, number][] {
  if (range <= 1) return [];
  const W = world.W, about = mons.filter((m) => Math.max(Math.abs(m.x - px), Math.abs(m.y - py)) <= span + range);
  if (!about.length) return [];
  const hunt = (m: Creature) => {
    const key = `${m.id}:${m.x},${m.y}`;
    let set = cache.get(key);
    if (!set) {
      if (cache.size > 400) cache.clear();
      cache.set(key, (set = huntTiles(world, m)));
    }
    return set;
  };
  /** Whether an aggressive creature could come to set upon someone standing here. */
  const bothers = (m: Creature, x: number, y: number, i: number) => m.aggressive &&
    (Math.max(Math.abs(x - m.sx), Math.abs(y - m.sy)) <= WANDER_RANGE + AGGRO_RANGE || Math.max(Math.abs(x - m.x), Math.abs(y - m.y)) <= AGGRO_RANGE) && hunt(m).has(i);
  const start = py * W + px, seen = new Set([start]), queue = [start];
  while (queue.length) {
    const i = queue.pop()!, x = i % W, y = (i - x) / W;
    for (const [dx, dy] of DIRS.slice(0, 4)) {
      const nx = x + dx, ny = y + dy, n = ny * W + nx;
      if (seen.has(n) || Math.max(Math.abs(nx - px), Math.abs(ny - py)) > span || !open(nx, ny)) continue;
      seen.add(n);
      queue.push(n);
    }
  }
  const out: [number, number][] = [];
  for (const i of seen) {
    const x = i % W, y = (i - x) / W;
    if (!open(x, y) || about.some((m) => bothers(m, x, y, i))) continue;
    if (about.some((m) => inReach(world, x, y, m.x, m.y, range) && !hunt(m).has(i))) out.push([x, y]);
  }
  return out;
}
