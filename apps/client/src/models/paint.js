// Flat-faceted, vertex-coloured shapes written straight into one buffer. Architecture and street
// dressing are made of thousands of small boxes: building a three.js geometry for each and merging them
// afterwards cost more than the whole rest of a chunk. THREE is the global r128 build.

const cache = new Map();
const lin = (h) => cache.get(h) || (cache.set(h, new THREE.Color(h).convertSRGBToLinear()), cache.get(h));
const rnd = (x, y, z) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };

/** Scale a colour's brightness (vertex colours are never shop-bright). */
export function shadeHex(hex, k) {
  const f = (v) => Math.max(0, Math.min(255, v * k)) | 0;
  return (f((hex >> 16) & 255) << 16) | (f((hex >> 8) & 255) << 8) | f(hex & 255);
}
/** Grey a colour towards its own luminance, then scale it: how dyes and paint are aged here. */
export function mute(hex, s = 0.55, k = 0.75) {
  const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255, y = 0.3 * r + 0.59 * g + 0.11 * b;
  const f = (v) => Math.max(0, Math.min(255, (y + (v - y) * s) * k)) | 0;
  return (f(r) << 16) | (f(g) << 8) | f(b);
}

/** A geometry being painted. Vertices are stored relative to (ox, oz), the corner of the chunk. */
export function painter(ox = 0, oz = 0) {
  const pos = [], nor = [], col = [], uv = [], idx = [];
  const stack = [];
  let m = null; // current local frame, or null for world space
  const v = new THREE.Vector3();
  const tx = (p) => { if (!m) return p; v.set(p[0], p[1], p[2]).applyMatrix4(m); return [v.x, v.y, v.z]; };
  /* corners anticlockwise seen from the front; `k` is a brightness per corner */
  function face(pts, hex, jit = 0.07, k) {
    const p = pts.map(tx), a = p[0], b = p[1], c = p[p.length - 1];
    let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const q = lin(hex), n = pos.length / 3, f = 1 + (rnd(a[0] * 3.1, a[1] * 2.3, a[2] * 2.9) - 0.5) * 2 * jit;
    /* textures are laid in world units across whichever way the face looks, so a long wall repeats them */
    const up = Math.abs(ny) > 0.7, side = Math.abs(nx) > Math.abs(nz);
    for (let i = 0; i < p.length; i++) {
      const s = p[i], g = f * (k ? k[i] : 1);
      pos.push(s[0] - ox, s[1], s[2] - oz); nor.push(nx, ny, nz); col.push(q.r * g, q.g * g, q.b * g);
      uv.push(up ? s[0] : side ? s[2] : s[0], up ? s[2] : s[1]);
    }
    for (let i = 1; i < p.length - 1; i++) idx.push(n, n + i, n + i + 1);
  }
  const api = {
    face,
    tri: (a, b, c, h, jit) => face([a, b, c], h, jit),
    quad: (a, b, c, d, h, jit, k) => face([a, b, c, d], h, jit, k),
    /** Run `fn` in a local frame at (x, y, z), turned by `yaw` about the upright, then tipped by rx and rz. */
    at(x, y, z, yaw, fn, rx = 0, rz = 0, sx = 1, sy = 1) {
      const n = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, yaw, rz, 'YXZ')), new THREE.Vector3(sx, sy, sx));
      stack.push(m); m = m ? new THREE.Matrix4().multiplyMatrices(m, n) : n; fn(); m = stack.pop();
    },
    /**
     * A box centred on (x, y, z). o: ry/rx/rz turns, top (taper of the upper face), grime (how much darker
     * the foot is), bottom (also draw the underside), jit, noTop, noX / noZ (leave out the two faces
     * across that axis, where a neighbour of the same size covers them).
     */
    box(x, y, z, w, h, d, hex, o) {
      if (o && (o.ry || o.rx || o.rz)) { api.at(x, y, z, o.ry || 0, () => api.box(0, 0, 0, w, h, d, hex, { ...o, ry: 0, rx: 0, rz: 0 }), o.rx, o.rz); return; }
      const a = w / 2, b = h / 2, c = d / 2, t = o?.top ?? 1, j = o?.jit, g = 1 - (o?.grime ?? 0);
      const A = [x - a, y - b, z - c], B = [x + a, y - b, z - c], C = [x + a, y - b, z + c], D = [x - a, y - b, z + c];
      const E = [x - a * t, y + b, z - c * t], F = [x + a * t, y + b, z - c * t], G = [x + a * t, y + b, z + c * t], H = [x - a * t, y + b, z + c * t];
      const k = [g, g, 1, 1];
      if (!o?.noZ) { face([D, C, G, H], hex, j, k); face([B, A, E, F], hex, j, k); }
      if (!o?.noX) { face([C, B, F, G], hex, j, k); face([A, D, H, E], hex, j, k); }
      if (!o?.noTop) face([H, G, F, E], hex, j);
      if (o?.bottom) face([A, B, C, D], hex, j);
    },
    /** One face only, looking +z: for anything lying flat against a wall, where the rest of a box is never seen. */
    plate(x, y, z, w, h, hex, jit) { const a = w / 2, b = h / 2; face([[x - a, y - b, z], [x + a, y - b, z], [x + a, y + b, z], [x - a, y + b, z]], hex, jit); },
    /** One face only, looking up, turned by `ry`: boards, rugs and litter on a floor. */
    flat(x, y, z, w, d, hex, jit, ry = 0) {
      const c = Math.cos(ry), s = Math.sin(ry), p = (i, k) => [x + i * w / 2 * c + k * d / 2 * s, y, z - i * w / 2 * s + k * d / 2 * c];
      face([p(-1, 1), p(1, 1), p(1, -1), p(-1, -1)], hex, jit);
    },
    /** An upright faceted frustum from y0 to y1 about (x, z); r0 at the foot, r1 at the head. */
    cyl(x, y0, z, r0, r1, y1, sides, hex, o) {
      const turn = o?.turn ?? Math.PI / sides, g = 1 - (o?.grime ?? 0);
      const ring = (r, y) => Array.from({ length: sides }, (_, i) => { const a = turn - i * Math.PI * 2 / sides; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; });
      const A = ring(r0, y0), B = ring(r1, y1);
      for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; if (r1 < 0.001) face([A[i], A[j], [x, y1, z]], hex, o?.jit, [g, g, 1]); else face([A[i], A[j], B[j], B[i]], hex, o?.jit, [g, g, 1, 1]); }
      if (r1 >= 0.001 && !o?.open) face(B, o?.cap ?? hex, o?.jit);
    },
    /** A lumpy stone, sack or bush: an icosahedron with its corners pushed in and out. */
    lump(x, y, z, rx, ry, rz, hex, seed = 1, rough = 0.22) {
      const P = [[-1, T, 0], [1, T, 0], [-1, -T, 0], [1, -T, 0], [0, -1, T], [0, 1, T], [0, -1, -T], [0, 1, -T], [T, 0, -1], [T, 0, 1], [-T, 0, -1], [-T, 0, 1]].map((p, i) => {
        const k = (1 + (rnd(i, seed, 3) - 0.5) * 2 * rough) / 1.902;
        return [x + p[0] * rx * k, y + p[1] * ry * k, z + p[2] * rz * k];
      });
      for (const [a, b, c] of ICO) face([P[a], P[b], P[c]], hex, 0.1);
    },
    /** A slim beam between two points, `t` thick. */
    beam(a, b, t, hex, o) {
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz);
      api.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, Math.atan2(dx, dz), () => api.box(0, 0, 0, t, t, len, hex, o), -Math.asin(dy / (len || 1)));
    },
    get empty() { return !idx.length; },
    geometry() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeBoundingSphere();
      return g;
    },
    /** The finished mesh, placed back over its chunk; null if nothing was painted. */
    mesh(mat) {
      if (api.empty) return null;
      const out = new THREE.Mesh(api.geometry(), mat);
      out.position.set(ox, 0, oz); out.castShadow = out.receiveShadow = true;
      return out;
    },
  };
  return api;
}
const T = (1 + Math.sqrt(5)) / 2;
const ICO = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];

/** A set of painters, one per material, that all write into the same chunk. */
export function paints(mats, ox, oz) {
  const set = {};
  for (const k in mats) set[k] = painter(ox, oz);
  set.group = () => {
    const g = new THREE.Group();
    for (const k in mats) { const m = set[k].mesh(mats[k]); if (m) g.add(m); }
    return g;
  };
  return set;
}
