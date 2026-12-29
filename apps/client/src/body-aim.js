/*
 * Aiming at things that walk. A creature's drawn shape is thin and full of gaps (legs, necks, tails), and it
 * moves between seeing it and pressing on it. So a press is also tried against the outline of the box round
 * each figure on screen, a little generously, and against where that figure was a moment ago.
 */

/** Screen pixels: `pad` round the outline, and the smallest circle any figure is worth, however far off. */
export const GRACE = { mouse: { pad: 7, min: 12 }, touch: { pad: 14, min: 22 } };
/** How long ago a figure may have been where you pressed, in milliseconds. */
export const TRAIL_MS = 350;

/** The convex outline of some screen points, in order round it. */
export function outline(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const h = [];
    for (const q of list) {
      while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop();
      h.push(q);
    }
    h.pop();
    return h;
  };
  return [...half(p), ...half(p.reverse())];
}

/** How far (x, y) is outside an outline from outline(): 0 on it or in it. */
export function outside(x, y, poly) {
  let inside = poly.length > 2, near = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length], ux = bx - ax, uy = by - ay;
    if (ux * (y - ay) - uy * (x - ax) < 0) inside = false;
    const t = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy || 1)));
    near = Math.min(near, Math.hypot(x - ax - ux * t, y - ay - uy * t));
  }
  return inside ? 0 : near;
}

/**
 * The figure a press at (x, y) is on, or null. Each is {hull, mid: [x, y], depth, shift?: [dx, dy]}, where shift
 * moves it to where it was a moment ago. Being on a figure beats being near one; between two alike, the one
 * whose middle is closer on screen, then the one in front.
 */
export function figureAt(x, y, figures, { pad = 0, min = 0 } = {}) {
  let best = null, score = null;
  for (const f of figures) {
    const [sx, sy] = f.shift ?? [0, 0], px = x - sx, py = y - sy, mid = Math.hypot(px - f.mid[0], py - f.mid[1]);
    const off = Math.min(outside(px, py, f.hull), Math.max(0, mid - min));
    if (off > pad) continue;
    const s = [off, mid, f.depth];
    if (!score || s[0] < score[0] || (s[0] === score[0] && (s[1] < score[1] || (s[1] === score[1] && s[2] < score[2])))) (best = f), (score = s);
  }
  return best;
}
