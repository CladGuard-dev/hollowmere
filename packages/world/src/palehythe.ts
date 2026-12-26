// Palehythe: the island of the next chapter, off the south-west coast, reached by boat from Fernwick.
// The map generator lays it on open sea last of all and without the random stream, so nothing else in the
// world moves; creature placing is done as if it were still sea (see withoutCourt in index.ts), and its own
// creatures are added after every other. The server, the client's dressing and the tests read the plan from here.

export const PALEHYTHE_NAME = 'Palehythe';
/** The footprint. Everything in it that is not island stays sea. */
export const PALEHYTHE = { x0: 56, y0: 1696, w: 188, h: 152 } as const;
/** Combat level the boatman asks for before he will row anyone over. */
export const PALEHYTHE_COMBAT = 50;
const X = (x: number) => PALEHYTHE.x0 + x, Y = (y: number) => PALEHYTHE.y0 + y;

interface Spot { x: number; y: number }
const spot = (x: number, y: number): Spot => ({ x: X(x), y: Y(y) });

export const inPalehythe = (x: number, y: number) => x >= PALEHYTHE.x0 && x < PALEHYTHE.x0 + PALEHYTHE.w && y >= PALEHYTHE.y0 && y < PALEHYTHE.y0 + PALEHYTHE.h;

/** Where the boat sets you down, and where the three masters of the island stand. */
export const PALEHYTHE_LANDING = spot(159, 92);
export const PALEHYTHE_LAIRS = [
  { kind: 'wick_mother', ...spot(122, 118) },
  { kind: 'bailiff_of_none', ...spot(70, 76) },
  { kind: 'the_scraper', ...spot(91, 29) },
] as const;

export type PalehytheNpc = 'ferrywoman' | 'chandler' | 'bellman' | 'limner';
export interface PalehytheThing { x: number; y: number; t: string; k?: string; name?: string; face?: number; home?: string; d?: string; s?: number; low?: number; roof?: number }

export type PalehytheCreature = 'tallow_drowned' | 'wick_crawler' | 'blank_townsman' | 'ledger_hound' | 'pumice_scribe' | 'erased_shade';

const hash = (x: number, y: number, s: number) => {
  let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Value noise on a coarse lattice, smoothed. */
const noise = (x: number, y: number, s: number) => {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (hash(i, j, s) * (1 - u) + hash(i + 1, j, s) * u) * (1 - v) + (hash(i, j + 1, s) * (1 - u) + hash(i + 1, j + 1, s) * u) * v;
};

const T = { GRASS: 0, WATER: 1, PATH: 2, SAND: 3, FLOOR: 4, WALL: 5, ROCKY: 6, BRIDGE: 7, MUD: 8, BOULDER: 9, ROAD: 10, PAVING: 11, CITY_WALL: 12 } as const;

/** The whole plan: a byte for every tile of the footprint, the things standing on it and its creatures. */
export function planPalehythe(): { tiles: Uint8Array; things: PalehytheThing[]; creatures: { kind: PalehytheCreature; x: number; y: number }[] } {
  const { w, h } = PALEHYTHE;
  const tiles = new Uint8Array(w * h).fill(T.WATER);
  const things = new Map<number, PalehytheThing>();
  const at = (x: number, y: number) => y * w + x;
  const get = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? T.WATER : tiles[at(x, y)]!);
  const set = (x: number, y: number, t: number) => { tiles[at(x, y)] = t; };
  const fill = (x0: number, y0: number, x1: number, y1: number, t: number) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { set(x, y, t); things.delete(at(x, y)); } };
  const put = (x: number, y: number, t: string, more: Omit<PalehytheThing, 'x' | 'y' | 't'> = {}) => { things.set(at(x, y), { x: X(x), y: Y(y), t, ...more }); };

  /* the land: a ragged oval with a shingle rim */
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot((x - 90) / 74, (y - 74) / 62) + (noise(x / 17, y / 17, 1) - 0.5) * 0.34 + (noise(x / 6, y / 6, 2) - 0.5) * 0.1;
    if (d >= 1 || x < 6 || y < 6 || x >= w - 6 || y >= h - 6) continue;
    const n = noise(x / 9, y / 9, 3);
    set(x, y, d > 0.9 ? T.ROCKY : y < 52 && n > 0.56 ? T.ROCKY : n < 0.4 ? T.MUD : T.GRASS);
  }

  /* trodden ways: from the landing through the shore to the town and up to the House */
  const way = (points: [number, number][]) => {
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1]!, [bx, by] = points[i]!, n = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
      for (let k = 0; k <= n; k++) {
        const x = Math.round(ax + ((bx - ax) * k) / n), y = Math.round(ay + ((by - ay) * k) / n);
        for (const [dx, dy] of [[0, 0], [1, 0], [0, 1]] as const) set(x + dx, y + dy, T.ROCKY);
      }
    }
  };
  way([[161, 92], [140, 92], [116, 86], [98, 76], [88, 76]]);
  way([[140, 92], [130, 104], [122, 112]]);
  way([[90, 70], [90, 50]]);

  /* the Blank Town: a square and two streets of roofless houses, every board over every door bare */
  fill(66, 71, 76, 81, T.ROAD);
  fill(34, 75, 98, 77, T.ROAD);
  fill(69, 52, 71, 98, T.ROAD);
  const house = (x0: number, y0: number, bw: number, bh: number, door: 'n' | 's', seed: number) => {
    const x1 = x0 + bw - 1, y1 = y0 + bh - 1, mid = x0 + (bw >> 1);
    fill(x0 - 1, y0 - 1, x1 + 1, y1 + 1, T.MUD);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, x === x0 || x === x1 || y === y0 || y === y1 ? T.WALL : T.FLOOR);
    const dy = door === 's' ? y1 : y0, step = door === 's' ? 1 : -1;
    set(mid, dy, T.FLOOR);
    set(mid, dy + step, T.PAVING);
    set(mid, dy + 2 * step, T.PAVING);
    // a breach in one side wall, so none is a trap to fight in
    set(hash(seed, 1, 7) > 0.5 ? x0 : x1, y0 + 2, T.FLOOR);
    put(mid + 1, dy + step, 'hythe', { k: 'board' });
    // the standing shell of the house, drawn as one piece from its middle; the two beside the square's south
    // side are kept low, so they never stand between the player and the Bailiff
    put(mid, y0 + 3, 'hythe', { k: 'shell', d: door, s: hash(seed, 1, 7) > 0.5 ? -1 : 1, low: door === 'n' && (x0 === 58 || x0 === 78) ? 1 : 0, roof: seed % 3 });
    if (hash(seed, 2, 7) > 0.4) put(x0 + 1, y0 + 1, hash(seed, 3, 7) > 0.5 ? 'crates' : 'barrels');
  };
  for (const [i, x] of [38, 48, 58, 78, 88].entries()) house(x, 68, 7, 6, 's', i);
  for (const [i, x] of [38, 48, 58, 78, 88].entries()) house(x, 79, 7, 6, 'n', i + 9);
  for (const [i, x] of [61, 73].entries()) { house(x, 58, 7, 6, 's', i + 20); house(x, 90, 7, 6, 'n', i + 30); }
  for (const [x, y] of [[66, 74], [76, 74], [66, 78], [76, 78]] as const) put(x, y, 'lamp');
  put(75, 72, 'standingstone');

  /* the Scraping House: a walled yard of racks, desks and lime vats */
  fill(70, 18, 112, 48, T.CITY_WALL);
  fill(71, 19, 111, 47, T.FLOOR);
  fill(89, 48, 92, 49, T.PAVING);
  fill(89, 47, 92, 48, T.FLOOR);
  fill(80, 22, 102, 22, T.WALL);
  fill(80, 23, 80, 27, T.WALL);
  fill(102, 23, 102, 27, T.WALL);
  for (const x of [84, 98]) for (const y of [27, 33, 39]) fill(x, y, x, y, T.WALL);
  for (const x of [85, 91, 97]) put(x, 22, 'hythe', { k: 'gable' });
  for (const [x, y] of [[84, 27], [98, 27], [84, 33], [98, 33]] as const) put(x, y, 'hythe', { k: 'gable', face: Math.PI / 2 });
  for (const [x, y] of [[86, 24], [96, 24], [86, 30], [96, 30], [82, 36], [100, 36]] as const) put(x, y, 'hythe', { k: 'frame' });
  for (const [x, y] of [[87, 36], [95, 36], [87, 41], [95, 41]] as const) put(x, y, 'hythe', { k: 'table' });
  for (const [x, y] of [[88, 24], [94, 24]] as const) put(x, y, 'hythe', { k: 'vat' });
  for (const x of [75, 81, 101, 107]) for (const y of [23, 29, 35, 41]) put(x, y, 'hythe', { k: (x + y) % 3 ? 'frame' : 'desk' });
  for (const [x, y] of [[86, 21], [96, 21], [86, 44], [96, 44]] as const) put(x, y, 'brazier', { home: PALEHYTHE_NAME });
  for (const [x, y] of [[73, 45], [74, 45], [109, 45], [108, 21], [73, 21]] as const) put(x, y, 'hythe', { k: 'vat' });
  put(87, 49, 'brazier', { home: PALEHYTHE_NAME });
  put(94, 49, 'brazier', { home: PALEHYTHE_NAME });

  /* the Tallow Shore: hulks on the shingle, rendering vats and candles that never go out */
  const hulks: [number, number][] = [[138, 110], [113, 128], [146, 102], [100, 126]];
  for (const [x, y] of hulks) if (get(x, y) !== T.WATER) put(x, y, 'hythe', { k: 'hulk', face: hash(x, y, 9) * 6.28 });
  for (const [x, y] of [[108, 112], [112, 104], [134, 118], [126, 100], [104, 118], [131, 126], [116, 110], [128, 110], [120, 126]] as const) if (get(x, y) !== T.WATER) put(x, y, 'hythe', { k: 'candle' });
  for (const [x, y] of [[111, 116], [133, 112], [124, 104]] as const) put(x, y, 'hythe', { k: 'vat' });

  for (let y = 100; y <= 134; y++) for (let x = 98; x <= 150; x++) {
    const t = get(x, y);
    if (t === T.GRASS || t === T.SAND || t === T.ROCKY) set(x, y, hash(x >> 2, y >> 2, 31) > 0.45 ? T.MUD : T.ROCKY);
  }
  const shoreThing = (x: number, y: number, k: string, face = 0) => { if (get(x, y) !== T.WATER && !things.has(at(x, y))) put(x, y, 'hythe', { k, face }); };
  shoreThing(116, 110, 'hulk', 0.5);
  shoreThing(129, 112, 'hulk', 2.4);
  shoreThing(134, 122, 'hulk', 1.1);
  shoreThing(150, 97, 'hulk', 0.7);
  shoreThing(145, 87, 'hulk', 2.0);
  for (const [x, y, f] of [[113, 119, 0.3], [130, 118, -0.4], [119, 106, 0], [126, 107, 0.2], [110, 108, 1.2]] as const) shoreThing(x, y, 'rack', f);
  for (const [x, y] of [[117, 115], [127, 116], [122, 108]] as const) shoreThing(x, y, 'vat');
  for (const [x, y] of [[118, 121], [126, 121], [116, 117], [128, 119], [120, 111], [125, 111]] as const) shoreThing(x, y, 'candle');

  /* the landing: a jetty out into the sea, the boat, a chest, a fire and the island's people */
  let shore = 150;
  while (get(shore + 1, 92) !== T.WATER) shore++;
  fill(154, 90, shore, 94, T.MUD);
  fill(150, 92, shore, 93, T.ROCKY);
  fill(shore + 1, 92, shore + 7, 92, T.BRIDGE);
  put(shore + 8, 92, 'hythe', { k: 'back' });
  put(153, 89, 'chest');
  put(150, 89, 'range', { k: 'pit' });
  const npc = (x: number, y: number, k: PalehytheNpc, name: string, face = 0) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (get(x + dx, y + dy) === T.WATER) set(x + dx, y + dy, T.ROCKY);
    put(x, y, 'npc', { k, name, face, home: PALEHYTHE_NAME });
  };
  npc(155, 95, 'ferrywoman', 'Ketta the Ferrywoman', 3.14);
  npc(128, 93, 'chandler', 'Jutta the Chandler');
  npc(74, 80, 'limner', 'Corin the Limner');
  npc(66, 71, 'bellman', 'The Last Bellman');

  /* dead timber, cairns and boulders over the open ground; then what grows and lies here to be gathered */
  const open = (x: number, y: number, pad = 1) => {
    for (let dy = -pad; dy <= pad; dy++) for (let dx = -pad; dx <= pad; dx++) {
      const t = get(x + dx, y + dy);
      if ((t !== T.GRASS && t !== T.MUD && t !== T.ROCKY && t !== T.SAND) || things.has(at(x + dx, y + dy))) return false;
    }
    return true;
  };
  const lairs = PALEHYTHE_LAIRS.map((l) => [l.x - PALEHYTHE.x0, l.y - PALEHYTHE.y0] as const);
  const nearLair = (x: number, y: number) => lairs.some(([lx, ly]) => Math.hypot(x - lx, y - ly) < 8);
  const scatter = (seed: number, count: number, x0: number, y0: number, x1: number, y1: number, pad: number, lay: (x: number, y: number) => void) => {
    for (let n = 0, made = 0; n < 4000 && made < count; n++) {
      const x = x0 + Math.floor(hash(n, seed, 11) * (x1 - x0)), y = y0 + Math.floor(hash(n, seed, 12) * (y1 - y0));
      if (!open(x, y, pad) || nearLair(x, y)) continue;
      lay(x, y);
      made++;
    }
  };
  scatter(1, 90, 14, 12, 174, 138, 1, (x, y) => put(x, y, 'deadtree'));
  scatter(2, 14, 14, 12, 174, 138, 1, (x, y) => put(x, y, 'cairn'));
  // drownwood in the western shallows, bone chalk on the northern ridge, inkcaps round the House
  scatter(3, 16, 16, 40, 40, 118, 1, (x, y) => put(x, y, 'tree', { k: 'drown' }));
  scatter(4, 12, 114, 18, 150, 56, 1, (x, y) => put(x, y, 'rock', { k: 'chalk' }));
  scatter(5, 14, 44, 16, 134, 62, 1, (x, y) => put(x, y, 'herb', { k: 'inkcap' }));
  // palefin in the water off the southern shore
  for (let x = 30, made = 0; x < 150 && made < 8; x += 9) for (let y = h - 8; y > 60; y--) {
    if (get(x, y) !== T.WATER || get(x, y - 1) === T.WATER) continue;
    put(x, y, 'spot', { k: 'pallid' });
    made++;
    break;
  }

  /* the creatures of each ground */
  const creatures: { kind: PalehytheCreature; x: number; y: number }[] = [];
  const taken = new Set<number>();
  const herd = (kind: PalehytheCreature, seed: number, count: number, x0: number, y0: number, x1: number, y1: number) => {
    for (let n = 0, made = 0; n < 4000 && made < count; n++) {
      const x = x0 + Math.floor(hash(n, seed, 21) * (x1 - x0)), y = y0 + Math.floor(hash(n, seed, 22) * (y1 - y0));
      const t = get(x, y);
      if (t === T.WATER || t === T.WALL || t === T.CITY_WALL || t === T.BRIDGE || things.has(at(x, y)) || nearLair(x, y)) continue;
      // the walk up from the boat is safe, and no two stand on one another
      if (Math.hypot(x - 156, y - 92) < 18 || Math.hypot(x - 128, y - 93) < 7 || Math.hypot(x - 70, y - 75) < 8) continue;
      if ([...taken].some((k) => Math.max(Math.abs((k % w) - x), Math.abs(Math.floor(k / w) - y)) < 3)) continue;
      taken.add(at(x, y));
      creatures.push({ kind, x: X(x), y: Y(y) });
      made++;
    }
  };
  herd('tallow_drowned', 1, 18, 96, 96, 150, 132);
  herd('wick_crawler', 2, 14, 56, 100, 118, 132);
  herd('blank_townsman', 3, 18, 34, 58, 100, 96);
  herd('ledger_hound', 4, 12, 20, 40, 66, 100);
  herd('pumice_scribe', 5, 14, 73, 20, 110, 46);
  herd('erased_shade', 6, 12, 34, 14, 68, 58);

  return { tiles, things: [...things.values()], creatures };
}
