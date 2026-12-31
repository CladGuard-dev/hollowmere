// Opening Hollowmere out: the village is re-laid with room between its buildings, a square with a green
// beside it and lanes that bend. This runs after everything else in the generator and throws no dice, so
// nothing outside the village moves. Every tile it changes is noted in `beforeCourt` with what was there
// before, so creatures are still placed as if it had not happened.
//
// All figures are offsets from the village centre: east, then south.

import { HOLLOWMERE_ANNEXES } from './hollowmere.js';

/** [x0, y0, x1, y1, door x, door y], in the order the old houses were laid, so each keeps its roof. */
const BUILDINGS = [
  [-11, -13, -5, -8, -7, -8],   // bank
  [8, -13, 13, -6, 8, -9],      // shop
  [-13, 6, -7, 11, -10, 6],     // smithy
  [8, 5, 13, 11, 8, 7],         // elder
  [-22, -10, -14, -4, -17, -4], // inn
  [-10, 15, -5, 20, -5, 17],    // house, south
  [-22, 5, -17, 10, -19, 5],    // house, west
  [16, -7, 22, -2, 18, -2],     // house, east
];

/** Lanes as bending lines: [tile, half width, points]. Tile 10 is road, 2 a trodden path. */
const LANES = [
  [10, 1.1, [[1, -16], [1, -12], [3, -8], [2, -5], [0, -2]]],         // north road
  [10, 1.1, [[0, 2], [-2, 6], [-2, 11], [0, 15], [1, 18]]],           // south road
  [10, 0.8, [[-3, 1], [-8, 3], [-13, 2], [-18, 0], [-24, 0]]],        // west, to the water
  [2, 0.8, [[3, 0], [8, 0], [13, 1], [18, 0], [21, 1]]],              // east
  [2, 0.45, [[-7, -7], [-6, -5], [-4, -2]]],                          // to the bank
  [2, 0.45, [[7, -9], [5, -9], [3, -8]]],                             // to the shop
  [2, 0.45, [[-17, -3], [-16, -1], [-15, 1]]],                        // to the inn
  [2, 0.45, [[-10, 5], [-10, 3]]],                                    // to the smithy
  [2, 0.45, [[7, 7], [5, 5], [3, 2]]],                                // to the elder
  [2, 0.45, [[-4, 17], [-2, 16], [0, 15]]],                           // to the south house
  [2, 0.45, [[-19, 4], [-18, 2], [-17, 0]]],                          // to the west house
  [2, 0.45, [[18, -1], [17, 0], [15, 0]]],                           // to the east house
];

/** The square: overlapping ovals, so that it has no corners. [east, south, half width, half depth] */
const SQUARE = [[0, 0, 5.6, 4.4], [-3, 1.5, 4, 3], [2.5, -1.5, 4, 3]];

/** Where each thing now stands. Things are told apart by kind and taken in reading order (north first). */
const PLACES = {
  chest: [[-10, -12], [-9, -12]],
  'npc:banker': [[-8, -11]],
  'npc:trader': [[11, -10]],
  'npc:inn': [[-19, -8]],
  range: [[-21, -9], [-12, 7]],           // the inn's, then the smithy's
  bones: [[-17, -7]],
  furnace: [[-12, 10]],
  anvil: [[-10, 9]],
  'npc:smith': [[-8, 9]],
  'npc:elder': [[11, 8]],
  'npc:wren': [[4, -2]],
  altar: [[7, -3]],
  elderspire: [[-4, -4]],
  hearth: [[-1, -1]],
  well: [[2, 2]],
  signpost: [[4, -6]],
  loom: [[6, 3]],
  'transit:wagon': [[-10, -2]],
  patch: [[-4, 9], [-4, 11], [-6, 13], [-8, 13]],
  bench: [[5, 14]],
  crates: [[14, -12], [-16, 9]],
  barrels: [[-13, -5], [14, 10], [-21, 4]],
  /* villagers in the order of the old map: three in the open and three indoors */
  'npc:villager': [[6, -10], [19, -5], [-11, 0], [-7, 4], [-20, 8], [-8, 18]],
};

/** A few trees on the green and between the buildings. */
const TREES = [['ash', 7, 18], ['ash', 9, 14], ['ash', -14, -13], ['ash', 17, 6], ['ash', 20, 8], ['ash', -16, 14]];
const DEAD = [[11, 17], [-23, -13], [22, -12]];
const BRAZIERS = [[-6, -2], [5, 3], [-3, 5]];

export function replanHollowmere({ W, START, tiles, obj, reach, houses, beforeCourt, flood }) {
  const at = (i, j) => (START.y + j) * W + START.x + i;
  const tilesWere = tiles.slice(), objWere = obj.slice(), reachWere = reach.slice();

  /* lift everything that is to move */
  const key = (o) => (o.t === 'npc' || o.t === 'transit' ? o.t + ':' + o.k : o.t);
  const lifted = new Map(), loose = [];
  for (let j = -20; j <= 18; j++) for (let i = -24; i <= 24; i++) {
    const o = obj[at(i, j)];
    if (!o || (i >= 14 && j >= 12)) continue; // the Revel Hall keeps its own
    const k = key(o);
    if (PLACES[k]) { (lifted.get(k) || lifted.set(k, []).get(k)).push(o); obj[at(i, j)] = null; }
    else if (o.t === 'herb' || o.t === 'flax' || o.t === 'tree' || o.t === 'deadtree') loose.push([i, j, o]);
  }

  /* take up the old floors, walls and streets */
  for (let j = -15; j <= 18; j++) for (let i = -24; i <= 24; i++) {
    if (i >= 14 && j >= 12) continue;
    if (j > 12 && (i < -3 || i > 4)) continue;
    if ([2, 4, 5, 10, 11].includes(tiles[at(i, j)])) tiles[at(i, j)] = 0;
  }

  /* lanes, then the square over them */
  for (const [tile, half, points] of LANES) {
    for (let p = 1; p < points.length; p++) {
      const [ax, ay] = points[p - 1], [bx, by] = points[p];
      const steps = Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 4) || 1;
      for (let s = 0; s <= steps; s++) {
        const x = ax + (bx - ax) * s / steps, y = ay + (by - ay) * s / steps;
        for (let j = Math.floor(y - half); j <= Math.ceil(y + half); j++) for (let i = Math.floor(x - half); i <= Math.ceil(x + half); i++) {
          /* a narrow path is stepped so that it never joins only at a corner */
          const near = half < 0.5 ? Math.abs(i - x) <= 0.55 && Math.abs(j - y) <= 0.55 : (i - x) * (i - x) + (j - y) * (j - y) <= half * half;
          if (near && tiles[at(i, j)] !== 10) tiles[at(i, j)] = tile;
        }
      }
    }
  }
  for (let j = -7; j <= 7; j++) for (let i = -9; i <= 9; i++) {
    /* how far in from the rim: under 1 is inside one of the ovals */
    const d = Math.min(...SQUARE.map(([cx, cy, rx, ry]) => (i - cx) * (i - cx) / (rx * rx) + (j - cy) * (j - cy) / (ry * ry)));
    if (d > 1.15) continue;
    /* worn flags in the middle, cobbles round them, and bare earth where the rim has given way */
    const q = ((i * 31 + j * 17 + i * j * 7) % 11 + 11) % 11;
    if (d <= 0.45 && q > 2) tiles[at(i, j)] = 11;
    else if (d <= 1) tiles[at(i, j)] = q === 4 && d > 0.55 ? 8 : 10;
    else if (q < 4 && tiles[at(i, j)] === 0) tiles[at(i, j)] = 8;
  }

  /* the buildings */
  BUILDINGS.forEach(([x0, y0, x1, y1, dx, dy], n) => {
    const kind = houses[n][5];
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      tiles[at(i, j)] = kind !== 'smithy' && (i === x0 || i === x1 || j === y0 || j === y1) ? 5 : 4;
      obj[at(i, j)] = null;
    }
    tiles[at(dx, dy)] = 4;
    houses[n] = [START.x + x0, START.y + y0, START.x + x1, START.y + y1, houses[n][4], kind];
  });

  /* the sheds and wings against them: solid ground, drawn by the client */
  for (const [x0, y0, x1, y1] of HOLLOWMERE_ANNEXES) for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
    tiles[at(i, j)] = 5;
    obj[at(i, j)] = null;
  }

  /* set things down again */
  const put = (i, j, o) => {
    if (obj[at(i, j)]) throw new Error('Hollowmere: two things at ' + i + ',' + j);
    obj[at(i, j)] = o;
  };
  for (const k in PLACES) {
    const have = lifted.get(k) || [];
    if (have.length > PLACES[k].length) throw new Error('Hollowmere: no place for every ' + k);
    have.forEach((o, n) => {
      const [i, j] = PLACES[k][n];
      /* people face the middle of the square */
      put(i, j, o.t === 'npc' || o.t === 'transit' ? { ...o, face: Math.atan2(-i, -j) } : o);
    });
  }
  /* what grew where a house or lane now is moves to the nearest free grass, or for trees, is felled */
  const free = (i, j) => tiles[at(i, j)] === 0 && !obj[at(i, j)];
  for (const [i, j, o] of loose) {
    if (tiles[at(i, j)] === 0 && obj[at(i, j)] === o) continue;
    obj[at(i, j)] = obj[at(i, j)] === o ? null : obj[at(i, j)];
    if (o.t !== 'herb' && o.t !== 'flax') continue;
    let done = false;
    for (let r = 1; r < 20 && !done; r++) for (let b = -r; b <= r && !done; b++) for (let a = -r; a <= r && !done; a++) {
      if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
      let room = true;
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) if (!free(i + a + x, j + b + y)) room = false;
      if (room) { put(i + a, j + b, o); done = true; }
    }
  }
  for (const [k, i, j] of TREES) if (free(i, j)) put(i, j, { t: 'tree', k });
  for (const [i, j] of DEAD) if (free(i, j)) put(i, j, { t: 'deadtree' });
  /* fire baskets where the lanes leave the square */
  for (const [i, j] of BRAZIERS) if (!obj[at(i, j)]) put(i, j, { t: 'brazier', home: START.name });

  const now = flood();
  const noted = new Set(beforeCourt.map((b) => b[0]));
  for (let i = 0; i < tiles.length; i++)
    if (!noted.has(i) && (tiles[i] !== tilesWere[i] || obj[i] !== objWere[i] || now[i] !== reachWere[i])) beforeCourt.push([i, tilesWere[i], objWere[i] || null, reachWere[i]]);
  return now;
}
