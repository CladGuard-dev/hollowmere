// The skill guide shows the odds from @hollowmere/shared: hold the server to the same ones, and hold both to
// the figures the server used before the formula was shared.
import { describe, expect, it } from 'vitest';
import { gatherChance } from '@hollowmere/shared';
import { Gameplay } from '../src/engine/gameplay.js';

describe('gathering odds', () => {
  it('are the same in the server and in the guide, at every level, requirement and tool tier', () => {
    const server = (Gameplay.prototype as unknown as { chance(level: number, req: number, tier: number): number }).chance;
    for (let level = 1; level <= 99; level++)
      for (let req = 1; req <= level; req++)
        for (let tier = 0; tier <= 8; tier++) {
          const before = Math.min(0.95, (0.3 + (level - req) * 0.03) * Math.pow(1.1, Math.max(0, tier - 1)));
          const shared = gatherChance(level, req, tier);
          if (server(level, req, tier) !== shared || Math.abs(shared - before) > 1e-12) expect.fail(`level ${level}, needs ${req}, tier ${tier}`);
        }
    expect(gatherChance(42, 30, 5)).toBeCloseTo(0.95, 10);
  });
});
