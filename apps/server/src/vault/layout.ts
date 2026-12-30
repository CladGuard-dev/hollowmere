// What is different about each descent: which doorways have fallen in, what lies where, and where the sluice is.
import { VAULT_DEPTH_FINDS, type VaultFindKind } from '@hollowmere/shared';
import { DROWNED_COLS, DROWNED_ROWS, doorways, hallAt, type Doorway } from '@hollowmere/world';

export interface VaultFind { x: number; y: number; k: VaultFindKind }
export interface VaultLayout {
  /** Doorways choked with fallen stone for this descent. */
  shut: Doorway[];
  finds: VaultFind[];
  wheel: { x: number; y: number };
}

/** Finds in a hall, by how far in it is. */
const HOW_MANY = [0, 2, 2, 3, 3];
/** Ways round, beyond the one road to every hall. */
const LOOPS = 3;
/** Corners and sides of a hall, clear of the lanes between its doorways. */
const SPOTS = [[0, 0], [6, 0], [0, 6], [6, 6], [1, 1], [5, 1], [1, 5], [5, 5]] as const;

export function layVault(tomb: number, rand: () => number): VaultLayout {
  const below = (n: number) => Math.min(n - 1, Math.floor(rand() * n));
  const all = doorways(tomb);
  // every hall can be reached from the stair: grow the open doorways outwards from hall (1, 0)
  const reached = new Set([1]);
  const open = new Set<Doorway>();
  while (reached.size < DROWNED_COLS * DROWNED_ROWS) {
    const edge = all.filter((d) => reached.has(d.a) !== reached.has(d.b));
    const d = edge[below(edge.length)]!;
    open.add(d);
    reached.add(d.a).add(d.b);
  }
  for (let i = 0; i < LOOPS; i++) {
    const rest = all.filter((d) => !open.has(d));
    open.add(rest[below(rest.length)]!);
  }

  const taken = new Set<string>();
  const spot = (col: number, row: number) => {
    const h = hallAt(tomb, col, row);
    const free = SPOTS.map(([i, j]) => ({ x: h.x + i, y: h.y + j })).filter((s) => !taken.has(`${s.x},${s.y}`));
    const s = free[below(free.length)]!;
    taken.add(`${s.x},${s.y}`);
    return s;
  };
  const wheel = spot(below(DROWNED_COLS), 1 + below(DROWNED_ROWS - 2));
  const finds: VaultFind[] = [];
  for (let row = 1; row < DROWNED_ROWS; row++) for (let col = 0; col < DROWNED_COLS; col++) {
    const table = VAULT_DEPTH_FINDS[row]!;
    for (let n = 0; n < HOW_MANY[row]!; n++) finds.push({ ...spot(col, row), k: table[below(table.length)]! });
  }
  return { shut: all.filter((d) => !open.has(d)), finds, wheel };
}
