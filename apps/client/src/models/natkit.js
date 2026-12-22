// A small flat-shaded geometry writer for everything that grows or lies on the ground.
// Pure arrays (no three.js until `geometry()`), so whole chunks of clutter are stamped from a few
// prototypes without allocating a mesh per pebble.

/** Cheap deterministic 0..1 from integers. */
export const rnd = (a, b = 0, c = 0) => {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const toLin = (v) => (v < 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const cache = new Map();
/** sRGB hex to the linear triple the renderer works in. */
export const rgb = (hex) => {
  let c = cache.get(hex);
  if (!c) cache.set(hex, (c = [toLin(((hex >> 16) & 255) / 255), toLin(((hex >> 8) & 255) / 255), toLin((hex & 255) / 255)]));
  return c;
};

const PHI = 1.618034;
const ICO = [[-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0], [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI], [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1]]
  .map((v) => v.map((n) => n / Math.hypot(1, PHI)));
const ICOF = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];

/** Half-width of the space a packed geometry's coordinates can reach. */
export const PACK = 32;

export function builder() {
  const pos = [], nor = [], col = [];
  let n = 0;
  const api = {
    pos, nor, col,
    /** How far normals are tipped towards the sky (0..1), so a leaf mass is never black on its shaded side. */
    soft: 0,
    /** Face-to-face brightness scatter. */
    grain: 0.18,
    tris: () => pos.length / 9,
    /** One triangle, turned to face away from `inside` when that is given. */
    tri(a, b, c, hex, inside, k = 1) {
      let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (inside && nx * ((a[0] + b[0] + c[0]) / 3 - inside[0]) + ny * ((a[1] + b[1] + c[1]) / 3 - inside[1]) + nz * ((a[2] + b[2] + c[2]) / 3 - inside[2]) < 0) {
        const t = b; b = c; c = t; nx = -nx; ny = -ny; nz = -nz;
      }
      let l = Math.hypot(nx, ny, nz) || 1;
      if (api.soft) {
        nx *= 1 - api.soft; nz *= 1 - api.soft; ny = ny * (1 - api.soft) + api.soft * l;
        l = Math.hypot(nx, ny, nz) || 1;
      }
      const q = rgb(hex), j = k * (1 - api.grain / 2 + rnd(++n, hex) * api.grain);
      for (const p of [a, b, c]) {
        pos.push(p[0], p[1], p[2]);
        nor.push(nx / l, ny / l, nz / l);
        col.push(q[0] * j, q[1] * j, q[2] * j);
      }
    },
    quad(a, b, c, d, hex, inside, k) {
      api.tri(a, b, c, hex, inside, k);
      api.tri(a, c, d, hex, inside, k);
    },
    /** A tapered limb along `pts` with a radius at each point: trunks, branches, roots, poles. */
    tube(pts, radii, sides, hex, twist = 0) {
      let prev = null, pc = null;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
        const dl = Math.hypot(dx, dy, dz) || 1;
        dx /= dl; dy /= dl; dz /= dl;
        // two axes across the limb
        let ux = -dz, uy = 0, uz = dx;
        if (Math.abs(dy) > 0.9) { ux = dy; uy = -dx; uz = 0; }
        const ul = Math.hypot(ux, uy, uz) || 1;
        ux /= ul; uy /= ul; uz /= ul;
        const vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux;
        const ring = [];
        for (let s = 0; s < sides; s++) {
          const t = (s / sides) * 6.2832 + twist * i, c = Math.cos(t) * radii[i], w = Math.sin(t) * radii[i];
          ring.push([p[0] + ux * c + vx * w, p[1] + uy * c + vy * w, p[2] + uz * c + vz * w]);
        }
        if (prev) {
          const mid = [(p[0] + pc[0]) / 2, (p[1] + pc[1]) / 2, (p[2] + pc[2]) / 2];
          for (let s = 0; s < sides; s++) {
            const t = (s + 1) % sides;
            if (radii[i] > 0.004) api.quad(prev[s], prev[t], ring[t], ring[s], hex, mid, s % 2 ? 0.82 : 1.05);
            else api.tri(prev[s], prev[t], ring[s], hex, mid, s % 2 ? 0.82 : 1.05);
          }
        }
        prev = ring;
        pc = p;
      }
    },
    /** An irregular faceted lump: leaf clumps and boulders. Faces that look up are lighter, under-sides darker. */
    blob(x, y, z, rx, ry, rz, hex, seed, rough = 0.3, light = 0.24, turn = rnd(seed, 5) * 6.28) {
      const cs = Math.cos(turn), sn = Math.sin(turn);
      const v = ICO.map((p, i) => {
        const d = 1 + (rnd(seed, i, 7) - 0.5) * 2 * rough, px = p[0] * rx * d, pz = p[2] * rz * d;
        return [x + px * cs + pz * sn, y + p[1] * ry * d, z - px * sn + pz * cs];
      });
      for (let i = 0; i < ICOF.length; i += 3) {
        const a = v[ICOF[i]], b = v[ICOF[i + 1]], c = v[ICOF[i + 2]];
        const up = ((a[1] + b[1] + c[1]) / 3 - y) / (ry || 1);
        api.tri(a, b, c, hex, [x, y, z], 1 + up * light);
      }
    },
    /** A box turned about y, with an optional lean (the top slides by lx, lz). */
    box(x, y, z, sx, sy, sz, hex, turn = 0, lx = 0, lz = 0, taper = 1) {
      const cs = Math.cos(turn), sn = Math.sin(turn), v = [];
      for (let i = 0; i < 8; i++) {
        const top = i & 4 ? 1 : 0, f = top ? taper : 1;
        const px = ((i & 1 ? 0.5 : -0.5) * sx) * f, pz = ((i & 2 ? 0.5 : -0.5) * sz) * f;
        v.push([x + px * cs + pz * sn + (top ? lx : 0), y + (top ? sy / 2 : -sy / 2), z - px * sn + pz * cs + (top ? lz : 0)]);
      }
      const c = [x + lx / 2, y, z + lz / 2];
      api.quad(v[4], v[5], v[7], v[6], hex, c, 1.12);
      api.quad(v[0], v[1], v[5], v[4], hex, c, 0.92);
      api.quad(v[2], v[3], v[7], v[6], hex, c, 1);
      api.quad(v[0], v[2], v[6], v[4], hex, c, 0.84);
      api.quad(v[1], v[3], v[7], v[5], hex, c, 0.96);
    },
    /** A cone or shard from a base point to a tip. */
    spike(bx, by, bz, tx, ty, tz, r, sides, hex, turn = 0) {
      const base = [], tip = [tx, ty, tz], mid = [(bx + tx) / 2, (by + ty) / 2, (bz + tz) / 2];
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * 6.2832 + turn;
        base.push([bx + Math.cos(a) * r, by, bz + Math.sin(a) * r]);
      }
      for (let s = 0; s < sides; s++) api.tri(base[s], base[(s + 1) % sides], tip, hex, mid, s % 2 ? 0.85 : 1.08);
    },
    /** A ragged, drooping tier of needles: alternate long and short points leave gaps in the outline. */
    tier(x, y, z, r, h, points, hex, seed, droop = 0.12) {
      const rim = [], apex = [x, y + h, z], under = [x, y + h * 0.22, z];
      for (let s = 0; s < points; s++) {
        const a = ((s + rnd(seed, s) * 0.5) / points) * 6.2832 + seed;
        const q = r * (s % 2 ? 0.5 + rnd(seed, s, 1) * 0.14 : 0.86 + rnd(seed, s, 2) * 0.3);
        rim.push([x + Math.cos(a) * q, y - (s % 2 ? -droop * 0.4 : droop * (0.5 + rnd(seed, s, 3))), z + Math.sin(a) * q]);
      }
      for (let s = 0; s < points; s++) {
        const t = (s + 1) % points;
        api.tri(rim[s], rim[t], apex, hex, under, s % 2 ? 0.86 : 1.1);
        api.tri(rim[s], rim[t], under, hex, apex, 0.55);
      }
    },
    /** A flat polygon lying on the ground (cobbles, pads, stains), facing up. */
    disc(x, y, z, r, points, hex, seed, k = 1) {
      const c = [x, y, z], below = [x, y - 1, z];
      let first = null, prev = null;
      for (let s = 0; s <= points; s++) {
        const a = (s / points) * 6.2832 + seed, q = r * (0.75 + rnd(seed * 97, s % points) * 0.5);
        const p = s === points ? first : [x + Math.cos(a) * q, y - 0.012, z + Math.sin(a) * q];
        if (prev) api.tri(c, prev, p, hex, below, k);
        first ||= p;
        prev = p;
      }
    },
    /** Copies another builder's contents, moved, turned and scaled. */
    stamp(p, x, y, z, turn = 0, sc = 1, sy = sc, k = 1) {
      const cs = Math.cos(turn), sn = Math.sin(turn);
      for (let i = 0; i < p.pos.length; i += 3) {
        const px = p.pos[i] * sc, pz = p.pos[i + 2] * sc, qx = p.nor[i], qz = p.nor[i + 2];
        pos.push(x + px * cs + pz * sn, y + p.pos[i + 1] * sy, z - px * sn + pz * cs);
        nor.push(qx * cs + qz * sn, p.nor[i + 1], -qx * sn + qz * cs);
        col.push(p.col[i] * k, p.col[i + 1] * k, p.col[i + 2] * k);
      }
    },
    /**
     * The same, packed to 15 bytes a vertex for the many meshes a chunk bakes: draw it at scale
     * PACK. A chunk that is built but not yet seen keeps these arrays until it is drawn.
     */
    packed(THREE, ox, oz) {
      const g = new THREE.BufferGeometry(), at = new Int16Array(pos.length), up = new Int8Array(pos.length), tint = new Uint16Array(pos.length), k = 32767 / PACK;
      for (let i = 0; i < pos.length; i += 3) {
        at[i] = Math.round((pos[i] - ox) * k);
        at[i + 1] = Math.round(pos[i + 1] * k);
        at[i + 2] = Math.round((pos[i + 2] - oz) * k);
      }
      for (let i = 0; i < pos.length; i++) {
        up[i] = Math.round(nor[i] * 127);
        tint[i] = Math.min(65535, Math.round(col[i] * 65535));
      }
      g.setAttribute('position', new THREE.BufferAttribute(at, 3, true));
      g.setAttribute('normal', new THREE.BufferAttribute(up, 3, true));
      g.setAttribute('color', new THREE.BufferAttribute(tint, 3, true));
      return g;
    },
    /** As a three.js geometry, measured from (ox, oz). */
    geometry(THREE, ox = 0, oz = 0) {
      // a plain loop: a chunk holds hundreds of thousands of numbers and this runs inside one frame's slice
      const g = new THREE.BufferGeometry(), at = new Float32Array(pos.length);
      for (let i = 0; i < pos.length; i += 3) {
        at[i] = pos[i] - ox;
        at[i + 1] = pos[i + 1];
        at[i + 2] = pos[i + 2] - oz;
      }
      g.setAttribute('position', new THREE.BufferAttribute(at, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      return g;
    },
  };
  return api;
}

/** A builder filled by `fn`, to be stamped many times. */
export const proto = (fn) => {
  const b = builder();
  fn(b);
  return b;
};

/** Near and far shapes in one indexed geometry: [0, near) is the model, [near, near + far) its stand-in. */
export function lodGeometry(THREE, near, far) {
  const all = builder();
  all.stamp(near, 0, 0, 0);
  all.stamp(far, 0, 0, 0);
  const geo = all.geometry(THREE);
  const n = near.pos.length / 3, f = far.pos.length / 3, ix = new Uint16Array(n + f);
  for (let i = 0; i < n + f; i++) ix[i] = i;
  geo.setIndex(new THREE.BufferAttribute(ix, 1));
  geo.computeBoundingSphere();
  return { geo, counts: [n, f] };
}
