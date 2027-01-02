// The Bastion: a walled yard on its own island out on open sea, with one lane running down to its gate. Players are
// only ever put there by the defence (apps/server/src/bastion/). Laid on water without the random stream, so that
// nothing else in the world moves. One yard for now; more go side by side when several companies can play at once.

export const BASTION_NAME = 'The Bastion';
/* one yard; `stride` apart along the same water lie `yards` of them, so that several can be defended at once */
export const BASTION = { x0: 200, y0: 1862, w: 32, h: 34, stride: 48, yards: 8 } as const;
export const inBastion = (x: number, y: number) => y >= BASTION.y0 && y < BASTION.y0 + BASTION.h && x >= BASTION.x0 && x < BASTION.x0 + BASTION.stride * BASTION.yards && (x - BASTION.x0) % BASTION.stride < BASTION.w;

type At = { x: number; y: number };
export interface BastionThing extends At { t: string; k?: string; n?: number; face?: number }
export interface BastionPlan {
  tiles: Uint8Array;
  things: BastionThing[];
  /** The tiles of the north gate, where its barricade is built. */
  gate: At[];
  /** All three gates: north, west, east. */
  gates: At[][];
  /** Where things come out of the dark, lane by lane in the same order. */
  lanes: At[][];
  /** Ground for a tower, a brazier or a mercenary post. */
  pads: At[];
  /** Old wreckage that can be picked over between waves. */
  scavenge: At[];
  /** The Wyrdstone Core. */
  core: At;
  /** Where the defender stands as it begins, and gets up again. */
  start: At;
  /** Where things come out of the dark at the head of the lane. */
  spawns: At[];
}

const T = { GRASS: 0, WATER: 1, PATH: 2, FLOOR: 4, ROCKY: 6 } as const;
/* inside the plot: the yard's walls run from (6,14) to (26,30), the gate in the middle of the north one */
const YARD = { x0: 6 as number, y0: 14 as number, x1: 26 as number, y1: 30 as number };
const GATE_X = [15, 16, 17] as const;
const GATE_Y = [22, 23, 24] as const;

const planned: BastionPlan[] = [];
export function planBastion(yard = 0): BastionPlan {
  const done = planned[yard];
  if (done) return done;
  const { w, h, y0 } = BASTION, x0 = BASTION.x0 + yard * BASTION.stride;
  const tiles = new Uint8Array(w * h).fill(T.WATER);
  const things: BastionThing[] = [];
  const world = (x: number, y: number): At => ({ x: x0 + x, y: y0 + y });
  const put = (x: number, y: number, k: string, more: { n?: number; face?: number } = {}) => things.push({ ...world(x, y), t: 'bst', k, ...more });
  /* the yard and its skirt of rock */
  for (let y = YARD.y0 - 3; y <= YARD.y1 + 2; y++) for (let x = YARD.x0 - 3; x <= YARD.x1 + 3; x++) tiles[y * w + x] = T.ROCKY;
  for (let y = YARD.y0; y <= YARD.y1; y++) for (let x = YARD.x0; x <= YARD.x1; x++) {
    tiles[y * w + x] = T.FLOOR;
    const edge = x === YARD.x0 || x === YARD.x1 || y === YARD.y0 || y === YARD.y1;
    if (!edge || (y === YARD.y0 && (GATE_X as readonly number[]).includes(x))) continue;
    if ((x === YARD.x0 || x === YARD.x1) && (GATE_Y as readonly number[]).includes(y)) continue;
    const side = x === YARD.x0 || x === YARD.x1;
    put(x, y, y === YARD.y1 ? 'low' : 'wall', { face: side ? Math.PI / 2 : 0 });
  }
  /* the lane: five wide, with rock walls of its own so that nothing goes round */
  for (let y = 2; y < YARD.y0; y++) {
    for (let x = 13; x <= 19; x++) tiles[y * w + x] = y < YARD.y0 - 3 && (x === 13 || x === 19) ? T.ROCKY : T.PATH;
    if (y < YARD.y0 - 1) { put(13, y, 'rock', { n: (y * 7) % 3 }); put(19, y, 'rock', { n: (y * 5) % 3 }); }
  }
  for (let x = 14; x <= 18; x++) put(x, 2, 'rock', { n: x % 3 });
  /* nothing goes round the outside of the yard either: the skirt is shut off beside the lane */
  for (const x of [12, 20]) for (let y = YARD.y0 - 3; y < YARD.y0; y++) put(x, y, 'rock', { n: (x + y) % 3 });
  for (let x = 13; x <= 19; x++) if (x < 14 || x > 18) put(x, YARD.y0 - 1, 'rock', { n: 1 });
  /* a lane down each flank as well, that turns in at a gate of its own; the same rock shuts them off */
  for (const side of [0, 1]) {
    const at = (x: number) => (side ? 32 - x : x);
    for (let y = 5; y <= 24; y++) for (let x = 2; x <= 4; x++) tiles[y * w + at(x)] = T.PATH;
    for (const y of GATE_Y) tiles[y * w + at(5)] = T.PATH;
    for (let y = 4; y <= 25; y++) put(at(1), y, 'rock', { n: (y * 3) % 3 });
    for (let y = 4; y <= 21; y++) put(at(5), y, 'rock', { n: (y * 7) % 3 });
    for (let x = 2; x <= 4; x++) (put(at(x), 4, 'rock', { n: x % 3 }), put(at(x), 25, 'rock', { n: (x + 1) % 3 }));
    put(at(5), 25, 'rock', { n: 2 });
  }
  put(16, 24, 'core');
  for (const x of [12, 20]) for (const y of [16, 25]) put(x, y, 'brazier');
  /* what is left of older sieges, round the edges: the ground between the gate and the Core stays clear */
  [[11, 18], [21, 18], [11, 23], [21, 23], [13, 15], [19, 15], [8, 17], [24, 17], [8, 28], [24, 28], [12, 29], [20, 29]].forEach(([x, y], i) => put(x!, y!, 'wreck', { n: i % 4, face: (i * 2.3) % 6.28 }));
  return (planned[yard] = {
    tiles, things, gate: GATE_X.map((x) => world(x, YARD.y0)), core: world(16, 24), start: world(16, 20),
    gates: [GATE_X.map((x) => world(x, YARD.y0)), GATE_Y.map((y) => world(YARD.x0, y)), GATE_Y.map((y) => world(YARD.x1, y))],
    spawns: [16, 15, 17, 14, 18].flatMap((x) => [world(x, 3), world(x, 4)]),
    lanes: [[16, 15, 17, 14, 18].flatMap((x) => [world(x, 3), world(x, 4)]), [3, 2, 4].flatMap((x) => [world(x, 6), world(x, 7)]), [29, 30, 28].flatMap((x) => [world(x, 6), world(x, 7)])],
    pads: [world(13, 18), world(19, 18), world(10, 22), world(22, 22)],
    scavenge: [world(8, 17), world(24, 17), world(8, 28), world(24, 28)],
  });
}
