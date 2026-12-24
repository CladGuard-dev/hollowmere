// The Shattered Sanctum: a buried dungeon of one crossfire chamber and three god wings, with a way in
// from the country beside Embervale, Duskwater and Kestrelgate. The map generator lays it down on open
// sea south east of everything, without the random stream, so nothing else in the world moves. The
// server rules, the client's dressing and the tests all read the plan from here.

export type God = 'sun' | 'shadow' | 'storm';
export const GODS: readonly God[] = ['sun', 'shadow', 'storm'];
export type SanctumZone = 'hall' | God;

/** Tile types used only inside the Sanctum. Everything but the floor blocks. */
export const SANCTUM_TILE = { FLOOR: 13, ROCK: 14, CHASM: 15, LAVA: 16 } as const;

/** The footprint: solid rock to its edges, so no sea shows from inside. */
export const SANCTUM = { x0: 2300, y0: 1760, w: 140, h: 130 } as const;
const X = (x: number) => SANCTUM.x0 + x, Y = (y: number) => SANCTUM.y0 + y;

export interface Spot { x: number; y: number }
export interface Rect { x0: number; y0: number; x1: number; y1: number }
const spot = (x: number, y: number): Spot => ({ x: X(x), y: Y(y) });
const rect = (x0: number, y0: number, x1: number, y1: number): Rect => ({ x0: X(x0), y0: Y(y0), x1: X(x1), y1: Y(y1) });

export interface Wing {
  god: God;
  /** The outer hall, where the followers stand and the three wards are lit. */
  hall: Rect;
  arena: Rect;
  /** The warded door, and the tiles either side of it. */
  door: Spot; outside: Spot; inside: Spot;
  wards: [Spot, Spot, Spot];
  forge: Spot;
  boss: Spot & { kind: string };
  follower: string;
  /** Where the surface breach sets you down, and the way back up beside it. */
  arrive: Spot; exit: Spot;
  /** The town whose breach leads here. */
  town: string;
}

export const WINGS: Record<God, Wing> = {
  sun: {
    god: 'sun', town: 'Embervale', follower: 'solari_zealot', hall: rect(33, 38, 49, 54), arena: rect(33, 20, 49, 36),
    door: spot(41, 37), outside: spot(41, 38), inside: spot(41, 36), wards: [spot(35, 40), spot(47, 40), spot(35, 52)],
    forge: spot(41, 22), boss: { ...spot(41, 28), kind: 'aurelia' }, arrive: spot(61, 45), exit: spot(61, 42),
  },
  shadow: {
    god: 'shadow', town: 'Duskwater', follower: 'umbral_zealot', hall: rect(33, 78, 49, 94), arena: rect(33, 96, 49, 112),
    door: spot(41, 95), outside: spot(41, 94), inside: spot(41, 96), wards: [spot(35, 92), spot(47, 92), spot(35, 80)],
    forge: spot(41, 110), boss: { ...spot(41, 104), kind: 'vaelen' }, arrive: spot(61, 87), exit: spot(61, 90),
  },
  storm: {
    god: 'storm', town: 'Kestrelgate', follower: 'tempest_zealot', hall: rect(90, 58, 106, 74), arena: rect(108, 58, 124, 74),
    door: spot(107, 66), outside: spot(106, 66), inside: spot(108, 66), wards: [spot(92, 60), spot(92, 72), spot(104, 60)],
    forge: spot(122, 66), boss: { ...spot(116, 66), kind: 'caelor' }, arrive: spot(87, 58), exit: spot(87, 55),
  },
};

/** The middle of the crossfire chamber. */
export const CROSSFIRE: Spot = spot(70, 66);
const HALF = 13, CUT = 6;

/** Followers and bosses, in the order they are given their ids. */
export const SANCTUM_SPAWNS: { kind: string; x: number; y: number; crossfire?: boolean }[] = [
  ...GODS.map((g) => ({ ...WINGS[g].boss })),
  ...([['solari_zealot', [[38, 44], [44, 43], [39, 50], [45, 49]]], ['umbral_zealot', [[38, 88], [44, 89], [39, 82], [45, 83]]], ['tempest_zealot', [[95, 63], [95, 69], [101, 64], [101, 70]]]] as const)
    .flatMap(([kind, at]) => at.map(([x, y]) => ({ kind, ...spot(x, y) }))),
  ...([['solari_zealot', 62, 61], ['solari_zealot', 65, 58], ['umbral_zealot', 62, 71], ['umbral_zealot', 65, 74], ['tempest_zealot', 78, 61], ['tempest_zealot', 78, 71]] as const)
    .map(([kind, x, y]) => ({ kind, ...spot(x, y), crossfire: true })),
];
/** Whether a creature's home is one of the skirmishers' posts in the crossfire. */
export const isSkirmisher = (x: number, y: number) => SANCTUM_SPAWNS.some((s) => s.crossfire && s.x === x && s.y === y);

export const inSanctum = (x: number, y: number) => x >= SANCTUM.x0 && x < SANCTUM.x0 + SANCTUM.w && y >= SANCTUM.y0 && y < SANCTUM.y0 + SANCTUM.h;
export const inRect = (r: Rect, x: number, y: number) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;

/** Whose ground a tile is: decides its stone, its light and its air. */
export function sanctumZone(x: number, y: number): SanctumZone | null {
  if (!inSanctum(x, y)) return null;
  const lx = x - SANCTUM.x0, ly = y - SANCTUM.y0;
  if (lx >= 89) return 'storm';
  if (lx <= 52) return ly < 66 ? 'sun' : 'shadow';
  // the arrival rooms take their wing's colours
  if (ly <= 49 && lx <= 66) return 'sun';
  if (ly >= 83 && lx <= 66) return 'shadow';
  if (lx >= 84 && ly <= 62) return 'storm';
  return 'hall';
}

export interface SanctumThing { x: number; y: number; k: string; god?: God }

/** The whole plan as tiles (a byte for every tile of the footprint) and the things standing in it. */
export function planSanctum(): { tiles: Uint8Array; things: SanctumThing[] } {
  const { w, h } = SANCTUM, T = SANCTUM_TILE;
  const tiles = new Uint8Array(w * h).fill(T.ROCK);
  const things: SanctumThing[] = [];
  const set = (x: number, y: number, t: number) => { tiles[y * w + x] = t; };
  const fill = (x0: number, y0: number, x1: number, y1: number, t: number = T.FLOOR) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, t); };
  const put = (x: number, y: number, k: string, god?: God) => { set(x, y, T.FLOOR); things.push({ x: X(x), y: Y(y), k, ...(god ? { god } : {}) }); };
  const local = (s: Spot) => [s.x - SANCTUM.x0, s.y - SANCTUM.y0] as const;

  /* the crossfire chamber: an eight-sided floor split by the faultline */
  const cx = 70, cy = 66;
  for (let dy = -HALF; dy <= HALF; dy++) for (let dx = -HALF; dx <= HALF; dx++) {
    const ax = Math.abs(dx), ay = Math.abs(dy);
    if (ax + ay > HALF * 2 - CUT) continue;
    // a ragged cross of fissure that wanders as it runs, with one way over each arm
    const arm = (along: number, across: number, way: number) => {
      if (along < 3 || along > 10 || along === 6) return false;
      const lean = [0, 0, 0, 0, 1, 1, 0, -1, -1, 0, 0][along]! * way;
      return across === lean || across === lean + (along % 3 === 0 ? -way : way) || (along === 3 && Math.abs(across) <= 1);
    };
    set(cx + dx, cy + dy, arm(ax, dy, Math.sign(dx) || 1) || arm(ay, dx, -Math.sign(dy) || -1) ? T.CHASM : T.FLOOR);
  }
  for (const [dx, dy] of [[-8, -8], [8, -8], [-8, 8], [8, 8]] as const) put(cx + dx, cy + dy, 'obelisk');
  for (const [dx, dy] of [[-12, -4], [-12, 4], [12, -4], [12, 4], [-4, -12], [4, -12], [-4, 12], [4, 12]] as const) put(cx + dx, cy + dy, 'torch');

  /* passages from the chamber to the wings, and the rooms the breaches open into */
  fill(50, 50, 61, 52); fill(59, 52, 61, 59);
  fill(50, 80, 61, 82); fill(59, 73, 61, 80);
  fill(83, 65, 89, 67);
  fill(58, 42, 64, 48); fill(59, 49, 61, 49);
  fill(58, 84, 64, 90); fill(59, 83, 61, 83);
  fill(84, 55, 90, 61); fill(86, 62, 88, 64);

  for (const god of GODS) {
    const wing = WINGS[god];
    for (const r of [wing.hall, wing.arena]) fill(r.x0 - SANCTUM.x0, r.y0 - SANCTUM.y0, r.x1 - SANCTUM.x0, r.y1 - SANCTUM.y0);
    put(...local(wing.door), 'door', god);
    for (const s of wing.wards) put(...local(s), 'ward', god);
    put(...local(wing.forge), 'forge', god);
    put(...local(wing.exit), 'ascend', god);
  }

  /* Sun-Forge: pools of molten rock, great anvils and fire bowls */
  for (const [x, y] of [[36, 46], [44, 52], [35, 23], [45, 23], [35, 31], [45, 31]] as const) { fill(x, y, x + 2, y + 2, T.LAVA); set(x, y, T.FLOOR); set(x + 2, y + 2, T.FLOOR); }
  for (const [x, y] of [[41, 46], [46, 45], [36, 28], [46, 28]] as const) put(x, y, 'anvil', 'sun');
  for (const [x, y] of [[33, 38], [49, 38], [39, 38], [43, 38], [33, 20], [49, 20], [38, 21], [44, 21], [33, 36], [49, 36], [58, 42], [64, 42]] as const) put(x, y, 'brazier', 'sun');
  /* Eclipse-Crypt: pits, stone coffins and cold fire */
  for (const [x, y] of [[36, 85], [45, 85], [35, 99], [46, 99], [35, 108], [46, 108]] as const) fill(x, y, x + 1, y + 2, T.CHASM);
  for (const [x, y] of [[33, 84], [33, 88], [49, 88], [49, 92], [33, 103], [33, 105], [49, 103], [49, 105]] as const) put(x, y, 'tomb', 'shadow');
  for (const [x, y] of [[33, 78], [49, 78], [39, 94], [43, 94], [33, 112], [49, 112], [38, 111], [44, 111], [58, 90], [64, 90]] as const) put(x, y, 'brazier', 'shadow');
  /* Storm-Spire: stone over a drop, round towers and lightning rods */
  for (const [x0, y0, x1, y1] of [[96, 58, 99, 60], [96, 72, 99, 74], [112, 58, 114, 59], [118, 58, 120, 59], [112, 73, 114, 74], [118, 73, 120, 74]] as const) fill(x0, y0, x1, y1, T.CHASM);
  for (const [x, y] of [[90, 58], [106, 58], [90, 74], [106, 74], [108, 58], [124, 58], [108, 74], [124, 74]] as const) put(x, y, 'tower', 'storm');
  for (const [x, y] of [[98, 66], [112, 62], [112, 70], [120, 62], [120, 70]] as const) put(x, y, 'rod', 'storm');
  for (const [x, y] of [[106, 64], [106, 68], [122, 62], [122, 70], [84, 55], [90, 55]] as const) put(x, y, 'brazier', 'storm');

  return { tiles, things };
}
