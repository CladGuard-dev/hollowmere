// The tick must stay quick with the whole map's monsters loaded. No database: items are stubbed.
import { describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, xpForLevel } from '@hollowmere/shared';
import { World } from '@hollowmere/world';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { emptyContainers } from '../src/items/logic.js';
import type { ItemService } from '../src/items/service.js';

const data = loadGameData();
const world = new World();
const items = {
  load: async () => emptyContainers(),
  unhold: async () => ({ state: emptyContainers(), full: [] }),
  xp: async () => ({ hitpoints: xpForLevel(10) }),
  addXp: async () => 0,
  mutate: async <T>(_: number, change: (c: ReturnType<typeof emptyContainers>, xp: Record<string, number>) => T) => {
    const state = emptyContainers();
    return { result: change(state, {}), state };
  },
} as unknown as ItemService;
const store = { save: async () => {} };
const p95 = (ms: number[]) => [...ms].sort((a, b) => a - b)[Math.floor(ms.length * 0.95)]!;

describe('tick cost with the full population', () => {
  const engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  const gp = new Gameplay(engine, items, data);
  engine.hooks = gp;

  it('is next to nothing with nobody online', () => {
    const ms = Array.from({ length: 100 }, () => engine.step());
    console.log(`monsters ${gp.combat.monsters.size}; idle tick p95 ${p95(ms).toFixed(3)} ms`);
    expect(p95(ms)).toBeLessThan(2);
  });

  it('stays within budget with 150 players wandering all over the map', async () => {
    // Each on their own patch of country, beside a monster: the worst case for waking them.
    const mons = [...gp.combat.monsters.values()];
    const bots = [];
    for (let i = 0; i < 150; i++) {
      const m = mons[Math.floor((i * mons.length) / 150)]!;
      const p = engine.join(i + 1, `Bot${i}`, m.x, m.y + 1, RUN_ENERGY_MAX, () => {});
      await gp.join(p, i + 1, 10);
      bots.push(p);
    }
    const ms: number[] = [];
    for (let t = 0; t < 100; t++) {
      for (const b of bots) if (!b.path.length) engine.queueMove(b.id, b.x + Math.floor(Math.random() * 25) - 12, b.y + Math.floor(Math.random() * 25) - 12, Math.random() < 0.5);
      ms.push(engine.step());
    }
    await gp.idle();
    console.log(`150 players: tick p50 ${[...ms].sort((a, b) => a - b)[50]!.toFixed(1)} ms, p95 ${p95(ms).toFixed(1)} ms`);
    expect(p95(ms)).toBeLessThan(process.env.CI ? 80 : 40);
  }, 60_000);
});
