// The way to a mark: a short route over walkable ground for the lit path, and where a chevron sits on the
// rim of the little map. Pure sums, so that they can be tested without a screen.

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** The distance over an eight-way grid. */
const octile = (dx, dy) => Math.max(Math.abs(dx), Math.abs(dy)) + 0.414 * Math.min(Math.abs(dx), Math.abs(dy));

/**
 * The first `length` tiles of the way from `from` towards `to`, searching at most `limit` tiles. A mark too
 * far to reach within that gives the way to the nearest tile found. Returns [] when there is no way that
 * gets meaningfully closer, so that a path is never drawn leading nowhere.
 */
export function route(walk, from, to, { length = 28, limit = 6000 } = {}) {
  const [sx, sy] = from, [tx, ty] = to;
  const start = { x: sx, y: sy, g: 0, h: octile(tx - sx, ty - sy), up: null };
  const seen = new Map([[`${sx},${sy}`, 0]]);
  const heap = [start];
  const less = (a, b) => a.g + a.h < b.g + b.h || (a.g + a.h === b.g + b.h && a.h < b.h);
  const push = (n) => {
    let i = heap.push(n) - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!less(n, heap[p])) break;
      heap[i] = heap[p];
      i = p;
    }
    heap[i] = n;
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && less(heap[c + 1], heap[c])) c++;
        if (!less(heap[c], last)) break;
        heap[i] = heap[c];
        i = c;
      }
      heap[i] = last;
    }
    return top;
  };
  let best = start;
  for (let n = 0; n < limit && heap.length; n++) {
    const at = pop();
    if (at.h < best.h) best = at;
    if (at.h <= 1.5) break; // beside it: a tree, a rock or a person stands on the tile itself
    for (const [dx, dy] of STEPS) {
      const x = at.x + dx, y = at.y + dy;
      if (!walk(x, y) || (dx && dy && (!walk(at.x + dx, at.y) || !walk(at.x, at.y + dy)))) continue;
      const g = at.g + (dx && dy ? 1.414 : 1), key = `${x},${y}`;
      if (seen.has(key) && seen.get(key) <= g) continue;
      seen.set(key, g);
      push({ x, y, g, h: octile(tx - x, ty - y), up: at });
    }
  }
  if (start.h - best.h < Math.min(4, start.h - 1.5)) return [];
  const way = [];
  for (let n = best; n; n = n.up) way.push([n.x, n.y]);
  return way.reverse().slice(0, length + 1);
}

/** Rounds the corners of a route (tile centres), so that it winds rather than zigzags. */
export function smooth(way, passes = 2) {
  let pts = way.map(([x, y]) => [x + 0.5, y + 0.5]);
  for (let p = 0; p < passes && pts.length > 2; p++) {
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      out.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
    }
    out.push(pts[pts.length - 1]);
    pts = out;
  }
  return pts;
}

/**
 * A mark (dx, dy tiles from you) on a little map turned by `yaw`, at `scale` pixels a tile and `rim` pixels
 * across the radius: null while it is inside the circle, else where its chevron goes, from the centre.
 */
export function chevron(dx, dy, yaw, scale, rim) {
  const x = (dx * Math.cos(yaw) - dy * Math.sin(yaw)) * scale, y = (dx * Math.sin(yaw) + dy * Math.cos(yaw)) * scale;
  const d = Math.hypot(x, y);
  if (d <= rim) return null;
  return { x: (x / d) * rim, y: (y / d) * rim, angle: Math.atan2(y, x) };
}
