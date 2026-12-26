/**
 * Aether veins: a few mineable rocks by Hollowmere, the quarry and the four shrines. They are laid over the
 * built map by both sides rather than generated into it, so the map file, its version and saved positions
 * stay as they are. Placing is worked out from the map alone, so no coordinate is sent or saved.
 */
import type { GeneratedWorld } from './generate.js';
import { placeHighGround } from './highground.js';

const placed = new WeakMap<object, number[]>();
const OPEN = new Set([0, 3, 6, 8, 11]);

export function aetherVeins(data: GeneratedWorld): number[] {
  return placed.get(data.obj) ?? [];
}

export function placeAetherVeins(data: GeneratedWorld): void {
  const { W, H, tiles, obj } = data;
  if (placed.has(obj) || W < 600) return;
  placeHighGround(data);
  const at: number[] = [];
  placed.set(obj, at);
  // A copy of a map that already has its veins (the client's ground markers make one).
  for (let i = 0; i < obj.length; i++) if (obj[i]?.t === 'rock' && obj[i]!.k === 'aether') at.push(i);
  if (at.length) return;
  const town = data.settlements.filter((s) => ['Hollowmere', 'Thistlecombe', 'Varnholt'].includes(s.name));
  const clear = (x: number, y: number) => {
    if (x < 3 || y < 3 || x > W - 4 || y > H - 4) return false;
    if (town.some((s) => Math.hypot(s.x - x, s.y - y) < s.r + 22)) return false;
    // open ground all round, so a vein can never shut anywhere off
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const k = (y + j) * W + x + i;
      if (!OPEN.has(tiles[k]!) || obj[k]) return false;
    }
    return data.houses.every(([x0, y0, x1, y1]) => x < x0 - 3 || x > x1 + 3 || y < y0 - 3 || y > y1 + 3);
  };
  const put = (cx: number, cy: number, from: number, n: number) => {
    let made = 0;
    for (let r = from; r <= from + 60 && made < n; r++) for (let j = -r; j <= r && made < n; j++) for (let i = -r; i <= r && made < n; i++) {
      // every third ring tile, so the veins stand apart
      if (Math.max(Math.abs(i), Math.abs(j)) !== r || (i * 7 + j * 13 + r * 3) % 11 || !clear(cx + i, cy + j)) continue;
      const k = (cy + j) * W + cx + i;
      obj[k] = { t: 'rock', k: 'aether' };
      at.push(k);
      made++;
    }
  };
  const start = data.start;
  put(start.x, start.y, 45, 4);
  if (data.quarry) put(data.quarry[0]!, data.quarry[1]!, 6, 4);
  for (const [x, y] of data.shrines) put(x, y, 4, 3);
}
