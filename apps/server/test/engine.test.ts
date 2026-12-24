import { describe, expect, it } from 'vitest';
import { RUN_ENERGY_MAX, TICK_MS, VIEW_DISTANCE, type ServerPacket } from '@hollowmere/shared';
import { World, TILE } from '@hollowmere/world';
import { GameEngine, MAX_MOVE_DISTANCE, RUN_COST_PER_TILE, RUN_REGEN_PER_TICK } from '../src/engine/engine.js';

const world = new World();
const saved: { id: number; x: number; y: number; energy: number }[] = [];
const store = { save: async (p: { id: number; x: number; y: number; energy: number }) => void saved.push({ id: p.id, x: p.x, y: p.y, energy: p.energy }) };
const quiet = { warn: () => {}, error: () => {} };
const inbox = () => {
  const got: ServerPacket[] = [];
  return { got, send: (p: ServerPacket) => void got.push(p), last: () => got.filter((p) => p.t === 'tick').at(-1) as Extract<ServerPacket, { t: 'tick' }> };
};
const farWalkable = (from: { x: number; y: number }, dist: number) => {
  const path = world.findPath(from.x, from.y, (x, y) => Math.max(Math.abs(x - from.x), Math.abs(y - from.y)) === dist && world.tile(x, y) === TILE.PATH, 50_000)!;
  const k = path.at(-1)!;
  return { x: k % world.W, y: Math.floor(k / world.W) };
};

describe('tick engine', () => {
  it('walks one tile per tick along a legal path', () => {
    const e = new GameEngine(world, store, quiet);
    const a = inbox();
    const p = e.join(1, 'Ada', world.spawn.x, world.spawn.y, RUN_ENERGY_MAX, a.send);
    const goal = farWalkable(world.spawn, 6);
    expect(e.queueMove(1, goal.x, goal.y, false)).toBe(true);
    const len = p.path.length;
    let prev = { x: p.x, y: p.y };
    for (let i = 0; i < len; i++) {
      e.step();
      expect(Math.max(Math.abs(p.x - prev.x), Math.abs(p.y - prev.y))).toBe(1);
      prev = { x: p.x, y: p.y };
    }
    expect([p.x, p.y]).toEqual([goal.x, goal.y]);
    expect(a.last().you.slice(0, 2)).toEqual([goal.x, goal.y]);
  });

  it('runs two tiles per tick, drains energy, and regains it when walking', () => {
    const e = new GameEngine(world, store, quiet);
    const p = e.join(1, 'Ada', world.spawn.x, world.spawn.y, RUN_ENERGY_MAX, () => {});
    const goal = farWalkable(world.spawn, 10);
    e.queueMove(1, goal.x, goal.y, true);
    const start = { x: p.x, y: p.y };
    e.step();
    expect(Math.max(Math.abs(p.x - start.x), Math.abs(p.y - start.y))).toBe(2);
    expect(p.energy).toBe(RUN_ENERGY_MAX - 2 * RUN_COST_PER_TILE);
    while (p.path.length) e.step();
    const low = p.energy;
    e.step();
    expect(p.energy).toBeGreaterThan(low);
  });

  it('crosses the width of the map in about a quarter of an hour, running whenever there is breath to', () => {
    // A bare strip as wide as the world: only the energy arithmetic is under test.
    const W = 2600;
    const flat = { W, spawn: { x: 0, y: 0 }, passable: () => true, canStep: () => true } as unknown as World;
    const e = new GameEngine(flat, store, quiet);
    const p = e.join(1, 'Ada', 0, 0, RUN_ENERGY_MAX, () => {});
    p.path = Array.from({ length: 2560 }, (_, i) => i + 1);
    let ticks = 0;
    for (; p.path.length; ticks++) {
      p.run = p.energy >= 2 * RUN_COST_PER_TILE;
      e.step();
    }
    const minutes = (ticks * TICK_MS) / 60_000;
    expect(RUN_REGEN_PER_TICK).toBeGreaterThan(2 * RUN_COST_PER_TILE);
    expect(minutes).toBeGreaterThan(13.5);
    expect(minutes).toBeLessThan(16);
  });

  it('rejects moves into the sea, out of bounds or too far away', () => {
    const e = new GameEngine(world, store, quiet);
    e.join(1, 'Ada', world.spawn.x, world.spawn.y, RUN_ENERGY_MAX, () => {});
    expect(e.queueMove(1, -5, 10, false)).toBe(false);
    expect(e.queueMove(1, world.spawn.x + MAX_MOVE_DISTANCE + 5, world.spawn.y, false)).toBe(false);
    expect(e.queueMove(1, 0, 0, false)).toBe(false);
  });

  it('only tells players about others within view distance, with add and gone events', () => {
    const e = new GameEngine(world, store, quiet);
    const a = inbox();
    const b = inbox();
    e.join(1, 'Ada', world.spawn.x, world.spawn.y, RUN_ENERGY_MAX, a.send);
    const pb = e.join(2, 'Bo', world.spawn.x, world.spawn.y, RUN_ENERGY_MAX, b.send);
    e.step();
    expect(a.last().add).toEqual([[2, 'Bo', pb.x, pb.y, null, 3]]);
    e.step();
    // Bo has not moved since, so there is nothing to say about them.
    expect(a.last().ents).toEqual([]);
    pb.x += 1;
    e.step();
    expect(a.last().ents).toEqual([[2, pb.x, pb.y]]);
    pb.x = world.spawn.x + VIEW_DISTANCE + 10;
    e.step();
    expect(a.last().gone).toEqual([2]);
    expect(a.last().ents).toEqual([]);
  });

  it('says where someone is again when they log out and straight back in between ticks', async () => {
    const e = new GameEngine(world, store, quiet);
    const a = inbox();
    e.join(1, 'Ada', world.spawn.x, world.spawn.y, RUN_ENERGY_MAX, a.send);
    e.join(2, 'Bo', world.spawn.x, world.spawn.y, RUN_ENERGY_MAX, () => {});
    e.step();
    e.step();
    await e.leave(2);
    e.join(2, 'Bo', world.spawn.x, world.spawn.y, RUN_ENERGY_MAX, () => {});
    e.step();
    // The same tile as before: Ada's client still holds a figure for Bo and ignores the add.
    expect(a.last().add.map((r) => r[0])).toEqual([2]);
    expect(a.last().ents).toEqual([[2, world.spawn.x, world.spawn.y]]);
  });

  it('saves position on leave', async () => {
    const e = new GameEngine(world, store, quiet);
    e.join(42, 'Cy', world.spawn.x, world.spawn.y, 5000, () => {});
    await e.leave(42);
    // by id: autosaves queued by earlier tests may still be landing
    expect(saved.filter((x) => x.id === 42).at(-1)).toEqual({ id: 42, x: world.spawn.x, y: world.spawn.y, energy: 5000 });
  });

  it('keeps ticks fast with 250 moving players', () => {
    const e = new GameEngine(world, store, quiet);
    const bots = Array.from({ length: 250 }, (_, i) => e.join(1000 + i, `Bot${i}`, world.spawn.x, world.spawn.y, RUN_ENERGY_MAX, () => {}));
    let worst = 0;
    for (let t = 0; t < 40; t++) {
      for (const b of bots) if (!b.path.length) {
        const g = { x: b.x + Math.floor(Math.random() * 21) - 10, y: b.y + Math.floor(Math.random() * 21) - 10 };
        e.queueMove(b.id, g.x, g.y, Math.random() < 0.5);
      }
      worst = Math.max(worst, e.step());
    }
    expect(e.stats().p95).toBeLessThan(100);
    expect(worst).toBeLessThan(400);
  });
});
