// The Ashen Crucible: an island in the western sea that nothing walks or rows to. Players are only ever put on
// it by the arena (apps/server/src/crucible/) and taken off it again. The staging camp by Mossbank is laid by
// generate.js. Like Palehythe this is laid on open water without the random stream, so nothing else moves.

export const CRUCIBLE_NAME = 'The Ashen Crucible';
export const CRUCIBLE = { x0: 8, y0: 644, w: 144, h: 144 } as const;
const MID = 72;
export const CRUCIBLE_CENTRE = { x: CRUCIBLE.x0 + MID, y: CRUCIBLE.y0 + MID } as const;
export const inCrucible = (x: number, y: number) => x >= CRUCIBLE.x0 && x < CRUCIBLE.x0 + CRUCIBLE.w && y >= CRUCIBLE.y0 && y < CRUCIBLE.y0 + CRUCIBLE.h;

export type CrucibleContainer = 'crate' | 'crypt' | 'shrine';
export interface CrucibleThing { x: number; y: number; t: string; k?: string; face?: number; name?: string; home?: string }

const hash = (x: number, y: number, s: number) => {
  let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const noise = (x: number, y: number, s: number) => {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (hash(i, j, s) * (1 - u) + hash(i + 1, j, s) * u) * (1 - v) + (hash(i, j + 1, s) * (1 - u) + hash(i + 1, j + 1, s) * u) * v;
};
const T = { GRASS: 0, WATER: 1, FLOOR: 4, WALL: 5, ROCKY: 6, MUD: 8, BOULDER: 9, ROAD: 10, PAVING: 11, CITY_WALL: 12 } as const;

export interface CruciblePlan {
  tiles: Uint8Array;
  things: CrucibleThing[];
  containers: { x: number; y: number; k: CrucibleContainer }[];
  /** Where the skiff puts people ashore, spread round the island. */
  drops: { x: number; y: number }[];
}

let planned: CruciblePlan | null = null;
export function planCrucible(): CruciblePlan {
  if (planned) return planned;
  const { w, h, x0, y0 } = CRUCIBLE;
  const tiles = new Uint8Array(w * h).fill(T.WATER);
  const things = new Map<number, CrucibleThing>();
  const at = (x: number, y: number) => y * w + x;
  const get = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? T.WATER : tiles[at(x, y)]!);
  const set = (x: number, y: number, t: number) => { if (x >= 0 && y >= 0 && x < w && y < h) tiles[at(x, y)] = t; };
  const fill = (ax: number, ay: number, bx: number, by: number, t: number) => { for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) { set(x, y, t); things.delete(at(x, y)); } };
  const put = (x: number, y: number, t: string, more: Omit<CrucibleThing, 'x' | 'y' | 't'> = {}) => { things.set(at(x, y), { x: x0 + x, y: y0 + y, t, ...more }); };
  const dry = (t: number) => t === T.GRASS || t === T.ROCKY || t === T.MUD || t === T.ROAD || t === T.PAVING || t === T.FLOOR;

  for (let y = 4; y < h - 4; y++) for (let x = 4; x < w - 4; x++) {
    const d = Math.hypot(x - MID, y - MID) / 64 + (noise(x / 15, y / 15, 71) - 0.5) * 0.24 + (noise(x / 5, y / 5, 72) - 0.5) * 0.06;
    if (d >= 1) continue;
    const n = noise(x / 9, y / 9, 73);
    set(x, y, d > 0.93 ? T.ROCKY : n < 0.38 ? T.MUD : n > 0.66 ? T.ROCKY : T.GRASS);
  }

  // four fogged marsh roads in to the sanctum, and a ring road joining them
  for (let i = 8; i < w - 8; i++) for (const o of [0, 1]) {
    if (dry(get(i, MID + o))) set(i, MID + o, T.ROAD);
    if (dry(get(MID + o, i))) set(MID + o, i, T.ROAD);
  }
  for (let a = 0; a < 720; a++) {
    const r = (a / 720) * Math.PI * 2, x = Math.round(MID + Math.cos(r) * 36), y = Math.round(MID + Math.sin(r) * 36);
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1]] as const) if (dry(get(x + dx, y + dy))) set(x + dx, y + dy, T.ROAD);
  }
  // marsh beside the roads
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (get(x, y) === T.GRASS && noise(x / 6, y / 6, 74) > 0.58 && (Math.abs(x - MID) < 8 || Math.abs(y - MID) < 8)) set(x, y, T.MUD);

  // dead trees and boulders for cover
  for (let y = 6; y < h - 6; y++) for (let x = 6; x < w - 6; x++) {
    const t = get(x, y);
    if (t !== T.GRASS && t !== T.MUD && t !== T.ROCKY) continue;
    const r = hash(x, y, 75);
    if (r < 0.028) put(x, y, 'deadtree', { k: 'dead' });
    else if (r > 0.992) set(x, y, T.BOULDER);
  }

  // the central sanctum: a walled court with a gate in each side
  fill(MID - 12, MID - 12, MID + 13, MID + 13, T.CITY_WALL);
  fill(MID - 11, MID - 11, MID + 12, MID + 12, T.PAVING);
  for (const [ax, ay, bx, by] of [[MID - 1, MID - 12, MID + 2, MID - 12], [MID - 1, MID + 13, MID + 2, MID + 13], [MID - 12, MID - 1, MID - 12, MID + 2], [MID + 13, MID - 1, MID + 13, MID + 2]] as const) fill(ax, ay, bx, by, T.PAVING);
  for (const [x, y] of [[-6, -6], [7, -6], [-6, 7], [7, 7]] as const) fill(MID + x, MID + y, MID + x, MID + y, T.WALL);
  put(MID, MID, 'standingstone');
  for (const [x, y] of [[-9, -9], [10, -9], [-9, 10], [10, 10]] as const) put(MID + x, MID + y, 'brazier', { k: 'soft', home: CRUCIBLE_NAME });

  const containers: CruciblePlan['containers'] = [];
  const chest = (x: number, y: number, k: CrucibleContainer) => {
    if (!dry(get(x, y))) set(x, y, T.ROCKY);
    put(x, y, 'cru', { k });
    containers.push({ x: x0 + x, y: y0 + y, k });
  };
  chest(MID + 3, MID, 'shrine');
  chest(MID - 3, MID + 1, 'shrine');
  for (const [x, y] of [[-8, 0], [9, 1], [0, -8], [1, 9]] as const) chest(MID + x, MID + y, 'crypt');

  // three ruined keeps: broken walls round a floor, with crypt chests inside
  const keep = (cx: number, cy: number, seed: number) => {
    fill(cx - 9, cy - 8, cx + 9, cy + 8, T.ROCKY);
    fill(cx - 7, cy - 6, cx + 7, cy + 6, T.FLOOR);
    for (let y = cy - 6; y <= cy + 6; y++) for (let x = cx - 7; x <= cx + 7; x++) {
      const edge = Math.abs(x - cx) === 7 || Math.abs(y - cy) === 6;
      const doorway = (Math.abs(x - cx) <= 1 && Math.abs(y - cy) === 6) || (Math.abs(y - cy) <= 1 && Math.abs(x - cx) === 7);
      if (edge && !doorway && hash(x, y, seed) > 0.16) set(x, y, T.WALL);
    }
    fill(cx - 2, cy - 1, cx - 2, cy + 1, T.WALL);
    chest(cx, cy, 'crypt');
    chest(cx + 4, cy - 3, 'crypt');
    chest(cx - 5, cy + 3, 'crate');
    chest(cx + 5, cy + 4, 'crate');
  };
  keep(MID - 30, MID - 28, 81);
  keep(MID + 32, MID - 24, 82);
  keep(MID - 26, MID + 30, 83);

  // four watchtowers: a square of wall with a way in, a crate at its foot
  for (const [x, y] of [[MID + 28, MID + 28], [MID - 46, MID + 6], [MID + 46, MID + 10], [MID + 6, MID - 46]] as const) {
    fill(x - 3, y - 3, x + 3, y + 3, T.ROCKY);
    fill(x - 2, y - 2, x + 2, y + 2, T.WALL);
    fill(x - 1, y - 1, x + 1, y + 1, T.FLOOR);
    fill(x, y + 2, x, y + 2, T.FLOOR);
    chest(x, y - 1, 'crate');
    chest(x + 3, y + 3, 'crate');
  }

  // supply shrines out on the ring road, and crates scattered over the rest
  for (const [x, y] of [[26, -26], [-26, -25], [25, 26], [-25, 27]] as const) chest(MID + Math.round(x), MID + Math.round(y), 'shrine');
  let n = 0;
  for (let gy = 10; gy < h - 10; gy += 11) for (let gx = 10; gx < w - 10; gx += 11) {
    const x = gx + Math.floor(hash(gx, gy, 91) * 7) - 3, y = gy + Math.floor(hash(gx, gy, 92) * 7) - 3;
    if (!dry(get(x, y)) || get(x, y) === T.ROAD || things.has(at(x, y)) || Math.hypot(x - MID, y - MID) < 16 || Math.hypot(x - MID, y - MID) > 56 || n >= 60) continue;
    chest(x, y, hash(x, y, 93) > 0.85 ? 'crypt' : 'crate');
    n++;
  }
  // clear a step round every container so it can always be reached
  for (const c of containers) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = c.x - x0 + dx, y = c.y - y0 + dy;
    if ((dx || dy) && things.get(at(x, y))?.t === 'deadtree') things.delete(at(x, y));
    if ((dx || dy) && get(x, y) === T.BOULDER) set(x, y, T.ROCKY);
  }

  // shore drops: forty-eight places round the island, walked in from the sea to the first open ground
  const drops: { x: number; y: number }[] = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    for (let r = 66; r > 20; r--) {
      const x = Math.round(MID + Math.cos(a) * r), y = Math.round(MID + Math.sin(a) * r);
      let open = true;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!dry(get(x + dx, y + dy)) || things.has(at(x + dx, y + dy))) open = false;
      if (open && r <= 58) { drops.push({ x: x0 + x, y: y0 + y }); break; }
    }
  }
  return (planned = { tiles, things: [...things.values()], containers, drops });
}
