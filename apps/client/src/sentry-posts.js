/* Where the border sentries stand: beside each road, just short of where it crosses into a warded place.
   Scenery only. They take up no square, so anyone let through walks past them. */
import { TILE, wardName } from '@hollowmere/world';

const ROADS = new Set([TILE.PATH, TILE.ROAD, TILE.PAVING, TILE.BRIDGE]);
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/* crossings closer together than this are one road's width, or one bend of it */
const APART = 9;

/** The stretches of the map that have a border in them: [x0, y0, x1, y1]. */
export function borderAreas(world) {
  const { data } = world;
  const areas = [[0, data.deepwildY - 2, world.W - 1, data.deepwildY + 2]];
  for (const s of data.settlements) if (s.name === 'Mossbank' || s.name === 'Stonereach') areas.push([s.x - 62, s.y - 62, s.x + 62, s.y + 62]);
  return areas;
}

/** Each post as {x, y, zone, dx, dy}: (dx, dy) is the way they face: out from the border and across to the road. */
export function sentryPosts(world, areas = borderAreas(world)) {
  const { data } = world;
  const crossings = [];
  for (const [x0, y0, x1, y1] of areas) for (let y = Math.max(0, y0); y <= Math.min(world.H - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(world.W - 1, x1); x++) {
    if (wardName(data, x, y) || !ROADS.has(world.tile(x, y)) || !world.passable(x, y)) continue;
    for (const [a, b] of SIDES) {
      const zone = wardName(data, x + a, y + b);
      if (!zone || !ROADS.has(world.tile(x + a, y + b)) || !world.passable(x + a, y + b)) continue;
      if (!crossings.some((c) => c.zone === zone && Math.hypot(c.x - x, c.y - y) < APART)) crossings.push({ x, y, zone, dx: -a, dy: -b });
    }
  }
  const posts = [];
  const free = (x, y) => world.passable(x, y) && !world.object(x, y) && !ROADS.has(world.tile(x, y)) && !wardName(data, x, y);
  for (const c of crossings) {
    /* one each side of the road, at the nearest open verge */
    for (const side of [1, -1]) {
      const [sx, sy] = [c.dy * side, c.dx * side];
      for (let out = 1; out <= 5; out++) {
        const spot = [0, 1, 2].map((back) => [c.x + sx * out + c.dx * back, c.y + sy * out + c.dy * back]).find(([x, y]) => free(x, y));
        if (spot) { posts.push({ x: spot[0], y: spot[1], zone: c.zone, dx: c.dx - sx, dy: c.dy - sy }); break; }
      }
    }
  }
  return posts;
}
