import { describe, expect, it } from 'vitest';
import { World, generateWorld, inDeepwild, spawnMonsters, TILE } from '../src/index.js';

describe('world generation', () => {
  const w = new World();
  it('is deterministic', () => {
    const again = generateWorld();
    expect(Buffer.from(again.tiles).equals(Buffer.from(w.data.tiles))).toBe(true);
    expect(again.obj.map((o) => o?.t ?? '').join()).toBe(w.data.obj.map((o) => o?.t ?? '').join());
  });
  it('places 3 cities, 5 towns and 10 villages', () => {
    const count = (t: string) => w.data.settlements.filter((s) => s.type === t).length;
    expect([count('city'), count('town'), count('village')]).toEqual([3, 5, 10]);
    expect(w.data.start.name).toBe('Hollowmere');
  });
  it('spawns the player on a walkable tile in Hollowmere', () => {
    expect(w.passable(w.spawn.x, w.spawn.y)).toBe(true);
    expect(Math.hypot(w.spawn.x - w.data.start.x, w.spawn.y - w.data.start.y)).toBeLessThan(5);
  });
  it('connects every settlement to the spawn on foot', () => {
    for (const s of w.data.settlements) {
      const path = w.findPath(w.spawn.x, w.spawn.y, (x, y) => Math.hypot(x - s.x, y - s.y) <= 3, w.W * w.H);
      expect(path, `no route to ${s.name}`).not.toBeNull();
    }
  });
  it('has the quarry and the Warden reachable', () => {
    for (const p of [w.data.quarry, w.data.warden]) {
      expect(p).not.toBeNull();
      expect(w.pathTo(w.spawn.x, w.spawn.y, p![0], p![1], w.W * w.H)).not.toBeNull();
    }
  });
});

describe('collision', () => {
  const w = new World();
  it('blocks water, walls and objects, and forbids cutting corners', () => {
    let water = -1;
    for (let i = 0; i < w.data.tiles.length; i++) if (w.data.tiles[i] === TILE.WATER) { water = i; break; }
    expect(w.passable(water % w.W, Math.floor(water / w.W))).toBe(false);
    expect(w.passable(-1, 0)).toBe(false);
    const { x, y } = w.spawn;
    for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
      if (!w.passable(x + dx, y) || !w.passable(x, y + dy)) expect(w.canStep(x, y, dx, dy)).toBe(false);
    }
  });
  it('finds a shortest path where every step is legal', () => {
    const t = w.data.settlements[1]!;
    const path = w.pathTo(w.spawn.x, w.spawn.y, t.x, t.y, w.W * w.H)!;
    let px = w.spawn.x, py = w.spawn.y;
    for (const k of path) {
      const nx = k % w.W, ny = Math.floor(k / w.W);
      expect(w.canStep(px, py, nx - px, ny - py)).toBe(true);
      px = nx; py = ny;
    }
  });
});

describe('monster spawns', () => {
  it('are deterministic, walkable, and include the Stone Warden', () => {
    const w = new World();
    const a = spawnMonsters(w), b = spawnMonsters(w);
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(150);
    expect(a.every((m) => w.passable(m.x, m.y))).toBe(true);
    expect(a.filter((m) => m.kind === 'stone_warden')).toHaveLength(1);
    expect(a.filter((m) => m.kind === 'mudling').length).toBeGreaterThanOrEqual(7);
  });
});

describe('the Deepwild', () => {
  it('lies far from Hollowmere, outside settlements, and holds the Stone Warden', () => {
    const w = new World();
    expect(inDeepwild(w, w.spawn.x, w.spawn.y)).toBe(false);
    expect(inDeepwild(w, w.data.warden![0], w.data.warden![1])).toBe(true);
    for (const s of w.data.settlements) expect(inDeepwild(w, s.x, s.y)).toBe(false);
    let n = 0;
    for (let y = 0; y < w.H; y++) for (let x = 0; x < w.W; x++) if (w.passable(x, y) && inDeepwild(w, x, y)) n++;
    expect(n).toBeGreaterThan(1000);
  });
});
