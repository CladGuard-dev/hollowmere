// The Drowned Vault's halls: four tombs side by side on open sea, so that four parties can be down at once and
// never meet. Only the walls and the floor are fixed. Which doorways have fallen in, what lies where and how high
// the water stands are chosen afresh for every descent (apps/server/src/vault/).
// Like the Crucible this is laid on open water without the random stream, so nothing else moves.

export const DROWNED_NAME = 'The Drowned Vault';
/** Halls across and deep, the floor along one side of a hall, and tombs side by side. */
export const DROWNED_COLS = 3, DROWNED_ROWS = 5, DROWNED_HALL = 7, DROWNED_TOMBS = 4;
const PITCH = DROWNED_HALL + 1, GAP = 24;
// (the gap is the view distance, so that one party never sees another)
export const DROWNED_W = DROWNED_COLS * PITCH + 1, DROWNED_H = DROWNED_ROWS * PITCH + 1;
export const DROWNED = { x0: 8, y0: 820, w: DROWNED_TOMBS * (DROWNED_W + GAP) - GAP, h: DROWNED_H } as const;

export const inDrowned = (x: number, y: number) => x >= DROWNED.x0 && x < DROWNED.x0 + DROWNED.w && y >= DROWNED.y0 && y < DROWNED.y0 + DROWNED.h;
export const tombX = (tomb: number) => DROWNED.x0 + tomb * (DROWNED_W + GAP);
/** The north-west floor tile of a hall. Row 0 holds the stair and is the southernmost. */
export const hallAt = (tomb: number, col: number, row: number) => ({ x: tombX(tomb) + 1 + col * PITCH, y: DROWNED.y0 + 1 + (DROWNED_ROWS - 1 - row) * PITCH });
/** How far in a tile is: the row of the hall it stands in (a doorway counts with the hall to its south). */
export const rowOf = (y: number) => Math.max(0, Math.min(DROWNED_ROWS - 1, DROWNED_ROWS - 1 - Math.floor((y - DROWNED.y0 - 1) / PITCH)));
/** Where the way up stands, and where a party lands beside it. */
export const stairAt = (tomb: number) => {
  const h = hallAt(tomb, 1, 0);
  return { x: h.x + 3, y: h.y + DROWNED_HALL - 1 };
};

export interface Doorway {
  /** The two halls it joins, as row * DROWNED_COLS + col. */
  a: number; b: number;
  tiles: { x: number; y: number }[];
}
export function doorways(tomb: number): Doorway[] {
  const out: Doorway[] = [];
  for (let row = 0; row < DROWNED_ROWS; row++) for (let col = 0; col < DROWNED_COLS; col++) {
    const h = hallAt(tomb, col, row), a = row * DROWNED_COLS + col;
    if (col + 1 < DROWNED_COLS) out.push({ a, b: a + 1, tiles: [2, 3, 4].map((i) => ({ x: h.x + DROWNED_HALL, y: h.y + i })) });
    if (row + 1 < DROWNED_ROWS) out.push({ a, b: a + DROWNED_COLS, tiles: [2, 3, 4].map((i) => ({ x: h.x + i, y: h.y - 1 })) });
  }
  return out;
}

const WALL = 5, PAVING = 11;
export interface DrownedPlan { tiles: Uint8Array; inside: (x: number, y: number) => boolean }
/** The tiles of the whole strip, with every doorway standing open. Water (1) between the tombs. */
export function planDrowned(): DrownedPlan {
  const { x0, y0, w, h } = DROWNED;
  const tiles = new Uint8Array(w * h).fill(1);
  const set = (x: number, y: number, t: number) => (tiles[(y - y0) * w + (x - x0)] = t);
  for (let tomb = 0; tomb < DROWNED_TOMBS; tomb++) {
    for (let y = y0; y < y0 + DROWNED_H; y++) for (let x = tombX(tomb); x < tombX(tomb) + DROWNED_W; x++) set(x, y, WALL);
    for (let row = 0; row < DROWNED_ROWS; row++) for (let col = 0; col < DROWNED_COLS; col++) {
      const at = hallAt(tomb, col, row);
      for (let j = 0; j < DROWNED_HALL; j++) for (let i = 0; i < DROWNED_HALL; i++) set(at.x + i, at.y + j, PAVING);
    }
    for (const d of doorways(tomb)) for (const t of d.tiles) set(t.x, t.y, PAVING);
  }
  return { tiles, inside: (x, y) => x >= x0 && y >= y0 && x < x0 + w && y < y0 + h };
}
