import { describe, expect, it } from 'vitest';
import { loadWorld } from '../../../packages/world/dist/node.js';
import { TOWNS, topicsFor } from '../src/topics.js';

const keys = (who, ctx) => topicsFor(who, ctx).map((t) => t.key);

describe('topics to ask about', () => {
  it('open as the story goes', () => {
    expect(keys('elder', { chapter: 1 })).toEqual(['next', 'village', 'me']);
    expect(keys('elder', { chapter: 3 })).toEqual(['next', 'village', 'hearth', 'warden', 'me']);
    expect(keys('elder', { chapter: 3, done: true })).toEqual(['next', 'village', 'hearth', 'names', 'me']);
    expect(keys('inn', { chapter: 1, town: 'Wyndle', city: 'Varnholt', way: 'east' })).toEqual(['next', 'town', 'road', 'me']);
    expect(keys('inn', { chapter: 2, town: 'Wyndle' })).toContain('hearth');
  });

  it('give every settlement its own inn talk', () => {
    const names = loadWorld().settlements.map((s) => s.name);
    expect(Object.keys(TOWNS).sort()).toEqual([...names].sort());
    expect(new Set(Object.values(TOWNS)).size).toBe(names.length);
  });

  it('keep the last quest a secret', () => {
    for (const done of [false, true]) for (const who of ['elder', 'inn']) for (const town of Object.keys(TOWNS))
      for (const t of topicsFor(who, { chapter: 3, done, town, city: 'Aldermere', way: 'north', quests: 60 }))
        expect(`${t.title} ${t.answer}`).not.toMatch(/chronicl|writing|written/i);
  });
});
