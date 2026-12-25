/*
 * How a figure is drawn between server ticks. The server only says which tile each figure is on; this
 * walks the drawn figure through the tiles it must have crossed, at an even pace, so that running never
 * cuts a corner and a tick that arrives a little late or early does not show.
 */

/** A tick's worth of walking is spread over this much more than a tick, so a late tick finds it still moving. */
const CUSHION = 1.15;
/** A jump of more tiles than this in one go is a teleport, not a walk. */
const JUMP = 4;
/** Further behind than this (a hidden tab, a stalled connection) and it is caught up at once. */
const BEHIND = 10;

export function makeFollower(x, y, tickMs) {
  let points = [], tx = x, ty = y, speed = 0;
  const f = {
    x, y,
    /** The direction of travel on the last frame it moved. */
    dx: 0, dy: 0,
    get moving() { return points.length > 0; },
    reset(nx, ny) { f.x = tx = nx; f.y = ty = ny; points = []; },
    /** The figure's tile is now (nx, ny). `route` gives the tiles stepped through to get there. */
    aim(nx, ny, route) {
      if (nx === tx && ny === ty) return;
      if (Math.max(Math.abs(nx - tx), Math.abs(ny - ty)) > JUMP) return f.reset(nx, ny);
      points.push(...route(tx, ty, nx, ny));
      tx = nx; ty = ny;
      let left = 0, ax = f.x, ay = f.y;
      for (const [px, py] of points) { left += Math.hypot(px - ax, py - ay); ax = px; ay = py; }
      if (left > BEHIND) return f.reset(nx, ny);
      speed = left / (tickMs * CUSHION);
    },
    advance(ms) {
      let go = speed * ms;
      while (points.length && go > 0) {
        const [px, py] = points[0], d = Math.hypot(px - f.x, py - f.y);
        if (d > 1e-6) { f.dx = (px - f.x) / d; f.dy = (py - f.y) / d; }
        if (d <= go + 1e-6) { f.x = px; f.y = py; go -= d; points.shift(); }
        else { f.x += f.dx * go; f.y += f.dy * go; go = 0; }
      }
      return f;
    },
  };
  return f;
}

/** The tiles stepped through from one tile to another a tick later, as the server walks them. */
export function routeOn(world) {
  return (ax, ay, bx, by) => {
    if (Math.max(Math.abs(bx - ax), Math.abs(by - ay)) === 1 && world.canStep(ax, ay, bx - ax, by - ay)) return [[bx, by]];
    const path = world.findPath(ax, ay, (x, y) => x === bx && y === by, 80, true);
    return path && path.length <= 5 ? path.map((i) => [i % world.W, Math.floor(i / world.W)]) : [[bx, by]];
  };
}
