// The sculpted bodies (body-parts.js, built by assets-src/people): heads, trunks, limbs and hair, painted vertex by
// vertex as zone + shade, so the character's own colours and the dye of worn gear still apply. A part is written
// into the same bone geometry as the clothes and armour, so it costs no extra draw call.
import { PARTS, ZONES } from './body-parts.js';

const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const cache = new Map();
function load(name, level) {
  const key = name + level;
  let m = cache.get(key);
  if (!m) {
    const d = PARTS[name][level];
    m = { p: new Int16Array(bytes(d.p).buffer), n: new Int8Array(bytes(d.n).buffer), c: bytes(d.c), i: new Uint16Array(bytes(d.i).buffer) };
    cache.set(key, m);
  }
  return m;
}

/**
 * Writes one part into a bone being packed. `paint` maps a zone name to [colour, surface]; `at` moves it,
 * `mirror` = -1 makes the left side from the right, `k` thickens it about its own axis and `grow` scales it whole
 * about `about`. `lite` takes the quarter-size mesh, for people far off.
 */
export function sculpt(P, name, paint, { at = [0, 0, 0], mirror = 1, k = 1, grow = 1, about = [0, 0, 0], lite = false } = {}) {
  const m = load(name, lite ? 1 : 0), count = m.c.length / 2, verts = [];
  for (let v = 0; v < count; v++) {
    const x = m.p[v * 3] / 10000 * k, y = m.p[v * 3 + 1] / 10000, z = m.p[v * 3 + 2] / 10000 * k;
    const [hex, surf] = paint(ZONES[m.c[v * 2]]);
    verts.push({
      p: [at[0] + about[0] + (x - about[0]) * grow * mirror, at[1] + about[1] + (y - about[1]) * grow, at[2] + about[2] + (z - about[2]) * grow],
      n: [m.n[v * 3] / 127 * mirror, m.n[v * 3 + 1] / 127, m.n[v * 3 + 2] / 127], hex, surf, shade: m.c[v * 2 + 1] / 160,
    });
  }
  for (let t = 0; t < m.i.length; t += 3) {
    const a = verts[m.i[t]], b = verts[m.i[t + 1]], c = verts[m.i[t + 2]];
    if (mirror < 0) P.painted(a, c, b); else P.painted(a, b, c);
  }
}
