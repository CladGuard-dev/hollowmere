// Paints the in-game world map from the world data at build time, so the client never has to walk
// five million tiles to draw it. Ground, water, woods, hills, roads and roofs only: names, markers
// and anything that moves are drawn over it by the client.
import { deflateSync, crc32 } from 'node:zlib';

export const MAP_W = 1024, MAP_H = 768;

/* a muted, weathered palette, in the region order of REGION */
const GROUND = [[122, 112, 76], [100, 100, 66], [94, 98, 72], [124, 110, 86], [114, 114, 78], [104, 90, 74], [110, 100, 90], [96, 90, 88]];
const SEA = [27, 40, 46], SHALLOW = [46, 64, 66], FRESH = [56, 82, 88], INK = [30, 22, 14];

export function paintMap(w) {
  const sx = w.W / MAP_W, sy = w.H / MAP_H, n = MAP_W * MAP_H;
  const lw = Math.ceil(w.W / w.landStep);
  const px = new Uint8Array(n * 3);
  const wet = new Uint8Array(n), sea = new Uint8Array(n);
  const rnd = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
  const smooth = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j; return (rnd(i, j, s) * (1 - u) + rnd(i + 1, j, s) * u) * (1 - v) + (rnd(i, j + 1, s) * (1 - u) + rnd(i + 1, j + 1, s) * u) * v; };
  const set = (x, y, c, a = 1) => {
    if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return;
    const k = (y * MAP_W + x) * 3;
    for (let i = 0; i < 3; i++) px[k + i] = Math.round(px[k + i] * (1 - a) + c[i] * a);
  };
  const deepRow = w.deepwildY / sy;

  // ground and water
  const road = new Uint8Array(n), path = new Uint8Array(n), built = new Uint8Array(n);
  const woods = new Float32Array(n), dead = new Float32Array(n), stone = new Float32Array(n);
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const x0 = Math.floor(x * sx), y0 = Math.floor(y * sy), x1 = Math.floor((x + 1) * sx), y1 = Math.floor((y + 1) * sy), k = y * MAP_W + x;
    let water = 0, total = 0;
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
      const at = j * w.W + i, raw = w.tiles[at], t = raw >= 13 ? 1 : raw, o = raw >= 13 ? null : w.obj[at]; /* the Sanctum lies underground: the map shows sea over it */
      total++;
      if (t === 1) water++;
      else if (t === 10 || t === 11 || t === 7) road[k] = 1;
      else if (t === 2) path[k] = 1;
      else if (t === 4 || t === 5) built[k] = 1;
      else if (t === 12) built[k] = 2;
      else if (t === 9) stone[k] += 1;
      else if (t === 6) stone[k] += 0.3;
      if (o?.t === 'tree') woods[k] += 1;
      else if (o?.t === 'deadtree') dead[k] += 1;
    }
    woods[k] /= total; dead[k] /= total; stone[k] /= total;
    wet[k] = water * 2 >= total ? 1 : 0;
    const cx = Math.min(w.W - 1, Math.floor((x + 0.5) * sx)), cy = Math.min(w.H - 1, Math.floor((y + 0.5) * sy));
    sea[k] = wet[k] && w.land[Math.floor(cy / w.landStep) * lw + Math.floor(cx / w.landStep)] < 0.14 ? 1 : 0;
  }
  // distance from land, for the engraved rings round the coast
  const off = new Uint8Array(n).fill(40);
  for (let i = 0; i < n; i++) if (!wet[i]) off[i] = 0;
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) { const k = y * MAP_W + x; if (x && off[k - 1] + 1 < off[k]) off[k] = off[k - 1] + 1; if (y && off[k - MAP_W] + 1 < off[k]) off[k] = off[k - MAP_W] + 1; }
  for (let y = MAP_H - 1; y >= 0; y--) for (let x = MAP_W - 1; x >= 0; x--) { const k = y * MAP_W + x; if (x < MAP_W - 1 && off[k + 1] + 1 < off[k]) off[k] = off[k + 1] + 1; if (y < MAP_H - 1 && off[k + MAP_W] + 1 < off[k]) off[k] = off[k + MAP_W] + 1; }

  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const k = y * MAP_W + x;
    const grain = (smooth(x / 34, y / 34, 1) - 0.5) * 20 + (smooth(x / 7, y / 7, 2) - 0.5) * 9;
    let c;
    if (wet[k]) {
      c = sea[k] ? (off[k] < 4 ? SHALLOW : SEA) : FRESH;
      if (sea[k] && (off[k] === 7 || off[k] === 13)) c = SHALLOW;
      c = c.map((v) => v + grain * 0.4);
    } else {
      // soften region edges by sampling a little off true
      const jx = Math.floor((x + (smooth(x / 9, y / 9, 3) - 0.5) * 9) * sx), jy = Math.floor((y + (smooth(x / 9, y / 9, 4) - 0.5) * 9) * sy);
      const r = w.region[Math.max(0, Math.min(w.H - 1, jy)) * w.W + Math.max(0, Math.min(w.W - 1, jx))];
      c = GROUND[r].map((v) => v + grain);
    }
    set(x, y, c);
  }
  // coast and lake outlines
  for (let y = 1; y < MAP_H - 1; y++) for (let x = 1; x < MAP_W - 1; x++) {
    const k = y * MAP_W + x;
    if (wet[k] && (!wet[k - 1] || !wet[k + 1] || !wet[k - MAP_W] || !wet[k + MAP_W])) set(x, y, INK, 0.75);
  }
  // hills, woods and marsh as small hand-drawn marks, back to front
  const around = (a, x, y) => { let s = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) s += a[(y + j) * MAP_W + x + i]; return s / 25; };
  for (let gy = 6; gy < MAP_H - 6; gy += 6) for (let gx = 6; gx < MAP_W - 6; gx += 7) {
    const x = gx + Math.floor(rnd(gx, gy, 5) * 4) - 2 + ((gy / 6) % 2) * 3, y = gy + Math.floor(rnd(gx, gy, 6) * 4) - 2;
    if (x < 4 || x >= MAP_W - 4 || wet[y * MAP_W + x] || road[y * MAP_W + x] || built[y * MAP_W + x]) continue;
    const r = w.region[Math.floor(y * sy) * w.W + Math.floor(x * sx)];
    const t = around(woods, x, y), d = around(dead, x, y), s = around(stone, x, y);
    if ((r === 3 || r === 7) && s > 0.1 && rnd(gx, gy, 7) < 0.6) {
      const h = 4 + Math.floor(rnd(gx, gy, 8) * 4);
      for (let j = 0; j <= h; j++) for (let i = -j; i <= j; i++) set(x + i, y - h + j, i < 0 ? [148, 134, 108] : [78, 66, 52], 0.95);
      for (let j = 0; j <= h; j++) { set(x - j - 1, y - h + j, INK, 0.8); set(x + j + 1, y - h + j, INK, 0.8); }
    } else if (t > 0.09) {
      const c = r === 5 || r === 7 ? [66, 62, 44] : [52, 62, 36];
      for (let j = 0; j < 5; j++) for (let i = -((j + 1) >> 1); i <= (j + 1) >> 1; i++) set(x + i, y - 4 + j, i <= 0 ? [c[0] + 14, c[1] + 16, c[2] + 8] : c);
      set(x, y + 1, INK, 0.7); set(x + 1, y + 1, INK, 0.3); set(x + 2, y + 1, INK, 0.25);
    } else if (d > 0.018) {
      for (let j = 0; j < 5; j++) set(x, y - j, INK, 0.7);
      set(x - 1, y - 3, INK, 0.6); set(x - 2, y - 4, INK, 0.45); set(x + 1, y - 2, INK, 0.6); set(x + 2, y - 3, INK, 0.45);
    } else if (r === 2 && rnd(gx, gy, 9) < 0.35) {
      for (const i of [-2, 0, 2]) { set(x + i, y, [52, 66, 50], 0.9); set(x + i, y - 1, [52, 66, 50], 0.7); }
      for (let i = -3; i <= 3; i++) set(x + i, y + 1, FRESH, 0.6);
    }
  }
  // paths dotted, roads cased
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) if (path[y * MAP_W + x] && ((x + y) & 3) < 3) set(x, y, [178, 154, 108], 0.85);
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) if (road[y * MAP_W + x]) for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const k = (y + j) * MAP_W + x + i; if (!road[k]) set(x + i, y + j, INK, 0.55); }
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) if (road[y * MAP_W + x]) set(x, y, [196, 170, 118]);
  // roofs and city walls
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const b = built[y * MAP_W + x];
    if (b === 1) { set(x, y, [122, 70, 52]); if (!built[(y + 1) * MAP_W + x]) set(x, y + 1, INK, 0.6); }
    else if (b === 2) set(x, y, INK, 0.9);
  }
  // the Deepwild: a blood-dark wash and a broken red line along its edge
  for (let y = 0; y < Math.round(deepRow); y++) for (let x = 0; x < MAP_W; x++) {
    const k = (y * MAP_W + x) * 3, f = wet[y * MAP_W + x] ? 0.4 : 1;
    px[k] = Math.round(px[k] * (1 - 0.1 * f));
    px[k + 1] = Math.round(px[k + 1] * (1 - 0.3 * f));
    px[k + 2] = Math.round(px[k + 2] * (1 - 0.27 * f));
  }
  const line = Math.round(deepRow);
  for (let x = 0; x < MAP_W; x++) {
    if (x % 14 > 9) continue;
    set(x, line - 2, INK, 0.7); set(x, line - 1, [164, 44, 34]); set(x, line, [164, 44, 34]); set(x, line + 1, INK, 0.7);
  }
  // darkened, worn edges
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const e = Math.min(x, y, MAP_W - 1 - x, MAP_H - 1 - y) / 46 + (smooth(x / 23, y / 23, 10) - 0.5) * 0.5;
    if (e < 1) set(x, y, [16, 11, 7], Math.min(0.8, (1 - e) * 0.75));
  }
  // coarser colour steps halve the file without showing
  for (let i = 0; i < px.length; i++) px[i] &= 0xfc;
  return png(px, MAP_W, MAP_H);
}

function png(px, W, H) {
  const chunk = (type, data) => {
    const b = Buffer.alloc(data.length + 12);
    b.writeUInt32BE(data.length, 0); b.write(type, 4); data.copy(b, 8);
    b.writeUInt32BE(crc32(b.subarray(4, data.length + 8)), data.length + 8);
    return b;
  };
  const raw = Buffer.alloc(H * (W * 3 + 1));
  for (let y = 0; y < H; y++) raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (W * 3 + 1) + 1);
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
