import { describe, expect, it } from 'vitest';
import { RUN_ENERGY_MAX, VIEW_DISTANCE, WANDERERS, WANDERER_ID_BASE, ServerPacket, isReservedName, isWandererName } from '@hollowmere/shared';
import { World, courtyardOf, inCourtyard } from '@hollowmere/world';
import { loadGameData } from '@hollowmere/game-data';
import { GameEngine } from '../src/engine/engine.js';
import { IN_VIEW, TAPER_AT, Wanderers, curveAt, sessionMs, targetOut, tiersAt } from '../src/wanderers/wanderers.js';
import { gearOf } from '../src/wanderers/kit.js';

const world = new World();
const game = loadGameData();
const store = { save: async () => {} };
const quiet = { warn: () => {}, error: (o: object) => { throw (o as { err: unknown }).err; } };
const town = (name: string) => world.data.settlements.find((s) => s.name === name)!;
/** A Friday at eight in the evening, UK time: the busiest there is. */
const EVENING = Date.UTC(2027, 0, 8, 20, 0);

/** A repeatable stream of numbers. */
const seeded = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);

function realm(max = 16, seed = 7) {
  const engine = new GameEngine(world, store, quiet);
  let ms = EVENING;
  const wanderers = new Wanderers(engine, world, { max, nodes: game.nodes, now: () => ms, rng: seeded(seed) });
  engine.ambient = wanderers;
  const join = (id: number, x: number, y: number) => {
    const got: ServerPacket[] = [];
    const p = engine.join(id, `Real${id}`, x, y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
    return { p, got };
  };
  const run = (ticks: number, each?: () => void) => {
    for (let i = 0; i < ticks; i++) { engine.step(); ms += 600; each?.(); }
  };
  return { engine, wanderers, join, run };
}
/** Open ground at or close by a spot. */
const near = (s: { x: number; y: number }) => {
  for (let d = 0; d < 20; d++) for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) if (world.passable(s.x + i, s.y + j)) return { x: s.x + i, y: s.y + j };
  throw new Error('no open ground');
};

describe('wanderers', () => {
  it('come out where a real player is, and are told of in packets of their own', () => {
    const { wanderers, join, run } = realm();
    const at = near(town('Thistlecombe'));
    const a = join(1, at.x, at.y);
    run(600);
    expect(wanderers.placed().length).toBeGreaterThan(0);
    const told = a.got.filter((p) => p.t === 'wander');
    expect(told.length).toBeGreaterThan(0);
    for (const p of a.got) expect(ServerPacket.safeParse(p).success).toBe(true);
    // never among the players, however the tick is read
    for (const p of a.got) if (p.t === 'tick') expect(p.add).toEqual([]);
  });

  it('are never counted, saved or listed as players, and change nothing in the world', () => {
    const { engine, join, run } = realm();
    const at = near(town('Aldermere'));
    const a = join(1, at.x, at.y);
    const objects = JSON.stringify(Object.entries(world.data.obj).slice(0, 200));
    run(2_000);
    expect(engine.players.size).toBe(1);
    expect([...engine.players.keys()]).toEqual([1]);
    expect(engine.playersWithin(at.x, at.y, 100).map((p) => p.id)).toEqual([1]);
    expect(JSON.stringify(Object.entries(world.data.obj).slice(0, 200))).toBe(objects);
    expect(a.got.some((p) => p.t === 'xp' || p.t === 'items' || p.t === 'objects' || p.t === 'ground')).toBe(false);
  });

  it('walk one step at a time, stay out of the Deepwild and the teaching yard, and never crowd a view', () => {
    const { wanderers, join, run } = realm();
    const at = near(town('Thistlecombe'));
    join(1, at.x, at.y);
    const last = new Map<number, { x: number; y: number }>();
    const states = new Set<string>();
    run(4_000, () => {
      const now = wanderers.placed();
      expect(now.length).toBeLessThanOrEqual(16);
      for (const w of now) {
        states.add(w.state);
        const was = last.get(w.id);
        // a mount may cover two tiles; anything more would be a jump (someone put away and brought back is new)
        if (was && Math.max(Math.abs(was.x - w.x), Math.abs(was.y - w.y)) > 2) expect(Math.max(Math.abs(w.x - at.x), Math.abs(w.y - at.y))).toBeGreaterThan(4);
        expect(world.passable(w.x, w.y)).toBe(true);
        expect(w.y).toBeGreaterThan(world.data.deepwildY);
        expect(inCourtyard(courtyardOf(world.data), w.x, w.y)).toBe(false);
      }
      last.clear();
      for (const w of now) last.set(w.id, w);
    });
    expect(states.size).toBeGreaterThanOrEqual(3);
  });

  it('show each player no more than a handful', () => {
    const { wanderers, join, run } = realm(30);
    const at = near(town('Varnholt'));
    const a = join(1, at.x, at.y);
    const shown = new Set<number>();
    run(3_000, () => {
      for (const p of a.got.splice(0)) if (p.t === 'wander') { for (const [id] of p.add) shown.add(id); for (const id of p.gone) shown.delete(id); }
      expect(shown.size).toBeLessThanOrEqual(IN_VIEW);
      for (const id of shown) {
        const w = wanderers.placed().find((o) => o.id === id)!;
        expect(Math.max(Math.abs(w.x - at.x), Math.abs(w.y - at.y))).toBeLessThanOrEqual(VIEW_DISTANCE);
      }
    });
  });

  it('wear what suits the country they are met in', () => {
    const { wanderers, join, run } = realm();
    const at = near(town('Hollowmere'));
    join(1, at.x, at.y);
    run(1_500);
    expect(wanderers.placed().length).toBeGreaterThan(0);
    for (const w of wanderers.placed()) expect(tiersAt(town('Hollowmere'))).toContain(w.tier);
    const keys = new Set(game.items.map((i) => i.key));
    for (const def of WANDERERS) for (const k of gearOf(def)) if (k) expect(keys).toContain(k);
  });

  it('answer a trade, a duel or a greeting in character, to that player alone', () => {
    const { wanderers, join, run } = realm();
    const at = near(town('Thistlecombe'));
    const a = join(1, at.x, at.y), b = join(2, at.x, at.y);
    const shown = new Set<number>();
    for (let i = 0; i < 1_000 && !shown.size; i++) { run(1); for (const p of a.got) if (p.t === 'wander') for (const [id] of p.add) shown.add(id); }
    const id = [...shown][0]!;
    run(1);
    a.got.length = 0; b.got.length = 0;
    wanderers.approach(a.p, id, 'trade');
    const said = a.got.find((p) => p.t === 'chat');
    expect(said).toMatchObject({ t: 'chat', from: WANDERERS[id - WANDERER_ID_BASE]!.username, channel: 'local' });
    expect(b.got.some((p) => p.t === 'chat')).toBe(false);
    expect(a.got.some((p) => p.t === 'trade')).toBe(false);
    // not twice in a breath
    a.got.length = 0;
    wanderers.approach(a.p, id, 'duel');
    expect(a.got).toEqual([]);
  });

  it('go home as real players arrive, and cost nothing with nobody on', () => {
    const { engine, wanderers, join, run } = realm();
    const at = near(town('Thistlecombe'));
    join(1, at.x, at.y);
    run(800);
    expect(wanderers.snapshot().activeAmbientSessions).toBeGreaterThanOrEqual(4);
    for (let i = 2; i <= TAPER_AT; i++) join(i, at.x, at.y);
    run(800);
    expect(wanderers.snapshot()).toMatchObject({ realPlayersOnline: TAPER_AT, activeAmbientSessions: 0 });
    for (const id of [...engine.players.keys()]) void engine.leave(id);
    return new Promise<void>((done) => setTimeout(() => { run(5); expect(wanderers.placed()).toEqual([]); done(); }, 20));
  });

  it('keep hours like people: quiet before dawn, busiest of an evening, never all in at once', () => {
    expect(curveAt(Date.UTC(2027, 0, 8, 5, 0))).toBeCloseTo(0.25);
    expect(curveAt(EVENING)).toBeCloseTo(1);
    expect(targetOut(16, 1, 0)).toBe(0);
    expect(targetOut(16, 1, 1)).toBeGreaterThan(14);
    expect(targetOut(16, 1, TAPER_AT + 5)).toBe(0);
    const rng = seeded(3);
    const lengths = Array.from({ length: 500 }, () => sessionMs(rng) / 60_000);
    expect(Math.min(...lengths)).toBeGreaterThanOrEqual(18);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(95);
    expect(lengths.filter((m) => m > 60).length).toBeGreaterThan(20);
    expect(lengths.filter((m) => m < 45).length).toBeGreaterThan(250);
  });

  it('have names nobody can take', () => {
    for (const w of WANDERERS) expect(isReservedName(w.username)).toBe(true);
    expect(isWandererName('cinderjack')).toBe(true);
    expect(isWandererName('Cinder_Jack')).toBe(true);
    expect(isReservedName('Cinder')).toBe(false);
  });
});
