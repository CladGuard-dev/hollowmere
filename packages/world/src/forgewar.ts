// The Forge War's island: two walled yards facing each other across a narrow moor, on open sea off the east.
// The map generator lays it without the random stream, so nothing else in the world moves. The server, the
// client's dressing and the tests read the plan from here.

export const FORGEWAR_NAME = 'the Forge War';
/** The footprint. Everything in it that is not island stays sea. */
export const FORGEWAR = { x0: 2392, y0: 984, w: 64, h: 40 } as const;
export const inForgeWar = (x: number, y: number) => x >= FORGEWAR.x0 && x < FORGEWAR.x0 + FORGEWAR.w && y >= FORGEWAR.y0 && y < FORGEWAR.y0 + FORGEWAR.h;

export interface ForgeSpot { x: number; y: number }
export interface ForgeThing extends ForgeSpot { t: 'fw'; k: 'ore' | 'star' | 'timber' | 'furnace' | 'anvil' | 'engine' | 'gate' | 'gatepost' | 'hearth' | 'wall' | 'banner' | 'brazier' | 'rubble' | 'stake'; s?: 0 | 1 }
export interface ForgeYard {
  /** Where its people wake, and wake again. */
  spawn: ForgeSpot[];
  hearth: ForgeSpot;
  /** The middle of the engine, and the middle of this yard's own gate. */
  engine: ForgeSpot;
  gate: ForgeSpot;
}

const T = { GRASS: 0, WATER: 1, PATH: 2, SAND: 3, ROCKY: 6, MUD: 8 } as const;
const at = (x: number, y: number): ForgeSpot => ({ x: FORGEWAR.x0 + x, y: FORGEWAR.y0 + y });
/** The island is the same either side of its middle: column x of the west is column MIRROR - x of the east. */
const MIRROR = FORGEWAR.w - 1;
const WALL_X = 23;
export const FORGE_YARDS: readonly [ForgeYard, ForgeYard] = [0, 1].map((s): ForgeYard => {
  const X = (x: number) => (s ? MIRROR - x : x);
  return {
    spawn: [[8, 19], [8, 20], [8, 18], [8, 21], [9, 19], [9, 20], [9, 18], [9, 21]].map(([x, y]) => at(X(x!), y!)),
    hearth: at(X(7), 19),
    engine: at(X(18), 19),
    gate: at(X(WALL_X), 19),
  };
}) as [ForgeYard, ForgeYard];

export function planForgeWar(): { tiles: Uint8Array; things: ForgeThing[] } {
  const { w, h } = FORGEWAR;
  const tiles = new Uint8Array(w * h).fill(T.WATER);
  const things = new Map<number, ForgeThing>();
  const set = (x: number, y: number, t: number) => { tiles[y * w + x] = t; };
  const put = (x: number, y: number, k: ForgeThing['k'], s?: 0 | 1) => { things.set(y * w + x, { ...at(x, y), t: 'fw', k, ...(s === undefined ? {} : { s }) }); };
  const hash = (x: number, y: number) => {
    let n = (x * 374761393 + y * 668265263) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };

  /* the land: a blunt oval with a shingle rim, the same both sides */
  for (let y = 0; y < h; y++) for (let x = 0; x < w / 2; x++) {
    const d = ((w / 2 - 0.5 - x) / 29.5) ** 4 + ((y - 19.5) / 17) ** 4 + (hash(x >> 1, y >> 1) - 0.5) * 0.12;
    if (d >= 1 || x < 2 || y < 2 || y >= h - 2) continue;
    const t = d > 0.82 ? T.ROCKY : x >= WALL_X ? (hash(x >> 1, y) > 0.55 ? T.MUD : T.GRASS) : hash(x, y >> 1) > 0.7 ? T.ROCKY : T.MUD;
    set(x, y, t);
    set(MIRROR - x, y, t);
  }
  for (let s = 0 as 0 | 1; s < 2; s = (s + 1) as 0 | 1) {
    const X = (x: number) => (s ? MIRROR - x : x);
    /* the worn ways of the yard, and out through the two posterns onto the moor */
    for (let x = 6; x <= 21; x++) set(X(x), 19, T.PATH), set(X(x), 20, T.PATH);
    for (let y = 9; y <= 30; y++) set(X(12), y, T.PATH);
    for (const y of [9, 10, 29, 30]) for (let x = 12; x <= 31; x++) set(X(x), y, T.PATH);
    /* the palisade, with a gate in the middle of it and a postern at either end */
    for (let y = 2; y < h - 2; y++) {
      if (y === 9 || y === 10 || y === 29 || y === 30 || tiles[y * w + X(WALL_X)] === T.WATER) continue;
      put(X(WALL_X), y, y >= 17 && y <= 21 ? (y === 19 ? 'gate' : 'gatepost') : 'wall', s);
    }
    put(X(7), 19, 'hearth', s);
    for (const [x, y] of [[7, 10], [9, 8], [6, 12]] as const) put(X(x), y, 'ore', s);
    for (const [x, y] of [[7, 29], [9, 31], [6, 27]] as const) put(X(x), y, 'timber', s);
    put(X(15), 13, 'furnace', s);
    put(X(15), 26, 'anvil', s);
    /* the engine stands on three tiles by three: only the middle one is the thing, the rest are its footings */
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) put(X(18 + i), 19 + j, i || j ? 'stake' : 'engine', s);
    for (const [x, y] of [[6, 17], [6, 22], [21, 16], [21, 23]] as const) put(X(x), y, 'banner', s);
    for (const [x, y] of [[13, 16], [13, 23], [22, 8], [22, 31]] as const) put(X(x), y, 'brazier', s);
    /* cover on the moor, and the star-iron both sides covet */
    for (const [x, y] of [[27, 14], [28, 14], [27, 25], [28, 25], [30, 19], [26, 19]] as const) put(X(x), y, 'rubble');
  }
  put(31, 13, 'star');
  put(32, 26, 'star');
  return { tiles, things: [...things.values()] };
}
