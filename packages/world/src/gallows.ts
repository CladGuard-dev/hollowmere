// Gallows Run: a timed mount race over a moor in the south-western sea that nothing walks to. This file holds
// the ground itself, the course, and the rules of the gallop. The rules are plain arithmetic in fixed steps, so
// the server (which decides every time) and the rider's own screen (which only guesses ahead) get the same
// answer from the same steering. Like the Crucible the moor is laid without the random stream, so nothing
// elsewhere moves.

export const GALLOWS_NAME = 'Gallows Run';
export const GALLOWS = { x0: 8, y0: 1496, w: 128, h: 160 } as const;
export const inGallows = (x: number, y: number) => x >= GALLOWS.x0 && x < GALLOWS.x0 + GALLOWS.w && y >= GALLOWS.y0 && y < GALLOWS.y0 + GALLOWS.h;
/** Bump when the course or the rules change: old times and ghosts no longer count. */
export const COURSE_VERSION = 1;

/* ----- the rules ----- */

export const STEP_MS = 50;
const DT = STEP_MS / 1000;
export const GALLOP = 8;
const BOG = 0.45, HEATHER = 0.65, TRIP = 0.35, LEAP = 1.14;
const STEER = 4.2, AIR_STEER = 0.35;
const AIR = 12, LAND = 3, TRIP_STEPS = 22, BOOST_STEPS = 22;
/** A full turn of the reins either way. */
export const REINS = 4;
/** Rough ground allowed beyond the track's edge. */
const VERGE = 1.4;

/* ----- the course ----- */

type Pt = readonly [number, number];
const MAIN_PTS: Pt[] = [
  [64, 144], [38, 143], [20, 130], [20, 110], [36, 98], [31, 81], [17, 66], [18, 42], [34, 23], [56, 18], [73, 31], [78, 51], [91, 53],
  [96, 32], [109, 18], [118, 34], [115, 60], [104, 78], [85, 82], [68, 94], [72, 112], [94, 114], [112, 126], [104, 144], [84, 147],
];
/** Short ways: from one of the main points to another, over `via`. */
const CUTS: { name: string; from: number; to: number; via: Pt[] }[] = [
  { name: "The Crows' Gap", from: 9, to: 14, via: [[73, 13], [92, 11]] },
  { name: 'The Drowned Lane', from: 18, to: 21, via: [[89, 98]] },
];
export const MAIN_HALF = 3.2;
export const CUT_HALF = 1.8;
/** How far to the side a short way starts and ends, and how far over a rider must be to take it. */
const FORK = 1.8, TAKE = 1.0;
const SPACE = 0.5;

export interface Path {
  /** Samples every half tile (in map squares from the moor's own corner). */
  x: Float64Array; y: Float64Array; tx: Float64Array; ty: Float64Array; k: Float64Array;
  length: number; half: number;
  /** Distance along the path at each of its control points. */
  marks: number[];
}

const spline = (p0: number, p1: number, p2: number, p3: number, t: number) =>
  0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);

function path(pts: Pt[], closed: boolean, half: number): Path {
  const at = (i: number) => (closed ? pts[(i + pts.length) % pts.length]! : pts[Math.max(0, Math.min(pts.length - 1, i))]!);
  const segs = closed ? pts.length : pts.length - 1;
  const fine: [number, number, number][] = [[pts[0]![0], pts[0]![1], 0]];
  const marks = [0];
  let run = 0;
  for (let i = 0; i < segs; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let j = 1; j <= 40; j++) {
      const x = spline(a[0], b[0], c[0], d[0], j / 40), y = spline(a[1], b[1], c[1], d[1], j / 40), last = fine[fine.length - 1]!;
      run += Math.sqrt((x - last[0]) ** 2 + (y - last[1]) ** 2);
      fine.push([x, y, run]);
    }
    marks.push(run);
  }
  const n = Math.floor(run / SPACE) + 2;
  const x = new Float64Array(n), y = new Float64Array(n), tx = new Float64Array(n), ty = new Float64Array(n), k = new Float64Array(n);
  let f = 0;
  for (let i = 0; i < n; i++) {
    const s = Math.min(run, i * SPACE);
    while (f < fine.length - 2 && fine[f + 1]![2] < s) f++;
    const p = fine[f]!, q = fine[f + 1]!, t = q[2] > p[2] ? (s - p[2]) / (q[2] - p[2]) : 0;
    x[i] = p[0] + (q[0] - p[0]) * t;
    y[i] = p[1] + (q[1] - p[1]) * t;
  }
  for (let i = 0; i < n; i++) {
    const a = closed && i === 0 ? n - 3 : Math.max(0, i - 1), b = closed && i >= n - 2 ? 2 : Math.min(n - 1, i + 1);
    const dx = x[b]! - x[a]!, dy = y[b]! - y[a]!, l = Math.sqrt(dx * dx + dy * dy) || 1;
    tx[i] = dx / l;
    ty[i] = dy / l;
  }
  // how hard the way turns here, to the right being more than nothing
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 4), b = Math.min(n - 1, i + 4);
    k[i] = (tx[a]! * ty[b]! - ty[a]! * tx[b]!) / Math.max(SPACE, (b - a) * SPACE);
  }
  return { x, y, tx, ty, k, length: run, half, marks };
}

export const MAIN = path(MAIN_PTS, true, MAIN_HALF);

/** A point on a path, `u` to the right of its middle. */
export function pointOn(p: Path, s: number, u = 0): { x: number; y: number; tx: number; ty: number; k: number } {
  const f = Math.max(0, Math.min(p.x.length - 1.001, s / SPACE)), i = Math.floor(f), t = f - i, j = Math.min(p.x.length - 1, i + 1);
  const mix = (a: Float64Array) => a[i]! + (a[j]! - a[i]!) * t;
  const tx = mix(p.tx), ty = mix(p.ty);
  return { x: mix(p.x) - ty * u, y: mix(p.y) + tx * u, tx, ty, k: mix(p.k) };
}

export interface Cut { name: string; path: Path; a: number; b: number; side: -1 | 1 }
export const SHORTCUTS: Cut[] = CUTS.map((c) => {
  const a = MAIN.marks[c.from]!, b = MAIN.marks[c.to]!, at = pointOn(MAIN, a);
  const v = c.via[0]!;
  const side: -1 | 1 = at.tx * (v[1] - at.y) - at.ty * (v[0] - at.x) > 0 ? 1 : -1;
  const s = pointOn(MAIN, a, side * FORK), e = pointOn(MAIN, b, side * FORK);
  return { name: c.name, a, b, side, path: path([[s.x, s.y], ...c.via, [e.x, e.y]], false, CUT_HALF) };
});
export const wayOf = (br: number): Path => (br < 0 ? MAIN : SHORTCUTS[br]!.path);

/* ----- what stands in the way ----- */

/** A hurdle to be jumped (from `u0` to `u1` across), a standing stone to be steered round, or a stretch of bog. */
export interface Fence { br: number; s: number; u0: number; u1: number }
export interface Stone { br: number; s: number; u: number }
export interface Bog { br: number; s0: number; s1: number; u0: number; u1: number }

const between = (i: number, f: number) => MAIN.marks[i]! + (MAIN.marks[i + 1]! - MAIN.marks[i]!) * f;
const along = (br: number, f: number) => SHORTCUTS[br]!.path.length * f;
const ALL = 6;

export const FENCES: Fence[] = [
  ...([[1, 0.5, -ALL, 0.8], [3, 0.5, -ALL, ALL], [6, 0.4, -ALL, ALL], [11, 0.6, -0.8, ALL], [15, 0.5, -ALL, ALL], [17, 0.5, -ALL, 0.6], [22, 0.6, -ALL, ALL], [24, 0.3, -ALL, ALL]] as const)
    .map(([i, f, u0, u1]) => ({ br: -1, s: between(i, f), u0, u1 })),
  ...([[0, 0.24], [0, 0.56], [0, 0.82], [1, 0.3], [1, 0.74]] as const).map(([br, f]) => ({ br, s: along(br, f), u0: -ALL, u1: ALL })),
];
export const STONES: Stone[] = ([[2, 0.5, -1], [5, 0.5, 1.2], [7, 0.3, -1.3], [7, 0.75, 1.4], [13, 0.5, 0], [16, 0.5, 0], [20, 0.5, -1], [23, 0.5, 1]] as const)
  .map(([i, f, u]) => ({ br: -1, s: between(i, f), u }));
export const BOGS: Bog[] = [
  // the long wet hollows, on one side or the other
  { br: -1, s0: between(4, 0.2), s1: between(4, 0.2) + 7, u0: -ALL, u1: 0.2 },
  { br: -1, s0: between(8, 0.3), s1: between(8, 0.3) + 8, u0: -0.2, u1: ALL },
  { br: -1, s0: between(19, 0.3), s1: between(19, 0.3) + 8, u0: -ALL, u1: 0.4 },
  // ditches right across, short enough to leap
  { br: -1, s0: between(12, 0.45), s1: between(12, 0.45) + 3, u0: -ALL, u1: ALL },
  { br: -1, s0: between(21, 0.4), s1: between(21, 0.4) + 3, u0: -ALL, u1: ALL },
  { br: 0, s0: along(0, 0.38), s1: along(0, 0.38) + 3, u0: -ALL, u1: ALL },
  { br: 1, s0: along(1, 0.48), s1: along(1, 0.48) + 3.5, u0: -ALL, u1: ALL },
];

/* ----- the gallop ----- */

export interface Ride {
  /** Steps taken. */
  n: number;
  br: number; s: number; u: number; v: number;
  /** Steps left in the air, before another leap, stumbling, and carried on by a clean leap. */
  air: number; rest: number; trip: number; boost: number;
  leaps: number; falls: number;
  /** The time in milliseconds once over the line, else 0. */
  ms: number;
}
export const newRide = (): Ride => ({ n: 0, br: -1, s: 0, u: 0, v: 0, air: 0, rest: 0, trip: 0, boost: 0, leaps: 0, falls: 0, ms: 0 });

export function inBog(br: number, s: number, u: number): boolean {
  return BOGS.some((b) => b.br === br && s >= b.s0 && s <= b.s1 && u >= b.u0 && u <= b.u1);
}

/** One twentieth of a second: the reins held at `reins` (-4 to 4), and `jump` if a leap is asked for. */
export function ride(r: Ride, reins: number, jump: boolean): Ride {
  if (r.ms) return r;
  r.n++;
  const way = wayOf(r.br);
  if (jump && !r.air && !r.rest && !r.trip) r.air = AIR;
  r.u += (Math.max(-REINS, Math.min(REINS, reins)) / REINS) * STEER * (r.air ? AIR_STEER : 1) * DT;
  // on a short way there are walls close in; on the open track, rough heather
  const edge = way.half + (r.br < 0 ? VERGE : 0.2);
  r.u = Math.max(-edge, Math.min(edge, r.u));
  const want = r.trip ? GALLOP * TRIP : !r.air && inBog(r.br, r.s, r.u) ? GALLOP * BOG : Math.abs(r.u) > way.half ? GALLOP * HEATHER : r.boost ? GALLOP * LEAP : GALLOP;
  r.v = r.v > want ? Math.max(want, r.v - 26 * DT) : Math.min(want, r.v + 6.5 * DT);
  // the inside of a bend is the shorter way round
  const bend = Math.max(0.72, Math.min(1.3, 1 - r.u * pointOn(way, r.s).k));
  const from = r.s, gain = (r.v * DT) / bend;
  r.s += gain;
  if (r.air) {
    if (!--r.air) r.rest = LAND;
  } else if (r.rest) r.rest--;
  if (r.trip) r.trip--;
  if (r.boost) r.boost--;
  const fall = () => { r.trip = TRIP_STEPS; r.boost = 0; r.air = 0; r.v = Math.min(r.v, GALLOP * TRIP); r.falls++; };
  for (const f of FENCES) if (f.br === r.br && from < f.s && r.s >= f.s && r.u >= f.u0 && r.u <= f.u1) {
    if (r.air) (r.boost = BOOST_STEPS), r.leaps++;
    else fall();
  }
  for (const o of STONES) if (o.br === r.br && from < o.s && r.s >= o.s && Math.abs(r.u - o.u) < 0.85) fall();
  if (r.br < 0) {
    for (let i = 0; i < SHORTCUTS.length; i++) {
      const c = SHORTCUTS[i]!;
      if (from < c.a && r.s >= c.a && r.u * c.side > TAKE) {
        r.br = i;
        r.s -= c.a;
        r.u = Math.max(-CUT_HALF, Math.min(CUT_HALF, r.u - c.side * FORK));
        break;
      }
    }
    if (r.br < 0 && r.s >= MAIN.length) {
      r.ms = Math.round((r.n - 1) * STEP_MS + (STEP_MS * (MAIN.length - from)) / gain);
      r.s = MAIN.length;
    }
  } else if (r.s >= way.length) {
    const c = SHORTCUTS[r.br]!;
    r.s = c.b + (r.s - way.length);
    r.u += c.side * FORK;
    r.br = -1;
  }
  return r;
}

/** Where a rider is on the map, and which way they face. */
export function placeOf(r: Pick<Ride, 'br' | 's' | 'u'>): { x: number; y: number; tx: number; ty: number } {
  const p = pointOn(wayOf(r.br), r.s, r.u);
  return { x: GALLOWS.x0 + p.x, y: GALLOWS.y0 + p.y, tx: p.tx, ty: p.ty };
}
/** How far round the course, from 0 to 1, counting a short way as the ground it cuts off. */
export function progressOf(r: Pick<Ride, 'br' | 's'>): number {
  const c = r.br < 0 ? null : SHORTCUTS[r.br]!;
  return Math.min(1, (c ? c.a + (r.s / c.path.length) * (c.b - c.a) : r.s) / MAIN.length);
}

/** A change of reins at a step: [step, reins, 1 if a leap was asked for]. */
export type Rein = [number, number, 0 | 1];

/** Plays back a whole ride from its reins, up to step `to`. */
export function replay(reins: Rein[], to: number, r: Ride = newRide()): Ride {
  let held = 0, i = 0;
  while (i < reins.length && reins[i]![0] <= r.n) held = reins[i++]![1];
  while (r.n < to && !r.ms) {
    let jump = false;
    while (i < reins.length && reins[i]![0] <= r.n + 1) {
      held = reins[i]![1];
      jump ||= reins[i++]![2] === 1;
    }
    ride(r, held, jump);
  }
  return r;
}

/* ----- the ground ----- */

const hash = (x: number, y: number, s: number) => {
  let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const noise = (x: number, y: number, s: number) => {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (hash(i, j, s) * (1 - u) + hash(i + 1, j, s) * u) * (1 - v) + (hash(i, j + 1, s) * (1 - u) + hash(i + 1, j + 1, s) * u) * v;
};
const T = { GRASS: 0, WATER: 1, PATH: 2, ROCKY: 6, MUD: 8, BOULDER: 9 } as const;

export interface GallowsPlan { tiles: Uint8Array; things: { x: number; y: number; t: string; k?: string }[] }

let planned: GallowsPlan | null = null;
export function planGallows(): GallowsPlan {
  if (planned) return planned;
  const { w, h, x0, y0 } = GALLOWS;
  const tiles = new Uint8Array(w * h).fill(T.WATER);
  const at = (x: number, y: number) => y * w + x;
  // how near each square is to any way of the course
  const near = new Float32Array(w * h).fill(99);
  const paint = (p: Path) => {
    for (let s = 0; s <= p.length; s += SPACE) {
      const c = pointOn(p, s), R = Math.ceil(p.half + 3);
      for (let y = Math.floor(c.y) - R; y <= c.y + R; y++) for (let x = Math.floor(c.x) - R; x <= c.x + R; x++) {
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        near[at(x, y)] = Math.min(near[at(x, y)]!, Math.hypot(x + 0.5 - c.x, y + 0.5 - c.y) - p.half);
      }
    }
  };
  paint(MAIN);
  for (const c of SHORTCUTS) paint(c.path);
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const shore = Math.min(x, y, w - 1 - x, h - 1 - y) + (noise(x / 11, y / 11, 91) - 0.5) * 12;
    const d = near[at(x, y)]!, n = noise(x / 8, y / 8, 92);
    if (shore < 5 && d > 2) continue;
    tiles[at(x, y)] = d <= 0 ? T.PATH : n < 0.36 ? T.MUD : n > 0.68 ? T.ROCKY : T.GRASS;
  }
  // the wet ground the bogs stand on
  for (const b of BOGS) {
    const p = wayOf(b.br), lim = p.half + 0.4;
    for (let s = b.s0; s <= b.s1; s += 0.4) for (let u = Math.max(-lim, b.u0); u <= Math.min(lim, b.u1); u += 0.4) {
      const c = pointOn(p, s, u), x = Math.floor(c.x), y = Math.floor(c.y);
      if (x >= 0 && y >= 0 && x < w && y < h) tiles[at(x, y)] = T.MUD;
    }
  }
  const things: GallowsPlan['things'] = [];
  for (let y = 4; y < h - 4; y++) for (let x = 4; x < w - 4; x++) {
    const d = near[at(x, y)]!, r = hash(x, y, 93);
    if (tiles[at(x, y)] === T.WATER || d < 2.2) continue;
    if (r < 0.03) things.push({ x: x0 + x, y: y0 + y, t: 'deadtree', k: 'dead' });
    else if (r > 0.985) tiles[at(x, y)] = T.BOULDER;
  }
  return (planned = { tiles, things });
}
