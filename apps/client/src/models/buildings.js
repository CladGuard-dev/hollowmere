// The architecture of the realm: houses in three manners (rough stone and thatch in the villages, jettied
// timber and shingle in the towns, dressed stone and slate in the cities), the forge sheds, each town's one
// landmark, the city walls and the Exchange. Everything is painted into the chunk's shared materials.
import { paints, mute, shadeHex } from './paint.js';

/** Where a wall is cut when you step inside: everything above lifts away with the roof. */
export const CUT = 1.15;
const F1 = 2.0; // floor of the upper storey, level with the top of a doorway
const GIRTH = 1.16, TALL = 1.38; // how much the landmarks are drawn up

const BEAM = 0x34261a, BEAM2 = 0x45321f, IRON = 0x2b2a2c, GILT = 0xb08a3c, DARK = 0x17120e;
const DAUB = [0x938262, 0x877a62, 0x998466, 0x7e7058], PLASTER = [0xa69a7e, 0x9c8a6c, 0x918c7a, 0xa08872];
const FIELD = [0x827a6c, 0x726c62, 0x8c8272], ASHLAR = [0x938f89, 0x85827e, 0x9a9184];
const THATCH = [0x6e603f, 0x63583e, 0x746341, 0x5a513b], SHINGLE = [0x7e4c39, 0x6b5442, 0x74493a, 0x5d5348], SLATE = [0x565d6a, 0x4b505c, 0x5f5a62];
const SHUTTER = [0x54302a, 0x35473a, 0x2f3d4c, 0x5c4a30], MOSS = 0x4f5c2c;

/* what stands out above each place, and the kind of house it rises from */
export const LANDMARK = {
  Aldermere: ['belfry', 'bank'], Kestrelgate: ['watch', 'bank'], Brackenford: ['chapel', 'bank'], Duskwater: ['beacon', 'inn'],
  Embervale: ['kilns', 'shop'], Stonereach: ['keep', 'bank'], Thistlecombe: ['mill', 'inn'],
};

const pick = (a, t) => a[Math.min(a.length - 1, Math.floor(t * a.length))];
const mix = (a, b, t) => {
  const f = (s) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (f(16) << 16) | (f(8) << 8) | f(0);
};
const slab = (p, a, b, y0, y1, z0, z1, hex, o) => p.box((a + b) / 2, (y0 + y1) / 2, (z0 + z1) / 2, b - a, y1 - y0, z1 - z0, hex, o);

export function architecture(env) {
  const { mats, hash, tl, obj, W, sigilOf, settlement } = env;
  const free = (x, y) => { const t = tl(x, y); return (t === 0 || t === 2 || t === 3 || t === 6 || t === 8 || t === 10 || t === 11) && !obj[y * W + x]; };
  const pigment = (name, s = 0.6, k = 0.72) => mute(parseInt(sigilOf(name).bg.slice(1), 16), s, k);

  /* ---------- facts about a house, all fixed by where it stands ---------- */
  function info(rect, type) {
    const [x0, y0] = rect, r = (k) => hash(x0, y0, 900 + k);
    const style = type === 'village' ? 'village' : type === 'town' ? 'town' : 'city';
    const wallH = style === 'village' ? 1.82 + r(1) * 0.3 : style === 'town' ? 2.88 + r(1) * 0.34 : 3.05 + r(1) * 0.45;
    return { style, wallH, r, thatch: style === 'village' };
  }

  /* the four walls, each as a frame: origin at the middle of its outer face, +z outward, x along it */
  function sides([x0, y0, x1, y1], door) {
    const w = x1 - x0 + 1, d = y1 - y0 + 1;
    return [[0, 1, x0 + w / 2, y1 + 1, w, false], [0, -1, x0 + w / 2, y0, w, false], [1, 0, x1 + 1, y0 + d / 2, d, true], [-1, 0, x0, y0 + d / 2, d, true]].map(([nx, ny, ox, oz, len, inner]) => {
      const yaw = Math.atan2(nx, ny), ax = Math.round(Math.cos(yaw)), az = Math.round(-Math.sin(yaw));
      const du = door && door.nx === nx && door.ny === ny ? (door.x + 0.5 - ox) * ax + (door.y + 0.5 - oz) * az : null;
      const at = (u, z) => [ox + ax * u + nx * z, oz + az * u + ny * z];
      /* the walkable tile just outside position u */
      const outside = (u) => { const [px, pz] = at(u, 0.5); return [Math.floor(px), Math.floor(pz)]; };
      return { nx, ny, ox, oz, len, yaw, du, at, outside, half: inner ? len / 2 - 1 : len / 2 };
    });
  }
  /* wall stretches along a side, with the doorway left out */
  const runs = (s) => (s.du === null ? [[-s.half, s.half]] : [[-s.half, s.du - 0.5], [s.du + 0.5, s.half]].filter(([p, q]) => q - p > 0.01));
  const corners = ([x0, y0, x1, y1]) => [[x0 + 0.02, y0 + 0.02], [x1 + 0.98, y0 + 0.02], [x0 + 0.02, y1 + 0.98], [x1 + 0.98, y1 + 0.98]];

  /* ---------- windows ---------- */
  function window_(L, u, y, w, h, z, o, ch, s) {
    const P = L.plain;
    P.plate(u, y, z + 0.04, w + 0.12, h + 0.12, BEAM);
    L.win.plate(u, y, z + 0.055, w, h, 0xffffff);
    P.plate(u, y, z + 0.072, 0.035, h, BEAM); P.plate(u, y + h * 0.1, z + 0.072, w, 0.035, BEAM);
    L.stone.box(u, y - h / 2 - 0.08, z + 0.07, w + 0.22, 0.07, 0.14, 0x8d857a);
    if (o.arch) for (const d of [-1, 1]) L.stone.box(u + d * w * 0.27, y + h / 2 + 0.12, z + 0.04, w * 0.66, 0.11, 0.1, 0x77736c, { rz: -d * 0.42 });
    if (o.shutter) for (const d of [-1, 1]) {
      const sw = w * 0.52, x = u + d * (w / 2 + 0.07 + sw / 2), lean = o.crooked && d > 0 ? 0.1 : 0;
      P.box(x, y, z + 0.045, sw, h + 0.04, 0.045, o.shutter, { rz: lean });
      for (const k of [-0.3, 0.3]) P.plate(x - Math.sin(lean) * k * h, y + k * h, z + 0.073, sw, 0.04, shadeHex(o.shutter, 0.6));
    }
    if (o.bars) for (let k = -1; k <= 1; k++) P.box(u + k * w * 0.28, y, z + 0.1, 0.028, h + 0.08, 0.028, IRON);
    ch.windows.push(s.at(u, z - 0.02));
  }

  /* ---------- walls ---------- */
  function walls(hi, inf, rect, sd, L, U, C, ch) {
    const { style, wallH, r, kind } = inf, bank = kind === 'bank';
    const village = style === 'village', town = style === 'town', city = style === 'city';
    const rough = village && (r(2) < 0.4 || bank), daub = pick(DAUB, r(3)), plaster = pick(PLASTER, r(3));
    const stone = pick(city ? ASHLAR : FIELD, r(4));
    const shutter = r(5) < 0.62 && !bank ? pick(SHUTTER, r(6)) : null, jet = town ? 0.14 : 0;
    const lh = Math.min(1.95, wallH - 0.08);
    /* lower and upper are painted side by side, so both layers take the wall's frame */
    const both = (s, fn) => L.frame(s, () => U.frame(s, () => C.frame(s, fn)));
    sd.forEach((s, n) => both(s, () => {
      /* below the cut: always standing */
      for (const [a, b] of runs(s)) {
        if (village && !rough) {
          slab(L.stone, a, b, 0, 0.46, -1, 0.04, stone, { grime: 0.25 });
          slab(L.plain, a, b, 0.46, CUT, -0.99, 0, daub, { grime: 0.18, noTop: true });
        } else {
          slab(L.stone, a, b, 0, CUT, -1, 0, stone, { grime: 0.24, noTop: true });
          slab(L.stone, a, b, 0, 0.2, -0.04, city ? 0.09 : 0.06, shadeHex(stone, 0.72));
        }
        /* stones standing proud of a rough wall */
        if (village && b - a > 0.45) for (let k = 0; k < (b - a) * (rough ? 4 : 2); k++) {
          const h1 = hash(hi, n * 31 + k, 911), h2 = hash(k, hi + n, 912), y = 0.1 + h2 * (rough ? 0.85 : 0.28);
          L.stone.box(a + 0.18 + h1 * (b - a - 0.36), y, 0.015, 0.16 + h1 * 0.18, 0.1 + hash(k, n, 913) * 0.09, 0.08, shadeHex(stone, 0.82 + h2 * 0.36), { rz: (h1 - 0.5) * 0.25 });
        }
        /* the neat top of a cut wall: two courses of coping stones either side of a dark core. Painted apart,
           because the upper walls hide it until the house is opened up. */
        slab(C.plain, a, b, CUT - 0.03, CUT + 0.012, -0.985, -0.015, 0x231d18, { jit: 0 });
        for (const [z0, z1, row] of [[-0.3, -0.03, 0], [-0.98, -0.74, 1]]) {
          for (let u = a, k = 0; u < b - 0.02; k++) {
            const v = Math.min(b, u + 0.34 + hash(hi + k, n * 3 + row, 909) * 0.3);
            slab(C.plain, u + 0.012, v - 0.012, CUT, CUT + 0.055, z0, z1, shadeHex(city ? 0x413f3d : 0x3d362e, (row ? 1.08 : 0.82) + hash(k, hi + n + row, 910) * 0.26), { jit: 0.02 });
            u = v;
          }
        }
      }
      if (s.du !== null) for (const d of [-0.55, 0.55]) L.plain.box(s.du + d, CUT / 2, 0.02, 0.13, CUT, 0.13, BEAM);
      /* above the cut: lifts away with the roof */
      for (const [a, b] of runs(s)) {
        if (village) slab(rough ? U.stone : U.plain, a, b, CUT, wallH, -0.99, 0, rough ? stone : daub);
        else slab(U.stone, a, b, CUT, town ? F1 : wallH, -1, 0, stone);
      }
      if (s.du !== null && !town) slab(village && !rough ? U.plain : U.stone, s.du - 0.5, s.du + 0.5, lh, wallH, -0.99, -0.01, village && !rough ? daub : stone);
      const ends = s.half - 0.09;
      if (village) {
        /* crude posts, a head beam and here and there a brace */
        if (!rough) {
          const bays = Math.max(1, Math.round(ends));
          for (let k = 0; k <= bays; k++) {
            const u = -ends + k * 2 * ends / bays;
            if (s.du !== null && Math.abs(u - s.du) < 0.65) continue;
            const lean = (hash(hi, k + n * 9, 915) - 0.5) * 0.07;
            L.plain.box(u, (CUT + 0.46) / 2, 0.02, 0.13, CUT - 0.46, 0.08, BEAM, { rz: lean });
            U.plain.box(u, (CUT + wallH) / 2, 0.02, 0.13, wallH - CUT, 0.08, BEAM, { rz: lean });
          }
          if (s.half > 1.4) U.plain.beam([-ends, CUT, 0.02], [-ends + 0.7, wallH - 0.12, 0.02], 0.09, BEAM);
        }
        U.plain.box(0, wallH - 0.07, 0.04, s.half * 2 + 0.1, 0.14, 0.1, BEAM);
      } else if (town) {
        /* the upper storey jetties out over joist ends and brackets */
        const h = s.half + jet;
        slab(U.plain, -h, h, F1, wallH, -1, jet, plaster);
        U.plain.box(0, F1 + 0.02, jet + 0.015, h * 2 + 0.04, 0.15, 0.09, BEAM);
        U.plain.box(0, wallH - 0.07, jet + 0.015, h * 2 + 0.04, 0.14, 0.09, BEAM);
        const bays = Math.max(2, Math.round(h * 2 / 1.05)), step = (h * 2 - 0.14) / bays;
        for (let k = 0; k <= bays; k++) {
          const u = -h + 0.07 + k * step;
          U.plain.box(u, (F1 + wallH) / 2, jet + 0.012, 0.11, wallH - F1, 0.075, BEAM);
          if (s.du === null || Math.abs(u - s.du) > 0.6) U.plain.beam([u, F1 - 0.34, 0.03], [u, F1 - 0.05, jet - 0.01], 0.09, BEAM2);
        }
        for (const [k, d] of [[0, 1], [bays - 1, -1]]) {
          const a = -h + 0.07 + k * step, b = a + step;
          U.plain.beam([d > 0 ? a : b, F1 + 0.08, jet + 0.012], [d > 0 ? b : a, wallH - 0.12, jet + 0.012], 0.085, BEAM);
        }
      } else {
        /* quoins, a string course and a cornice */
        for (let k = 0, y = 0.34; y < wallH - 0.2; y += 0.3, k++) for (const d of [-1, 1]) {
          const w = k % 2 ? 0.42 : 0.26;
          (y < CUT ? L : U).stone.box(d * (s.len / 2 - w / 2 + 0.035), y, 0.012, w, 0.22, 0.07, 0xa8a298);
        }
        slab(U.stone, -s.half - 0.06, s.half + 0.06, F1 - 0.06, F1 + 0.08, -0.1, 0.09, 0xa29c92);
        slab(U.stone, -s.half - 0.1, s.half + 0.1, wallH - 0.16, wallH, -0.1, 0.14, 0x716d68);
        /* buttresses near the ends of the long walls */
        if (s.len >= 6) for (const d of [-1, 1]) {
          const u = d * (s.len / 2 - 0.62);
          if (s.du !== null && Math.abs(u - s.du) < 0.8) continue;
          L.stone.box(u, CUT / 2, 0.11, 0.34, CUT, 0.24, 0x6f6b66, { grime: 0.2 });
          U.stone.box(u, (CUT + F1) / 2, 0.09, 0.3, F1 - CUT, 0.2, 0x77736d);
          U.stone.box(u, F1 + 0.2, 0.05, 0.28, 0.42, 0.14, 0x77736d, { top: 0.6 });
        }
      }
      /* windows: ground floor under the cut, upper floor above it */
      const tiles = Math.round(s.len);
      for (let k = 1; k < tiles - 1; k++) {
        const u = -s.len / 2 + 0.5 + k, q = hash(hi * 7 + n, k, 917);
        if (s.du !== null && Math.abs(u - s.du) < 0.9) continue;
        const crooked = hash(k, hi, 918) > 0.8;
        if (village) { if (q > 0.55) window_(U, u, 1.46, 0.34, 0.34, 0.02, { shutter, crooked }, ch, s); continue; }
        const [tx, ty] = s.outside(u);
        if (q > (bank ? 0.3 : 0.45)) window_(L, u, 0.72, 0.36, 0.44, 0.02, { bars: bank, shutter: city ? null : shutter, crooked, arch: city }, ch, s);
        else if (free(tx, ty) && hash(k, hi + n, 919) > 0.72) L.plain.lump(u, 0.12, 0.05, 0.34, 0.24, 0.1, 0x3c4a24, k + hi);
        if (hash(k, hi * 3 + n, 920) > 0.3) window_(U, u, town ? (F1 + wallH) / 2 + 0.01 : F1 + (wallH - F1) * 0.45, 0.34, 0.44, jet + 0.02, { shutter, crooked, arch: city }, ch, s);
      }
      /* damp and creeper up the foot of old walls */
      if (hash(hi, n, 921) > (village ? 0.35 : 0.65)) {
        const u0 = (hash(n, hi, 922) - 0.5) * s.half;
        if (s.du === null || Math.abs(u0 - s.du) > 1.1) for (let k = 0; k < 5; k++) {
          const y = 0.08 + hash(k, hi, 923) * (kind === 'elder' ? 1 : 0.5);
          L.plain.lump(u0 + (hash(k, n, 924) - 0.5) * (1.1 - y * 0.6), y, 0.03, 0.14, 0.12, 0.07, k % 3 ? MOSS : 0x3d4a22, k + n);
        }
      }
    }));
    /* the corner posts that hold it together */
    if (village || town) both(null, () => {
      for (const [x, z] of corners(rect)) {
        const w = village ? 0.2 : 0.14;
        L.plain.box(x, CUT / 2, z, w, CUT, w, BEAM);
        if (village) U.plain.box(x, (CUT + wallH) / 2, z, w, wallH - CUT, w, BEAM);
      }
    });
    return { jet, plaster: village ? (rough ? stone : daub) : town ? plaster : stone, gableStone: rough || city };
  }

  /* ---------- roofs ---------- */
  /* both slopes, in courses that overlap; `sag` lets an old ridge droop */
  function pitched(P, len, half, eaveY, rise, o) {
    const { colour, seed, lift, sag, courses, over, moss, ragged } = o;
    const k = rise / half, out = half + over, nu = Math.max(3, Math.round(len / (ragged ? 0.34 : 0.55)));
    const x = (u) => -len / 2 + u * len;
    const y = (u, v) => eaveY + rise - v * (rise + over * k) - sag * Math.sin(u * Math.PI) * (1 - v * 0.55) + (u > 0.01 && u < 0.99 && v > 0 ? (hash(Math.round(u * nu), Math.round(v * courses), seed) - 0.5) * lift * 0.9 : 0);
    for (const s of [-1, 1]) for (let c = 0; c < courses; c++) {
      const v0 = c / courses, v1 = (c + 1) / courses;
      for (let i = 0; i < nu; i++) {
        const a = i / nu, b = (i + 1) / nu;
        let col = shadeHex(colour, ragged ? 0.93 + hash(i + c * 17, seed + s * 5, 931) * 0.13 : 0.84 + hash(i + c * 17, seed + s * 5, 931) * 0.3);
        /* moss gathers in ragged patches low on the slope, never in neat rectangles */
        if (hash(Math.floor(i / 3), s * 3 + seed, 932) < moss * 2.5 && hash(i, c * 7 + s + seed, 936) < v1) col = mix(col, MOSS, 0.18 + hash(c, i + seed, 937) * 0.3);
        const p = (u, v, up) => [x(u), y(u, v) + up, s * v * out];
        const lo0 = p(a, v1, lift), lo1 = p(b, v1, lift), hi1 = p(b, v0, 0.005), hi0 = p(a, v0, 0.005);
        if (s > 0) P.quad(lo0, lo1, hi1, hi0, col, 0.05, [0.82, 0.82, 1.05, 1.05]);
        else P.quad(lo1, lo0, hi0, hi1, col, 0.05, [0.82, 0.82, 1.05, 1.05]);
        /* the thick edge of the course, in its own shadow */
        const d0 = p(a, v1, -0.015), d1 = p(b, v1, -0.015), edge = shadeHex(col, ragged ? 0.74 : 0.55);
        if (s > 0) P.quad(d0, d1, lo1, lo0, edge); else P.quad(d1, d0, lo0, lo1, edge);
        if (ragged && c === courses - 1) for (let t = 0; t < 2; t++) {
          const m = a + (b - a) * (t * 0.5 + 0.25), drop = 0.07 + hash(i * 2 + t, seed + s, 933) * 0.17;
          const l = p(a + (b - a) * t * 0.5, v1, lift - 0.02), rr = p(a + (b - a) * (t + 1) * 0.5, v1, lift - 0.02), tip = p(m, v1, lift - drop);
          P.tri(l, tip, rr, shadeHex(col, 0.75)); P.tri(l, rr, tip, shadeHex(col, 0.75));
        }
        /* loose straws lying down the slope, which is what tells thatch from boards */
        if (ragged) for (let t = 0; t < 2; t++) {
          const h1 = hash(i * 3 + t, c * 5 + seed + s, 934), h2 = hash(c * 7 + t, i + seed * 3 + s, 935);
          const u = a + (b - a) * (0.1 + h1 * 0.7), uw = 0.03 / len, top = v0 + (v1 - v0) * h2 * 0.35, foot = v1 + (v1 - v0) * (h1 * 0.22 - 0.08);
          const on = (u, v) => p(u, v, lift * Math.min(1, (v - v0) / (v1 - v0)) + 0.022), tone = shadeHex(col, h2 > 0.5 ? 1.2 : 0.72);
          const q = [on(u, foot), on(u + uw, foot), on(u + uw * 0.6, top), on(u, top)];
          if (s > 0) P.quad(q[0], q[1], q[2], q[3], tone); else P.quad(q[1], q[0], q[3], q[2], tone);
        }
      }
    }
    return y;
  }
  function roof(hi, inf, rect, U, ch, wallInfo, gy) {
    const [x0, y0, x1, y1] = rect, { style, wallH, r, thatch, kind } = inf, jet = wallInfo.jet;
    const w = x1 - x0 + 1 + jet * 2, d = y1 - y0 + 1 + jet * 2, cx = (x0 + x1 + 1) / 2, cz = (y0 + y1 + 1) / 2;
    const alongX = w >= d, len = alongX ? w : d, span = alongX ? d : w, half = span / 2;
    const rise = thatch ? half * (0.74 + r(7) * 0.16) + 0.3 : style === 'town' ? half * (0.7 + r(7) * 0.22) + 0.25 : half * (0.82 + r(7) * 0.2) + 0.35;
    const colour = thatch ? pick(THATCH, r(8)) : style === 'town' ? pick(SHINGLE, r(8)) : pick(SLATE, r(8));
    const seed = hi * 13 + 7, over = thatch ? 0.42 : 0.3, sag = thatch ? 0.1 + r(9) * 0.14 : r(9) < 0.3 ? 0.09 : 0.015;
    const ridge = wallH + rise;
    U.at(cx, gy, cz, alongX ? 0 : Math.PI / 2, () => {
      const R = thatch ? U.thatch : U.shingle, out = len + (thatch ? 0.5 : 0.4), k = rise / half;
      const y = pitched(R, out, half, wallH, rise, { colour, seed, lift: thatch ? 0.085 : 0.035, sag, courses: thatch ? 4 : 5, over, ragged: thatch, moss: thatch ? 0.1 : 0.07 });
      /* verges */
      for (const e of [-1, 1]) for (const s of [-1, 1]) {
        const a = [e * out / 2, ridge - 0.02, 0], b = [e * out / 2, wallH - over * k, s * (half + over)];
        if (thatch) U.thatch.beam(a, b, 0.19, shadeHex(colour, 0.62)); else U.plain.beam(a, b, 0.13, BEAM);
      }
      /* ridge */
      for (let i = 0; i < 6; i++) {
        const a = [-out / 2 + i * out / 6, y(i / 6, 0) + 0.04, 0], b = [-out / 2 + (i + 1) * out / 6, y((i + 1) / 6, 0) + 0.04, 0];
        if (thatch) {
          U.thatch.beam(a, b, 0.25, shadeHex(colour, 0.7));
          U.plain.beam([a[0], a[1] - 0.02, -0.19], [a[0] + 0.14, a[1] + 0.2, 0.08], 0.04, BEAM2);
          U.plain.beam([a[0], a[1] - 0.02, 0.19], [a[0] + 0.14, a[1] + 0.2, -0.08], 0.04, BEAM2);
        } else U.plain.beam(a, b, 0.14, style === 'city' ? 0x34363c : 0x3f2a20);
      }
      /* gable walls */
      const g = wallInfo.gableStone ? U.stone : U.plain, gx = len / 2;
      for (const e of [-1, 1]) {
        const a = [e * gx, wallH, half], b = [e * gx, wallH, -half], c = [e * gx, ridge - 0.04, 0];
        if (e > 0) g.tri(a, b, c, wallInfo.plaster); else g.tri(b, a, c, wallInfo.plaster);
        if (!wallInfo.gableStone) {
          U.plain.box(e * gx, wallH + 0.04, 0, 0.11, 0.13, span, BEAM);
          U.plain.box(e * gx, wallH + rise * 0.45, 0, 0.09, rise * 0.9, 0.11, BEAM);
          for (const s of [-1, 1]) U.plain.beam([e * gx, wallH + 0.06, s * half * 0.62], [e * gx, wallH + rise * 0.55, 0], 0.09, BEAM);
        }
        if (r(10 + e) > 0.35) {
          U.plain.box(e * (gx + 0.03), wallH + rise * 0.34, 0.27, 0.04, 0.38, 0.34, BEAM);
          U.win.box(e * (gx + 0.052), wallH + rise * 0.34, 0.27, 0.02, 0.28, 0.24, 0xffffff);
          U.plain.box(e * (gx + 0.068), wallH + rise * 0.34, 0.27, 0.02, 0.3, 0.03, BEAM);
        }
      }
      /* dormers on the steeper town and city roofs */
      if (!thatch && len >= 5.5 && (style === 'city' || r(11) < 0.45)) {
        const s = r(12) < 0.5 ? -1 : 1, us = style === 'city' && len > 6.5 ? [0.28, 0.72] : [r(13) < 0.5 ? 0.32 : 0.68];
        for (const u of us) {
          const v = 0.6, z = s * v * (half + over), base = y(u, v) - 0.04, x = -out / 2 + u * out;
          U.at(x, base, z, s > 0 ? 0 : Math.PI, () => {
            U.plain.box(0, 0.24, -0.28, 0.66, 0.6, 0.66, wallInfo.plaster);
            U.plain.box(0, 0.26, 0.065, 0.42, 0.44, 0.03, BEAM); U.win.box(0, 0.26, 0.085, 0.32, 0.34, 0.02, 0xffffff); U.plain.box(0, 0.26, 0.1, 0.035, 0.34, 0.02, BEAM);
            U.plain.tri([-0.33, 0.54, 0.05], [0.33, 0.54, 0.05], [0, 0.82, 0.05], wallInfo.plaster);
            for (const q of [-1, 1]) {
              const a = [q * 0.46, 0.48, 0.18], b = [0, 0.9, 0.18], c = [0, 0.9, -0.68], e = [q * 0.46, 0.48, -0.55];
              if (q > 0) U.shingle.quad(a, e, c, b, shadeHex(colour, 0.92)); else U.shingle.quad(a, b, c, e, shadeHex(colour, 0.92));
              U.plain.beam(a, b, 0.07, BEAM);
            }
          });
        }
      }
      /* chimneys */
      const smokes = [];
      const stack = (x, z, big) => {
        const top = ridge + (style === 'city' ? 0.8 : 0.45) + (big ? 0.25 : 0), foot = wallH + rise * (1 - Math.abs(z) / half) - 0.35;
        const hex = style === 'town' ? 0x8a5a48 : style === 'city' ? 0x8b857d : 0x7d766a, s = big ? 0.66 : 0.5;
        U.stone.box(x, (foot + top) / 2, z, s, top - foot, s * 0.9, hex, { top: thatch ? 0.82 : 1, rz: thatch ? (r(15) - 0.5) * 0.08 : 0 });
        U.stone.box(x, top + 0.05, z, s * 1.18, 0.12, s * 1.05, shadeHex(hex, 0.7));
        if (style !== 'village') for (const q of [-0.13, 0.13]) U.plain.cyl(x + q, top + 0.1, z, 0.085, 0.065, top + 0.34, 6, 0x6e4232);
        smokes.push([x, top + 0.4, z]);
      };
      const side = r(14) < 0.5 ? -1 : 1;
      stack(side * len * 0.27, (r(16) - 0.5) * half * 0.5, kind === 'inn');
      if (style === 'city' || (kind === 'inn' && r(17) < 0.7)) stack(-side * (len / 2 - 0.45), 0, false);
      if (kind === 'inn' || r(18) < 0.22) { const [x, sy, z] = smokes[0]; ch.emitters.push([alongX ? cx + x : cx + z, gy + sy, alongX ? cz + z : cz - x, 0.3]); }
    });
  }

  /* ---------- hanging signs, one shape a trade ---------- */
  function emblem(P, kind, x, s) {
    /* drawn in the board's plane (z along it, y up), a hair proud of face x */
    const gold = 0xc9a24e, steel = 0xb9bec4, bone = 0xd9cdb0;
    const b = (y, z, h, w, hex, rx) => P.box(x + s * 0.008, y, z, 0.03, h, w, hex, rx ? { rx } : undefined);
    if (kind === 'inn') { b(-0.02, -0.04, 0.27, 0.2, gold); b(0.14, -0.04, 0.07, 0.24, bone); b(0.06, 0.12, 0.04, 0.1, gold); b(-0.09, 0.12, 0.04, 0.1, gold); b(-0.015, 0.16, 0.19, 0.04, gold); }
    else if (kind === 'shop') { b(0.12, 0, 0.035, 0.36, steel); b(0, 0, 0.26, 0.035, steel); for (const q of [-0.16, 0.16]) { b(0.03, q, 0.17, 0.018, steel); b(-0.07, q, 0.05, 0.16, gold); } b(-0.15, 0, 0.04, 0.2, steel); }
    else if (kind === 'bank') { b(0.14, 0, 0.05, 0.18, gold); b(0.03, 0, 0.05, 0.18, gold); b(0.085, -0.09, 0.14, 0.05, gold); b(0.085, 0.09, 0.14, 0.05, gold); b(-0.09, 0, 0.2, 0.05, gold); b(-0.17, 0.05, 0.045, 0.1, gold); b(-0.1, 0.045, 0.04, 0.08, gold); }
    else if (kind === 'smithy') { b(-0.03, 0, 0.08, 0.32, steel); b(-0.01, 0.2, 0.045, 0.11, steel); b(-0.11, -0.01, 0.09, 0.11, steel); b(-0.17, -0.01, 0.045, 0.25, steel); b(0.12, -0.02, 0.07, 0.15, steel, 0.5); b(0.08, 0.08, 0.04, 0.2, 0x8a6238, 0.5); }
    else if (kind === 'elder') { b(-0.04, -0.09, 0.22, 0.17, bone, -0.12); b(-0.04, 0.09, 0.22, 0.17, bone, 0.12); b(-0.04, 0, 0.26, 0.025, 0x5a3420); for (const y of [0.01, -0.06]) for (const q of [-0.09, 0.09]) b(y, q, 0.016, 0.12, 0x4a3a2a); b(0.15, 0, 0.07, 0.07, gold); }
  }
  /* a bracket out from the wall at height `top`, its board hung across the street */
  function sign(L, kind, u, top, settle) {
    const P = L.plain, paint = pigment(settle, 0.5, 0.62);
    P.box(u, top, 0.36, 0.07, 0.07, 0.72, IRON); P.beam([u, top - 0.3, 0.02], [u, top - 0.02, 0.36], 0.045, IRON);
    for (const z of [0.22, 0.6]) P.box(u, top - 0.08, z, 0.02, 0.1, 0.02, IRON);
    P.at(u, top - 0.4, 0.41, 0, () => {
      P.box(0, 0, 0, 0.07, 0.54, 0.52, 0x2c1f13);
      for (const s of [-1, 1]) {
        P.box(s * 0.037, 0, 0, 0.006, 0.46, 0.44, paint, { jit: 0.03 });
        emblem(P, kind, s * 0.042, s);
      }
    });
  }

  /* ---------- dressing against the walls that says what trade is inside ---------- */
  function barrel(P, x, z, h = 0.56, r = 0.19, y = 0) {
    P.cyl(x, y, z, r * 0.86, r, y + h / 2, 9, 0x6b4b2e, { open: true }); P.cyl(x, y + h / 2, z, r, r * 0.86, y + h, 9, 0x6b4b2e, { cap: 0x553a22 });
    for (const q of [h * 0.2, h * 0.76]) P.cyl(x, y + q, z, r * 0.99, r * 0.99, y + q + 0.035, 9, IRON, { open: true });
  }
  function frontage(hi, inf, sd, L, ch) {
    const { kind, style, r, wallH } = inf;
    const front = sd.find((s) => s.du !== null) || sd[0];
    const clear = (s, u) => { const [x, y] = s.outside(u); return free(x, y) && (s.du === null || Math.abs(u - s.du) > 0.9); };
    const slots = (s) => Array.from({ length: Math.round(s.len) - 1 }, (_, k) => -s.len / 2 + 1 + k).filter((u) => clear(s, u));
    const beside = slots(front).sort((a, b) => Math.abs(a - (front.du ?? 0)) - Math.abs(b - (front.du ?? 0)));
    const P = L.plain;
    L.frame(front, () => {
      if (front.du !== null) {
        L.stone.box(front.du, 0.04, 0.16, 1.15, 0.09, 0.34, 0x7d766b);
        if (kind === 'bank') {
          /* a stone doorway with a heavy lintel */
          for (const d of [-0.64, 0.64]) L.stone.box(front.du + d, CUT / 2, 0.09, 0.26, CUT, 0.2, 0xa49d92, { grime: 0.2 });
          for (const d of [-0.86, 0.86]) { P.box(front.du + d, 1.0, 0.13, 0.05, 0.05, 0.24, IRON); P.box(front.du + d, 0.87, 0.24, 0.13, 0.04, 0.13, IRON); L.win.box(front.du + d, 0.77, 0.24, 0.1, 0.15, 0.1, 0xffffff); }
        }
      }
      if (kind === 'inn') {
        if (beside[0] !== undefined) { barrel(P, beside[0] - 0.2, 0.22); barrel(P, beside[0] + 0.22, 0.2, 0.48, 0.17); }
        const u = beside[1];
        if (u !== undefined) { P.box(u, 0.32, 0.2, 0.9, 0.07, 0.3, 0x6a4a2e); for (const d of [-0.36, 0.36]) P.box(u + d, 0.16, 0.2, 0.08, 0.3, 0.26, BEAM); P.cyl(u + 0.2, 0.36, 0.2, 0.05, 0.05, 0.48, 7, 0x8a7a5a); }
      } else if (kind === 'shop') {
        const u = beside[0];
        if (u !== undefined) {
          /* a patched canvas hood over the wares */
          const cloth = pigment(inf.settle, 0.45, 0.6), y = Math.min(1.55, wallH - 0.35);
          for (let k = 0; k < 5; k++) {
            const a = u - 0.65 + k * 0.26, c = k % 2 ? 0x84755a : cloth, low = y - 0.22 - (k === 2 ? 0.05 : 0);
            P.quad([a, low, 0.55], [a + 0.26, low, 0.55], [a + 0.26, y + 0.08, 0.02], [a, y + 0.08, 0.02], c);
            P.quad([a, y + 0.08, 0.02], [a + 0.26, y + 0.08, 0.02], [a + 0.26, low, 0.55], [a, low, 0.55], shadeHex(c, 0.6));
            P.tri([a, low, 0.552], [a + 0.13, low - 0.14, 0.552], [a + 0.26, low, 0.552], c);
          }
          P.box(u - 0.28, 0.17, 0.22, 0.4, 0.34, 0.34, 0x74572f); P.box(u - 0.28, 0.45, 0.2, 0.3, 0.22, 0.28, 0x866a40, { ry: 0.3 });
          P.lump(u + 0.25, 0.18, 0.2, 0.2, 0.22, 0.18, 0x8d7c5c, hi); P.lump(u + 0.45, 0.12, 0.3, 0.15, 0.15, 0.15, 0x7c6c4e, hi + 3);
        }
      } else if (kind === 'elder') {
        for (const u of beside.slice(0, 2)) { L.stone.cyl(u, 0, 0.2, 0.11, 0.15, 0.26, 7, 0x6e5a48); P.lump(u, 0.34, 0.2, 0.16, 0.14, 0.16, 0x45562a, hi + 5); P.lump(u + 0.05, 0.43, 0.22, 0.05, 0.05, 0.05, 0x7a5a86, 2); }
      } else if (kind === 'house' && beside[0] !== undefined) {
        const u = beside[0];
        if (r(20) < 0.5) barrel(P, u, 0.22, 0.5, 0.18);
        else { P.box(u, 0.42, 0.14, 0.62, 0.17, 0.22, 0x4f3a26); for (let k = 0; k < 7; k++) P.lump(u - 0.25 + k * 0.085, 0.55, 0.14, 0.06, 0.07, 0.06, k % 3 ? 0x3f5228 : 0x87463e, k + hi); for (const d of [-0.26, 0.26]) P.box(u + d, 0.2, 0.14, 0.06, 0.36, 0.18, BEAM); }
      }
    });
    /* a lean-to stacked with firewood against one blind wall */
    if (!inf.feast && r(21) < (style === 'city' ? 0.2 : 0.55)) for (const s of sd) {
      if (s === front) continue;
      const u = slots(s).find((q) => Math.abs(q) < s.len / 2 - 1.2 && clear(s, q - 0.55) && clear(s, q + 0.55));
      if (u === undefined) continue;
      L.frame(s, () => {
        for (const d of [-0.72, 0.72]) P.box(u + d, 0.48, 0.4, 0.07, 0.96, 0.07, BEAM);
        for (let k = 0; k < 6; k++) {
          const a = u - 0.82 + k * 0.273, c = shadeHex(0x5c4430, 0.82 + hash(k, hi, 941) * 0.36);
          P.quad([a, 0.95, 0.5], [a + 0.265, 0.95, 0.5], [a + 0.265, 1.12, 0.01], [a, 1.12, 0.01], c);
        }
        for (let row = 0; row < 3; row++) for (let k = 0; k < 8 - row; k++) {
          const x = u - 0.6 + k * 0.17 + row * 0.085, y = 0.085 + row * 0.15, lean = hash(k, row + hi, 942) - 0.5;
          P.box(x, y, 0.16, 0.155, 0.145, 0.3, 0x4c3524, { rz: lean });
          P.box(x, y, 0.313, 0.1, 0.095, 0.008, 0xa68a5e, { rz: lean });
        }
      });
      break;
    }
  }

  /* a little pitched hood over a door */
  function porch(L, u, y, colour, thatch) {
    const R = thatch ? L.thatch : L.shingle;
    R.quad([u - 0.72, y - 0.12, 0.62], [u, y - 0.12, 0.62], [u, y + 0.3, 0.0], [u - 0.72, y + 0.06, 0.0], colour);
    R.quad([u, y - 0.12, 0.62], [u + 0.72, y - 0.12, 0.62], [u + 0.72, y + 0.06, 0.0], [u, y + 0.3, 0.0], shadeHex(colour, 0.88));
    L.plain.box(u, y - 0.15, 0.6, 1.46, 0.06, 0.07, BEAM);
    for (const d of [-0.66, 0.66]) { L.plain.beam([u + d, y - 0.55, 0.02], [u + d, y - 0.13, 0.55], 0.08, BEAM); L.plain.box(u + d, y - 0.11, 0.3, 0.07, 0.07, 0.62, BEAM); }
  }

  /* ---------- landmarks: a tower standing on one corner of a house's own walls ---------- */
  function landmark(type, S, ch, settle, world) {
    const x = 0, z = 0;
    const P = S.plain, St = S.stone, Sh = S.shingle;
    const square = (y0, y1, w, hex, o) => St.box(x, (y0 + y1) / 2, z, w, y1 - y0, w, hex, o);
    const smoke = (dx, y, dz, rate) => ch.emitters.push([...world(dx, y, dz), rate]);
    const flag = pigment(settle);
    if (type === 'belfry') {
      square(0, 6.2, 1.12, 0x99948c, { grime: 0.3 });
      for (const y of [2.0, 4.1, 6.2]) square(y - 0.07, y + 0.09, 1.3, 0x6f6b66);
      for (const y of [3.0, 5.1]) for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { S.win.box(x + a * 0.565, y, z + b * 0.565, a ? 0.03 : 0.2, 0.55, a ? 0.2 : 0.03, 0xffffff); St.box(x + a * 0.57, y + 0.36, z + b * 0.57, a ? 0.08 : 0.36, 0.14, a ? 0.36 : 0.08, 0x77736c); }
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) St.box(x + a * 0.45, 6.85, z + b * 0.45, 0.24, 1.3, 0.24, 0x99948c);
      P.cyl(x, 6.55, z, 0.33, 0.2, 7.05, 9, 0x7a6234); P.box(x, 7.15, z, 0.9, 0.1, 0.1, BEAM);
      square(7.5, 7.72, 1.3, 0x6f6b66);
      Sh.cyl(x, 7.7, z, 0.95, 0.02, 10.4, 8, 0x3d5458);
      P.box(x, 10.55, z, 0.04, 0.5, 0.04, GILT); P.lump(x, 10.45, z, 0.11, 0.11, 0.11, GILT, 2, 0.05);
    } else if (type === 'watch') {
      St.cyl(x, 0, z, 0.74, 0.62, 6.0, 8, 0x8e877c, { grime: 0.3 });
      for (const y of [2.1, 4.1]) St.cyl(x, y, z, 0.74, 0.74, y + 0.14, 8, 0x6f6a62, { open: true });
      for (const y of [3.0, 5.0]) for (const [a, b] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) P.box(x + a * 0.64, y, z + b * 0.64, a ? 0.04 : 0.11, 0.5, a ? 0.11 : 0.04, DARK);
      St.cyl(x, 6.0, z, 0.66, 0.96, 6.45, 8, 0x77716a, { open: true }); St.cyl(x, 6.45, z, 0.96, 0.96, 6.75, 8, 0x8e877c, { cap: 0x55504a });
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; St.box(x + Math.cos(a) * 0.82, 6.93, z + Math.sin(a) * 0.82, 0.27, 0.36, 0.27, 0x8e877c, { ry: -a }); }
      /* the kestrel of the gate, wings raised */
      St.cyl(x, 6.75, z, 0.18, 0.13, 7.55, 6, 0x77716a);
      kestrel(P, x, 7.95, z, 1.7);
    } else if (type === 'chapel') {
      square(0, 3.3, 1.14, 0x8c8477, { grime: 0.3 }); square(3.22, 3.42, 1.32, 0x6e685e);
      P.box(x, 4.2, z, 1.02, 1.6, 1.02, 0x9c9076);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) P.box(x + a * 0.5, 4.2, z + b * 0.5, 0.13, 1.6, 0.13, BEAM);
      for (const y of [3.48, 4.95]) P.box(x, y, z, 1.14, 0.13, 1.14, BEAM);
      for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { P.box(x + a * 0.515, 4.3, z + b * 0.515, a ? 0.04 : 0.46, 0.66, a ? 0.46 : 0.04, DARK); for (const y of [4.1, 4.3, 4.5]) P.box(x + a * 0.545, y, z + b * 0.545, a ? 0.04 : 0.44, 0.05, a ? 0.44 : 0.04, BEAM2); }
      Sh.cyl(x, 5.0, z, 1.02, 0.34, 5.8, 4, 0x6b4a36, { open: true, turn: Math.PI / 4 }); Sh.cyl(x, 5.8, z, 0.34, 0.02, 7.9, 4, 0x6b4a36, { turn: Math.PI / 4 });
      P.box(x, 8.05, z, 0.04, 0.5, 0.04, IRON); P.box(x, 8.14, z, 0.26, 0.04, 0.04, IRON);
    } else if (type === 'beacon') {
      St.cyl(x, 0, z, 0.82, 0.5, 5.4, 9, 0x7f7a70, { grime: 0.35 });
      for (const y of [1.6, 3.4]) St.cyl(x, y, z, 0.8 - y * 0.055, 0.79 - y * 0.055, y + 0.16, 9, 0x5f5a52, { open: true });
      for (const y of [2.6, 4.4]) S.win.box(x, y, z + 0.8 - y * 0.06, 0.14, 0.34, 0.04, 0xffffff);
      P.cyl(x, 5.4, z, 0.52, 0.84, 5.66, 9, BEAM, { open: true }); P.cyl(x, 5.66, z, 0.84, 0.84, 5.76, 9, BEAM2);
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; P.box(x + Math.cos(a) * 0.55, 6.12, z + Math.sin(a) * 0.55, 0.06, 0.74, 0.06, IRON); }
      P.cyl(x, 6.46, z, 0.62, 0.62, 6.56, 6, IRON, { open: true });
      S.ember.lump(x, 6.02, z, 0.34, 0.3, 0.34, 0xff7a20, 3); S.ember.cyl(x, 6.1, z, 0.2, 0.01, 6.75, 5, 0xffb84a);
      Sh.cyl(x, 6.6, z, 0.76, 0.02, 7.35, 6, 0x3d3a40);
      smoke(0, 6.9, 0, 0.7);
    } else if (type === 'kilns') {
      /* two bottle kilns: a fat belly, a shoulder and a long neck, one far taller than the other */
      for (const [dx, dz, k] of [[0, 0, 1], [0.3, 0.6, 0.62]]) {
        const ring = (y0, r0, y1, r1, hex, o) => St.cyl(x + dx, y0 * k, z + dz, r0 * k, r1 * k, y1 * k, 9, hex, o);
        const band = (y, r) => P.cyl(x + dx, y * k, z + dz, r * k, r * k, y * k + 0.09, 9, IRON, { open: true });
        ring(0, 0.8, 3.4, 0.9, 0x7a4a3a, { grime: 0.35, open: true }); ring(3.4, 0.9, 4.9, 0.34, 0x8a5441, { open: true });
        ring(4.9, 0.34, 6.3, 0.27, 0x6a3e32, { open: true }); ring(6.3, 0.4, 6.55, 0.4, 0x3a2a24, { cap: 0x120c0a });
        band(1.6, 0.88); band(3.4, 0.93); band(4.9, 0.37);
        P.box(x + dx, 0.55 * k, z + dz + 0.82 * k, 0.34 * k, 0.7 * k, 0.08, DARK); S.ember.box(x + dx, 0.4 * k, z + dz + 0.87 * k, 0.22 * k, 0.2 * k, 0.02, 0xd8561a);
        S.ember.cyl(x + dx, 6.56 * k, z + dz, 0.22 * k, 0.14 * k, 6.62 * k, 7, 0xd8561a);
        smoke(dx, 6.9 * k, dz, 0.9);
      }
    } else if (type === 'keep') {
      square(0, 5.6, 1.16, 0x8d8a84, { grime: 0.3, top: 0.94 });
      for (const y of [1.9, 3.7]) square(y, y + 0.14, 1.22, 0x6a6762);
      for (const y of [2.8, 4.6]) for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) P.box(x + a * 0.565, y, z + b * 0.565, a ? 0.05 : 0.12, 0.55, a ? 0.12 : 0.05, DARK);
      square(5.6, 5.95, 1.34, 0x77746e);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (i || j) St.box(x + i * 0.53, 6.17, z + j * 0.53, 0.3, 0.44, 0.3, 0x8d8a84);
      P.box(x, 7.0, z, 0.06, 2.0, 0.06, BEAM);
      const q = [[x + 0.03, 7.3, z], [x + 0.95, 7.42, z], [x + 0.95, 7.92, z], [x + 0.03, 8.0, z]];
      P.face(q, flag); P.face(q.slice().reverse(), flag);
    } else if (type === 'mill') {
      St.cyl(x, 0, z, 0.86, 0.66, 4.3, 9, 0x8f877a, { grime: 0.3 });
      P.cyl(x, 4.3, z, 0.72, 0.72, 4.46, 9, BEAM);
      Sh.cyl(x, 4.44, z, 0.88, 0.04, 5.75, 9, 0x5d4634);
      S.win.box(x, 2.9, z + 0.74, 0.18, 0.3, 0.04, 0xffffff);
      P.box(x, 4.65, z + 0.82, 0.16, 0.16, 0.55, BEAM);
      P.at(x, 4.65, z + 1.12, 0, () => {
        for (let k = 0; k < 4; k++) P.at(0, 0, 0, 0, () => {
          P.box(0, 1.15, 0, 0.09, 2.3, 0.07, BEAM);
          for (let q = 0; q < 6; q++) P.box(0.26, 0.62 + q * 0.32, -0.01, 0.46, 0.04, 0.035, BEAM2);
          P.box(0.49, 1.42, -0.01, 0.035, 1.65, 0.035, BEAM2);
          const q = [[0.05, 0.62, -0.035], [0.46, 0.66, -0.035], [0.46, 2.05 - (k % 2) * 0.35, -0.035], [0.05, 2.2 - (k % 2) * 0.35, -0.035]], c = k % 2 ? 0x8a7c62 : 0x9a8c70;
          P.face(q, c); P.face(q.slice().reverse(), c);
        }, 0, k * Math.PI / 2 + 0.35);
        P.lump(0, 0, 0.05, 0.14, 0.14, 0.12, IRON, 1, 0.05);
      });
    }
  }
  function kestrel(P, x, y, z, k) {
    const b = 0x7a5a30;
    P.lump(x, y, z, 0.22 * k, 0.34 * k, 0.26 * k, b, 4, 0.08); P.lump(x, y + 0.38 * k, z + 0.08 * k, 0.14 * k, 0.14 * k, 0.17 * k, b, 5, 0.08); P.box(x, y + 0.36 * k, z + 0.27 * k, 0.05 * k, 0.06 * k, 0.13 * k, GILT);
    for (const d of [-1, 1]) for (let i = 0; i < 4; i++) P.box(x + d * (0.3 + i * 0.24) * k, y + (0.14 + i * 0.17) * k, z - i * 0.04 * k, 0.3 * k, 0.09 * k, (0.4 - i * 0.06) * k, shadeHex(b, 1.15 - i * 0.08), { rz: d * 0.55 });
    P.box(x, y - 0.2 * k, z - 0.3 * k, 0.26 * k, 0.07 * k, 0.36 * k, b, { rx: -0.4 });
  }

  /* ---------- a forge: an open timber shed, planked over at the back, its chimney breast standing ---------- */
  function smithy(hi, inf, rect, L, U, ch, gy) {
    const [x0, y0, x1, y1] = rect, st = settlement(inf.settle), cx = (x0 + x1 + 1) / 2, cz = (y0 + y1 + 1) / 2;
    const [fx, fz] = facing(rect, st);
    const wide = fz ? x1 - x0 + 1 : y1 - y0 + 1, deep = fz ? y1 - y0 + 1 : x1 - x0 + 1, yaw = Math.atan2(fx, fz);
    const hw = wide / 2, hd = deep / 2, stone = inf.style === 'city' ? 0x8b857d : 0x7f766a;
    const yb = 2.86, yf = 2.5, yAt = (z) => yb + (yf - yb) * (z + hd) / deep; // the roof falls towards the front
    const colour = inf.style === 'village' ? 0x6d5942 : inf.style === 'town' ? 0x5f4334 : 0x474c56;
    L.at(cx, gy, cz, yaw, () => {
      const P = L.plain, St = L.stone;
      for (const x of [-hw + 0.18, 0, hw - 0.18]) for (const z of [-hd + 0.18, hd - 0.18]) {
        if (!x && z > 0) continue;
        P.box(x, yAt(z) / 2, z, 0.17, yAt(z), 0.17, BEAM2, { grime: 0.3 }); St.box(x, 0.1, z, 0.3, 0.2, 0.3, 0x6a645c);
      }
      /* half-height back wall of rough stone, with the tool rail above */
      St.box(0, 0.42, -hd + 0.09, wide - 0.5, 0.84, 0.18, stone, { grime: 0.25 });
      P.box(0, 0.86, -hd + 0.11, wide - 0.45, 0.06, 0.24, BEAM);
      P.box(0, 1.62, -hd + 0.1, wide - 0.5, 0.1, 0.08, BEAM);
      for (let k = 0; k < 6; k++) {
        const x = -hw + 1.25 + k * 0.3;
        P.box(x, 1.36, -hd + 0.16, 0.035, 0.44, 0.035, 0x6a4a2e); P.box(x, 1.13, -hd + 0.16, k % 2 ? 0.15 : 0.09, 0.09, 0.05, IRON);
      }
      /* chimney breast in the back corner */
      const chx = -hw + 0.55, chz = -hd + 0.42;
      St.box(chx, 1.55, chz, 0.92, 3.1, 0.76, stone, { grime: 0.3, top: 0.86 }); St.box(chx, 3.55, chz, 0.58, 0.95, 0.5, shadeHex(stone, 0.85)); St.box(chx, 4.07, chz, 0.72, 0.13, 0.64, 0x4c4742);
      P.box(chx, 0.55, chz + 0.385, 0.46, 0.5, 0.02, DARK); L.ember.box(chx, 0.38, chz + 0.4, 0.34, 0.09, 0.02, 0xc84a14);
      ch.emitters.push([cx + Math.cos(yaw) * chx + Math.sin(yaw) * chz, gy + 4.3, cz - Math.sin(yaw) * chx + Math.cos(yaw) * chz, 0.8]);
    });
    U.at(cx, gy, cz, yaw, () => {
      const P = U.plain, back = -hd - 0.22, edge = -hd + deep * 0.56, n = Math.round(wide / 0.34), step = (wide + 0.4) / n;
      for (let k = 0; k < n; k++) {
        const a = -hw - 0.2 + k * step, b = a + step - 0.015, e = edge + (hash(k, hi, 951) - 0.5) * 0.3, lift = 0.09 + (k % 2) * 0.025;
        const c = hash(k, hi, 952) > 0.86 ? MOSS : shadeHex(colour, 0.78 + hash(k, hi, 953) * 0.4);
        U.shingle.quad([a, yAt(e) + lift, e], [b, yAt(e) + lift, e], [b, yAt(back) + lift, back], [a, yAt(back) + lift, back], c);
      }
      for (let k = 0; k <= 3; k++) { const x = -hw + 0.18 + k * (wide - 0.36) / 3; P.beam([x, yAt(back), back], [x, yAt(hd), hd], 0.11, BEAM); }
      for (const z of [-hd + 0.18, edge - 0.1, hd - 0.18]) P.box(0, yAt(z) - 0.05, z, wide + 0.1, 0.14, 0.13, BEAM);
      U.at(hw - 0.62, 0, hd - 0.2, 0, () => sign(U, 'smithy', 0, yAt(hd) - 0.14, inf.settle));
    });
  }
  /* which way an open shed faces: towards the heart of its settlement */
  function facing([x0, y0, x1, y1], st) {
    let fx = st.x - (x0 + x1) / 2, fz = st.y - (y0 + y1) / 2;
    return Math.abs(fx) > Math.abs(fz) ? [Math.sign(fx), 0] : [0, Math.sign(fz) || 1];
  }

  /* ---------- one house ---------- */
  /* three layers of paint: what always stands, what lifts off above the cut, and the roof itself */
  function layer(ox, oz, gy) {
    const keys = ['stone', 'plain', 'win', 'thatch', 'shingle', 'ember'];
    const set = paints(Object.fromEntries(keys.map((k) => [k, mats[k]])), ox, oz);
    /* every painter at once, so shapes can be laid out in one local frame */
    set.at = (x, y, z, yaw, fn, sx = 1, sy = 1) => { const go = (i) => (i === keys.length ? fn() : set[keys[i]].at(x, y, z, yaw, () => go(i + 1), 0, 0, sx, sy)); go(0); };
    set.frame = (s, fn) => (s ? set.at(s.ox, gy, s.oz, s.yaw, fn) : set.at(0, gy, 0, 0, fn));
    return set;
  }
  function house(ch, hi, inf, rect, door, gy, marked) {
    const L = layer(ch.ox, ch.oz, gy), U = layer(ch.ox, ch.oz, gy), R = layer(ch.ox, ch.oz, gy), C = layer(ch.ox, ch.oz, gy);
    if (inf.kind === 'smithy') smithy(hi, inf, rect, L, R, ch, gy);
    else {
      const sd = sides(rect, door);
      const wi = walls(hi, inf, rect, sd, L, U, C, ch);
      roof(hi, inf, rect, R, ch, wi, gy);
      frontage(hi, inf, sd, L, ch);
      const front = sd.find((s) => s.du !== null);
      if (front) {
        const lh = Math.min(1.95, inf.wallH - 0.08);
        if (inf.style !== 'city' && inf.kind !== 'bank' && inf.r(22) < 0.6) U.frame(front, () => porch(U, front.du, inf.style === 'town' ? 2.14 : lh + 0.1, inf.thatch ? pick(THATCH, inf.r(8)) : pick(SHINGLE, inf.r(8)), inf.thatch));
        if (inf.kind !== 'house') {
          const u = front.du + (front.du + 1.3 < front.len / 2 ? 1.05 : -1.05);
          U.frame(front, () => sign(U, inf.kind, u, inf.style === 'village' ? inf.wallH - 0.06 : 2.62, inf.settle));
        }
      }
      if (marked) {
        /* a back corner, so it never stands over the door */
        const d = door || { nx: 0, ny: 1 }, [x0, y0, x1, y1] = rect, coin = hash(x0, y0, 961) < 0.5;
        const x = d.nx > 0 ? x0 : d.nx < 0 ? x1 : coin ? x0 : x1, y = d.ny > 0 ? y0 : d.ny < 0 ? y1 : coin ? y0 : y1;
        /* drawn about its own foot, then drawn up tall enough to be seen over the neighbours' roofs */
        L.at(x + 0.5, gy, y + 0.5, 0, () => landmark(LANDMARK[inf.settle][0], L, ch, inf.settle, (dx, h, dz) => [x + 0.5 + dx * GIRTH, gy + h * TALL, y + 0.5 + dz * GIRTH]), GIRTH, TALL);
      }
    }
    return { still: L.group(), upper: U.group(), roof: R.group(), cap: C.group() };
  }

  /* ---------- what is built on to a house: a wing under its own roof, a boarded shed, an open lean-to ---------- */
  function annex(ch, hi, inf, house, [x0, y0, x1, y1], type, gy) {
    const L = layer(ch.ox, ch.oz, gy);
    /* local frame: +z away from the house, x along its wall, the origin on the wall's face */
    const nx = x0 > house[2] ? 1 : x1 < house[0] ? -1 : 0, ny = nx ? 0 : y0 > house[3] ? 1 : -1;
    const ox = nx > 0 ? x0 : nx < 0 ? x1 + 1 : (x0 + x1 + 1) / 2, oz = ny > 0 ? y0 : ny < 0 ? y1 + 1 : (y0 + y1 + 1) / 2;
    const w = nx ? y1 - y0 + 1 : x1 - x0 + 1, d = nx ? x1 - x0 + 1 : y1 - y0 + 1, r = (k) => hash(x0, y0, 970 + k);
    const thatch = pick(THATCH, r(1)), board = [0x5b442f, 0x4d3a29, 0x665037], stone = pick(FIELD, r(2));
    /* one slope, falling from the house to the outer edge */
    const slope = (high, low, over) => {
      const n = Math.max(3, Math.round(w / 0.36)), step = (w + over * 2) / n;
      for (let k = 0; k < n; k++) {
        const a = -w / 2 - over + k * step, b = a + step - 0.012, z = d + over + (hash(k, hi, 971) - 0.5) * 0.16, lift = (k % 2) * 0.025;
        L.shingle.quad([a, low + lift, z], [b, low + lift, z], [b, high + lift, -0.04], [a, high + lift, -0.04], shadeHex(0x6b5442, 0.8 + hash(k, hi, 972) * 0.4));
      }
      for (const x of [-w / 2 + 0.08, w / 2 - 0.08]) L.plain.beam([x, high - 0.06, 0], [x, low - 0.06, d + over * 0.7], 0.1, BEAM);
    };
    L.at(ox, gy, oz, Math.atan2(nx, ny), () => {
      if (type === 'wing') {
        const h = 1.45, half = w / 2;
        slab(L.stone, -half + 0.06, half - 0.06, 0, 0.5, 0, d - 0.06, stone, { grime: 0.25 });
        slab(L.plain, -half + 0.1, half - 0.1, 0.5, h, 0, d - 0.1, pick(DAUB, r(3)), { grime: 0.18, noTop: true });
        for (const x of [-half + 0.14, half - 0.14]) for (const z of [0.1, d - 0.14]) L.plain.box(x, h / 2, z, 0.18, h, 0.18, BEAM);
        L.plain.box(0, h, d - 0.1, w - 0.1, 0.14, 0.14, BEAM);
        L.plain.box(0, 0.98, d - 0.07, 0.52, 0.5, 0.05, BEAM); L.win.box(0, 0.98, d - 0.04, 0.4, 0.38, 0.03, 0xffffff); L.plain.box(0, 0.98, d - 0.015, 0.035, 0.38, 0.02, BEAM);
        /* its own ridge runs out from the house */
        L.at(0, 0, d / 2, Math.PI / 2, () => pitched(L.thatch, d + 0.34, half, h, half * 0.62 + 0.15, { colour: thatch, seed: hi * 13 + 9, lift: 0.075, sag: 0.05, courses: 3, over: 0.24, ragged: true, moss: 0.1 }));
        /* the gable end under it */
        L.plain.face([[-half + 0.1, h, d - 0.1], [half - 0.1, h, d - 0.1], [0, h + half * 0.62, d - 0.1]], shadeHex(pick(DAUB, r(3)), 0.86));
      } else if (type === 'shed') {
        const high = 1.62, low = 1.18;
        for (let k = 0, n = Math.round(w / 0.25); k < n; k++) L.plain.box(-w / 2 + 0.1 + (k + 0.5) * (w - 0.2) / n, low / 2, d - 0.14, (w - 0.2) / n - 0.015, low, 0.08, board[k % 3], { grime: 0.3 });
        for (const x of [-w / 2 + 0.14, w / 2 - 0.14]) slab(L.plain, x - 0.05, x + 0.05, 0, low + 0.08, 0, d - 0.14, board[1], { grime: 0.3 });
        L.plain.box(0.1, 0.46, d - 0.09, 0.56, 0.92, 0.05, BEAM); L.plain.box(0.28, 0.5, d - 0.055, 0.06, 0.14, 0.03, IRON);
        slope(high, low + 0.04, 0.12);
      } else {
        const high = 1.7, low = 1.22;
        for (const x of [-w / 2 + 0.14, 0, w / 2 - 0.14]) { L.plain.box(x, low / 2, d - 0.14, 0.13, low, 0.13, BEAM2, { grime: 0.3 }); L.stone.box(x, 0.07, d - 0.14, 0.24, 0.14, 0.24, 0x6a645c); }
        L.plain.box(0, low - 0.04, d - 0.14, w, 0.12, 0.12, BEAM);
        /* cut wood stacked under one half, casks under the other */
        for (let row = 0; row < 4; row++) for (let k = 0; k < Math.floor((w / 2) / 0.19) - (row > 1 ? 1 : 0); k++) {
          const x = -w / 2 + 0.24 + k * 0.19 + (row % 2) * 0.09, y = 0.1 + row * 0.165;
          L.plain.box(x, y, d * 0.45, 0.17, 0.155, d * 0.62, 0x4c3524, { rz: hash(k, row, 973) - 0.5 });
          L.plain.box(x, y, d * 0.76 + 0.006, 0.11, 0.1, 0.01, 0xa68a5e, { rz: hash(k, row, 973) - 0.5 });
        }
        for (const [x, z] of [[w * 0.2, 0.3], [w * 0.36, 0.52]]) barrel(L.plain, x, z, 0.62, 0.2);
        slope(high, low + 0.03, 0.14);
      }
    });
    return L.group();
  }

  /* ---------- city walls ---------- */
  function cityWall(x, y, by, P) {
    const { stone, plain, shingle } = P, hz = tl(x - 1, y) === 12 || tl(x + 1, y) === 12, vt = tl(x, y - 1) === 12 || tl(x, y + 1) === 12;
    const h = hash(x, y, 13), hex = h > 0.66 ? 0x847d72 : h > 0.33 ? 0x7a746b : 0x8b8377, cx = x + 0.5, cz = y + 0.5;
    if (hz && vt) {
      stone.cyl(cx, by, cz, 1.08, 0.94, by + 4.3, 10, 0x80796f, { grime: 0.3, open: true });
      stone.cyl(cx, by + 4.3, cz, 0.94, 1.16, by + 4.62, 10, 0x5f5a53, { open: true });
      stone.cyl(cx, by + 4.62, cz, 1.1, 1.1, by + 4.85, 10, 0x80796f, { open: true });
      shingle.cyl(cx, by + 4.72, cz, 1.24, 0.04, by + 6.4, 10, 0x454b58);
      for (const [a, b] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) plain.box(cx + a * 0.99, by + 3.4, cz + b * 0.99, a ? 0.06 : 0.12, 0.6, a ? 0.12 : 0.06, DARK);
      return;
    }
    /* faces shared with the next tile of wall are never seen, so are never built (a corner is all tower) */
    const along = hz ? [1, 0] : [0, 1];
    const joined = tl(x - along[0], y - along[1]) === 12 && tl(x + along[0], y + along[1]) === 12, cut = joined ? (hz ? { noX: true } : { noZ: true }) : {};
    stone.box(cx, by + 0.3, cz, 1.0, 0.6, 1.0, shadeHex(hex, 0.7), { grime: 0.3, noTop: true, ...cut });
    stone.box(cx, by + 1.65, cz, 0.94, 2.3, 0.94, hex, { jit: 0.1, noTop: true, ...cut });
    stone.box(cx, by + 2.86, cz, 1.06, 0.16, 1.06, 0x625d55, cut);
    /* parapet on both faces */
    for (const s of [-0.42, 0.42]) {
      const ex = cx + along[1] * s, ez = cz + along[0] * s;
      stone.box(ex, by + 3.08, ez, along[0] ? 1.0 : 0.18, 0.3, along[1] ? 1.0 : 0.18, hex, cut);
      stone.box(ex, by + 3.38, ez, along[0] ? 0.52 : 0.2, 0.32, along[1] ? 0.52 : 0.2, shadeHex(hex, 1.08));
    }
    if ((along[0] ? x : y) % 5 === 0) for (const s of [-0.52, 0.52]) stone.box(cx + along[1] * s, by + 1.3, cz + along[0] * s, along[0] ? 0.46 : 0.2, 2.6, along[1] ? 0.46 : 0.2, 0x6c665d, { grime: 0.3 });
    if (h > 0.82) plain.box(cx + along[1] * 0.49, by + 1.9, cz + along[0] * 0.49, along[0] ? 0.1 : 0.05, 0.5, along[1] ? 0.1 : 0.05, DARK);
    if (h < 0.18) plain.lump(cx + along[1] * 0.46, by + 0.55, cz + along[0] * 0.46, 0.25, 0.4, 0.25, MOSS, x + y);
  }

  /* a gatehouse over a city's gate: two drum towers on the wall ends and a room across the road */
  function gatehouse(ch, rec, by, settle) {
    const P = paints({ stone: mats.stone, plain: mats.plain, shingle: mats.shingle, win: mats.win }, ch.ox, ch.oz);
    const { mx, my, nx, wdt } = rec, cx = mx + 0.5, cz = my + 0.5, tx = nx ? 0 : 1, tz = nx ? 1 : 0, half = wdt / 2;
    const flag = pigment(settle), trim = mute(parseInt(sigilOf(settle).fg.slice(1), 16), 0.5, 0.7);
    for (const s of [-1, 1]) {
      const x = cx + tx * s * (half + 0.5), z = cz + tz * s * (half + 0.5);
      if (tl(Math.floor(x), Math.floor(z)) !== 12) continue;
      P.stone.cyl(x, by, z, 1.02, 0.88, by + 5.0, 8, 0x8a8378, { grime: 0.35, open: true });
      P.stone.cyl(x, by + 5.0, z, 0.88, 1.1, by + 5.35, 8, 0x605b53, { open: true }); P.stone.cyl(x, by + 5.35, z, 1.06, 1.06, by + 5.62, 8, 0x8a8378, { cap: 0x4c4842 });
      P.shingle.cyl(x, by + 5.55, z, 1.18, 0.04, by + 7.4, 8, 0x414653);
      for (const q of [-1, 1]) for (const y of [2.3, 4.1]) P.win.box(x + (nx ? q * 0.94 : 0), by + y, z + (nx ? 0 : q * 0.94), nx ? 0.05 : 0.14, 0.42, nx ? 0.14 : 0.05, 0xffffff);
    }
    const yaw = nx ? Math.PI / 2 : 0;
    P.stone.at(cx, by, cz, yaw, () => {
      const p = P.stone;
      p.box(0, 3.45, 0, wdt + 0.3, 1.5, 0.95, 0x857e73, { bottom: true });
      for (const s of [-1, 1]) for (let k = 0; k < 4; k++) p.box(s * (half - 0.2 - k * 0.38), 2.55 - k * k * 0.045, 0, 0.42, 0.34, 1.0, 0x9a9287, { bottom: true, rz: s * (0.55 - k * 0.14) });
      p.box(0, 4.3, 0, wdt + 0.5, 0.18, 1.14, 0x605b53);
      for (let k = -half; k <= half + 0.01; k += 0.75) for (const s of [-0.48, 0.48]) p.box(k, 4.6, s, 0.4, 0.42, 0.18, 0x8a8378);
    });
    P.plain.at(cx, by, cz, yaw, () => {
      const p = P.plain;
      for (let k = -half + 0.25; k <= half - 0.2; k += 0.42) { p.box(k, 2.36, 0, 0.07, 0.6, 0.07, IRON); p.cyl(k, 2.08, 0, 0.06, 0.005, 1.94, 4, IRON, { open: true }); }
      p.box(0, 2.6, 0, wdt - 0.2, 0.08, 0.09, IRON);
      for (const s of [-1, 1]) for (const k of [-half + 0.8, half - 0.8]) {
        const z = s * 0.49, q = [[k - 0.3, 2.5, z], [k, 2.72, z], [k + 0.3, 2.5, z], [k + 0.3, 3.95, z], [k - 0.3, 3.95, z]];
        p.face(s > 0 ? q : q.slice().reverse(), flag, 0.05);
        p.box(k, 3.4, z + s * 0.008, 0.2, 0.2, 0.01, trim, { rz: Math.PI / 4 }); p.box(k, 3.98, z + s * 0.03, 0.74, 0.07, 0.07, BEAM);
      }
    });
    P.win.at(cx, by, cz, yaw, () => { for (const s of [-1, 1]) P.win.box(0, 3.5, s * 0.485, 0.18, 0.5, 0.03, 0xffffff); });
    return P.group();
  }

  /* ---------- the Exchange and the capital's stonework, painted about an object's own spot ---------- */
  function exchange() {
    const P = paints({ stone: mats.stone, plain: mats.plain, shingle: mats.shingle, win: mats.win }, 0, 0);
    const St = P.stone, Pl = P.plain, Sh = P.shingle, pale = 0x9d978d, turn = Math.PI / 8;
    for (const [r, y0, y1, c] of [[2.02, 0, 0.2, 0x79746b], [1.84, 0.2, 0.38, 0x8a847a], [1.66, 0.38, 0.55, pale]]) St.cyl(0, y0, 0, r, r - 0.04, y1, 8, c, { turn });
    Pl.cyl(0, 0.55, 0, 1.3, 1.3, 1.28, 8, 0x4a3524, { turn, open: true }); Pl.cyl(0, 1.28, 0, 1.46, 1.46, 1.38, 8, 0x66492f, { turn });
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, c = Math.cos(a), s = Math.sin(a), x = c * 1.55, z = s * 1.55, b = a + turn;
      /* a column with base and capital, an iron grille and a pointed arch to the next */
      St.box(x, 0.68, z, 0.34, 0.3, 0.34, pale, { ry: -a }); St.cyl(x, 0.82, z, 0.13, 0.1, 2.75, 6, 0xaaa397, { open: true }); St.box(x, 2.84, z, 0.32, 0.2, 0.32, 0x8a847a, { ry: -a });
      const mx = Math.cos(b) * 1.44, mz = Math.sin(b) * 1.44;
      for (const off of [-0.32, -0.16, 0, 0.16, 0.32]) Pl.box(mx - Math.sin(b) * off, 1.64, mz + Math.cos(b) * off, 0.04, 0.52, 0.04, GILT, { ry: -b });
      Pl.box(mx, 1.92, mz, 0.05, 0.06, 0.86, GILT, { ry: -b });
      const x2 = Math.cos(a + Math.PI / 4) * 1.55, z2 = Math.sin(a + Math.PI / 4) * 1.55, kx = (x + x2) / 2 * 1.04, kz = (z + z2) / 2 * 1.04;
      St.beam([x, 2.72, z], [kx, 3.12, kz], 0.14, 0x8a847a); St.beam([kx, 3.12, kz], [x2, 2.72, z2], 0.14, 0x8a847a);
      /* pinnacles round the eaves */
      St.box(c * 1.78, 3.38, s * 1.78, 0.2, 0.46, 0.2, pale, { ry: -a }); Sh.cyl(c * 1.78, 3.6, s * 1.78, 0.16, 0.01, 4.2, 4, 0x3b404c);
    }
    St.cyl(0, 2.95, 0, 1.74, 1.8, 3.28, 8, 0x7b756c, { turn });
    Sh.cyl(0, 3.26, 0, 2.3, 1.2, 4.3, 8, 0x454b58, { turn, open: true });
    St.cyl(0, 4.26, 0, 1.2, 1.2, 5.0, 8, 0x8e887e, { turn, open: true });
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; P.win.box(Math.cos(a) * 1.115, 4.62, Math.sin(a) * 1.115, 0.05, 0.42, 0.22, 0xffffff, { ry: -a }); }
    St.cyl(0, 4.98, 0, 1.3, 1.34, 5.12, 8, 0x5f5a53, { turn });
    Sh.cyl(0, 5.1, 0, 1.56, 0.34, 6.2, 8, 0x3b404c, { turn, open: true });
    Pl.cyl(0, 6.15, 0, 0.36, 0.36, 6.55, 8, 0x8a6a30, { turn }); Sh.cyl(0, 6.55, 0, 0.5, 0.02, 7.2, 8, 0x3b404c, { turn });
    Pl.box(0, 7.45, 0, 0.05, 0.6, 0.05, GILT); Pl.lump(0, 7.35, 0, 0.13, 0.13, 0.13, GILT, 3, 0.05); Pl.box(0.16, 7.66, 0, 0.3, 0.16, 0.02, GILT);
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + turn; Pl.beam([Math.cos(a) * 2.28, 3.3, Math.sin(a) * 2.28], [Math.cos(a) * 1.22, 4.33, Math.sin(a) * 1.22], 0.12, 0x2c3038); }
    return P.group();
  }
  /* a robed figure in weathered stone or bronze, standing at (0, y, 0) */
  function statue(P, y, hex, s = 1, o = {}) {
    P.cyl(0, y, 0, 0.3 * s, 0.17 * s, y + 0.72 * s, 7, hex); P.box(0, y + 0.86 * s, 0, 0.4 * s, 0.36 * s, 0.24 * s, hex, { top: 1.15 });
    P.lump(0, y + 1.2 * s, 0, 0.15 * s, 0.18 * s, 0.15 * s, hex, 7, 0.06); P.cyl(0, y + 1.14 * s, -0.04 * s, 0.2 * s, 0.01, y + 1.52 * s, 6, shadeHex(hex, 0.82));
    for (const d of [-1, 1]) P.beam([d * 0.22 * s, y + 0.98 * s, 0], [d * 0.05 * s, y + 0.72 * s, 0.22 * s], 0.11 * s, hex);
    if (o.crown) P.cyl(0, y + 1.36 * s, 0, 0.12 * s, 0.14 * s, y + 1.45 * s, 6, GILT, { open: true });
    P.box(0, y + 0.45 * s, 0.24 * s, 0.06 * s, 0.9 * s, 0.05 * s, o.blade ?? 0x57524a); P.box(0, y + 0.82 * s, 0.24 * s, 0.28 * s, 0.06 * s, 0.06 * s, o.blade ?? 0x57524a);
  }
  /* one of the great arches into the Exchange court: a stone pier and lintel with a watcher on top */
  function arch(post, settle) {
    const P = paints({ stone: mats.stone, plain: mats.plain }, 0, 0), St = P.stone;
    St.box(0, 0.16, 0, 0.74, 0.32, 0.74, 0x6e6960); St.box(0, 1.44, 0, 0.52, 2.3, 0.52, 0x948d82, { grime: 0.25 }); St.box(0, 2.66, 0, 0.72, 0.18, 0.72, 0x6e6960);
    if (!post) {
      St.box(0, 2.92, -1.0, 0.56, 0.36, 2.64, 0x948d82, { bottom: true });
      for (const [z, rx] of [[-0.42, 0.62], [-1.58, -0.62]]) St.box(0, 2.5, z, 0.44, 0.2, 0.62, 0x847d72, { rx, bottom: true });
      St.box(0, 3.14, -1.0, 0.68, 0.1, 2.76, 0x6e6960);
      const flag = pigment(settle);
      for (const s of [-1, 1]) {
        const q = [[s * 0.3, 2.02, -1.26], [s * 0.3, 2.2, -1.0], [s * 0.3, 2.02, -0.74], [s * 0.3, 2.74, -0.74], [s * 0.3, 2.74, -1.26]];
        P.plain.face(s < 0 ? q : q.slice().reverse(), flag, 0.05);
      }
    }
    St.box(0, post ? 2.86 : 3.28, 0, 0.5, 0.22, 0.5, 0x7d766b);
    statue(St, post ? 2.96 : 3.38, 0x8a857a, 0.82);
    return P.group();
  }
  /* what stands in the middle of a city's fountain */
  function monument(settle) {
    const P = paints({ stone: mats.stone, plain: mats.plain, win: mats.win }, 0, 0), St = P.stone;
    St.box(0, 0.62, 0, 0.66, 0.9, 0.66, 0x8d877c, { grime: 0.2 }); St.box(0, 1.16, 0, 0.8, 0.18, 0.8, 0x6e6960);
    if (settle === 'Kestrelgate') {
      St.cyl(0, 1.25, 0, 0.2, 0.14, 3.0, 8, 0x9a948a); St.box(0, 3.06, 0, 0.42, 0.14, 0.42, 0x6e6960);
      kestrel(P.plain, 0, 3.4, 0, 0.82);
    } else if (settle === 'Aldermere') {
      St.box(0, 2.5, 0, 0.36, 2.5, 0.36, 0xaaa59a, { top: 0.55 }); St.cyl(0, 3.75, 0, 0.14, 0.01, 4.2, 4, 0x8d877c, { turn: Math.PI / 4 });
      P.win.box(0, 4.3, 0, 0.13, 0.17, 0.13, 0xffffff);
    } else statue(St, 1.25, 0x6c7468, 1.45, { crown: true, blade: 0x55504a });
    return P.group();
  }

  return { info, house, annex, facing, cityWall, gatehouse, exchange, arch, monument, barrel };
}
