import { describe, expect, it } from 'vitest';
import { VAULT_FINDS, VAULT_LOAD, VAULT_SECONDS } from '@hollowmere/shared';
import { DROWNED_COLS, DROWNED_ROWS, DROWNED_TOMBS, World, hallAt, planDrowned, stairAt } from '@hollowmere/world';
import { layVault } from '../src/vault/layout.js';
import { VaultRun, loadOf, ticks } from '../src/vault/run.js';

const seeded = (n: number) => () => ((n = (n * 48271) % 2147483647) / 2147483647);
const body = (x: number, y: number) => ({ x, y, path: [] as number[], energy: 0, rootUntil: 0 });
const fresh = (seed = 7) => new VaultRun(0, layVault(0, seeded(seed)), 0);
const run = (r: VaultRun, to: number) => { for (let t = r.now + 1; t <= to; t++) r.tick(t); };

describe('the Drowned Vault', () => {
  it('lays a different tomb each time, with every hall reachable from the stair', () => {
    const world = new World();
    const seen = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      const tomb = seed % DROWNED_TOMBS, l = layVault(tomb, seeded(seed * 991));
      const shut = new Set(l.shut.flatMap((d) => d.tiles.map((t) => t.y * world.W + t.x)));
      seen.add([...shut].join());
      world.overlay = shut;
      const from = stairAt(tomb);
      for (let row = 0; row < DROWNED_ROWS; row++) for (let col = 0; col < DROWNED_COLS; col++) {
        const h = hallAt(tomb, col, row);
        const path = world.findPath(from.x, from.y - 1, (x, y) => x === h.x + 3 && y === h.y + 3);
        expect(path, `seed ${seed} hall ${col},${row}`).not.toBeNull();
      }
      const at = [...l.finds, l.wheel].map((f) => `${f.x},${f.y}`);
      expect(new Set(at).size).toBe(at.length);
      for (const f of [...l.finds, l.wheel]) expect(world.passable(f.x, f.y)).toBe(true);
    }
    expect(seen.size).toBeGreaterThan(150);
    expect(planDrowned().tiles.length).toBeGreaterThan(0);
  });

  it('floods the far halls first and drowns whoever stays', () => {
    const r = fresh(), far = hallAt(0, 1, DROWNED_ROWS - 1), stair = stairAt(0);
    const deep = r.add(1, body(far.x + 3, far.y + 3)), shallow = r.add(2, body(stair.x, stair.y - 1));
    run(r, ticks(60));
    expect(r.wadingOf(deep)).toMatch(/knee|waist/);
    expect(r.wadingOf(shallow)).toBe('dry');
    run(r, ticks(130));
    expect(deep.out).toBe('drowned');
    expect(shallow.out).toBeNull();
    run(r, ticks(VAULT_SECONDS) + 2);
    expect(shallow.out).toBe('drowned');
  });

  it('gives what was found only to whoever climbs out, and only once', () => {
    const r = fresh(), f = r.finds[0]!;
    const d = r.add(1, body(f.x, f.y));
    r.reach(1, 0);
    run(r, 10);
    expect(d.haul).toEqual([f.k]);
    expect(r.finds[0]).toBeNull();
    r.climb(1);
    expect(d.out).toBeNull();
    Object.assign(d.body, stairAt(0), { y: stairAt(0).y - 1 });
    r.climb(1);
    r.climb(1);
    r.flee(1);
    expect(r.drain().filter((e) => e.t === 'out')).toEqual([{ t: 'out', id: 1, how: 'escaped' }]);
  });

  it('two cannot take the same thing', () => {
    const r = fresh(), f = r.finds[0]!;
    const a = r.add(1, body(f.x, f.y)), b = r.add(2, body(f.x, f.y));
    r.reach(1, 0);
    r.reach(2, 0);
    run(r, 12);
    expect(a.haul.length + b.haul.length).toBe(1);
  });

  it('a heavy load stops the running, and cutting it loose leaves it where they stand', () => {
    const r = fresh(), stair = stairAt(0);
    const d = r.add(1, body(stair.x, stair.y - 1));
    d.haul.push('reliquary', 'reliquary');
    expect(loadOf(d.haul)).toBeGreaterThan(VAULT_LOAD.noRun);
    r.tick(1);
    expect(d.body.energy).toBe(0);
    const before = r.finds.length;
    r.cutLoose(1);
    expect(d.haul).toEqual(['reliquary']);
    expect(r.finds.length).toBe(before + 1);
    expect(r.finds.at(-1)).toMatchObject({ x: stair.x, y: stair.y - 1, k: 'reliquary' });
    d.haul.push('reliquary', 'reliquary');
    expect(loadOf(d.haul) + VAULT_FINDS.coins.weight).toBeLessThanOrEqual(VAULT_LOAD.max);
  });

  it('the sluice holds the water once', () => {
    const r = fresh(), w = r.layout.wheel;
    r.add(1, body(w.x, w.y));
    run(r, 5);
    r.turnWheel(1);
    const level = r.level, left = r.left();
    run(r, 5 + ticks(20));
    expect(r.level).toBe(level);
    expect(r.left()).toBeLessThan(left);
    run(r, 5 + ticks(40));
    expect(r.level).toBeGreaterThan(level);
    r.turnWheel(1);
    expect(r.held()).toBe(0);
  });

  it('says when the water closes over your head, and again when you are clear of it', () => {
    const r = fresh(), far = hallAt(0, 1, DROWNED_ROWS - 1), stair = stairAt(0);
    const d = r.add(1, body(far.x + 3, far.y + 3));
    while (r.wadingOf(d) !== 'under') r.tick(r.now + 1);
    const said = () => r.drain().flatMap((e) => (e.t === 'say' ? [e.text] : []));
    expect(said().join()).toMatch(/over your head/);
    d.body.x = stair.x;
    d.body.y = stair.y - 1;
    r.tick(r.now + 1);
    expect(said().join()).toMatch(/clear of the water/);
  });
});
