import { DIRS, TILE, type Settlement, type World } from '@hollowmere/world';

/**
 * The roads between settlements, as wanderers walk them. Found by following the road tiles the map already
 * has, one settlement at a time and only once players are about, so that it costs a start-up nothing.
 */
export interface Route { from: string; to: string; tiles: number[] }

const WAY = new Set<number>([TILE.PATH, TILE.ROAD, TILE.BRIDGE, TILE.PAVING]);
/** How many neighbouring settlements each one is joined to. */
const NEIGHBOURS = 3;
const CELL = 32;
/** A search that has seen this many road tiles has seen enough: the whole road net is far smaller. */
const LIMIT = 40_000;

export class Roads {
  readonly from = new Map<string, Route[]>();
  private readonly cells = new Map<number, [Route, number][]>();
  private next = 0;

  constructor(private readonly world: World) {}

  /** Maps the roads out of one more settlement. False once every one is done. */
  learn(): boolean {
    const hubs = this.world.data.settlements;
    const hub = hubs[this.next];
    if (!hub) return false;
    this.next++;
    const routes = this.search(hub, hubs);
    this.from.set(hub.name, routes);
    for (const r of routes) for (let k = 0; k < r.tiles.length; k += 4) {
      const key = this.cell(r.tiles[k]!);
      let list = this.cells.get(key);
      if (!list) this.cells.set(key, (list = []));
      list.push([r, k]);
    }
    return true;
  }

  private cell(tile: number) {
    const x = tile % this.world.W, y = (tile - x) / this.world.W;
    return Math.floor(y / CELL) * 4096 + Math.floor(x / CELL);
  }

  /** Points on known roads between `min` and `max` tiles from a spot. */
  around(x: number, y: number, min: number, max: number): [Route, number][] {
    const out: [Route, number][] = [], W = this.world.W;
    for (let cy = Math.floor((y - max) / CELL); cy <= Math.floor((y + max) / CELL); cy++)
      for (let cx = Math.floor((x - max) / CELL); cx <= Math.floor((x + max) / CELL); cx++)
        for (const at of this.cells.get(cy * 4096 + cx) ?? []) {
          const t = at[0].tiles[at[1]]!;
          const d = Math.max(Math.abs((t % W) - x), Math.abs(Math.floor(t / W) - y));
          if (d >= min && d <= max) out.push(at);
        }
    return out;
  }

  private search(hub: Settlement, hubs: readonly Settlement[]): Route[] {
    const w = this.world, W = w.W;
    // from every bit of road in the settlement at once: a lane by a house need not join the road out
    const queue: number[] = [];
    for (let j = -hub.r; j <= hub.r; j++) for (let i = -hub.r; i <= hub.r; i++) if (WAY.has(w.tile(hub.x + i, hub.y + j)) && w.passable(hub.x + i, hub.y + j)) queue.push((hub.y + j) * W + hub.x + i);
    const prev = new Map<number, number>(queue.map((t) => [t, t]));
    const found = new Set<string>([hub.name]);
    const routes: Route[] = [];
    for (let head = 0; head < queue.length && head < LIMIT && routes.length < NEIGHBOURS; head++) {
      const c = queue[head]!, x = c % W, y = (c - x) / W;
      for (const other of hubs) {
        if (found.has(other.name) || Math.abs(x - other.x) > 6 || Math.abs(y - other.y) > 6) continue;
        found.add(other.name);
        const tiles: number[] = [];
        let k = c;
        for (; prev.get(k) !== k; k = prev.get(k)!) tiles.push(k);
        tiles.push(k);
        routes.push({ from: hub.name, to: other.name, tiles: tiles.reverse() });
      }
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy, n = ny * W + nx;
        if (ny <= w.data.deepwildY || prev.has(n) || !WAY.has(w.tile(nx, ny)) || !w.canStep(x, y, dx, dy)) continue;
        prev.set(n, c);
        queue.push(n);
      }
    }
    return routes;
  }
}
