// Shared smithing for worn gear and weapons: surfaces, and the few solid shapes everything is made from.
// Nothing here has a flat card in it: plates have a thickness and a bevel, so their edges catch the light.

/* [roughness, metalness, emissive, wear]. The small emissive is a floor, not a glow: it keeps dark metals from
   crushing to a silhouette on a phone at night. Matte enough that no plate blows out to white and blooms.
   wear: 1 = an edge (see kit.js), 2 = a blotched plate. */
export const STEEL = [0.68, 0.3, 0.13, 2], EDGE = [0.62, 0.34, 0.3, 1], DEEP = [0.8, 0.22, 0.04, 2], WRAP = [0.85, 0, 0.03], RAG = [0.95, 0, 0.02];
export const OCT = 8;

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** A four-sided stud standing `r` proud of the point p along the axis n. */
export function rivet(P, p, r, col, n = [0, 0, 1], surf = EDGE) {
  const a = Math.abs(n[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0], l = Math.hypot(...n) || 1, d = n.map((v) => v / l);
  const u = [a[1] * d[2] - a[2] * d[1], a[2] * d[0] - a[0] * d[2], a[0] * d[1] - a[1] * d[0]];
  const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  const c = [add(p, u, r), add(p, v, r), add(p, u, -r), add(p, v, -r)], tip = add(p, d, r * 0.9);
  for (let i = 0; i < 4; i++) P.tri(c[i], c[(i + 1) % 4], tip, col, surf, p);
}

/** An upright loft of [y, half width, half depth, z, x] rings: helms, cuirasses, cuffs. */
export function loft(P, rows, col, surf = STEEL, sides = OCT, opt = { capA: false, capB: false }) {
  P.tube(rows.map(([y, rx, rz = rx, z = 0, x = 0]) => [x, y, z, rx, rz]), sides, col, surf, opt);
}

/** A thin raised band round a loft: the lip of a plate. */
export function band(P, y, h, rx, rz, col, { z = 0, x = 0, sides = OCT, surf = EDGE, flare = 0 } = {}) {
  loft(P, [[y, rx + flare, rz + flare, z, x], [y + h * 0.75, rx, rz, z, x]], col, surf, sides);
}

/**
 * A solid bevelled plate. `pts` is its outline [[u, v]], `at(u, v, w)` places it in space (w = through the
 * thickness), `th` its half thickness. The outline is inset by `inset` for the flat of the face, which leaves a
 * bevel drawn in `edge`. `rim` is the half thickness left at the outline (0 = a sharp blade).
 * `centre` overrides where the face is fanned from, for outlines that are not round about their middle.
 */
export function bevel(P, pts, at, th, { face, edge = face, inset = 0.15, rim = th * 0.3, surf = STEEL, edgeSurf = EDGE, centre, dome = 0, one = false } = {}) {
  const c = centre || pts.reduce((m, [u, v]) => [m[0] + u / pts.length, m[1] + v / pts.length], [0, 0]);
  const inner = pts.map(([u, v]) => [u + (c[0] - u) * inset, v + (c[1] - v) * inset]), mid = at(c[0], c[1], 0), n = pts.length;
  const lip = typeof edge === 'function' ? edge : () => edge;
  for (const s of one ? [1] : [1, -1]) {
    const o = pts.map(([u, v]) => at(u, v, s * rim)), i = inner.map(([u, v]) => at(u, v, s * th)), top = at(c[0], c[1], s * (th + dome));
    for (let k = 0; k < n; k++) {
      const j = (k + 1) % n;
      P.quad(o[k], o[j], i[j], i[k], lip(k), edgeSurf, mid);
      P.tri(i[k], i[j], top, face, surf, mid);
    }
  }
  if (rim) for (let k = 0; k < n; k++) {
    const [u, v] = pts[k], [x, y] = pts[(k + 1) % n];
    P.quad(at(u, v, rim), at(x, y, rim), at(x, y, one ? 0 : -rim), at(u, v, one ? 0 : -rim), lip(k), edgeSurf, mid);
  }
}

/* ways of laying an outline in space: facing front (+z), facing a side (x), lying flat (y) */
export const faceZ = (x, y, z, tilt = 0) => (u, v, w) => [x + u, y + v, z + w - v * tilt];
export const faceX = (x, y, z, dir = 1) => (u, v, w) => [x + w * dir, y + v, z + u];
export const faceY = (x, y, z) => (u, v, w) => [x + u, y + w, z + v];
/** A regular outline of n points, radius r (and ry), turned by a0. */
export const ngon = (n, r, ry = r, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + i / n * Math.PI * 2; return [Math.sin(a) * r, Math.cos(a) * ry]; });
