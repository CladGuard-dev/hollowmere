import { beforeAll, describe, expect, it } from 'vitest';
import { World, decodeWorld, hallOf, inDeepwild, inHall, spawnMonsters, TILE, type Hall } from '../src/index.js';
import { readWorldFile } from '../dist/node.js';

let w: World;
let h: Hall;
beforeAll(() => {
  w = new World(decodeWorld(readWorldFile()));
  h = hallOf(w.data)!;
});

const floor = () => {
  const out: [number, number][] = [];
  for (let y = h.y0 + 1; y < h.y1; y++) for (let x = h.x0 + 1; x < h.x1; x++) out.push([x, y]);
  return out;
};

describe('the Revel Hall', () => {
  it('is 16 by 12 inside, with one door and a solid wall round it', () => {
    expect([h.x1 - h.x0 - 1, h.y1 - h.y0 - 1]).toEqual([16, 12]);
    let gaps = 0;
    for (let y = h.y0; y <= h.y1; y++) for (let x = h.x0; x <= h.x1; x++) if ((x === h.x0 || x === h.x1 || y === h.y0 || y === h.y1) && w.tile(x, y) !== TILE.WALL) gaps++;
    expect(gaps).toBe(1);
    expect(w.tile(h.door.x, h.door.y)).toBe(TILE.FLOOR);
    expect(inDeepwild(w, h.door.x, h.door.y)).toBe(false);
    for (const spot of [h.chest, h.lever, h.barnaby]) expect(inHall(h, spot.x, spot.y)).toBe(true);
  });
  it('is within half a minute on foot of the spawn', () => {
    const path = w.findPath(w.spawn.x, w.spawn.y, (x, y) => x === h.door.x && y === h.door.y, 40_000)!;
    expect(path.length * 0.6).toBeLessThan(30);
  });
  it('cuts off no floor: every open tile inside can be walked to, as can the chest, lever and host', () => {
    const open = floor().filter(([x, y]) => w.passable(x, y));
    expect(open.length).toBeGreaterThanOrEqual(120);
    for (const [x, y] of open) expect(w.findPath(h.door.x, h.door.y, (a, b) => a === x && b === y, 2_000), `${x},${y}`).not.toBeNull();
    for (const s of [h.chest, h.lever, h.barnaby]) expect(w.findPath(h.door.x, h.door.y, (a, b) => Math.max(Math.abs(a - s.x), Math.abs(b - s.y)) === 1, 2_000)).not.toBeNull();
  });
  it('has no monsters in or beside it', () => {
    expect(spawnMonsters(w).filter((m) => inHall(h, m.x, m.y, 2))).toEqual([]);
  });
});
