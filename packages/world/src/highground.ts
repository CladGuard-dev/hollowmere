/**
 * The high gathering grounds: gallows oaks in the deadwood, marrowstone in the ashlands and crags, and black water
 * where the lanternjaw rises, all far up the Deepwild. Like the aether veins they are laid over the built map by
 * both sides, so the map file, its version and saved positions stay as they are.
 */
import type { GeneratedWorld, WorldObject } from './generate.js';

const placed = new WeakSet<object>();
/** Grass, sand, rocky ground and mud: never a path, road or paving. */
const OPEN = new Set([0, 3, 6, 8]);
const WATER = 1, DEADWOOD = 5, ASHLANDS = 6, CRAGS = 7;
/** How far north of the Deepwild line the first of them stands. */
const DEPTH = 120;
const GROVES = 4, APART = 90;

export function placeHighGround(data: GeneratedWorld): void {
  const { W, H, tiles, obj, region, reach, deepwildY } = data;
  if (placed.has(obj) || W < 600) return;
  placed.add(obj);
  const kind = (k: number) => obj[k] as WorldObject | null;
  // A copy of a map that already has them.
  if (obj.some((o) => o?.t === 'tree' && o.k === 'gallows')) return;

  const away = (x: number, y: number) =>
    data.settlements.every((s) => Math.hypot(s.x - x, s.y - y) > s.r + 30)
    && data.houses.every(([x0, y0, x1, y1]) => x < x0 - 8 || x > x1 + 8 || y < y0 - 8 || y > y1 + 8)
    && data.shrines.every(([sx, sy]) => Math.hypot(sx - x, sy - y) > 24)
    && (!data.warden || Math.hypot(data.warden[0]! - x, data.warden[1]! - y) > 45)
    && !(data.quarry && Math.hypot(data.quarry[0]! - x, data.quarry[1]! - y) < 30);
  /** Nothing within two tiles, so a node can never shut anywhere off or sit against a path. */
  const clear = (x: number, y: number) => {
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const k = (y + j) * W + x + i;
      if (!OPEN.has(tiles[k]!) || obj[k]) return false;
    }
    return reach[y * W + x] === 1;
  };
  /** Still water with a bank on one side that can be walked to. */
  const bank = (x: number, y: number) => {
    const k = y * W + x;
    return tiles[k] === WATER && !obj[k] && [k - 1, k + 1, k - W, k + W].some((n) => OPEN.has(tiles[n]!) && !obj[n] && reach[n] === 1);
  };

  const lay = (object: WorldObject, regions: number[] | null, fits: (x: number, y: number) => boolean, per: number) => {
    const made: [number, number][] = [];
    const top = deepwildY - DEPTH;
    // A fixed stride through the whole band, so every machine picks the same places.
    const cells = Math.max(0, top - 6) * (W - 12);
    for (let n = 0; n < cells && made.length < GROVES; n++) {
      const c = (n * 7919) % cells, x = 6 + (c % (W - 12)), y = 6 + Math.floor(c / (W - 12));
      if ((regions && !regions.includes(region[y * W + x]!)) || !fits(x, y) || !away(x, y)) continue;
      if (made.some(([mx, my]) => Math.hypot(mx - x, my - y) < APART)) continue;
      const here: number[] = [];
      for (let r = 0; r <= 12 && here.length < per; r++) for (let j = -r; j <= r && here.length < per; j++) for (let i = -r; i <= r && here.length < per; i++) {
        const px = x + i, py = y + j;
        if (Math.max(Math.abs(i), Math.abs(j)) !== r || px < 4 || py < 4 || px >= W - 4 || py >= top || !fits(px, py) || !away(px, py)) continue;
        if (here.some((k) => Math.max(Math.abs((k % W) - px), Math.abs(Math.floor(k / W) - py)) < 3)) continue;
        here.push(py * W + px);
      }
      if (here.length < per) continue;
      for (const k of here) if (!kind(k)) obj[k] = object;
      made.push([x, y]);
    }
  };
  if (H < deepwildY) return;
  lay(Object.freeze({ t: 'tree', k: 'gallows' }), [DEADWOOD], clear, 4);
  lay(Object.freeze({ t: 'rock', k: 'marrow' }), [ASHLANDS, CRAGS], clear, 3);
  lay(Object.freeze({ t: 'spot', k: 'lantern' }), null, bank, 3);
}
