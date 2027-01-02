import { HOLLOWMERE_ANNEXES } from '../src/hollowmere';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { courtyardOf, inCourtyard,
  LAIRS, World, decodeWorld, encodeWorld, generateWorld, inDeepwild, deepwildLevel, inHaven, HAVEN_RADIUS, spawnBeasts, spawnMonsters, GENTLE_RADIUS, TILE, inSanctum, inPalehythe, PALEHYTHE_LANDING, PALEHYTHE_LAIRS, WORLD_W, WORLD_H,
  type GeneratedWorld, type MonsterKind, type MonsterSpawn,
} from '../src/index.js';
import { loadWorld, readWorldFile } from '../dist/node.js';

const TREES = ['ash', 'oak', 'yew', 'ironwood', 'silverbark', 'ghostwood', 'starwood', 'celestial'];
const ROCKS = ['tin', 'copper', 'iron', 'coal', 'cobalt', 'gold', 'gloomstone', 'void'];
const isWay = (t: number) => t === TILE.PATH || t === TILE.ROAD || t === TILE.BRIDGE || t === TILE.PAVING;

let fresh: GeneratedWorld;
let seconds = 0;
let w: World;
let d: GeneratedWorld;
beforeAll(() => {
  const t0 = performance.now();
  fresh = generateWorld();
  seconds = (performance.now() - t0) / 1000;
  // The package's tests run against the source, so hand the built file's bytes to the source decoder.
  d = decodeWorld(readWorldFile());
  w = new World(d);
}, 180_000);

/** Walkable ground beside a tile can be reached from Hollowmere. */
const reachable = (x: number, y: number, r = 1) => {
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (d.reach[(y + j) * d.W + x + i]) return true;
  return false;
};
/** How many objects of a kind stand within `r` tiles of a spot and can be walked up to. */
const countNear = (cx: number, cy: number, r: number, t: string, k: string) => {
  let n = 0;
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
    const o = d.obj[y * d.W + x];
    if (o?.t === t && o.k === k && (x - cx) ** 2 + (y - cy) ** 2 <= r * r && reachable(x, y)) n++;
  }
  return n;
};

describe('the built world file', () => {
  it('is exactly what the generator makes', () => {
    const bytes = encodeWorld(fresh);
    const meta = JSON.parse(readFileSync(new URL('../dist/world.json', import.meta.url), 'utf8')) as { hash: string; packed: number };
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(meta.hash);
    expect(createHash('sha256').update(readWorldFile()).digest('hex')).toBe(meta.hash);
    expect(meta.packed).toBeLessThan(2 * 1024 * 1024);
  });
  it('decodes quickly to the same world, sharing one frozen instance per plain kind', () => {
    const t0 = performance.now();
    const back = decodeWorld(readWorldFile());
    expect(performance.now() - t0).toBeLessThan(2000); // about 130 ms on a developer machine
    expect(Buffer.from(back.tiles).equals(Buffer.from(fresh.tiles))).toBe(true);
    for (let i = 0; i < fresh.obj.length; i++) {
      const a = fresh.obj[i], b = back.obj[i];
      if (a ? !b || a.t !== b.t || a.k !== b.k || a.name !== b.name : b) throw new Error(`object ${i} differs`);
    }
    expect(back.settlements).toEqual(fresh.settlements);
    const ashes = back.obj.filter((o) => o?.t === 'tree' && o.k === 'ash');
    expect(new Set(ashes).size).toBe(1);
    expect(Object.isFrozen(ashes[0])).toBe(true);
    expect(loadWorld()).toBe(loadWorld());
  });
  it('ships the monster spawns and the painted map the client draws from', () => {
    const file = (n: string) => readFileSync(new URL(`../dist/${n}`, import.meta.url));
    const { kinds, at } = JSON.parse(file('spawns.json').toString()) as { kinds: MonsterKind[]; at: number[] };
    const spawns: MonsterSpawn[] = [];
    for (let i = 0; i < at.length; i += 3) spawns.push({ kind: kinds[at[i]!]!, x: at[i + 1]!, y: at[i + 2]! });
    const wild = spawnMonsters(w);
    expect(spawns).toEqual([...wild, ...spawnBeasts(w, new Set(wild.map((s) => s.y * w.W + s.x)))]);
    const png = file('map.png');
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1024, 768]);
    expect(png.length).toBeLessThan(600 * 1024);
  });
  it('is generated well inside the build budget', () => {
    expect(seconds).toBeLessThan(90);
  });
});

describe('the map', () => {
  it('is 2560 by 1920 with the same 18 settlements', () => {
    expect([d.W, d.H]).toEqual([WORLD_W, WORLD_H]);
    expect([WORLD_W, WORLD_H]).toEqual([2560, 1920]);
    const named = (t: string) => d.settlements.filter((s) => s.type === t).map((s) => s.name).sort();
    expect(named('city')).toEqual(['Aldermere', 'Kestrelgate', 'Varnholt']);
    expect(named('town')).toEqual(['Brackenford', 'Duskwater', 'Embervale', 'Stonereach', 'Thistlecombe']);
    expect(named('village')).toEqual(['Cinderlea', 'Fernwick', 'Gorsefield', 'Hollowmere', 'Larkhollow', 'Mossbank', 'Owlbrook', 'Pebblecross', 'Reedholm', 'Wyndle']);
    expect(d.start.name).toBe('Hollowmere');
  });
  it('spreads them far apart', () => {
    const gap = { city: 600, town: 350, village: 230 };
    for (const a of d.settlements) for (const b of d.settlements) if (a !== b) {
      expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.name} to ${b.name}`).toBeGreaterThanOrEqual(Math.min(gap[a.type], gap[b.type]));
    }
  });
  it('keeps every settlement south of the line, which sits about 29% down', () => {
    expect(d.deepwildY / d.H).toBeGreaterThan(0.27);
    expect(d.deepwildY / d.H).toBeLessThan(0.31);
    for (const s of d.settlements) expect(s.y - s.r).toBeGreaterThan(d.deepwildY + 20);
  });
  it('spawns the player on a walkable tile in Hollowmere', () => {
    expect(w.passable(w.spawn.x, w.spawn.y)).toBe(true);
    expect(Math.hypot(w.spawn.x - d.start.x, w.spawn.y - d.start.y)).toBeLessThan(5);
  });
  it('can be walked from the spawn to every settlement, the quarry, the Warden and the shrines', () => {
    for (const s of d.settlements) expect(reachable(s.x, s.y, 3), s.name).toBe(true);
    for (const p of [d.quarry!, d.warden!]) expect(reachable(p[0], p[1]), String(p)).toBe(true);
    expect(d.shrines).toHaveLength(4);
    for (const [x, y] of d.shrines) expect(reachable(x, y)).toBe(true);
  });
  it('has something to find in every stretch of country', () => {
    const empty: string[] = [];
    let windows = 0;
    for (let y0 = 0; y0 + 60 <= d.H; y0 += 60) for (let x0 = 0; x0 + 60 <= d.W; x0 += 60) {
      let land = 0, things = 0;
      for (let y = y0; y < y0 + 60; y++) for (let x = x0; x < x0 + 60; x++) {
        if (d.tiles[y * d.W + x] !== TILE.WATER) land++;
        if (d.obj[y * d.W + x]) things++;
      }
      if (land < 60 * 60 * 0.8) continue;
      windows++;
      if (things < 5) empty.push(`${x0},${y0}`);
    }
    expect(windows).toBeGreaterThan(600);
    expect(empty).toEqual([]);
  });
  it('keeps the people the story needs', () => {
    const who = new Set(d.obj.flatMap((o) => (o?.t === 'npc' ? [o.k] : [])));
    for (const k of ['wren', 'smith', 'elder', 'reeve', 'captain']) expect(who, k).toContain(k);
  });
});

describe('materials', () => {
  it('exist in numbers for every tier, and can be walked to', () => {
    const have = new Map<string, number>();
    for (let i = 0; i < d.obj.length; i++) {
      const o = d.obj[i];
      if (o?.k && reachable(i % d.W, Math.floor(i / d.W))) have.set(`${o.t}:${o.k}`, (have.get(`${o.t}:${o.k}`) ?? 0) + 1);
    }
    for (const k of TREES) expect(have.get(`tree:${k}`) ?? 0, k).toBeGreaterThanOrEqual(250);
    for (const k of ROCKS) expect(have.get(`rock:${k}`) ?? 0, k).toBeGreaterThanOrEqual(180);
    for (const [k, n] of [['minnow', 120], ['pike', 120], ['tunny', 80], ['voideel', 60], ['gravecarp', 70], ['sturgeon', 60]] as const) expect(have.get(`spot:${k}`) ?? 0, k).toBeGreaterThanOrEqual(n);
  });
  it('gives a new player the first tier within 60 tiles and the next two within 200', () => {
    const { x, y } = d.start;
    for (const [t, k, r, n] of [['tree', 'ash', 60, 8], ['rock', 'tin', 60, 4], ['rock', 'copper', 60, 4], ['spot', 'minnow', 60, 3], ['tree', 'oak', 200, 10], ['tree', 'yew', 200, 6], ['rock', 'iron', 200, 6], ['rock', 'coal', 200, 6], ['spot', 'pike', 200, 1]] as const) {
      expect(countNear(x, y, r, t, k), `${k} within ${r}`).toBeGreaterThanOrEqual(n);
    }
  });
  it('gives every settlement wood, ore and water of its own tier close by', () => {
    for (const s of d.settlements) {
      if (s.name === 'Hollowmere') continue;
      const rock = ['tin', 'iron', 'coal', 'cobalt', 'cobalt'][s.tier - 1]!;
      const fish = s.tier === 1 ? 'minnow' : s.tier < 4 ? 'pike' : 'tunny';
      expect(countNear(s.x, s.y, s.r + 80, 'tree', TREES[s.tier - 1]!), `${s.name} wood`).toBeGreaterThanOrEqual(8);
      expect(countNear(s.x, s.y, s.r + 80, 'rock', rock), `${s.name} ore`).toBeGreaterThanOrEqual(5);
      expect(countNear(s.x, s.y, s.r + 80, 'spot', fish), `${s.name} fish`).toBeGreaterThanOrEqual(1);
    }
  });
  it('keeps the three rarest tiers in the Deepwild, apart from the Warden', () => {
    const rare = new Set(['ghostwood', 'starwood', 'celestial', 'gold', 'gloomstone', 'void', 'voideel']);
    for (let i = d.deepwildY * d.W; i < d.obj.length; i++) {
      const o = d.obj[i];
      if (o?.k && rare.has(o.k)) throw new Error(`${o.k} in the safe land at ${i % d.W},${Math.floor(i / d.W)}`);
    }
  });
});

describe('the Deepwild', () => {
  it('starts at level 1 on the line and climbs steadily north to about 50', () => {
    const x = d.start.x;
    expect(deepwildLevel(w, x, d.deepwildY)).toBe(0);
    expect(inDeepwild(w, x, d.deepwildY)).toBe(false);
    expect(deepwildLevel(w, x, d.deepwildY - 1)).toBe(1);
    let last = 1;
    for (let y = d.deepwildY - 1; y >= 0; y--) {
      if (inHaven(w, x, y)) continue;
      const l = deepwildLevel(w, x, y);
      expect(l === last || l === last + 1).toBe(true);
      last = l;
    }
    expect(last).toBeGreaterThanOrEqual(50);
    expect(last).toBeLessThanOrEqual(57);
    // the Warden's own ground is safe; how deep it lies is read just outside it
    expect(deepwildLevel(w, ...d.warden!)).toBe(0);
    expect(inDeepwild(w, d.warden![0], d.warden![1] + HAVEN_RADIUS)).toBe(false);
    expect(inDeepwild(w, d.warden![0], d.warden![1] + HAVEN_RADIUS + 1)).toBe(true);
    const lair = deepwildLevel(w, d.warden![0], d.warden![1] + HAVEN_RADIUS + 1);
    expect(lair).toBeGreaterThanOrEqual(12);
    expect(lair).toBeLessThanOrEqual(18);
  });
  it('is crossed by road in at least three places', () => {
    let crossings = 0;
    for (let x = 1; x < d.W; x++) {
      const at = (i: number) => isWay(w.tile(i, d.deepwildY)) && isWay(w.tile(i, d.deepwildY - 3)) !== undefined;
      if (at(x) && !at(x - 1)) crossings++;
    }
    expect(crossings).toBeGreaterThanOrEqual(3);
  });
  it('is signed all along the line and beside every road over it, without blocking any', () => {
    const y = d.deepwildY;
    const posts = d.wildSigns.map(([x]) => x);
    for (const [x, sy] of d.wildSigns) {
      expect(sy).toBe(y);
      expect(w.object(x, sy)?.t).toBe('wildsign');
      expect(isWay(w.tile(x, sy))).toBe(false);
    }
    for (let x = 0; x < d.W; x++) if (d.reach[y * d.W + x]) expect(Math.min(...posts.map((p) => Math.abs(p - x))), `no sign near column ${x}`).toBeLessThanOrEqual(45);
    for (let x = 1; x < d.W; x++) if (isWay(w.tile(x, y)) && !isWay(w.tile(x - 1, y))) {
      let end = x;
      while (isWay(w.tile(end, y))) end++;
      // Brooks are bridged too; a road is what carries on across the line.
      if (!isWay(w.tile(x, y - 6)) && !isWay(w.tile(x, y + 6))) continue;
      expect(posts.some((p) => p < x && x - p <= 6), `west of ${x}`).toBe(true);
      expect(posts.some((p) => p >= end && p - end <= 6), `east of ${x}`).toBe(true);
    }
  });
});

describe('collision and paths', () => {
  it('blocks water, walls and objects, and forbids cutting corners', () => {
    const water = d.tiles.indexOf(TILE.WATER);
    expect(w.passable(water % w.W, Math.floor(water / w.W))).toBe(false);
    expect(w.passable(-1, 0)).toBe(false);
    const { x, y } = w.spawn;
    for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
      if (!w.passable(x + dx, y) || !w.passable(x, y + dy)) expect(w.canStep(x, y, dx, dy)).toBe(false);
    }
  });
  it('finds paths where every step is legal, both within the window and across the whole map', () => {
    for (const [goal, limit] of [[(x: number, y: number) => Math.max(Math.abs(x - w.spawn.x), Math.abs(y - w.spawn.y)) === 60, 20_000], [(x: number, y: number) => Math.hypot(x - d.settlements[1]!.x, y - d.settlements[1]!.y) <= 3, w.W * w.H]] as const) {
      const path = w.findPath(w.spawn.x, w.spawn.y, goal, limit)!;
      expect(path).not.toBeNull();
      let px = w.spawn.x, py = w.spawn.y;
      for (const k of path) {
        const nx = k % w.W, ny = Math.floor(k / w.W);
        expect(w.canStep(px, py, nx - px, ny - py)).toBe(true);
        px = nx; py = ny;
      }
    }
  });
  it('knows which settlement a tile is in', () => {
    for (const s of d.settlements) expect(w.settlementAt(s.x, s.y)).toBe(s);
    expect(w.settlementAt(d.start.x + 100, d.start.y)).toBeUndefined();
  });
});

describe('monster spawns', () => {
  let m: MonsterSpawn[];
  const AGGRESSIVE = (k: MonsterKind) => !['mudling', 'sheep', 'boar', 'field_rat', 'moss_sprite', 'courtyard_rat', 'cellar_rat'].includes(k);
  beforeAll(() => {
    m = spawnMonsters(w);
  });
  it('are deterministic, walkable, reachable and about about six thousand strong', () => {
    expect(spawnMonsters(w)).toEqual(m);
    expect(m.length).toBeGreaterThanOrEqual(5000);
    expect(m.length).toBeLessThanOrEqual(6100);
    // The courtyard's rats are walled in with the new arrivals, so no road leads to them.
    const court = courtyardOf(d);
    expect(m.every((s) => w.passable(s.x, s.y) && (s.kind === 'courtyard_rat' ? inCourtyard(court, s.x, s.y) : inSanctum(s.x, s.y) || inPalehythe(s.x, s.y) || d.reach[s.y * d.W + s.x]))).toBe(true);
    expect(m.filter((s) => inCourtyard(court, s.x, s.y)).every((s) => s.kind === 'courtyard_rat')).toBe(true);
    expect(new Set(m.map((s) => s.y * d.W + s.x)).size).toBe(m.length);
    expect(m.filter((s) => s.kind === 'stone_warden')).toHaveLength(1);
  });
  it('include every creature in useful numbers', () => {
    const n = new Map<string, number>();
    for (const s of m) n.set(s.kind, (n.get(s.kind) ?? 0) + 1);
    for (const k of ['mudling', 'sheep', 'boar', 'thornwolf', 'cave_grub', 'duskbear', 'weavespider', 'basilisk', 'rune_moth', 'wyvern', 'aether_wisp', 'shadow_stalker', 'wraith', 'gloomdrake', 'void_beast']) {
      expect(n.get(k) ?? 0, k).toBeGreaterThanOrEqual(80);
    }
  });
  it('leave the first steps gentle and the roads safe', () => {
    const near = m.filter((s) => Math.hypot(s.x - d.start.x, s.y - d.start.y) <= GENTLE_RADIUS);
    expect(near.filter((s) => s.kind === 'mudling').length).toBeGreaterThanOrEqual(8);
    expect(near.some((s) => s.kind === 'sheep')).toBe(true);
    expect(near.filter((s) => AGGRESSIVE(s.kind))).toEqual([]);
    // Palehythe is a dangerous island behind a level gate: its trodden ways are not the realm's roads
    for (const s of m) if (AGGRESSIVE(s.kind) && s.kind !== 'stone_warden' && !inPalehythe(s.x, s.y)) {
      for (let y = s.y - 8; y <= s.y + 8; y++) for (let x = s.x - 8; x <= s.x + 8; x++) if (isWay(w.tile(x, y))) throw new Error(`${s.kind} at ${s.x},${s.y} is beside a road`);
      expect(d.settlements.every((t) => Math.hypot(t.x - s.x, t.y - s.y) >= t.r + 14)).toBe(true);
    }
  });
  it('grow deadlier with depth', () => {
    const level = (k: MonsterKind) => {
      const of = m.filter((s) => s.kind === k && s.y < d.deepwildY);
      return of.reduce((a, s) => a + deepwildLevel(w, s.x, s.y), 0) / of.length;
    };
    const order: MonsterKind[] = ['duskbear', 'aether_wisp', 'shadow_stalker', 'wraith', 'gloomdrake', 'void_beast'];
    for (let i = 1; i < order.length; i++) expect(level(order[i]!), order[i]).toBeGreaterThan(level(order[i - 1]!));
    expect(m.filter((s) => s.kind === 'void_beast').every((s) => s.y < d.deepwildY)).toBe(true);
  });
});

describe('settlement dressing', () => {
  const sides = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
  it('leaves no goods, seats, stalls, signs, patches or crafting stations standing in a road', () => {
    const wrong: string[] = [];
    for (const s of d.settlements) for (let y = s.y - s.r - 3; y <= s.y + s.r + 3; y++) for (let x = s.x - s.r - 3; x <= s.x + s.r + 3; x++) {
      const o = d.obj[y * d.W + x];
      if (!o || !['crates', 'barrels', 'bench', 'stall', 'signpost', 'patch', 'loom', 'altar'].includes(o.t)) continue;
      const t = d.tiles[y * d.W + x]!;
      if (t === TILE.PATH || t === TILE.ROAD || t === TILE.BRIDGE) wrong.push(`${s.name} ${o.t} ${x},${y}`);
    }
    expect(wrong).toEqual([]);
  });
  it('stacks crates and barrels against a wall', () => {
    const wrong: string[] = [];
    for (const s of d.settlements) for (let y = s.y - s.r - 3; y <= s.y + s.r + 3; y++) for (let x = s.x - s.r - 3; x <= s.x + s.r + 3; x++) {
      const o = d.obj[y * d.W + x];
      if (o?.t !== 'crates' && o?.t !== 'barrels') continue;
      if (!sides.some(([a, b]) => d.tiles[(y + b) * d.W + x + a] === TILE.WALL)) wrong.push(`${s.name} ${o.t} ${x},${y}`);
    }
    expect(wrong).toEqual([]);
  });
  it('lets every shopkeeper, banker and craft station be walked up to', () => {
    const reach = new Uint8Array(d.W * d.H), q = [w.spawn.y * d.W + w.spawn.x];
    reach[q[0]!] = 1;
    // The starter courtyard is shut to the rest of the map: what stands in it is walked up to from where an arrival wakes.
    const inside = courtyardOf(d).spawn;
    reach[inside.y * d.W + inside.x] = 1;
    q.push(inside.y * d.W + inside.x);
    // Palehythe is reached by boat: what stands there is walked up to from where the boat sets you down.
    const { x: lx, y: ly } = PALEHYTHE_LANDING;
    reach[ly * d.W + lx] = 1;
    q.push(ly * d.W + lx);
    for (let i = 0; i < q.length; i++) for (const [a, b] of sides) {
      const x = q[i]! % d.W + a, y = Math.floor(q[i]! / d.W) + b;
      if (x >= 0 && y >= 0 && x < d.W && y < d.H && !reach[y * d.W + x] && w.passable(x, y)) { reach[y * d.W + x] = 1; q.push(y * d.W + x); }
    }
    const wanted = ['npc', 'chest', 'booth', 'board', 'anvil', 'furnace', 'range', 'loom', 'altar', 'shrine', 'patch', 'well'];
    const shut: string[] = [];
    for (let i = 0; i < d.obj.length; i++) {
      const o = d.obj[i];
      if (!o || !wanted.includes(o.t)) continue;
      const x = i % d.W, y = Math.floor(i / d.W);
      let ok = false;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if ((a || b) && reach[(y + b) * d.W + x + a]) ok = true;
      if (!ok) shut.push(`${o.t}${'k' in o ? `:${o.k}` : ''} ${x},${y}`);
    }
    expect(shut).toEqual([]);
  });
});

describe('Palehythe', () => {
  const walk = (from: { x: number; y: number }) => {
    const seen = new Uint8Array(d.W * d.H), q = [from.y * d.W + from.x];
    seen[q[0]!] = 1;
    for (let i = 0; i < q.length; i++) for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
      const x = q[i]! % d.W + a, y = Math.floor(q[i]! / d.W) + b;
      if (x >= 0 && y >= 0 && x < d.W && y < d.H && !seen[y * d.W + x] && w.passable(x, y)) { seen[y * d.W + x] = 1; q.push(y * d.W + x); }
    }
    return seen;
  };
  let m: ReturnType<typeof spawnMonsters>;
  beforeAll(() => { m = spawnMonsters(w); });
  it('can be walked all over from the landing, masters and all, and not at all from the mainland', () => {
    const island = walk(PALEHYTHE_LANDING), mainland = walk(w.spawn);
    const there = m.filter((s) => inPalehythe(s.x, s.y));
    expect(there.length).toBeGreaterThan(60);
    expect(there.filter((s) => !island[s.y * d.W + s.x])).toEqual([]);
    for (const { x, y } of PALEHYTHE_LAIRS) expect(island[y * d.W + x]).toBe(1);
    expect(there.filter((s) => mainland[s.y * d.W + s.x])).toEqual([]);
  });
  it('leaves the landing quiet', () => {
    const { x, y } = PALEHYTHE_LANDING;
    expect(m.filter((s) => Math.hypot(s.x - x, s.y - y) < 12)).toEqual([]);
  });
});

describe('pathTo a tile that cannot be reached', () => {
  it('walks as near as it can get, and says no when it can get no nearer', () => {
    const world = w, W = w.W, s = w.spawn;
    // a wall or water tile near the spawn with nothing standable beside it, or a shut-off pocket
    const shut = new Set<number>();
    for (let y = s.y - 1; y <= s.y + 1; y++) for (let x = s.x + 5; x <= s.x + 7; x++) shut.add(y * W + x);
    world.overlay = shut;
    const path = world.pathTo(s.x, s.y, s.x + 6, s.y)!;
    expect(path).not.toBeNull();
    const end = path.at(-1)!;
    const [ex, ey] = [end % W, Math.floor(end / W)];
    expect(world.passable(ex, ey)).toBe(true);
    expect(Math.hypot(ex - (s.x + 6), ey - s.y)).toBeLessThanOrEqual(2.3);
    expect(world.pathTo(ex, ey, s.x + 6, s.y)).toBeNull();
    world.overlay = null;
    world.overlay = null;
  });
});

describe("Wayfarer's Reach", () => {
  let c: ReturnType<typeof courtyardOf>;
  beforeAll(() => {
    c = courtyardOf(d);
  });
  it('is walled all round with one gate, which leads out to the world', () => {
    for (let x = c.x0; x <= c.x1; x++) for (const y of [c.y0, c.y1]) expect(w.passable(x, y), `${x},${y}`).toBe(false);
    for (let y = c.y0; y <= c.y1; y++) for (const x of [c.x0, c.x1]) expect(w.passable(x, y), `${x},${y}`).toBe(false);
    expect(w.object(c.gate.x, c.gate.y)?.t).toBe('gate');
    expect(d.reach[c.outside.y * d.W + c.outside.x]).toBeTruthy();
    expect(d.reach[c.spawn.y * d.W + c.spawn.x]).toBeFalsy();
  });
  it('is still there after creatures are placed on the map without it', () => {
    spawnMonsters(w);
    expect(w.passable(c.x0, c.y0)).toBe(false);
    expect(w.object(c.gate.x, c.gate.y)?.t).toBe('gate');
  });
  it('keeps every station within a short walk of the guide', () => {
    for (const [name, [x, y]] of Object.entries(c.marks)) {
      const path = w.pathTo(c.spawn.x, c.spawn.y, x, y);
      expect(path, name).not.toBeNull();
      expect(path!.length, name).toBeLessThanOrEqual(18);
    }
  });
});

describe('quest bosses', () => {
  it('each stands once, in its lair', () => {
    const spawns = spawnMonsters(w);
    for (const l of LAIRS) expect(spawns.filter((m) => m.kind === l.kind), l.kind).toHaveLength(1);
  });

  it('no tree stands near enough to hide one', () => {
    for (const m of spawnMonsters(w).filter((s) => LAIRS.some((l) => l.kind === s.kind)))
      for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++)
        if (dx * dx + dy * dy <= 64) expect(['tree', 'deadtree'], `${m.kind} ${dx},${dy}`).not.toContain(w.object(m.x + dx, m.y + dy)?.t);
  });
});

describe('Hollowmere, opened out', () => {
  it('has its sheds and wings standing solid against a house', () => {
    const w = generateWorld(), { x: sx, y: sy } = w.start;
    const own = w.houses.filter(([x0, y0, , , , kind]) => kind !== 'hall' && Math.max(Math.abs(x0 - sx), Math.abs(y0 - sy)) <= 24);
    for (const [x0, y0, x1, y1, n] of HOLLOWMERE_ANNEXES) {
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) expect(w.tiles[(sy + y) * w.W + sx + x]).toBe(5);
      const [hx0, hy0, hx1, hy1] = own[n]!;
      const touches = (sx + x1 + 1 === hx0 || sx + x0 - 1 === hx1) && sy + y0 >= hy0 && sy + y1 <= hy1
        || (sy + y1 + 1 === hy0 || sy + y0 - 1 === hy1) && sx + x0 >= hx0 && sx + x1 <= hx1;
      expect(touches, `annex ${x0},${y0} against house ${n}`).toBe(true);
    }
  });
  const own = () => d.houses.filter((h) => h[5] !== 'hall' && Math.hypot(h[0] - d.start.x, h[1] - d.start.y) < 40);
  it('keeps open ground between its buildings', () => {
    const all = own();
    expect(all).toHaveLength(8);
    for (const a of all) for (const b of all) if (a !== b) {
      const gap = Math.max(b[0] - a[2], a[0] - b[2], b[1] - a[3], a[1] - b[3]) - 1;
      expect(gap, `${a[5]} to ${b[5]}`).toBeGreaterThanOrEqual(2);
    }
  });
  it('shuts nobody into a pocket: every open tile in the village can be walked to', () => {
    const shut: string[] = [];
    for (let j = -20; j <= 20; j++) for (let i = -24; i <= 24; i++) {
      const x = d.start.x + i, y = d.start.y + j;
      if (w.passable(x, y) && !d.reach[y * d.W + x]) shut.push(`${i},${j}`);
    }
    expect(shut).toEqual([]);
  });
  it('counts every building as part of the village', () => {
    for (const [x0, y0, x1, y1] of own()) expect(w.settlementAt(Math.round((x0 + x1) / 2), Math.round((y0 + y1) / 2))).toBe(d.start);
  });
});

describe('every other settlement, opened out', () => {
  let w: GeneratedWorld;
  beforeAll(() => { w = generateWorld(); });
  const inside = (s: GeneratedWorld['settlements'][number]) => w.houses.filter((h) => h[5] !== 'hall' && Math.max(Math.abs(h[0] - s.x), Math.abs(h[1] - s.y)) <= s.r + 9);
  it('keeps open ground between buildings', () => {
    for (const s of w.settlements.slice(1)) {
      const all = inside(s);
      expect(all.length, s.name).toBeGreaterThanOrEqual(2);
      for (const a of all) for (const b of all) if (a !== b) expect(Math.max(b[0] - a[2], a[0] - b[2], b[1] - a[3], a[1] - b[3]) - 1, `${s.name} ${a[5]} to ${b[5]}`).toBeGreaterThanOrEqual(2);
    }
  });
  it('keeps every bank, shop, smithy and inn', () => {
    for (const s of w.settlements.slice(1)) {
      if (s.type === 'village') continue;
      expect(inside(s).map((h) => h[5]).filter((k) => k !== 'house').sort(), s.name).toEqual(['bank', 'inn', 'shop', 'smithy']);
    }
  });
  it('stands every shed and wing solid against its own house', () => {
    for (const [x0, y0, x1, y1, hx, hy] of w.annexes) {
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) expect(w.tiles[y * w.W + x], `${x},${y}`).toBe(5);
      const h = w.houses.find((q) => q[0] === hx && q[1] === hy)!;
      expect(x0 === h[2] + 1 || x1 === h[0] - 1 || y0 === h[3] + 1 || y1 === h[1] - 1, `${x0},${y0}`).toBe(true);
    }
  });
});
