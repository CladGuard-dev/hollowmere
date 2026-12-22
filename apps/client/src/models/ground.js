// The painted ground: an irregular low-poly mesh with one flat colour to a face, so paths, verges,
// banks and the soil of each country have crisp edges; and the grass that stands on it.
// Everything follows from the tile's place in the world, so chunks meet without a seam.
import { rgb, rnd } from './natkit.js';

const RES = 2; // faces to a tile side

/* Colours by country (REGION number): soil shades picked in broad patches, then its mud and its stone. */
const LAND = [
  { turf: [0x363f24, 0x3c4327, 0x434529, 0x4a452b], mud: 0x3d3521, rock: 0x57534a }, // heartland
  { turf: [0x36331f, 0x3e3822, 0x37422a, 0x4a3b24], mud: 0x2e2618, rock: 0x4a4a40 }, // forest loam and litter
  { turf: [0x2f3424, 0x3b3f28, 0x333021, 0x454529], mud: 0x1b1914, rock: 0x45463f }, // marsh
  { turf: [0x383b25, 0x3f3a27, 0x393031, 0x423c29], mud: 0x3b2e21, rock: 0x48453f }, // highland heather
  { turf: [0x364329, 0x41492c, 0x47502f, 0x4f4c32], mud: 0x39301f, rock: 0x67655f }, // lakes
  { turf: [0x38311f, 0x423825, 0x2f2b1d, 0x4a3f2a], mud: 0x231e17, rock: 0x4c4942 }, // Gallows Wood
  { turf: [0x333336, 0x39383a, 0x2e2e31, 0x3f3d3c], mud: 0x2b2928, rock: 0x424144 }, // Ashen Flats
  { turf: [0x343236, 0x3f3b3c, 0x2b2a2f, 0x4a4340], mud: 0x221d1f, rock: 0x4d4a52 }, // Black Crags
];
const WAY = { 2: [0x66503a, 0x705840, 0x5c4834], 10: [0x5f584d, 0x686054, 0x555047], 3: [0x5d5139, 0x544933, 0x685a3f], 11: [0x6f6a61, 0x77716a, 0x66625a] };
const BUILT = { 4: 0x4a3626, 5: 0x56524c, 7: 0x403022, 12: 0x56524c };
const PEAT = [0x17160f, 0x1f1d14];

export function makeGround(THREE, { W, H, tl, objAt, regionAt, deepwildY, hFine, vn, burn = () => 0 }) {
  const hash = (x, y, s) => rnd(x, y, s);

  /** The country at a point, its edges ragged so two soils never meet along a ruled line. */
  const country = (x, z) => regionAt(x + (vn(x * 0.13, z * 0.13, 211) - 0.5) * 9, z + (vn(x * 0.13, z * 0.13, 223) - 0.5) * 9);

  /** Colour and brightness of the face centred on (x, z). `slope` is 0 on the flat. */
  function paint(x, z, slope, face) {
    const tx = Math.floor(x), tz = Math.floor(z);
    let t = tl(tx, tz), sx = tx, sz = tz;
    if (t !== 4 && t !== 5 && t !== 7 && t !== 11 && t !== 12) {
      // organic edges: read the tile a little way off, never far enough to move a path
      sx = Math.floor(x + (vn(x * 1.3, z * 1.3, 201) - 0.5) * 0.7);
      sz = Math.floor(z + (vn(x * 1.3, z * 1.3, 207) - 0.5) * 0.7);
      const q = tl(sx, sz);
      if (q !== 4 && q !== 5 && q !== 7 && q !== 11 && q !== 12) t = q;
    }
    if (BUILT[t] !== undefined) return [BUILT[t], 1];
    const reg = country(x, z), land = LAND[reg], deep = z < deepwildY ? (deepwildY - z) / deepwildY : -1;
    const big = vn(x * 0.11, z * 0.11, 231), small = vn(x * 0.45, z * 0.45, 233), grain = hash(face, tx * 31 + tz, 3);
    let hex, k = 0.95 + grain * 0.1 + (vn(x * 0.035, z * 0.035, 237) - 0.5) * 0.24;
    if (t === 0 || t === 9) {
      const i = Math.max(0, Math.min(3, Math.floor((big * 0.75 + small * 0.55 - 0.4) * 5.4)));
      hex = land.turf[i];
      // trodden verge beside a way, so the line of it reads from far off
      const near = wayNear(x, z, 0.5);
      if (near) { hex = near === 10 ? 0x403a2a : 0x4a3d29; k *= 0.95; }
      // fallen leaves and bare earth, a face here and there
      if (reg === 1 && grain > 0.9) hex = grain > 0.96 ? 0x66451f : 0x4e3a1e;
      else if ((reg === 0 || reg === 4) && small > 0.82) hex = land.mud;
    } else if (t === 8) {
      hex = reg === 2 ? PEAT[small > 0.5 ? 1 : 0] : land.mud;
      if (reg === 6 && small > 0.6) hex = 0x3b3835; // bone-pale dust
      if (reg === 2 && grain > 0.93) hex = 0x313a24; // sphagnum
    } else if (t === 6) {
      hex = grain > 0.72 ? shade(land.rock, 1.07) : grain < 0.2 ? shade(land.rock, 0.8) : shade(land.rock, 0.92);
      if (small > 0.66) hex = land.turf[2];
    } else if (t === 1) {
      hex = wayNear(x, z, 0.5) ? 0x26221a : 0x1f2620;
    } else {
      const c = WAY[t] || WAY[2];
      hex = c[grain < 0.3 ? 1 : grain > 0.82 ? 2 : 0];
      // the crown of a way is worn pale, its edges muddy
      if (t !== 3 && edgeOfWay(x, z)) k *= 0.8;
      if (t === 3 && (reg === 4 || reg === 2)) hex = grain > 0.6 ? 0x6f6c64 : grain > 0.3 ? 0x57534a : 0x7b735e; // shingle
    }
    // banks show their earth, and only the steepest faces of the high country their stone
    if (t !== 4 && t !== 5 && t !== 7 && t !== 10 && t !== 11) {
      if (slope > 1.15) hex = shade(land.rock, grain > 0.5 ? 0.92 : 0.8);
      else if (slope > 0.45 && waterNear(x, z)) hex = land.mud;
    }
    // the further north, the more the colour drains out and the ground splits
    if (deep > 0) {
      // sand, stone and soil alike go grey and dim
      hex = drain(hex, 0.3 + 0.5 * Math.min(1, deep * 1.6));
      k *= (t === 3 || t === 6 ? 0.78 : 0.96) - 0.14 * deep;
    }
    // the Deepwild line is a burnt, dead strip, fainter where it crosses a way
    const burnt = t === 1 ? 0 : burn(x, z);
    if (burnt) hex = mix(hex, grain > 0.75 ? 0x2e2722 : grain > 0.35 ? 0x1d1815 : 0x171310, burnt * (isWay(t) ? 0.68 : 0.94));
    // soft shade pooled under standing timber
    if (t === 0 || t === 8) {
      for (let q = 0; q < 4; q++) {
        const ox = Math.floor(x - 0.5) + (q & 1), oz = Math.floor(z - 0.5) + (q >> 1), o = objAt(ox, oz);
        if (o && (o.t === 'tree' || o.t === 'stump') && Math.hypot(x - ox - 0.5, z - oz - 0.5) < 0.85) { k *= 0.74; break; }
      }
    }
    return [hex, k];
  }
  const shade = (hex, k) => (Math.min(255, ((hex >> 16) & 255) * k) << 16) | (Math.min(255, ((hex >> 8) & 255) * k) << 8) | Math.min(255, (hex & 255) * k);
  const drain = (hex, a) => {
    const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255, y = r * 0.3 + g * 0.55 + b * 0.15;
    return (Math.round(r + (y - r) * a) << 16) | (Math.round(g + (y - g) * a) << 8) | Math.round(b + (y - b) * a);
  };
  const mix = (p, q, a) => {
    const at = (n) => Math.round(((p >> n) & 255) * (1 - a) + ((q >> n) & 255) * a) << n;
    return at(16) | at(8) | at(0);
  };
  const isWay = (t) => t === 2 || t === 10 || t === 11 || t === 7;
  function wayNear(x, z, r) {
    for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
      const t = tl(Math.floor(x + dx), Math.floor(z + dz));
      if (isWay(t)) return t;
    }
    return 0;
  }
  const waterNear = (x, z) => tl(Math.floor(x + 0.8), Math.floor(z)) === 1 || tl(Math.floor(x - 0.8), Math.floor(z)) === 1 || tl(Math.floor(x), Math.floor(z + 0.8)) === 1 || tl(Math.floor(x), Math.floor(z - 0.8)) === 1;
  function edgeOfWay(x, z) {
    for (const [dx, dz] of [[0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]]) if (!isWay(tl(Math.floor(x + dx), Math.floor(z + dz)))) return true;
    return false;
  }
  /** The mesh of one chunk of `size` tiles from (x0, z0), its vertices measured from that corner. */
  function* mesh(x0, z0, size) {
    const x1 = Math.min(W, x0 + size), z1 = Math.min(H, z0 + size), nx = (x1 - x0) * RES + 1, nz = (z1 - z0) * RES + 1;
    const V = new Float32Array(nx * nz * 3);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      // points are shaken off the grid by their place in the world, so neighbouring chunks still meet
      const gx = x0 * RES + i, gz = z0 * RES + j, k = (j * nx + i) * 3;
      const wx = gx / RES + (hash(gx, gz, 261) - 0.5) * 0.3, wz = gz / RES + (hash(gx, gz, 263) - 0.5) * 0.3;
      V[k] = wx - x0;
      V[k + 1] = hFine(wx, wz);
      V[k + 2] = wz - z0;
    }
    const n = (nx - 1) * (nz - 1) * 6, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
    let p = 0;
    const face = (a, b, c, id) => {
      const ax = V[a], ay = V[a + 1], az = V[a + 2], ux = V[b] - ax, uy = V[b + 1] - ay, uz = V[b + 2] - az, vx = V[c] - ax, vy = V[c + 1] - ay, vz = V[c + 2] - az;
      let mx = uy * vz - uz * vy, my = uz * vx - ux * vz, mz = ux * vy - uy * vx;
      const l = Math.hypot(mx, my, mz) || 1;
      mx /= l; my /= l; mz /= l;
      const [hex, k] = paint(x0 + ax + (ux + vx) / 3, z0 + az + (uz + vz) / 3, Math.hypot(mx, mz) / Math.max(0.05, my), id), c0 = rgb(hex);
      for (const q of [a, b, c]) {
        pos[p] = V[q]; pos[p + 1] = V[q + 1]; pos[p + 2] = V[q + 2];
        nor[p] = mx; nor[p + 1] = my; nor[p + 2] = mz;
        col[p] = c0[0] * k; col[p + 1] = c0[1] * k; col[p + 2] = c0[2] * k;
        p += 3;
      }
    };
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      if (!i && j === nz >> 1) yield; // painting a chunk is two slices of work
      const a = (j * nx + i) * 3, b = a + 3, c = a + nx * 3, d = c + 3, id = (z0 * RES + j) * 8191 + x0 * RES + i;
      // the diagonal turns at random, so the facets never line up into stripes
      if (hash(x0 * RES + i, z0 * RES + j, 267) < 0.5) { face(a, c, b, id * 2); face(b, c, d, id * 2 + 1); }
      else { face(a, c, d, id * 2); face(a, d, b, id * 2 + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeBoundingSphere();
    return g;
  }

  return { mesh, country, burn };
}

/* ---------- grass ---------- */
/* how much grows (share of tiles), how tall, and its colour, by country */
const SWARD = [[0.62, 0.85, 0x5a6030], [0.25, 0.95, 0x3a4a26], [0.6, 1.45, 0x615d30], [0.55, 0.7, 0x665632], [0.65, 1, 0x505f34], [0.3, 0.85, 0x645230], [0.09, 0.7, 0x625a4e], [0.07, 0.8, 0x524c4a]];

/** One tuft: a few narrow blades splaying from a point, dark at the root. */
export function tuftGeometry(THREE) {
  const pos = [], nor = [], col = [];
  for (let k = 0; k < 5; k++) {
    const a = k * 2.5, r = 0.03 + (k % 3) * 0.045, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const h = 0.22 + ((k * 7) % 5) * 0.05, lean = 0.07 + (k % 2) * 0.06, w = 0.042, sx = -Math.sin(a) * w, sz = Math.cos(a) * w;
    pos.push(x - sx, 0, z - sz, x + sx, 0, z + sz, x + Math.cos(a) * lean, h, z + Math.sin(a) * lean);
    // one upward normal for both faces
    nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    col.push(0.36, 0.36, 0.36, 0.36, 0.36, 0.36, 1, 1, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex([...Array(15).keys()]);
  return g;
}

/** Where the tufts of a chunk stand: [x, z, scaleXZ, scaleY, turn, r, g, b] each. */
export function tufts({ tl, objAt, vn }, ground, x0, z0, x1, z1, deepwildY) {
  const out = [];
  for (let y = z0; y < z1; y++) for (let x = x0; x < x1; x++) {
    const t = tl(x, y);
    if (t !== 0 && t !== 8 && t !== 6) continue;
    if (objAt(x, y)) continue;
    const reg = ground.country(x + 0.5, y + 0.5), [share, tall, hex] = SWARD[reg];
    // grass grows in drifts with bare ground between
    const drift = Math.max(0, Math.min(1, (vn(x * 0.17, y * 0.17, 271) - 0.34) * 3.4));
    let p = share * drift * 1.7;
    if (t === 8) p *= reg === 2 ? 0.7 : 0.25;
    if (t === 6) p *= 0.3;
    if (rnd(x, y, 273) >= p) continue;
    const q = rgb(hex), n = 1 + (rnd(x, y, 275) < drift * 0.8 ? 1 : 0) + (rnd(x, y, 277) < drift * 0.35 ? 1 : 0);
    const dead = y < deepwildY ? 1 - (0.3 * (deepwildY - y)) / deepwildY : 1;
    for (let k = 0; k < n; k++) {
      const s = 0.75 + rnd(x, y, 280 + k) * 0.6, c = (0.8 + rnd(x, y, 290 + k) * 0.4) * dead;
      const px = x + 0.15 + rnd(x, y, 300 + k) * 0.7, pz = y + 0.15 + rnd(x, y, 310 + k) * 0.7;
      if (ground.burn?.(px, pz) > 0.2) continue; // nothing grows on the burnt line
      out.push([px, pz, s, s * tall, rnd(x, y, 320 + k) * 6.28, q[0] * c, q[1] * c, q[2] * c]);
    }
  }
  return out;
}
