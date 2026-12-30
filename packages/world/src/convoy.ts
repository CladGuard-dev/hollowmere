// The Black Convoy's night road: a strip laid on open sea that nothing walks or rows to. Crews are only ever
// put on it by the minigame (apps/server/src/convoy/) and taken off it again. The yard by Hollowmere is laid
// by generate.js. Like the Crucible it is laid without the random stream, so nothing else moves.

export const CONVOY_NAME = 'The Night Road';
export const CONVOY = { x0: 48, y0: 800, w: 64, h: 152 } as const;
export const inConvoy = (x: number, y: number) => x >= CONVOY.x0 && x < CONVOY.x0 + CONVOY.w && y >= CONVOY.y0 && y < CONVOY.y0 + CONVOY.h;

export interface ConvoyThing { x: number; y: number; t: string; k?: string; face?: number; name?: string; home?: string }
export interface ConvoyPlan {
  tiles: Uint8Array;
  things: ConvoyThing[];
  /** The wagon's way, one point to each tile of length, from the yard to the waystation. */
  road: { x: number; y: number }[];
}

const hash = (x: number, y: number, s: number) => {
  let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const T = { GRASS: 0, WATER: 1, FLOOR: 4, WALL: 5, ROCKY: 6, MUD: 8, BOULDER: 9, ROAD: 10, PAVING: 11 } as const;
/** The road runs south to north; these are its turns. */
const TURNS: readonly (readonly [number, number])[] = [[32, 138], [32, 122], [25, 108], [25, 92], [40, 76], [40, 58], [27, 44], [27, 30], [34, 18], [34, 14]];

let planned: ConvoyPlan | null = null;
export function planConvoy(): ConvoyPlan {
  if (planned) return planned;
  const { w, h, x0, y0 } = CONVOY;
  const tiles = new Uint8Array(w * h).fill(T.WATER);
  const things = new Map<number, ConvoyThing>();
  const at = (x: number, y: number) => y * w + x;
  const set = (x: number, y: number, t: number) => { if (x >= 0 && y >= 0 && x < w && y < h) tiles[at(x, y)] = t; };
  const put = (x: number, y: number, t: string, more: Omit<ConvoyThing, 'x' | 'y' | 't'> = {}) => { things.set(at(x, y), { x: x0 + x, y: y0 + y, t, ...more }); };

  const road: { x: number; y: number }[] = [];
  let [px, py] = TURNS[0]!;
  road.push({ x: px, y: py });
  for (const [tx, ty] of TURNS.slice(1)) {
    let left = Math.hypot(tx - px, ty - py);
    while (left >= 1) {
      px += (tx - px) / left;
      py += (ty - py) / left;
      left -= 1;
      road.push({ x: px, y: py });
    }
  }
  // how far each tile lies from the road
  const off = new Float32Array(w * h).fill(99);
  for (const p of road) for (let y = Math.max(0, Math.floor(p.y - 14)); y <= Math.min(h - 1, Math.ceil(p.y + 14)); y++)
    for (let x = Math.max(0, Math.floor(p.x - 14)); x <= Math.min(w - 1, Math.ceil(p.x + 14)); x++) off[at(x, y)] = Math.min(off[at(x, y)]!, Math.hypot(x - p.x, y - p.y));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = off[at(x, y)]! + (hash(x >> 1, y >> 1, 5) - 0.5) * 1.6;
    if (d > 13.5) continue;
    const r = hash(x, y, 6);
    set(x, y, d < 2.2 ? T.ROAD : d < 3.4 ? (r < 0.6 ? T.ROCKY : T.GRASS) : r < 0.04 ? T.MUD : r < 0.1 ? T.ROCKY : T.GRASS);
    // open verges to fight on, then the black wood closes in
    const thick = d < 5 ? 0 : d < 7 ? 0.09 : d < 9 ? 0.25 : 0.5;
    if (hash(x, y, 7) < thick) put(x, y, 'deadtree', { k: 'dead' });
    else if (d > 5 && hash(x, y, 8) > 0.97) set(x, y, T.BOULDER);
  }
  // the yard the wagon sets out from, and the walled waystation it makes for
  const yard = (cx: number, cy: number, rx: number, ry: number) => {
    for (let y = cy - ry; y <= cy + ry; y++) for (let x = cx - rx; x <= cx + rx; x++) { set(x, y, T.PAVING); things.delete(at(x, y)); }
  };
  yard(32, 140, 7, 5);
  put(25, 135, 'brazier', { k: 'soft', home: CONVOY_NAME });
  put(39, 135, 'brazier', { k: 'soft', home: CONVOY_NAME });
  yard(34, 10, 8, 6);
  for (let x = 25; x <= 43; x++) set(x, 3, T.WALL);
  for (let y = 4; y <= 15; y++) { set(25, y, T.WALL); set(43, y, T.WALL); }
  for (const [x, y] of [[29, 15], [39, 15], [29, 6], [39, 6]] as const) put(x, y, 'brazier', { k: 'soft', home: CONVOY_NAME });
  // lanterns burning low at the roadside, to show the way
  for (let i = 9; i < road.length - 8; i += 11) {
    const p = road[i]!, q = road[i + 1]!, len = Math.hypot(q.x - p.x, q.y - p.y) || 1, side = (i / 11) % 2 < 1 ? 1 : -1;
    const x = Math.round(p.x - ((q.y - p.y) / len) * 4 * side), y = Math.round(p.y + ((q.x - p.x) / len) * 4 * side);
    set(x, y, T.ROCKY);
    put(x, y, 'cvy', { k: i % 33 === 9 ? 'gibbet' : 'lamp' });
  }
  return (planned = { tiles, things: [...things.values()], road: road.map((p) => ({ x: x0 + p.x, y: y0 + p.y })) });
}
