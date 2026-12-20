import { describe, expect, it } from 'vitest';
import { loadGameData } from '../src/index.js';

describe('game data', () => {
  const d = loadGameData();
  it('loads and validates every registry', () => {
    expect(d.skills).toHaveLength(10);
    expect(d.items.length).toBeGreaterThan(50);
    expect(d.npcs.map((n) => n.key)).toContain('stone_warden');
  });
  it('gives every weapon a speed and type', () => {
    for (const i of d.items.filter((i) => i.equip?.slot === 'weapon')) {
      expect(i.equip!.speedTicks).toBeGreaterThan(0);
      expect(i.equip!.weaponType).toBeDefined();
    }
  });
  it('makes every forge recipe need a hammer and produce a real item', () => {
    for (const r of d.recipes.filter((r) => r.station === 'anvil')) {
      expect(r.tool).toBe('hammer');
      expect(d.itemMap.has(r.output!.item)).toBe(true);
    }
  });
});
