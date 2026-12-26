import { describe, expect, it } from 'vitest';
import { CONTRACT_DROPS, loadGameData, rawGoods, wareItems } from '../src/index.js';
import { expansionRecipes, MEATS, RARE_PARTS } from '../src/expansion.js';

const d = loadGameData();
const wares = new Set(wareItems.map((i) => i.key)); // the hearthwares have their own tests (server/test/wares.test.ts)
const value = (k: string) => d.items.find((i) => i.key === k)!.value;

describe('the skill expansion', () => {
  it('counts 17 skills, leaving room for Taming, Riding and Companion', () => {
    expect(d.skills.filter((s) => !['taming', 'riding', 'companion'].includes(s.id))).toHaveLength(17);
  });
  it('gives Hitpoints and Wardenry things of their own to reach for', () => {
    const asks = (skill: string) => d.items.filter((i) => !wares.has(i.key) && i.equip?.requires.some((r) => r.skill === skill)).length;
    expect(asks('hitpoints')).toBeGreaterThanOrEqual(4);
    expect(asks('wardenry')).toBeGreaterThanOrEqual(4);
  });
  it('creates no money by the hearth, still or anvil beyond a small markup', () => {
    for (const r of expansionRecipes) {
      if (!r.output) continue; // lighting a log makes a fire, not goods
      const cost = r.inputs.reduce((a, i) => a + value(i.item) * i.qty, 0);
      const worth = value(r.output!.item) * (r.output!.qty ?? 1);
      // rendering fat is the one thing allowed a little over: tallow is bought at 8 and sold at 3
      const room = r.key.startsWith('render_') ? 3 : r.station === 'range_or_fire' ? 2.5 : 1.3;
      expect(worth, r.key).toBeLessThanOrEqual(cost * room);
    }
  });
  it('treats raw and cooked meat as raw goods for new accounts', () => {
    const raw = rawGoods(d);
    for (const m of MEATS) { expect(raw.has(m.raw)).toBe(true); expect(raw.has(m.cooked)).toBe(true); }
    expect(raw.has('poachers_stew')).toBe(true);
  });
  it('turns up each rare part only on a contract', () => {
    for (const p of RARE_PARTS) {
      expect(d.npcs.some((n) => n.drops.some((x) => x.item === p.key))).toBe(false);
      expect(Object.values(CONTRACT_DROPS).some((l) => l.some((x) => x.item === p.key))).toBe(true);
    }
  });
});
