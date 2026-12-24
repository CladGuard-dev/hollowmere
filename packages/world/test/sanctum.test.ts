import { beforeAll, describe, expect, it } from 'vitest';
import { GODS, SANCTUM_SPAWNS, TILE, WINGS, World, decodeWorld, inRect, inSanctum, sanctumZone, type Spot } from '../src/index.js';
import { readWorldFile } from '../dist/node.js';

let w: World;
beforeAll(() => { w = new World(decodeWorld(readWorldFile())); });
const at = (s: Spot) => w.data.obj[s.y * w.W + s.x];
/** Every tile that can be walked to from a spot. */
const flood = (from: Spot) => {
  const seen = new Set<number>([from.y * w.W + from.x]), q = [from];
  for (let s = q.pop(); s; s = q.pop()) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const x = s.x + dx, y = s.y + dy, i = y * w.W + x;
    if (!seen.has(i) && w.passable(x, y)) { seen.add(i); q.push({ x, y }); }
  }
  return seen;
};
const beside = (set: Set<number>, s: Spot) => [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => (dx || dy) && set.has((s.y + dy) * w.W + s.x + dx)));

describe('the Shattered Sanctum', () => {
  it('is sealed: nothing in it can be walked to from the surface, and nothing walks out', () => {
    const inside = flood(WINGS.sun.arrive);
    for (const i of inside) expect(inSanctum(i % w.W, Math.floor(i / w.W))).toBe(true);
  });
  it('lets a player walk from any breach to every wing\'s wards, door and exit', () => {
    for (const from of GODS) {
      const open = flood(WINGS[from].arrive);
      for (const god of GODS) {
        const wing = WINGS[god];
        for (const s of wing.wards) { expect(at(s)?.k).toBe('ward'); expect(beside(open, s)).toBe(true); }
        expect(at(wing.door)?.k).toBe('door');
        expect(open.has(wing.outside.y * w.W + wing.outside.x)).toBe(true);
        expect(at(wing.exit)?.k).toBe('ascend');
        expect(beside(open, wing.exit)).toBe(true);
        // the boss's ground is behind the door and nowhere else
        expect(open.has(wing.inside.y * w.W + wing.inside.x)).toBe(false);
      }
    }
  });
  it('gives each boss an arena with its forge in it', () => {
    for (const god of GODS) {
      const wing = WINGS[god], arena = flood(wing.inside);
      expect(arena.has(wing.boss.y * w.W + wing.boss.x)).toBe(true);
      expect(beside(arena, wing.forge)).toBe(true);
      for (const i of arena) expect(inRect(wing.arena, i % w.W, Math.floor(i / w.W))).toBe(true);
      expect(sanctumZone(wing.boss.x, wing.boss.y)).toBe(god);
    }
  });
  it('stands every creature on open floor', () => {
    for (const s of SANCTUM_SPAWNS) expect(w.tile(s.x, s.y) === TILE.SANCTUM_FLOOR && w.passable(s.x, s.y)).toBe(true);
    expect(new Set(SANCTUM_SPAWNS.map((s) => `${s.x},${s.y}`)).size).toBe(SANCTUM_SPAWNS.length);
  });
  it('has a breach in the country outside each of its three towns', () => {
    for (const god of GODS) {
      const i = w.data.obj.findIndex((o) => o?.k === 'breach' && o.home === god);
      const s = w.data.settlements.find((t) => t.name === WINGS[god].town)!;
      expect(Math.hypot((i % w.W) - s.x, Math.floor(i / w.W) - s.y)).toBeLessThan(s.r + 90);
      expect(w.data.reach[i + w.W]).toBe(1);
    }
  });
});
